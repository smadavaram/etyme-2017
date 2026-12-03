import { NextRequest, NextResponse } from 'next/server'
import { notAtACompany } from '@/lib/bench-filter'
import { getCallerContext } from '@/lib/api-context'
import { staffOnly } from '@/lib/seat'
import { prisma } from '@/lib/db'
import { hasAnyPermission, hasPermission } from '@/lib/permissions'
import { billRateReach } from '@/lib/consultant-portfolio/margin-reach'
import { rateOnEndingSoon } from '@/lib/releasing-soon'
import { ENDING_SOON_READERS, notYoursToRead } from '@/lib/releasing-soon'
import { sellContractScope } from '@/lib/resolve-client-company'
import { accountFilterFor } from '@/lib/account-walls'
import { andAll } from '@/lib/walls'
import { internalStaffAt } from '@/app/api/bench/internal-staff'
import { notInternalStaff } from '@/lib/consultant-portfolio/internal-staff-row'

/**
 * GET /api/rolloff
 *
 * BUILD.md: window=30|60|90
 *
 * Returns sell contracts ending within the specified window,
 * sorted by urgency (soonest first).
 */
export async function GET(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  const notStaff = staffOnly(caller, 'The rolloff board')
  if (notStaff) return notStaff

  // Read by the desks that staff, run or pay the work, never by an
  // engineer who reads only his own (lib/releasing-soon, ENDING_SOON_READERS).
  if (!hasAnyPermission(caller.permissions, ENDING_SOON_READERS)) {
    return NextResponse.json(
      { error: { code: 'FORBIDDEN', message: notYoursToRead('Who is rolling off', caller.company?.name) } },
      { status: 403 }
    )
  }

  const url = request.nextUrl
  const window = parseInt(url.searchParams.get('window') ?? '30', 10)

  if (![30, 60, 90].includes(window)) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'window must be 30, 60, or 90', field: 'window' } },
      { status: 422 }
    )
  }

  // Scoped to the caller's side of the placement. A client sees people
  // rolling off their own sites; a vendor sees their own bench exposure.
  const scope = sellContractScope(caller)
  if (!scope) {
    return NextResponse.json(
      { error: { code: 'FORBIDDEN', message: notAtACompany('list of who is rolling off') } },
      { status: 403 }
    )
  }

  const now = new Date()
  const windowEnd = new Date(now.getTime() + window * 24 * 60 * 60 * 1000)

  // And, inside a firm that separates its accounts, to the accounts this
  // reader belongs to. Who is rolling off another client's account is that
  // client's business, not the whole firm's.
  const wall = await accountFilterFor(
    caller,
    caller.company?.kind === 'CLIENT' ? 'orgUnitId' : 'deliveryUnitId'
  )

  const where: any = {
    endDate: {
      gte: now,
      lte: windowEnd,
    },
    sellContract: andAll(scope, wall.where),
  }

  const rolloffs = await prisma.rolloffEvent.findMany({
    where,
    include: {
      sellContract: {
        include: {
          person: { select: { id: true, name: true } },
          company: { select: { id: true, name: true } },
          clientCompany: { select: { id: true, name: true } },
          endClientCompany: { select: { id: true, name: true } },
          workLocation: { select: { id: true, name: true, city: true, state: true, isRemote: true } },
          engagement: { select: { id: true, title: true } },
        },
      },
    },
    orderBy: { endDate: 'asc' },
  })

  // Also find sell contracts ending within the window that DON'T have rolloff events yet
  const contractWhere: any = {
    ...scope,
    endDate: {
      gte: now,
      lte: windowEnd,
    },
    state: { in: ['IN_PROGRESS', 'DRAFT', 'PENDING_VERIFICATION', 'VERIFIED'] },
    rolloff: null, // no rolloff event yet
  }

  const untracked = await prisma.sellContract.findMany({
    where: contractWhere,
    include: {
      person: { select: { id: true, name: true } },
      company: { select: { id: true, name: true } },
      clientCompany: { select: { id: true, name: true } },
      endClientCompany: { select: { id: true, name: true } },
      workLocation: { select: { id: true, name: true, city: true, state: true, isRemote: true } },
      engagement: { select: { id: true, title: true } },
    },
    orderBy: { endDate: 'asc' },
  })

  // The firm's own internal staff never roll off onto its bench (D-004):
  // whoever internalStaffAt names here is left off both lists.
  const companyId = caller.company?.id ?? null
  const internal = companyId
    ? await internalStaffAt(companyId, [...new Set([...rolloffs.map((r) => r.sellContract.person.id), ...untracked.map((c) => c.person.id)])], now)
    : new Set<string>()
  const trackedShown = notInternalStaff(rolloffs, (r) => r.sellContract.person.id, internal)
  const untrackedShown = notInternalStaff(untracked, (c) => c.person.id, internal)

  // The rate on a card is the price on the line: the client reads what it
  // pays, a supplier's price desk reads what it charges, and any other seat
  // reads none (`rateOnEndingSoon`). It was printed for every seat that
  // could open the page.
  // A seat the Owner gave margin for one team or its own work reads the
  // price on those lines only (2026-11-08).
  const lines = hasPermission(caller.permissions, 'margin.read') ? await billRateReach(caller) : null
  const rate = (c: { id: string; billRate: number; companyId: string; clientCompanyId: string }) =>
    rateOnEndingSoon(
      { companyId: caller.company?.id ?? null, permissions: caller.permissions, lines },
      c
    )

  return NextResponse.json({
    data: {
      window,
      tracked: trackedShown.map((r) => ({
        id: r.id,
        sellContractId: r.sellContractId,
        endDate: r.endDate.toISOString(),
        daysLeft: Math.ceil((r.endDate.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)),
        person: r.sellContract.person,
        clientCompany: r.sellContract.clientCompany,
        endClientCompany: r.sellContract.endClientCompany,
        workLocation: r.sellContract.workLocation,
        engagement: r.sellContract.engagement,
        supplier: r.sellContract.company,
        billRate: rate(r.sellContract),
        checklist: r.checklist,
        claimedById: r.claimedById,
        outcome: r.outcome,
        notified: r.notified,
      })),
      untracked: untrackedShown.map((c) => ({
        sellContractId: c.id,
        endDate: c.endDate!.toISOString(),
        daysLeft: Math.ceil((c.endDate!.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)),
        person: c.person,
        clientCompany: c.clientCompany,
        endClientCompany: c.endClientCompany,
        workLocation: c.workLocation,
        engagement: c.engagement,
        supplier: c.company,
        billRate: rate(c),
      })),
      summary: {
        total: trackedShown.length + untrackedShown.length,
        tracked: trackedShown.length,
        untracked: untrackedShown.length,
        claimed: trackedShown.filter((r) => r.claimedById).length,
        resolved: trackedShown.filter((r) => r.outcome).length,
      },
    },
  })
}
