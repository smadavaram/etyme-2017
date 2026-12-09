/**
 * The dry run of the Dec 27 pay period on a Tapin-shaped world (WBS T4).
 *
 * `buildTapinShapedWorld` writes a firm shaped like Tapin (W2 people, paid
 * every other week from Sunday Dec 27, 2026, through an outside payroll
 * provider) on reserved addresses only, and the four weeks the first period
 * meets. `dryRunDec27` works that period out with the payroll run's own
 * `calculate` in its mode that writes nothing, counts the rows the run could
 * have written before and after, and returns the report.
 *
 * The world is invented and labeled as the dry run's own. It is never Tapin's
 * record and never a real firm's. Run from
 * `scripts/simulate/stages/money/dec27-dry-run.ts`, local database only.
 */

import { prisma } from '@/lib/db'
import { termsFor } from '@/lib/money/order-terms'
import { runPayroll } from '@/lib/money/payroll-run'
import { companyPayPeriods } from '@/lib/money/company-pay-periods'
import { periodHolding } from '@/lib/money/pay-periods'
import type { PayPeriod } from '@/lib/pay-dates'
import type { RunDetail } from '@/lib/money/payroll-draft'
import { DEC27_PERIOD, dryRunReport, refuseUnlessLocal, writesDuring, type DryRunReport, type DryRunTally } from '@/lib/money/dec27-dry-run'

export const DRY_RUN_SLUG = 'tapin-shaped-dry-run'
const MAIL = 'dry-run.etyme.invalid'
const DAY = 86_400_000
const d = (s: string) => new Date(`${s}T00:00:00Z`)
const plus = (k: string, n: number) => new Date(+d(k) + n * DAY).toISOString().slice(0, 10)

/** The four people, each meeting one rule of the first period. Rates in cents an hour. */
export const DRY_RUN_PEOPLE = Object.freeze([
  // Two full weeks, both accepted.
  { key: 'asha', name: 'Asha Menon', payRate: 4_500, weeks: [{ hours: [8, 8, 8, 8, 8], accepted: true }, { hours: [8, 8, 8, 8, 8], accepted: true }] },
  // New Year's Day off in the first week.
  { key: 'ben', name: 'Ben Carver', payRate: 5_000, weeks: [{ hours: [8, 8, 8, 8, 0], accepted: true }, { hours: [8, 8, 8, 8, 8], accepted: true }] },
  // A 46-hour second week, and nobody has said whether he is exempt: held.
  { key: 'chen', name: 'Chen Li', payRate: 4_000, weeks: [{ hours: [8, 8, 8, 8, 8], accepted: true }, { hours: [9.2, 9.2, 9.2, 9.2, 9.2], accepted: true }] },
  // The second week filed and not yet accepted: not paid in this period.
  { key: 'dana', name: 'Dana Ortiz', payRate: 4_200, weeks: [{ hours: [8, 8, 8, 8, 8], accepted: true }, { hours: [8, 8, 8, 8, 8], accepted: false }] },
])

/**
 * The firm's pay schedule (docs/decisions/191: all four are the company's
 * choice). Every other week from Sunday Dec 27 unless said; the other
 * three are written with the company's own days.
 */
export interface DryRunSchedule {
  payPeriod: PayPeriod
  /** Twice a month: two days; once a month: one. 28 means month end. */
  payDaysOfMonth?: number[]
  payCalcDaysBefore?: number
}

export interface DryRunWorld {
  firmId: string
  ownerId: string
  ownerName: string
  buyContractIds: string[]
}

async function personFor(name: string, local: string) {
  const primaryEmail = `${local}@${MAIL}`
  return (await prisma.person.findUnique({ where: { primaryEmail } })) ?? prisma.person.create({ data: { name, primaryEmail } })
}

/** The dry-run firm's W2 pay rhythm, written on each buy line. */
const W2_LINE_TERMS = { payFrequency: 'MONTHLY', payAnchor: 'CALENDAR', payStraddle: 'SPLIT' } as const

/** The slug of the dry-run firm on a schedule: the two-week firm keeps the original. */
export function dryRunSlug(payPeriod: PayPeriod = 'BIWEEKLY'): string {
  return payPeriod === 'BIWEEKLY' ? DRY_RUN_SLUG : `${DRY_RUN_SLUG}-${payPeriod.toLowerCase()}`
}

