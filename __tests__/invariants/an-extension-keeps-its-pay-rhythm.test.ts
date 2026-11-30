import { describe, it, expect } from 'vitest'
import { planCyclesFor, extensionPlan, lineKeepsItsPay, DEMO_MONTHLY_PAY } from '@/lib/contract-cycles'
import { getTemplatePack } from '@/lib/template-packs'
import { policyFrom } from '@/lib/cycle-shift'
import type { CycleDefinition } from '@/lib/cycle-generator'

/**
 * Sharath, 2026-11-30: "Last period can be a shorter date if project ends
 * before the billing period ends. But if it goes to next period — keep it
 * open for the next." A payroll line written monthly, extended, keeps its
 * monthly rhythm: the short last month runs on, and nothing is planned
 * twice or left out, whichever day the line happens to end on.
 */

const u = (s: string) => new Date(`${s}T00:00:00.000Z`)
const day = (d: Date) => d.toISOString().slice(0, 10)
const PAY = ['SALARY_CALCULATE', 'SALARY_PAY']

/** Award on the demo's monthly pay, then extend the way the extend route does. */
async function awardThenExtend(start: string, oldEnd: string, newEnd: string) {
  const sell = { id: 's1', startDate: u(start), endDate: u(oldEnd), workOrder: null } as any
  const buy = { id: 'b1', contractType: 'W2', vendorCompanyId: null } as any
  const fixed = { policy: policyFrom(null), payroll: null, holidays: [] as string[] }
  const award = await planCyclesFor({} as any, { sell, buy, packId: 'US_IT', pay: DEMO_MONTHLY_PAY, ...fixed })
  const stored = award.rows.map((r, i) => ({ id: `c${i}`, completedAt: null, ...r }))
  const db = {
    cycle: { findMany: async ({ where }: any) => stored.filter((c) => (c as any).buyContractId === where.buyContractId && c.kind === where.kind) },
  } as any
  const input = { sell: { ...sell, endDate: u(newEnd) }, buy, packId: 'US_IT', ...fixed }
  const existing = new Map<string, Set<string>>()
  for (const c of stored) {
    const k = c.kind
    if (!existing.has(k)) existing.set(k, new Set())
    existing.get(k)!.add(day(c.dueOn))
  }
  const full = await planCyclesFor(db, input)
  const added = await planCyclesFor(db, { ...input, existing, onlyPeriodsAfter: u(oldEnd) })
  const plan = extensionPlan(stored as any, full.rows, added.rows)
  const after = [
    ...stored.map((c) => ({ ...c, periodEnd: plan.widen.find((w) => w.id === c.id)?.periodEnd ?? c.periodEnd })),
    ...plan.write,
  ]
  return { award: award.rows, after }
}

const payOf = (rows: any[], kind: string) =>
  rows.filter((r) => r.buyContractId && r.kind === kind).map((r) => `${day(r.periodStart)}..${day(r.periodEnd)}`).sort()

describe('an extension keeps the pay rhythm the line was written on', () => {
  it('a placement that ends one day into a month is paid for that one day as a short last period', async () => {
    const { award } = await awardThenExtend('2026-09-01', '2027-09-01', '2027-10-16')
    expect(payOf(award, 'SALARY_PAY').at(-1)).toBe('2027-09-01..2027-09-01')
    expect(payOf(award, 'SALARY_CALCULATE').at(-1)).toBe('2027-09-01..2027-09-01')
  })

  it('a placement that ends mid-month has its last pay period cut short at the end date', async () => {
    const { award } = await awardThenExtend('2026-09-01', '2027-03-17', '2027-05-01')
    expect(payOf(award, 'SALARY_PAY').at(-1)).toBe('2027-03-01..2027-03-17')
  })

  it('a short last month runs on to month-end when the placement is extended into the next month, and the new last month is cut at the new end', async () => {
    const { after } = await awardThenExtend('2026-09-01', '2027-09-01', '2027-10-16')
    for (const kind of PAY) {
      const periods = payOf(after, kind)
      expect(periods.slice(-3)).toEqual(['2027-08-01..2027-08-31', '2027-09-01..2027-09-30', '2027-10-01..2027-10-16'])
      expect(periods).toHaveLength(14)
    }
  })

  it('a monthly payroll line regenerated without an override is read as monthly from its stored pay days', () => {
    const pack = getTemplatePack('US_IT')!.cycleDefinitions as CycleDefinition[]
    const monthly = [u('2026-09-01'), u('2026-10-01'), u('2027-09-01')].map((periodStart) => ({ periodStart }))
    expect(lineKeepsItsPay(monthly, u('2026-09-01'), u('2027-10-16'), pack)).toBe(true)
    expect(lineKeepsItsPay([], u('2026-09-01'), u('2027-10-16'), pack)).toBe(false)
  })

  for (const [start, oldEnd, newEnd] of [
    ['2026-08-31', '2027-08-31', '2027-10-15'],
    ['2026-09-01', '2027-09-01', '2027-10-16'],
    ['2026-09-02', '2027-09-02', '2027-10-17'],
    ['2026-09-15', '2027-09-15', '2027-10-30'],
    ['2026-09-30', '2027-09-30', '2027-11-14'],
  ]) {
    it(`no pay period is written twice, none is missing and no worked day is paid twice, for a line from ${start} extended from ${oldEnd} to ${newEnd}`, async () => {
      const { after } = await awardThenExtend(start, oldEnd, newEnd)
      for (const kind of PAY) {
        const rows = after.filter((r: any) => r.buyContractId && r.kind === kind)
          .sort((a: any, b: any) => a.periodStart.getTime() - b.periodStart.getTime())
        const keys = rows.map((r: any) => day(r.periodStart))
        expect(new Set(keys).size).toBe(keys.length)
        expect(day(rows[0].periodStart)).toBe(start)
        expect(day(rows.at(-1)!.periodEnd)).toBe(newEnd)
        for (let i = 1; i < rows.length; i++) {
          // Each period starts the day after the one before it ends: no gap, no overlap.
          expect(rows[i].periodStart.getTime() - rows[i - 1].periodEnd.getTime()).toBe(86_400_000)
        }
      }
    })
  }
})
