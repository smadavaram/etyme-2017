import { NextRequest, NextResponse } from 'next/server'
import { reportError } from '@/lib/alerts'
import { cronAuthorized } from '@/lib/cron-auth'
import { prisma } from '@/lib/db'
import { notifyBulk, type NotifyParams } from '@/lib/notify'
import { isHiddenTeamLine } from '@/lib/money/team-lines'
import { watchOpen, clientAskSays, personAskSays, rematch, supplierSays, DEFAULT_WATCH_DAYS } from '@/lib/end-date-watch'

/**
 * GET /api/cron/rolloff-scan
 *
 * BUILD.md §5: "rolloffScan — scan for contracts ending within window"
 *
 * Runs nightly via Vercel cron. Opens a RolloffEvent for every placement
 * whose end-date watch has opened (`lib/end-date-watch`): the contract's
 * notice period plus two weeks before the last day, or 56 days (8 weeks,
 * BRD §16) where the agreement names no notice period.
 *
 * Then asks both sides and lines up what is next. The supplier is told
 * first (BRD §16), with its own open roles that could take the person
 * next. The client's named approver, the hiring manager, is asked to
 * extend, backfill or let it end. The person is asked whether to be put
 * forward. A team line the client never sees is asked about without the
 * members' names.
 *
 * Writes AutomationLog with plain-English reason and reversible: true.
 */

/** The widest notice period read: a year ahead. */
const LOOK_AHEAD_DAYS = 365