/** Writes the world afresh: an earlier dry-run firm by the same slug is removed first. */
export async function buildTapinShapedWorld(schedule: DryRunSchedule = { payPeriod: 'BIWEEKLY' }): Promise<DryRunWorld> {
  const slug = dryRunSlug(schedule.payPeriod)
  // It deletes and writes companies, so it refuses any database but a local one, whoever calls it.
  const refused = refuseUnlessLocal(process.env.DATABASE_URL)
  if (refused) throw new Error(refused)
  const earlier = await prisma.company.findMany({ where: { slug: { in: [slug, `${slug}-client`] } }, select: { id: true } })
  const ids = earlier.map((c) => c.id)
  if (ids.length > 0) {
    // Removed by the dry-run firm's own company id, every line of its own, hidden or not.
    const own = { sellContract: { companyId: { in: ids } } }
    await prisma.workAssertion.deleteMany({ where: { timesheet: own } })
    await prisma.timesheet.deleteMany({ where: own })
    await prisma.contractLink.deleteMany({ where: own })
    // The periods a release wrote, before the lines their stubs name. A
    // stub is never deleted by name anywhere in the app; these go with
    // their period, by the schema's own cascade.
    await prisma.payPeriod.deleteMany({ where: { companyId: { in: ids } } })
    await prisma.sellContract.deleteMany({ where: { companyId: { in: ids } } })
    await prisma.buyContract.deleteMany({ where: { companyId: { in: ids } } })
    // Accepted weeks are booked to each firm's journal (record 196); the
    // entries go before the chart their lines name.
    await prisma.journalLine.deleteMany({ where: { OR: [{ entry: { companyId: { in: ids } } }, { account: { companyId: { in: ids } } }] } })
    await prisma.journalEntry.deleteMany({ where: { companyId: { in: ids } } })
    await prisma.company.deleteMany({ where: { id: { in: ids } } })
  }
  const firm = await prisma.company.create({
    data: {
      name: 'Tapin-shaped firm (dry run)', slug, kind: 'VENDOR',
      // The first Sunday stays set on every schedule, as Tapin's does (record 95).
      payPeriod: schedule.payPeriod, payFirstPeriodStart: d(DEC27_PERIOD.start), paySettingsSetAt: new Date(),
      ...(schedule.payDaysOfMonth ? { payDaysOfMonth: schedule.payDaysOfMonth } : {}),
      ...(schedule.payCalcDaysBefore != null ? { payCalcDaysBefore: schedule.payCalcDaysBefore } : {}),
    } as any,
  })
  const client = await prisma.company.create({ data: { name: 'Client (dry run)', slug: `${slug}-client`, kind: 'CLIENT' } as any })
  await prisma.holiday.createMany({ data: [
    { companyId: firm.id, date: d('2026-12-25'), name: 'Christmas Day' },
    { companyId: firm.id, date: d('2027-01-01'), name: 'New Year’s Day' },
  ] })
  const owner = await personFor('Owner (dry run)', 'owner')
  const ownerRole = await prisma.role.create({ data: { companyId: firm.id, name: 'Owner', permissions: ['*'] } })
  await prisma.context.create({ data: { personId: owner.id, companyId: firm.id, type: 'EMPLOYEE', roleId: ownerRole.id } as any })

  const start = d('2026-12-01')
  // A W2 line has no order, so the line's own rhythm is the one the door reads.
  // Read it back through termsFor before writing, so the world is the one meant.
  const read = termsFor('BUY', W2_LINE_TERMS)
  if (read.frequency !== 'MONTHLY' || read.anchor !== 'CALENDAR' || read.straddle !== 'SPLIT') {
    throw new Error('The dry-run world would be read on a different pay rhythm than the one it means to write.')
  }
  const buyContractIds: string[] = []
  for (const p of DRY_RUN_PEOPLE) {
    const person = await personFor(p.name, p.key)
    await prisma.context.create({ data: { personId: person.id, companyId: firm.id, type: 'CONSULTANT', side: 'SELL', grantReason: 'On the payroll — W2' } as any })
    const sell = await prisma.sellContract.create({
      data: { companyId: firm.id, clientCompanyId: client.id, personId: person.id, billRate: 9_000, startDate: start, state: 'IN_PROGRESS' } as any,
    })
    const buy = await prisma.buyContract.create({
      data: {
        companyId: firm.id, contractType: 'W2', state: 'IN_PROGRESS', startDate: start, payCurrency: 'USD',
        ...W2_LINE_TERMS,
        candidates: { create: { personId: person.id, payRate: p.payRate, startDate: start } },
      } as any,
    })
    await prisma.contractLink.create({ data: { sellContractId: sell.id, buyContractId: buy.id, effectiveFrom: start } })
    buyContractIds.push(buy.id)
    for (const [i, w] of p.weeks.entries()) {
      const sunday = plus(DEC27_PERIOD.start, i * 7)
      const days: Record<string, number> = {}
      w.hours.forEach((h, k) => { if (h > 0) days[plus(sunday, k + 1)] = h })
      const total = Math.round(w.hours.reduce((s, h) => s + h, 0) * 100) / 100
      const sat = d(plus(sunday, 6))
      const ts = await prisma.timesheet.create({
        data: {
          sellContractId: sell.id, personId: person.id, periodStart: d(sunday), periodEnd: sat, days, totalHours: total,
          status: w.accepted ? 'APPROVED' : 'SUBMITTED', submittedAt: sat,
          ...(w.accepted ? { approvedAt: sat, clientApprovedAt: sat, employerAcceptedAt: sat, employerAcceptedById: owner.id } : {}),
        } as any,
      })
      if (w.accepted) {
        await prisma.workAssertion.create({
          data: { timesheetId: ts.id, companyId: firm.id, role: 'EMPLOYER_ACCEPTANCE', hours: total, rateCents: p.payRate, state: 'LIVE', byId: owner.id } as any,
        })
      }
    }
  }
  return { firmId: firm.id, ownerId: owner.id, ownerName: owner.name, buyContractIds }
}

