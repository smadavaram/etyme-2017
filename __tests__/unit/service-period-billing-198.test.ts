/**
 * Decision 198 at the bill: a week across two months is billed by day,
 * and one bill may carry a week as two lines, its own month's days and an
 * earlier month's days nobody billed.
 */
import { describe, it, expect } from 'vitest'
import { threeWayMatch, type MatchInput } from '@/lib/three-way-match'
import { billsFrom } from '@/lib/money/bill-generate'

const day = (s: string) => new Date(`${s}T00:00:00Z`)

function crossingBill(lines: MatchInput['lines'], totalCents: number): MatchInput {
  return {
    invoice: { id: 'inv1', totalCents, periodStart: day('2026-12-01'), periodEnd: day('2026-12-05') },
    lines,
    timesheets: {
      ts1: { id: 'ts1', status: 'APPROVED', approvedHours: 40, periodStart: day('2026-11-29'), periodEnd: day('2026-12-05'), contractRateCents: 11_000, alreadyBilledOnInvoiceId: 'inv1' },
    },
    po: null,
    poRequired: false,
  } as MatchInput
}
const quantity = (r: ReturnType<typeof threeWayMatch>) => r.checks.find((c) => c.code === 'QUANTITY')

describe('a week across two months on one bill (decision 198)', () => {
  it('a week billed as a prior-month line of 8 hours and a December line of 32 passes the hours check, because the two lines are the 40 approved', () => {
    const r = threeWayMatch(crossingBill([
      { id: 'l1', timesheetId: 'ts1', personName: 'Ada', hours: 8, rateCents: 11_000, amountCents: 88_000 },
      { id: 'l2', timesheetId: 'ts1', personName: 'Ada', hours: 32, rateCents: 11_000, amountCents: 352_000 },
    ] as MatchInput['lines'], 440_000))
    expect(quantity(r)?.outcome).toBe('PASS')
  })

  it('two lines of one week that add to more than was approved fail the hours check, naming the week’s total', () => {
    const r = threeWayMatch(crossingBill([
      { id: 'l1', timesheetId: 'ts1', personName: 'Ada', hours: 16, rateCents: 11_000, amountCents: 176_000 },
      { id: 'l2', timesheetId: 'ts1', personName: 'Ada', hours: 32, rateCents: 11_000, amountCents: 352_000 },
    ] as MatchInput['lines'], 528_000))
    expect(quantity(r)?.outcome).toBe('FAIL')
    expect(quantity(r)?.reason).toContain('Ada: billed 48h, approved 40h')
  })

  it('a line that billed only an earlier month’s days leaves the rest of the week to the next bill', () => {
    expect(billsFrom({ servicePeriodEnd: day('2026-11-30') }, { start: day('2026-12-01') })).toBe(false)
  })

  it('a line that billed days on or after the first day asked, or the whole week, keeps the week off this bill', () => {
    expect(billsFrom({ servicePeriodEnd: day('2026-12-05') }, { start: day('2026-12-01') })).toBe(true)
    expect(billsFrom({ servicePeriodEnd: null }, { start: day('2026-12-01') })).toBe(true)
    expect(billsFrom({ servicePeriodEnd: day('2026-11-30') }, { start: null })).toBe(true)
  })
})

const duplicate = (r: ReturnType<typeof threeWayMatch>) => r.checks.find((c) => c.code === 'DUPLICATE')

describe('the duplicate check reads a week across two months as two lines, not two bills (decision 198)', () => {
  const twoLines = (a: Partial<MatchInput['lines'][number]>, b: Partial<MatchInput['lines'][number]>) =>
    threeWayMatch(crossingBill([
      { id: 'l1', timesheetId: 'ts1', personName: 'Ada', hours: 8, rateCents: 11_000, amountCents: 88_000, sellContractId: 'sc1', ...a },
      { id: 'l2', timesheetId: 'ts1', personName: 'Ada', hours: 32, rateCents: 11_000, amountCents: 352_000, sellContractId: 'sc1', ...b },
    ] as MatchInput['lines'], 440_000))

  it('one week on two lines for November’s days and December’s days of the same sell line is not billed twice', () => {
    const r = twoLines(
      { servicePeriodStart: day('2026-11-29'), servicePeriodEnd: day('2026-11-30') },
      { servicePeriodStart: day('2026-12-01'), servicePeriodEnd: day('2026-12-05') },
    )
    expect(duplicate(r)?.outcome).toBe('PASS')
  })

  it('one week on two lines of the same sell line whose days overlap is billed twice', () => {
    const r = twoLines(
      { servicePeriodStart: day('2026-11-29'), servicePeriodEnd: day('2026-12-01') },
      { servicePeriodStart: day('2026-12-01'), servicePeriodEnd: day('2026-12-05') },
    )
    expect(duplicate(r)?.outcome).toBe('FAIL')
    expect(duplicate(r)?.reason).toContain('1 timesheet appears on more than one line')
  })

  it('one week on two lines with no service period each is still billed twice', () => {
    const r = twoLines({}, {})
    expect(duplicate(r)?.outcome).toBe('FAIL')
  })

  it('one week on two lines of two different sell lines is not billed twice', () => {
    const r = twoLines({ sellContractId: 'sc1' }, { sellContractId: 'sc2' })
    expect(duplicate(r)?.outcome).toBe('PASS')
  })
})
