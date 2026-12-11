import { pluginOn } from '@/lib/plugins'
import { internalStaffAt } from '../internal-staff'
import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { isConsultantSeat } from '@/lib/seat'
import { ratePeriods } from '@/lib/contract-rate'
import { priceSheets, type SheetToPrice } from '@/lib/money/placement-earned'
import { placementBooks } from '@/lib/money/margin'
import { burdenRate } from '@/lib/order-postings'
import { placementPayTermsMany, placementMoneySheets, payTermsKey } from '@/lib/money/placement-pay-terms'
import { payTrail } from '@/lib/money/pay-visibility'
import { writePayTrail } from '@/lib/money/pay-trail'
import { standingOf, type RosterLine } from '@/lib/consultant-portfolio'
import type { Policy } from '@/lib/bench-policy'
import {
  mayReadBenchProfit, benchSpell, benchToBill, courseGroup, utilization, moveSaving, policySays, isMove,
  benchReachSays, FIRM_WIDE_ONLY_SAYS, commissionOver, withCommission,
  type Earned, type CommissionMonth, type LineSpan, type Placed, type Standing,
} from '@/lib/bench-profit'
import { marginReachFor, teamsSay } from '@/lib/money/margin-reach'
import { benchPeopleInReach } from '@/lib/consultant-portfolio/margin-reach'
import { benchHolidays } from '../holiday-pay'
import { commissionAccrualsOver, commissionByPlacement, monthPeriod } from '@/lib/money/commission-accrual'
import { logBulkAccess } from '@/lib/access-log'

/**
 * GET /api/bench/profit
 *
 * Bench profit, on Our bench (CLAUDE.md, decided 2026-09-30): per person,
 * what their days on the bench cost and when the margin paid it back; per
 * course, what it cost and what it placed; for an integrator, utilization
 * and what its internal moves cost on the bench.
 *
 * Read by the owner, the admin and the finance desk, and by anybody the
 * Owner gives the right to read what placements make, at the reach the
 * grant gives (`mayReadBenchProfit`, 2026-11-08): a team grant reads the
 * team's people, an own-work grant the reader's own people, narrowed here
 * at the query and never only on the screen. A narrowed reader is shown no
 * course and no utilization, which are figures about the whole firm. Never
 * a client: a supplier's margin is the one
 * thing it keeps from its client. Every figure is the firm's own — its
 * own lines, its own pay, its own courses — and every person whose pay a
 * figure was worked from is on the access trail before the answer leaves.
 *
 * Nothing here decides money. The bench cost is `benchCost` under the
 * firm's policy, the day rate is `burnOf`'s, and the margin is money's
 * `placementBooks` — the figure the placement page and Profitability
 * print, employer burden taken off where the firm employs the person —
 * read week by week so the week it caught up can be named. The weeks are
 * priced the books' way and must add up to the books' figure to the cent;
 * where they do not, the day it paid back is left unnamed
 * (`benchToBill`).
 */

const LIVE_OR_PAPERED = ['PENDING_VERIFICATION', 'VERIFIED', 'IN_PROGRESS', 'PAUSED', 'ENDED'] as const