export async function GET(request: NextRequest) {
  // Verify cron secret
  if (!cronAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const now = new Date()
  const lookAhead = new Date(now.getTime() + LOOK_AHEAD_DAYS * 24 * 60 * 60 * 1000)

  try {
    // Active contracts ending within a year with no RolloffEvent yet; each
    // one's own notice window decides whether its watch opens tonight.
    const ending = await prisma.sellContract.findMany({
      where: {
        state: 'IN_PROGRESS',
        endDate: {
          gte: now,
          lte: lookAhead,
        },
        rolloff: null,
      },
      select: {
        id: true,
        personId: true,
        endDate: true,
        approverPersonId: true,
        msa: { select: { noticeDays: true } },
        projectOrder: { select: { podProject: { select: { onSite: true } } } },
        person: { select: { name: true, consultant: { select: { skills: true } } } },
        clientCompany: { select: { id: true, name: true } },
        company: { select: { id: true, name: true } },
      },
    })
    const contracts = ending.filter((c) => watchOpen(c.endDate!, c.msa?.noticeDays ?? null, now))

    if (contracts.length === 0) {
      return NextResponse.json({
        data: { scanned: true, created: 0, message: 'No new rolloff events needed' },
      })
    }

    // Create RolloffEvents in a transaction
    const result = await prisma.$transaction(async (tx) => {
      const events = []

      for (const c of contracts) {
        const daysUntilEnd = Math.ceil(
          (c.endDate!.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)
        )

        const event = await tx.rolloffEvent.create({
          data: {
            sellContractId: c.id,
            endDate: c.endDate!,
            notified: {
              vendor: { companyId: c.company.id, name: c.company.name, at: now.toISOString() },
              client: { companyId: c.clientCompany.id, name: c.clientCompany.name, at: now.toISOString(), asked: 'EXTEND_BACKFILL_OR_END' },
              consultant: { personId: c.personId, name: c.person.name, at: now.toISOString(), asked: 'PUT_FORWARD_NEXT' },
              noticeDays: c.msa?.noticeDays ?? null,
            },
            checklist: {
              knowledgeTransfer: false,
              accessRevoked: false,
              equipmentReturned: false,
              exitInterview: false,
              finalTimesheet: false,
            },
          },
        })

        events.push({
          id: event.id,
          contractId: c.id,
          personName: c.person.name,
          clientName: c.clientCompany.name,
          daysUntilEnd,
        })
      }

      // One AutomationLog for the whole batch
      await tx.automationLog.create({
        data: {
          companyId: contracts[0].company.id,
          action: 'ROLLOFF_SCAN',
          summary: `Opened the end-date watch on ${events.length} contract(s)`,
          reason: `Nightly rolloff scan found ${events.length} contracts inside their notice window (or ${DEFAULT_WATCH_DAYS} days where none is set)`,
          payload: {
            contractIds: contracts.map((c) => c.id),
            events: events.map((e) => ({
              eventId: e.id,
              person: e.personName,
              client: e.clientName,
              daysLeft: e.daysUntilEnd,
            })),
          },
          reversible: true,
        },
      })

      return events
    })

    // The suppliers' own open roles, read once, for the rematch.
    const openRoles = await prisma.requirement.findMany({
      where: { companyId: { in: [...new Set(contracts.map((c) => c.company.id))] }, status: 'OPEN', archivedAt: null },
      select: { id: true, title: true, skills: true, companyId: true },
    })

    // Notify vendor admins about new rolloff events (fire-and-forget)
    // BRD §16: vendor must be notified first in the fan-out sequence,
    // then the client's hiring manager, then the person.
    const notifications: NotifyParams[] = []
    for (const c of contracts) {
      const matched = result.find((e) => e.contractId === c.id)
      if (!matched) continue
      const next = rematch(c.person.consultant?.skills ?? [], openRoles.filter((r) => r.companyId === c.company.id))

      // Find admin persons at the vendor company to notify
      const vendorContexts = await prisma.context.findMany({
        where: {
          companyId: c.company.id,
          role: { permissions: { hasSome: ['assignments.write'] } },
        },
        select: { personId: true },
        take: 5, // cap at 5 admins per vendor
      })

      for (const ctx of vendorContexts) {
        notifications.push({
          personId: ctx.personId,
          companyId: c.company.id,
          type: 'ROLLOFF',
          title: `Contract ending: ${c.person.name} at ${c.clientCompany.name}`,
          body: `${supplierSays({ personName: c.person.name, clientName: c.clientCompany.name, daysLeft: matched.daysUntilEnd, next })} Claim this rolloff to manage the offboarding.`,
          entityId: matched.id,
          data: {
            rolloffEventId: matched.id,
            contractId: c.id,
            daysLeft: matched.daysUntilEnd,
            nextRoleIds: next.map((r) => r.id),
          },
        })
      }

      // The client's hiring manager owns the work, so the approver named
      // on the contract is asked; with nobody named, the placement desk.
      // A team line the client never sees is asked about without names.
      const clientAsk = clientAskSays({
        personName: isHiddenTeamLine(c) ? null : c.person.name,
        supplierName: c.company.name,
        endDate: c.endDate!,
        noticeDays: c.msa?.noticeDays ?? null,
      })
      const clientPeople = c.approverPersonId
        ? [c.approverPersonId]
        : (await prisma.context.findMany({
            where: { companyId: c.clientCompany.id, revokedAt: null, role: { permissions: { hasSome: ['assignments.write'] } } },
            select: { personId: true },
            take: 3,
          })).map((x) => x.personId)
      for (const personId of clientPeople) {
        notifications.push({
          personId,
          companyId: c.clientCompany.id,
          type: 'ROLLOFF',
          title: clientAsk.title,
          body: clientAsk.body,
          entityId: matched.id,
          data: { rolloffEventId: matched.id, contractId: c.id, ask: 'EXTEND_BACKFILL_OR_END' },
        })
      }

      // The person, whose yes is what lets anyone put them forward.
      const personAsk = personAskSays({ clientName: c.clientCompany.name, endDate: c.endDate! })
      notifications.push({
        personId: c.personId,
        companyId: c.company.id,
        type: 'ROLLOFF',
        title: personAsk.title,
        body: personAsk.body,
        entityId: matched.id,
        data: { rolloffEventId: matched.id, contractId: c.id, ask: 'PUT_FORWARD_NEXT' },
      })
    }

    if (notifications.length > 0) {
      notifyBulk(notifications)
    }

    return NextResponse.json({
      data: {
        scanned: true,
        created: result.length,
        events: result,
        message: `Created ${result.length} rolloff event(s)`,
      },
    })
  } catch (err: any) {
    reportError('Rolloff scan failed:', err)
    return NextResponse.json(
      { error: { code: 'INTERNAL', message: 'Rolloff scan failed' } },
      { status: 500 }
    )
  }
}
