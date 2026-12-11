import { describe, it, expect } from 'vitest'
import { supersede, priceDays, retroLines, splitByHours, type OrderVersion } from '@/lib/money/order-versions'
import { feeRulesForFlow, ETYME_MSP_FEE_RULES } from '@/lib/money/fee-rules'
import { contractClockStart, firstChargedDay, capForRate } from '@/lib/money/tenant-fee'
import { dunningDue, flowPaused } from '@/lib/money/billing-module'

/**
 * Named scenarios for the three billing layers (decision 210, the
 * requirements pack of 2026-12-10, §2). Each walks one story through the
 * pure rules end to end, with its failure path.
 */
const D = (s: string) => new Date(`${s}T00:00:00.000Z`)
const DAY = 86_400_000
const SO1: OrderVersion = { id: 'so-1', side: 'SO', lineId: 'sell', rateCentsPerHour: 10_000, terms: 'Net 30', effectiveFrom: D('2026-11-01'), effectiveTo: null }
const PO1: OrderVersion = { id: 'po-1', side: 'PO', lineId: 'buy', rateCentsPerHour: 7_000, terms: 'Net 45', effectiveFrom: D('2026-11-01'), effectiveTo: null }

describe('Scenario 1: a mid-week raise on both sides', () => {
  it('the customer invoice reads the new SO for the new days and the vendor payment the new PO, each from its own side', () => {
    const s = supersede(SO1, { newId: 'so-2', effectiveFrom: D('2026-12-03'), rateCentsPerHour: 11_000, terms: 'Net 30', reason: 'Raise' })
    const p = supersede(PO1, { newId: 'po-2', effectiveFrom: D('2026-12-03'), rateCentsPerHour: 7_700, terms: 'Net 45', reason: 'Raise' })
    if (!s.ok || !p.ok) throw new Error('refused')
    const week = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'].map((d) => ({ on: D(d), hundredths: 800 }))
    const inv = priceDays({ doc: 'CUSTOMER_INVOICE', versions: [s.closed, s.opened], days: week })
    const pay = priceDays({ doc: 'VENDOR_PAYMENT', versions: [p.closed, p.opened], days: week })
    expect(inv.ok && inv.totalCents).toBe(24 * 10_000 + 16 * 11_000)
    expect(pay.ok && pay.totalCents).toBe(24 * 7_000 + 16 * 7_700)
  })

  it('fails when the invoice is handed the purchase order instead', () => {
    expect(priceDays({ doc: 'CUSTOMER_INVOICE', versions: [PO1], days: [{ on: D('2026-11-02'), hundredths: 800 }] }).ok).toBe(false)
  })
})

describe('Scenario 2: a client cuts the rate back into an invoiced month', () => {
  it('the cut lands as a credit on the next statement for the service month, and the supplier’s pay is not cut', () => {
    const r = retroLines({ serviceMonth: '2026-11', so: { settledHundredths: 16_000, oldRateCentsPerHour: 10_000, newRateCentsPerHour: 9_500, reason: 'Client renegotiated, dated 2026-11-01' } })
    expect(r).toEqual({ ok: true, lines: [expect.objectContaining({ side: 'SO', landsOn: 'NEXT_STATEMENT', serviceMonth: '2026-11', cents: -80_000, ledgerFlag: 'RETRO_ADJUSTMENT' })] })
  })

  it('fails without a reason', () => {
    expect(retroLines({ serviceMonth: '2026-11', so: { settledHundredths: 800, oldRateCentsPerHour: 1, newRateCentsPerHour: 2, reason: '' } }).ok).toBe(false)
  })
})

describe('Scenario 3: a month boundary inside a week', () => {
  it('32 hours before the boundary and 8 after split a $2,000 week 80/20', () => {
    expect(splitByHours(200_000, [3200, 800])).toEqual({ ok: true, cents: [160_000, 40_000] })
  })
})

describe('Scenario 4: the fee follows the MSP', () => {
  it('Etyme as MSP charges its own configuration; a flow with no MSP charges nothing', () => {
    const book = new Map([['etyme', ETYME_MSP_FEE_RULES]])
    expect(feeRulesForFlow({ mspCompanyId: 'etyme', rulesByMsp: book }).applies).toBe(true)
    expect(feeRulesForFlow({ mspCompanyId: null, rulesByMsp: book }).applies).toBe(false)
  })

  it('a $500 day rate bands at 8 hours a day: $62.50 an hour, the $99 cap', () => {
    expect(capForRate({ rateCents: 50_000, unit: 'DAY', currency: 'USD', statedHundredthsPerDay: 1000 })).toMatchObject({ ok: true, capCents: 9900 })
  })
})

describe('Scenario 5: the 60-day clock and an overdue statement', () => {
  it('a contract created Nov 1 that starts Dec 1 is charged from day 61 counted from Dec 1', () => {
    const start = contractClockStart({ createdAt: D('2026-11-01'), actualStartOn: D('2026-12-01') })
    expect(start).toEqual(D('2026-12-01'))
    expect(firstChargedDay(start!)).toEqual(D('2027-01-30'))
  })

  it('a contract that never started burns no free days', () => {
    expect(contractClockStart({ createdAt: D('2026-11-01'), actualStartOn: null })).toBeNull()
  })

  it('an unpaid statement is nudged on day 3 and day 7, and locked on day 14', () => {
    const due = D('2027-01-31')
    expect(dunningDue({ dueAt: due, now: new Date(due.getTime() + 7 * DAY), sentSteps: [], paid: false })).toEqual([3, 7])
    expect(flowPaused({ dueAt: due, now: new Date(due.getTime() + 14 * DAY), paid: false })).toBe(true)
    expect(flowPaused({ dueAt: due, now: new Date(due.getTime() + 14 * DAY), paid: true })).toBe(false)
  })
})