export async function GET(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  const role = caller.context.roleId
    ? await prisma.role.findUnique({ where: { id: caller.context.roleId }, select: { name: true } })
    : null
  // Over what this seat reads what placements make: the reach
  // Profitability reads by, the wider of margin.read and pnl.read.
  const reach = caller.company ? await marginReachFor(caller) : null
  const verdict = mayReadBenchProfit({
    companyName: caller.company?.name ?? 'your firm',
    companyKind: caller.company?.kind ?? null,
    roleName: role?.name ?? null,
    consultantSeat: isConsultantSeat(caller),
    marginScope: reach?.scope ?? 'NONE',
  })
  if (!verdict.ok) {
    return NextResponse.json({ error: { code: verdict.code, message: verdict.message } }, { status: 403 })
  }

  const companyId = caller.company!.id
  const now = new Date()
  // Null for the firm's whole bench; otherwise the people this reader's
  // grant reaches, and nobody else is read below.
  const firmWide = verdict.scope === 'COMPANY'
  const inReach = firmWide
    ? null
    : await benchPeopleInReach(companyId, { scope: verdict.scope, unitIds: reach?.unitIds ?? [] }, caller.person.id)
  const reaches = (personId: string) => inReach == null || inReach.has(personId)

  const firm = await prisma.company.findUniqueOrThrow({
    where: { id: companyId },
    select: { name: true, kind: true, country: true, homeCurrency: true, benchPolicy: true, benchRateBps: true, benchCarryDays: true, reserveBps: true, reserveOnExit: true },
  })
  const policy: Policy = {
    policy: firm.benchPolicy,
    benchRateBps: firm.benchRateBps,
    carryDays: firm.benchCarryDays,
    reserveBps: firm.reserveBps,
    reserveOnExit: firm.reserveOnExit,
  }

  // ── Who is on this firm's bench, by either consent ──────────────────
  //
  // A listing the person granted, or employment here. Staff with no line
  // and no listing never have a spell and drop out below.
  const [listings, employees] = await Promise.all([
    prisma.benchListing.findMany({
      where: { companyId, revokedAt: null, state: 'GRANTED' },
      select: { grantedAt: true, consultant: { select: { personId: true, person: { select: { name: true } } } } },
    }),
    prisma.context.findMany({
      where: {
        companyId, type: 'EMPLOYEE', revokedAt: null, suspendedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      select: { personId: true, person: { select: { name: true } } },
    }),
  ])
  const names = new Map<string, string>()
  const joined = new Map<string, Date>()
  for (const l of listings) {
    names.set(l.consultant.personId, l.consultant.person.name)
    const had = joined.get(l.consultant.personId)
    if (!had || l.grantedAt < had) joined.set(l.consultant.personId, l.grantedAt)
  }
  for (const e of employees) names.set(e.personId, e.person.name)
  // The firm's own internal staff never carry a bench cost or profit (D-004).
  const internal = await internalStaffAt(companyId, [...names.keys()], now)
  const ids = [...names.keys()].filter(reaches).filter((id) => !internal.has(id))

  const [sells, benchPay] = await Promise.all([
    prisma.sellContract.findMany({
      where: { companyId, personId: { in: ids }, state: { in: [...LIVE_OR_PAPERED] } },
      select: {
        id: true, personId: true, state: true, startDate: true, endDate: true, billRate: true, billCurrency: true,
        clientCompany: { select: { name: true } },
        endClientCompany: { select: { name: true } },
        buyLinks: {
          select: {
            effectiveFrom: true, effectiveTo: true,
            buyContract: {
              select: {
                id: true, contractType: true, payCurrency: true,
                candidates: { select: { personId: true, payRate: true, payCurrency: true } },
              },
            },
          },
          orderBy: { effectiveFrom: 'desc' },
        },
      },
    }),
    // A pay line for somebody between placements, where the firm keeps one.
    prisma.buyContractCandidate.findMany({
      where: { personId: { in: ids }, buyContract: { companyId, state: 'BENCH_PAID' } },
      select: { personId: true, payRate: true, payCurrency: true, buyContract: { select: { contractType: true, payCurrency: true } } },
    }),
  ])

  // Whether each person is paid for a public holiday on the bench, and the
  // firm's calendar back to the earliest day any spell here can start.
  const earliest = [...joined.values(), ...sells.map((s) => s.startDate)].reduce((a, d) => (d < a ? d : a), now)
  const holidays = await benchHolidays({
    companyId, companyKind: firm.kind, country: firm.country ?? null, from: earliest, to: now,
  })

  type Sell = (typeof sells)[number]
  const sellsOf = (pid: string) => sells.filter((s) => s.personId === pid)
  const span = (s: Sell): LineSpan => ({ id: s.id, startsOn: s.startDate, endsOn: s.endDate })

  /** The buy line that funds a sell line, and this person's pay on it. */
  const payOn = (s: Sell) => {
    const link =
      s.buyLinks.find((l) => l.effectiveFrom <= now && (l.effectiveTo == null || l.effectiveTo >= now)) ?? s.buyLinks[0]
    const b = link?.buyContract
    const cand = b?.candidates.find((c) => c.personId === s.personId)
    if (!b || !cand) return null
    return { buyContractId: b.id, payRateCents: cand.payRate, contractType: b.contractType as string, currency: cand.payCurrency ?? b.payCurrency ?? 'USD' }
  }

  // ── The margin on a line, the placement page's way ──────────────────
  //
  // One read of the books for every line here, from money's one door, so
  // bench profit, the placement page and Profitability print one figure.
  const books = new Map(
    (sells.length ? await placementBooks(companyId, { sellContractIds: sells.map((s) => s.id) }) : []).map((b) => [b.sellContractId, b])
  )
  const earnedCache = new Map<string, Earned>()
  const rateRows = sells.length
    ? await prisma.rateHistory.findMany({
        where: {
          OR: [
            { contractType: 'SELL', contractId: { in: sells.map((s) => s.id) } },
            { contractType: 'BUY', contractId: { in: sells.flatMap((s) => s.buyLinks.map((l) => l.buyContract.id)) } },
          ],
        },
        select: { id: true, contractType: true, contractId: true, rate: true, fromDate: true, toDate: true, approvalState: true },
      })
    : []
  const periodsOf = (side: 'SELL' | 'BUY', id: string) =>
    ratePeriods(rateRows.filter((r) => r.contractType === side && r.contractId === id))
  const terms = await placementPayTermsMany(
    sells.flatMap((s) => {
      const p = payOn(s)
      return p ? [{ buyContractId: p.buyContractId, sellContractId: s.id, personId: s.personId }] : []
    })
  )

  async function earnedOn(s: Sell): Promise<Earned> {
    const had = earnedCache.get(s.id)
    if (had) return had
    const sheets: SheetToPrice[] = await placementMoneySheets(s.id)
    const p = payOn(s)
    const bill = { openingRateCents: s.billRate, periods: periodsOf('SELL', s.id), currency: s.billCurrency }
    const pay = p
      ? {
          openingRateCents: p.payRateCents,
          periods: periodsOf('BUY', p.buyContractId),
          currency: p.currency,
          overtime: terms.get(payTermsKey({ buyContractId: p.buyContractId, sellContractId: s.id, personId: s.personId })) ?? null,
        }
      : null
    const book = books.get(s.id) ?? null
    if (!book) {
      const out: Earned = {
        marginCents: null,
        refusedBecause: 'This placement is not on your books, so its margin is not read here.',
        currency: s.billCurrency,
        weeks: [],
      }
      earnedCache.set(s.id, out)
      return out
    }
    const e = book.earned
    // Burden comes off each week as the books post it: the employer's
    // rate, for the year the work began, on that week's pay, rounded on
    // its own. The books took it off only where this firm employs the
    // person at hop 0, which is exactly where their burden is above nought.
    const burdenOn =
      e.marginCents != null && (e.burdenCents ?? 0) > 0 && p
        ? (await burdenRate(companyId, p.contractType, sheets[0]?.periodStart ?? new Date())).rate
        : 0
    // The same weeks the books took their margin over, priced the same
    // way, so the running total ends on their figure exactly.
    const weekly =
      e.marginCents == null
        ? []
        : priceSheets({ sheets, bill, pay: pay && pay.openingRateCents > 0 ? pay : null }).sheets
            .map((w, i) => ({ w, endsOn: sheets[i].periodEnd }))
            .filter(({ w }) => w.bothSigned)
            .map(({ w, endsOn }) => ({
              endsOn,
              marginCents: w.billedCents - (w.paidCents ?? 0) - (w.paidCents == null ? 0 : Math.round(w.paidCents * burdenOn)),
            }))
    const out: Earned = {
      marginCents: e.marginCents,
      refusedBecause: e.marginRefusedBecause,
      currency: s.billCurrency,
      weeks: weekly,
    }
    earnedCache.set(s.id, out)
    return out
  }

  const siteOf = (s: Sell) => {
    const end = s.endClientCompany?.name ?? null
    const via = s.clientCompany?.name ?? null
    return end && via && end !== via ? `${end}, through ${via}` : end ?? via
  }

  // ── Per person ──────────────────────────────────────────────────────
  const listed = new Set(joined.keys())
  // Courses are a plugin (record 120): while Train to bench is off for this
  // firm, no enrollment is read and no course group is drawn. Hidden, never deleted.
  const trainingOn = await pluginOn(companyId, 'TRAIN_TO_BENCH')
  const enrollments = await prisma.enrollment.findMany({
    where: trainingOn ? { course: { companyId } } : { id: { in: [] } },
    select: {
      personId: true, status: true, enrolledAt: true, completedAt: true,
      course: { select: { id: true, title: true, price: true, currency: true } },
    },
    orderBy: { enrolledAt: 'asc' },
  })
  const courseOf = new Map<string, string>()
  for (const e of enrollments) if (!courseOf.has(e.personId)) courseOf.set(e.personId, e.course.title)

  const rows: Array<{ person: { personId: string; name: string; listed: boolean; course: string | null; placedAt: string | null; currency: string; holiday: ReturnType<typeof holidays.answerOf> }; row: ReturnType<typeof benchToBill>; placed: Sell | null; marginCurrency: string | null; benchCurrency: string }> = []
  // Whose pay each figure was worked from, for the trail.
  const trail: { personId: string; payRate: number }[] = []
  for (const pid of ids) {
    const mine = sellsOf(pid)
    const spell = benchSpell({ joinedBench: joined.get(pid) ?? null, lines: mine.map(span), now })
    if (spell.kind === 'UNKNOWN') continue
    // An employee who went straight onto a project and has not left it
    // has no bench story to tell; a listed person always does.
    if (!listed.has(pid) && spell.kind === 'STRAIGHT_ON') continue

    const placedLine = spell.kind === 'BEFORE' || spell.kind === 'STRAIGHT_ON' ? mine.find((s) => s.id === spell.placement.id)! : null
    const lastEnded = mine
      .filter((s) => s.endDate != null && s.endDate < now)
      .sort((a, b) => b.endDate!.getTime() - a.endDate!.getTime())[0]
    const bench = benchPay.find((b) => b.personId === pid)
    const pay = placedLine
      ? payOn(placedLine)
      : bench
        ? { payRateCents: bench.payRate, contractType: bench.buyContract.contractType as string, currency: bench.payCurrency ?? bench.buyContract.payCurrency ?? 'USD' }
        : lastEnded
          ? payOn(lastEnded)
          : null

    const earned = placedLine ? await earnedOn(placedLine) : null
    const row = benchToBill({
      spell,
      policy,
      payRateCents: pay?.payRateCents ?? null,
      contractType: pay?.contractType ?? null,
      currency: pay?.currency ?? firm.homeCurrency,
      earned,
      holidayPay: holidays.payOf(pid),
      // Said wherever the rate is not a line paying them on those days, so
      // the figure reads as what the policy says, never as money paid out.
      rateFrom: placedLine
        ? 'Priced at what they are paid on the placement that followed, as your policy reads it.'
        : !bench && lastEnded
          ? 'Nothing on the record pays them today; priced at the pay of their last placement, as your policy reads it.'
          : null,
    })
    trail.push({ personId: pid, payRate: pay?.payRateCents ?? 0 })
    rows.push({
      person: {
        personId: pid,
        name: names.get(pid)!,
        listed: listed.has(pid),
        course: courseOf.get(pid) ?? null,
        placedAt: placedLine ? siteOf(placedLine) : null,
        currency: pay?.currency ?? firm.homeCurrency,
        holiday: holidays.answerOf(pid),
      },
      row,
      placed: placedLine,
      marginCurrency: earned?.currency ?? null,
      benchCurrency: pay?.currency ?? firm.homeCurrency,
    })
  }

  // ── Less the commission on each placement ──────────────────────────
  //
  // Money's own reader (`commissionAccrualsOver`, `commissionByPlacement`),
  // read once over every pay period — money's month (`monthPeriod`) — from
  // the month the earliest placement here started to this one, the way
  // Ask Etyme adds a person's commissions up. Nothing is worked out here.
  // Where the firm has no commission row on any line, nothing is read and
  // every placed person's line says the figure is before commission.
  const placedLines = rows.flatMap((r) => (r.placed ? [r.placed] : []))
  const placedIds = [...new Set(placedLines.map((l) => l.id))]
  const firmHasRows = placedIds.length > 0 && (await prisma.contractCommission.count({ where: { companyId } })) > 0
  const monthsOf = new Map<string, Map<string, CommissionMonth>[]>()
  const older = new Set<string>()
  if (firmHasRows) {
    const first = placedLines.reduce((a, l) => (l.startDate < a ? l.startDate : a), now)
    const periods = []
    for (let y = first.getUTCFullYear(), m = first.getUTCMonth(); y < now.getUTCFullYear() || (y === now.getUTCFullYear() && m <= now.getUTCMonth()); m === 11 ? (y++, m = 0) : m++) {
      periods.push(monthPeriod(new Date(Date.UTC(y, m, 15))))
    }
    const earners = new Set<string>()
    const perMonth: Map<string, CommissionMonth>[] = (await commissionAccrualsOver(companyId, periods, { sellContractIds: placedIds })).map((accruals) => {
      for (const a of accruals) earners.add(a.earnedBy.id)
      return commissionByPlacement(accruals)
    })
    for (const id of placedIds) monthsOf.set(id, perMonth)
    for (const l of await prisma.contractLink.findMany({
      where: { sellContractId: { in: placedIds }, buyContract: { commissionType: { not: null } } },
      select: { sellContractId: true },
    })) older.add(l.sellContractId)
    // A commission is somebody's pay: whose rows these totals were read
    // from goes on the record, the reader's own excepted.
    const others = [...earners].filter((id) => id !== caller.person.id)
    if (others.length) {
      logBulkAccess(others, {
        actorPersonId: caller.person.id,
        actorCompanyId: companyId,
        action: 'PAYROLL_VIEW',
        reason: 'Read on Bench performance: commission taken off each placement’s margin',
      })
    }
  }

  const people = rows.map((r) => ({
    ...r.person,
    // The margin's own currency (the bill's), which may differ from the pay's.
    marginCurrency: r.marginCurrency,
    ...withCommission(
      r.row,
      r.placed
        ? commissionOver({
            firmHasRows,
            older: older.has(r.placed.id),
            months: (monthsOf.get(r.placed.id) ?? []).map((m) => m.get(r.placed!.id)),
          })
        : null,
      r.marginCurrency,
      r.benchCurrency,
    ),
  }))
  people.sort((a, b) => (b.days ?? -1) - (a.days ?? -1) || a.name.localeCompare(b.name))

  // ── Per course ──────────────────────────────────────────────────────
  const byCourse = new Map<string, typeof enrollments>()
  for (const e of enrollments) byCourse.set(e.course.id, [...(byCourse.get(e.course.id) ?? []), e])
  const courses = []
  for (const [, seats] of firmWide ? byCourse : new Map<string, typeof enrollments>()) {
    const c = seats[0].course
    const placed = new Map<string, Placed>()
    for (const s of seats) {
      const first = sellsOf(s.personId)
        .filter((l) => l.startDate >= s.enrolledAt && l.startDate <= now)
        .sort((a, b) => a.startDate.getTime() - b.startDate.getTime())[0]
      if (!first) continue
      const e = await earnedOn(first)
      placed.set(s.personId, { startsOn: first.startDate, marginCents: e.marginCents, refusedBecause: e.refusedBecause, currency: e.currency })
    }
    courses.push(
      courseGroup({
        course: { id: c.id, title: c.title, priceCents: c.price, currency: c.currency },
        seats: seats.map((s) => ({ personId: s.personId, status: s.status, enrolledAt: s.enrolledAt, completedAt: s.completedAt })),
        placed,
      })
    )
  }

  // ── For an integrator: utilization, and what its moves cost ─────────
  let util = null
  let moves: unknown[] = []
  if (firm.kind === 'GSI') {
    const employed = [...new Set(employees.map((e) => e.personId))]
    const buys = await prisma.buyContractCandidate.findMany({
      where: {
        personId: { in: employed }, state: { in: ['ACTIVE', 'ENDED'] },
        buyContract: { companyId, state: { in: ['PENDING_VERIFICATION', 'VERIFIED', 'IN_PROGRESS', 'PAUSED', 'ENDED'] } },
      },
      select: { personId: true, startDate: true, endDate: true, state: true, buyContract: { select: { state: true } } },
    })
    const roster = employed.map((pid) => {
      const lines: RosterLine[] = [
        ...sellsOf(pid).map((s) => ({
          live: s.state === 'IN_PROGRESS' || s.state === 'PAUSED',
          paused: s.state === 'PAUSED',
          startsOn: s.startDate, endsOn: s.endDate ?? null,
          clientName: s.endClientCompany?.name ?? s.clientCompany?.name ?? null,
        })),
        ...buys.filter((b) => b.personId === pid).map((b) => ({
          live: b.state === 'ACTIVE' && (b.buyContract.state === 'IN_PROGRESS' || b.buyContract.state === 'PAUSED'),
          paused: b.buyContract.state === 'PAUSED',
          startsOn: b.startDate ?? null, endsOn: b.endDate ?? null, clientName: null,
        })),
      ]
      const v = standingOf({ personId: pid, name: names.get(pid)!, seat: null, practice: null, skills: [], listed: listed.has(pid), lines }, now)
      return { standing: v.standing as Standing, project: v.on }
    })
    // Utilization is the firm's whole roster, so a narrowed reader is not shown it.
    util = firmWide ? utilization(roster) : null

    const endedPlaced = await prisma.projectHold.findMany({
      where: { companyId, endedHow: 'PLACED' },
      select: {
        personId: true, forTitle: true, placedStartsOn: true, placedSellContractId: true, placedSubmissionId: true,
        person: { select: { name: true } },
        release: { select: { sellContractId: true } },
      },
      orderBy: { placedStartsOn: 'desc' },
    })
    // Only a placement is a move. Somebody put forward to a client's job
    // request moves once the client places them (`isMove`).
    const subIds = endedPlaced.map((h) => h.placedSubmissionId).filter((x): x is string => !!x)
    const subStatus = new Map(
      (subIds.length
        ? await prisma.submission.findMany({ where: { id: { in: subIds } }, select: { id: true, status: true } })
        : []
      ).map((x) => [x.id, x.status])
    )
    const placedHolds = endedPlaced.filter((h) => reaches(h.personId) &&
      isMove({
        placedSellContractId: h.placedSellContractId,
        placedSubmissionId: h.placedSubmissionId,
        submissionStatus: h.placedSubmissionId ? subStatus.get(h.placedSubmissionId) ?? null : null,
      })
    )
    const oldIds = placedHolds.map((h) => h.release?.sellContractId).filter((x): x is string => !!x)
    const oldLines = oldIds.length ? sells.filter((s) => oldIds.includes(s.id)) : []
    moves = placedHolds.map((h) => {
      const old = oldLines.find((s) => s.id === h.release?.sellContractId) ?? null
      const pay = old ? payOn(old) : null
      trail.push({ personId: h.personId, payRate: pay?.payRateCents ?? 0 })
      return {
        personId: h.personId,
        name: h.person.name,
        to: h.forTitle,
        from: old ? siteOf(old) : null,
        oldEndsOn: old?.endDate?.toISOString().slice(0, 10) ?? null,
        newStartsOn: h.placedStartsOn?.toISOString().slice(0, 10) ?? null,
        currency: pay?.currency ?? firm.homeCurrency,
        ...moveSaving({
          oldEndsOn: old?.endDate ?? null,
          newStartsOn: h.placedStartsOn ?? null,
          policy,
          payRateCents: pay?.payRateCents ?? null,
          contractType: pay?.contractType ?? null,
          currency: pay?.currency ?? firm.homeCurrency,
          holidayPay: holidays.payOf(h.personId),
        }),
      }
    })
  }

  // Everybody whose pay a figure here was worked from, on the trail once.
  await writePayTrail(
    caller,
    payTrail({ permissions: caller.permissions, personId: caller.person.id }, trail),
    'bench performance'
  )

  return NextResponse.json({
    data: {
      firm: firm.name,
      kind: firm.kind,
      policy: firm.benchPolicy,
      policySays: policySays(policy),
      people,
      courses,
      utilization: util,
      moves,
      // Whose figures these are, said beside every narrowed answer so a
      // narrowed bench never reads as the firm's. Null for the firm's.
      reach: {
        scope: verdict.scope,
        says: benchReachSays(verdict.scope, teamsSay(reach?.unitNames ?? []), firm.name),
        firmWideOnly: firmWide ? null : FIRM_WIDE_ONLY_SAYS,
      },
      basis: [
        'Days on the bench run from the day somebody joined your bench, or the day their last placement here ended, to the day their next one started or today.',
        'What those days cost is your bench pay policy applied to what they are paid on the line that pays them when they bill, for an eight-hour day. Housing and other costs carried for them are not on record, so they are not counted.',
        (firm.kind === 'GSI'
          ? 'Public holidays on the bench are paid for your own people by default, unless your firm turned holiday pay off or switched a person off.'
          : 'Public holidays on the bench are not paid unless your firm turned holiday pay on and switched that person on.') +
          ' A holiday not paid is taken out of their cost. The holidays are the ones on your company calendar' +
          (firm.country ? ` for ${firm.country}.` : '.'),
        'The margin is what the client’s approved hours billed, less what you paid for the hours you accepted, on the weeks both sides signed, less employer burden where you employ the person — the same figure as the placement page and Profitability, to the cent.',
        firmHasRows
          ? 'After commission is the margin less the commissions earned on the placement in every month since it started, read from the commission rows on its lines. It is still before admin cost.'
          : 'No commission is set on any of your lines, so the margin is before commission.',
        'A figure the record cannot support is left blank, with the reason beside it.',
      ],
    },
  })
}
