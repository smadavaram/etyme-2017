import { reportingErrors } from '@/lib/alerts'
import { NextRequest, NextResponse } from 'next/server'
import { cronAuthorized } from '@/lib/cron-auth'
import { prisma } from '@/lib/db'
import { decide, summarize, DEFAULT_WINDOW_DAYS } from '@/lib/auto-approval'
import { notifyBulk, type NotifyParams } from '@/lib/notify'
import { payerRung } from '@/lib/chain-top'
import { weekFlag } from '@/lib/timesheet-flag'

/**
 * GET /api/cron/auto-approve
 *
 * Since Dec 17 2026 this approves nothing. Silence never approves a
 * timesheet (Sharath's ruling): a week past its window is chased, the
 * approver named on the contract is told, and the run is written down.
 * The path keeps its old name so the daily fan-out still reaches it.
 *
 * What follows is the history of the term it used to apply:
 * approve the timesheets nobody responded to, where the client agreed
 * that silence counts.
 *
 * A contractor works a week, submits, and the manager who approves it is
 * on holiday. Two weeks later the vendor cannot invoice and nobody did
 * anything wrong. This is the term that keeps cash moving, and it only
 * fires where a client signed up to it on their own order.
 *
 * Runs from the daily fan-out. Every decision is written down, including
 * the ones that did nothing — a sheet held on an anomaly is the most
 * useful line in the log and the one somebody will come looking for.
 *
 * ── Whose term it is ────────────────────────────────────────────────
 *
 * The client's, on the order the client itself issued. Until 2026-09-29
 * this read the order on the contract the hours are filed on, which on a
 * direct placement is the client's and in a chain is not: Helena Marsh's
 * week is filed on Tecwyn's contract, under Computer Systems' order to
 * Tecwyn. So a client's own "silence counts" was never read for a
 * chain week, and a prime that switched it on for its sub's order wrote
 * the END CLIENT's approval by silence — the client signing a week on a
 * term it never agreed, at the sub's rate. Now the week is walked up to
 * the rung the client pays (`payerRung` in lib/chain-top), and the term
 * is that rung's order, and only where the client issued it. A lower
 * rung's setting may stand in for that rung's own acceptance one day; it
 * never stands in for the client's signature. Where two contracts above
 * the week cover the same days there is no single order to read, and
 * silence approves nothing.
 */
