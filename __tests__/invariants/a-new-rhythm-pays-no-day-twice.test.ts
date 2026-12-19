import { describe, it, expect } from 'vitest'
import { extensionPlan, type PlannedCycle, type StoredCycle } from '@/lib/contract-cycles'

/**
 * An extension after the company changed its payroll rhythm (monthly to
 * weekly). The old monthly series ends on the old last day; the first new
 * week starts before it. Found by payroll-choice-reaches-the-dates: the
 * week Mar 28 to Apr 3 was written beside the March and April 1 periods,
 * so Mar 28 to Apr 1 sat in two pay periods.
 */
const d = (s: string) => new Date(`${s}T00:00:00.000Z`)
const day = (x: Date) => x.toISOString().slice(0, 10)
const stored = (id: string, kind: string, start: string, end: string, completedAt: Date | null = null): StoredCycle =>
  ({ id, sellContractId: null, buyContractId: 'b1', kind, periodStart: d(start), periodEnd: d(end), completedAt }) as StoredCycle
const row = (kind: string, start: string, end: string, due: string): PlannedCycle =>
  ({ buyContractId: 'b1', kind, dueOn: d(due), periodStart: d(start), periodEnd: d(end) })

const written = [
  stored('m3', 'SALARY_CALCULATE', '2027-03-01', '2027-03-31'),
  stored('m4', 'SALARY_CALCULATE', '2027-04-01', '2027-04-01'),
]
const full = [
  row('SALARY_CALCULATE', '2027-03-28', '2027-04-03', '2027-04-07'),
  row('SALARY_CALCULATE', '2027-04-04', '2027-04-10', '2027-04-14'),
]

describe('an extension onto a new pay rhythm pays no day twice', () => {
  it('the open period that held the old end runs to the end of the first new week, and that week is not written again', () => {
    const plan = extensionPlan(written, full, full)
    expect(plan.widen).toEqual([{ id: 'm4', periodEnd: d('2027-04-03') }])
    expect(plan.write.map((w) => day(w.periodStart))).toEqual(['2027-04-04'])
  })

  it('where that period already ran, the first new week starts the day after it', () => {
    const done = [written[0], stored('m4', 'SALARY_CALCULATE', '2027-04-01', '2027-04-01', d('2027-05-04'))]
    const plan = extensionPlan(done, full, full)
    expect(plan.widen).toEqual([])
    expect(plan.write.map((w) => `${day(w.periodStart)}..${day(w.periodEnd)}`)).toEqual(['2027-04-02..2027-04-03', '2027-04-04..2027-04-10'])
  })
})
