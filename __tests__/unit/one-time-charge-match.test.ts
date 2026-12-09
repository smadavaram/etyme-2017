/**
 * The three-way check on a bill line for a one-time charge.
 *
 * Money review, 2026-12-09: a bill holding a one-time charge failed the
 * check on two counts nobody may waive ("no approved timesheet behind
 * it" and "0h × $0.00 is $0.00"), so it could never be sent, and nothing
 * held the line to the amount on its sales order. The receipt behind a
 * charge line is the charge as it stands on the sales order the bill is
 * drawn on, for exactly that amount.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { threeWayMatch, type MatchInput } from '@/lib/three-way-match'
import { chargeFrom, chargesDue, chargesOnBill, chargesWaitSays } from '@/lib/money/one-time-charge'

const day = (s: string) => new Date(`${s}T00:00:00Z`)

function chargeBill(over: Partial<MatchInput> = {}): MatchInput {
  return {
    invoice: { id: 'inv1', totalCents: 125_050, periodStart: day('2026-12-06'), periodEnd: day('2026-12-06') },
    lines: [{ id: 'l1', timesheetId: null, orderChargeId: 'ch1', personName: 'One-time charge', hours: 0, rateCents: 0, amountCents: 125_050 }],
    timesheets: {},
    charges: { ch1: { id: 'ch1', amountCents: 125_050, orderId: 'po1', description: 'Site setup fee' } },
    po: { id: 'po1', number: 'SO-77', status: 'OPEN', amountCents: 5_000_000, consumedCents: 0, startDate: day('2026-01-01'), endDate: day('2026-12-31') },
    poRequired: true,
    ...over,
  }
}
const failed = (r: ReturnType<typeof threeWayMatch>, code: string) => r.checks.find((c) => c.code === code && c.outcome === 'FAIL')

describe('a bill line for a one-time charge is checked against its sales order', () => {
  it('a charge billed at the amount on its sales order passes every check, so the bill can be sent', () => {
    const r = threeWayMatch(chargeBill())
    expect(r.checks.filter((c) => c.outcome === 'FAIL')).toEqual([])
    expect(r.matched).toBe(true)
  })

  it('a charge billed at any amount but the one on its sales order is refused, naming both amounts', () => {
    const r = threeWayMatch(chargeBill({
      invoice: { id: 'inv1', totalCents: 130_000, periodStart: day('2026-12-06'), periodEnd: day('2026-12-06') },
      lines: [{ id: 'l1', timesheetId: null, orderChargeId: 'ch1', personName: 'One-time charge', hours: 0, rateCents: 0, amountCents: 130_000 }],
    }))
    expect(r.matched).toBe(false)
    expect(failed(r, 'RECEIPT')?.reason).toBe('One-time charge “Site setup fee” is $1,250.50 on its sales order and $1,300.00 on this bill.')
    expect(failed(r, 'RECEIPT')?.overridable).toBe(false)
  })

  it('a charge that is not on the order the bill is drawn on is refused', () => {
    const r = threeWayMatch(chargeBill({ charges: { ch1: { id: 'ch1', amountCents: 125_050, orderId: 'po2', description: 'Site setup fee' } } }))
    expect(failed(r, 'RECEIPT')?.reason).toBe('One-time charge “Site setup fee” is on another sales order than the one this bill is drawn on.')
  })

  it('a line naming a charge nobody can find on any order is refused', () => {
    const r = threeWayMatch(chargeBill({ charges: {} }))
    expect(failed(r, 'RECEIPT')?.reason).toBe('A one-time charge on this bill is not on any sales order.')
  })

  it('a bill with a charge and no order is refused, because a charge is a line of its order', () => {
    const r = threeWayMatch(chargeBill({ po: null }))
    expect(failed(r, 'RECEIPT')).toBeTruthy()
  })

  it('the same charge on two lines of one bill is refused as billed twice', () => {
    const line = { timesheetId: null, orderChargeId: 'ch1', personName: 'One-time charge', hours: 0, rateCents: 0, amountCents: 125_050 }
    const r = threeWayMatch(chargeBill({
      invoice: { id: 'inv1', totalCents: 250_100, periodStart: day('2026-12-06'), periodEnd: day('2026-12-06') },
      lines: [{ id: 'l1', ...line }, { id: 'l2', ...line }],
    }))
    expect(failed(r, 'DUPLICATE')?.reason).toBe('1 one-time charge appears on more than one line of this invoice')
    expect(failed(r, 'DUPLICATE')?.overridable).toBe(false)
  })

  it('a charge the firm paying has not agreed is held on that firm’s own check, in a sentence', () => {
    const r = threeWayMatch(chargeBill({ charges: { ch1: { id: 'ch1', amountCents: 125_050, orderId: 'po1', description: 'Site setup fee', notAgreedSays: 'One-time charge “Site setup fee”: your supplier added it to this order and your firm has not agreed it, so there is nothing to pay it against.' } } }))
    expect(r.matched).toBe(false)
    expect(failed(r, 'RECEIPT')?.reason).toContain('your firm has not agreed it')
  })

  it('hours on the same bill are still checked as hours', () => {
    const r = threeWayMatch(chargeBill({
      invoice: { id: 'inv1', totalCents: 125_050 + 520_000, periodStart: day('2026-12-06'), periodEnd: day('2026-12-12') },
      lines: [
        { id: 'l1', timesheetId: null, orderChargeId: 'ch1', personName: 'One-time charge', hours: 0, rateCents: 0, amountCents: 125_050 },
        { id: 'l2', timesheetId: 'ts1', personName: 'Priya Ramesh', hours: 40, rateCents: 13_000, amountCents: 520_000 },
      ],
      timesheets: { ts1: { id: 'ts1', status: 'SUBMITTED', approvedHours: 0, contractRateCents: 13_000, periodStart: day('2026-12-06'), periodEnd: day('2026-12-12') } },
    }))
    expect(failed(r, 'RECEIPT')?.lines).toEqual(['l2'])
  })
})

describe('the day a one-time charge falls on', () => {
  it('a day that is not on the calendar is refused under the day, never moved to another day', () => {
    expect(chargeFrom({ amount: '10', chargeOn: '2026-02-31', description: 'Setup fee' }, 'USD')).toMatchObject({ ok: false, field: 'chargeOn' })
    expect(chargeFrom({ amount: '10', chargeOn: '2026-13-01', description: 'Setup fee' }, 'USD')).toMatchObject({ ok: false, field: 'chargeOn' })
  })
})

describe('which sales order a bill with one-time charges is drawn on', () => {
  const a = { id: 'a', order: { id: 'so1' } }
  const b = { id: 'b', order: { id: 'so2' } }
  it('a bill of charges alone is drawn on the charges’ own order, whatever order other work is on', () => {
    expect(chargesOnBill([b], 'so1', false)).toEqual({ orderId: 'so2', ride: [b], wait: [] })
  })
  it('a bill of charges alone on two orders carries the first order’s, and the other waits for a bill of its own', () => {
    expect(chargesOnBill([a, b], null, false)).toEqual({ orderId: 'so1', ride: [a], wait: [b] })
  })
  it('a bill with hours carries only the charges on the order its hours are on', () => {
    expect(chargesOnBill([a, b], 'so1', true)).toEqual({ orderId: 'so1', ride: [a], wait: [b] })
  })
  it('a bill with hours on no order carries no charge, because a charge counts against its own order', () => {
    expect(chargesOnBill([a], null, true)).toEqual({ orderId: null, ride: [], wait: [a] })
  })
  it('a charge left off a bill is said, with its order and the way to bill it, and nothing is said where none waits', () => {
    expect(chargesWaitSays([{ order: { number: 'PO-9', sellerNumber: 'SO-2' } }])).toBe(
      '1 one-time charge on SO-2 is not on this bill, because a charge bills only on its own sales order. Raise a bill for its day alone.'
    )
    expect(chargesWaitSays([{ order: { number: 'PO-9', sellerNumber: null } }, { order: { number: 'PO-9', sellerNumber: null } }])).toBe(
      '2 one-time charges on PO-9 are not on this bill, because a charge bills only on its own sales order. Raise a bill for their day alone.'
    )
    expect(chargesWaitSays([])).toBeNull()
  })
})

describe('the bonus on the payroll table', () => {
  const page = readFileSync(join(process.cwd(), 'src/app/dashboard/payroll/page.tsx'), 'utf8')
  it('the bonus is an act beside the row’s status, never a column of its own, so the table export carries data only', () => {
    expect(page).not.toContain("key: 'bonus'")
    const status = page.slice(page.indexOf("key: 'payStatus'"), page.indexOf("key: 'nextPay'"))
    expect(status).toContain('{mayRunPay && offersBonus(row) && (')
    expect(status).toContain('<BonusPay')
  })
})

describe('a one-time charge is never billed before its day', () => {
  it('a bill raised today for dates that run past today leaves a charge dated after today for a later bill', () => {
    const due = { id: 'a', billedAt: null, chargeOn: day('2026-12-08') }
    const today = { id: 't', billedAt: null, chargeOn: day('2026-12-09') }
    const later = { id: 'f', billedAt: null, chargeOn: day('2026-12-20') }
    expect(chargesDue([due, today, later], day('2026-12-31'), new Date('2026-12-09T15:30:00Z')).map((c) => c.id)).toEqual(['a', 't'])
  })
  it('a bill for dates already past carries every charge due inside them, as before', () => {
    const due = { id: 'a', billedAt: null, chargeOn: day('2026-11-30') }
    expect(chargesDue([due], day('2026-11-30'), new Date('2026-12-09T15:30:00Z')).map((c) => c.id)).toEqual(['a'])
  })
})