export const GET = reportingErrors('Nightly approval chase', async (request: NextRequest) => {
  if (!cronAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const now = new Date()

  // Only sheets a client has not signed. The employer's acceptance is
  // their own money leaving and nobody agreed it may leave unattended.
  const waiting = await prisma.timesheet.findMany({
    where: { status: 'SUBMITTED', clientApprovedAt: null },
    select: {
      id: true, submittedAt: true, totalHours: true, periodEnd: true,
      clientApprovedAt: true, anomalyScore: true, anomalyReason: true,
      person: { select: { name: true } },
      sellContract: {
        select: {
          id: true,
          personId: true,
          companyId: true,
          approverPersonId: true,
          clientCompanyId: true,
          endClientCompanyId: true,
          clientCompany: { select: { name: true } },
          endClientCompany: { select: { name: true } },
          endDate: true,
          requirement: { select: { hoursPerWeek: true } },
        },
      },
    },
    take: 2000,
  })

  // Every rung of every chain these people are on, so each week can be
  // walked up to the contract its client pays, and that contract's order
  // read for the client's term.
  const people = [...new Set(waiting.map((t) => t.sellContract.personId))]
  //
  // A rung with no start date is taken as open from the first day, so it
  // overlaps everything and can only make a chain read as ambiguous.
  const rungs = people.length === 0 ? [] : (await prisma.sellContract.findMany({
    where: { personId: { in: people } },
    select: {
      id: true, personId: true, companyId: true, clientCompanyId: true,
      startDate: true, endDate: true, billRate: true,
      workOrder: { select: { issuedById: true, autoApproveTimesheets: true, approvalWindowDays: true } },
    },
  })).map((r) => ({ ...r, startDate: r.startDate ?? new Date(0) }))
  const rungOf = new Map(rungs.map((r) => [r.id, r]))

  /** The rung the client pays for this week, and the client's own term on it — or no term. */
  const termOf = (t: (typeof waiting)[number]) => {
    const client = t.sellContract.endClientCompanyId ?? t.sellContract.clientCompanyId
    const filed = rungOf.get(t.sellContract.id)
    const top = filed ? payerRung(filed, rungs) : null
    const order = top && top.clientCompanyId === client && top.workOrder?.issuedById === client ? top.workOrder : null
    return { client, top, order }
  }
  const terms = new Map(waiting.map((t) => [t.id, termOf(t)]))

  const decisions = waiting.map((t) =>
    decide(
      {
        id: t.id,
        personName: t.person.name,
        // A sheet with no submitted date is one somebody imported. Treat
        // its own creation as the clock start rather than approving it
        // instantly on a null.
        submittedAt: t.submittedAt ?? now,
        totalHours: Number(t.totalHours),
        clientApprovedAt: t.clientApprovedAt,
        anomalyScore: t.anomalyScore,
        anomalyReason: t.anomalyReason,
        windowDays: terms.get(t.id)!.order?.approvalWindowDays ?? null,
        autoApproves: terms.get(t.id)!.order?.autoApproveTimesheets ?? false,
        clientName:
          t.sellContract.endClientCompany?.name ??
          t.sellContract.clientCompany.name,
        // A week that does not fit its contract — over the job's hours,
        // past the last day, or flagged when filed — waits for a person
        // however long the window, in the words the approve route uses.
        flag: weekFlag({
          hours: Number(t.totalHours),
          hoursPerWeek: t.sellContract.requirement?.hoursPerWeek ?? null,
          periodEnd: t.periodEnd,
          contractEnd: t.sellContract.endDate,
          anomalyScore: t.anomalyScore,
          anomalyReason: t.anomalyReason,
        }),
      },
      now
    )
  )

  // Silence never approves a timesheet (Sharath, Dec 17 2026). A week past
  // its window ages into an alert: the approver named on the contract, or
  // the client's placement desk where nobody is named, is chased, and the
  // supplier is told the week is waiting. Nothing is signed here.
  const chasing = decisions.filter((d) => d.verdict === 'CHASE')
  const notes: NotifyParams[] = []
  for (const d of chasing) {
    const sheet = waiting.find((t) => t.id === d.sheetId)!
    const { client: clientCompanyId, top } = terms.get(d.sheetId)!
    const week = sheet.periodEnd.toISOString().slice(0, 10)
    const approvers = sheet.sellContract.approverPersonId
      ? [sheet.sellContract.approverPersonId]
      : (await prisma.context.findMany({
          where: { companyId: clientCompanyId, revokedAt: null, role: { permissions: { hasSome: ['timesheets.approve'] } } },
          select: { personId: true },
          take: 3,
        })).map((x) => x.personId)
    for (const personId of approvers) {
      notes.push({
        personId,
        companyId: clientCompanyId,
        type: 'TIMESHEET',
        title: `Waiting ${d.waitedDays} days: ${sheet.person.name}'s week ending ${week}`,
        body: `${sheet.person.name}'s hours for the week ending ${week} are waiting for your approval. Nothing is approved until you approve it.`,
        entityId: d.sheetId,
      })
    }
    await prisma.automationLog.create({
      data: {
        companyId: top?.companyId ?? sheet.sellContract.companyId,
        action: 'TIMESHEET_APPROVAL_CHASED',
        summary: `${sheet.person.name}: week ending ${week} waiting ${d.waitedDays} days, approver chased`,
        reason: d.says,
        payload: { timesheetId: d.sheetId, waitedDays: d.waitedDays, chased: approvers },
        reversible: false,
      },
    }).catch(() => {})
  }
  if (notes.length > 0) notifyBulk(notes)

  for (const d of decisions.filter((x) => x.verdict === 'HELD')) {
    const sheet = waiting.find((t) => t.id === d.sheetId)!
    await prisma.automationLog.create({
      data: {
        companyId: terms.get(d.sheetId)!.top?.companyId ?? sheet.sellContract.companyId,
        action: 'TIMESHEET_HELD_FOR_PERSON',
        summary: `${sheet.person.name}: held for a person, not approved automatically`,
        reason: d.says,
        payload: { timesheetId: d.sheetId, waitedDays: d.waitedDays },
        reversible: false,
      },
    }).catch(() => {})
  }

  const summary = summarize(decisions)

  return NextResponse.json({
    data: {
      ...summary,
      defaultWindowDays: DEFAULT_WINDOW_DAYS,
      considered: decisions.length,
      // Named, so the overnight report is readable rather than a count.
      held: decisions.filter((d) => d.verdict === 'HELD').map((d) => d.says),
      says: summary.says,
    },
  })
})