async function tally(companyId: string): Promise<DryRunTally> {
  const [automationLogs, completedCycles, payPeriods, payrollDrafts] = await Promise.all([
    prisma.automationLog.count({ where: { companyId } }),
    prisma.cycle.count({ where: { completedAt: { not: null }, OR: [{ buyContract: { companyId } }, { sellContract: { companyId } }] } }),
    prisma.payPeriod.count({ where: { companyId } }),
    prisma.payrollDraft.count({ where: { companyId } }),
  ])
  return { automationLogs, completedCycles, payPeriods, payrollDrafts }
}

/**
 * The firm's own pay period holding a day, on its own schedule and
 * calendar: Dec 27 to Jan 9 on the two-week firm.
 */
export async function dryRunPeriod(w: DryRunWorld, day: string = DEC27_PERIOD.start): Promise<{ start: string; end: string; payOn: string; calcOn: string }> {
  const co = await companyPayPeriods(w.firmId, { fromYear: 2026, toYear: 2027 })
  const p = periodHolding(day, co.rhythm, co.rule)
  if (!p) throw new Error('The dry-run firm has no pay period holding ' + day + '.')
  return { start: p.start, end: p.end, payOn: p.payOn, calcOn: p.calcOn }
}

/**
 * Works a period out, writing nothing: the Dec 27 two-week period unless
 * another is given. A refusal from the run is returned as its own sentence.
 */
export async function dryRunDec27(
  w: DryRunWorld,
  period: { start: string; end: string } = DEC27_PERIOD,
): Promise<{ report: DryRunReport | null; refused: string | null }> {
  const before = await tally(w.firmId)
  const out = await runPayroll({
    companyId: w.firmId, buyContractIds: w.buyContractIds, period: { start: period.start, end: period.end },
    action: 'calculate', runBy: { id: w.ownerId, name: w.ownerName }, dryRun: true,
  })
  const wrote = writesDuring(before, await tally(w.firmId))
  if (out.status !== 200) return { report: null, refused: out.body?.error?.message ?? `The run answered ${out.status}.` }
  return { report: dryRunReport(out.body.data as { details: RunDetail[]; payOn: string | null }, wrote, period), refused: null }
}
