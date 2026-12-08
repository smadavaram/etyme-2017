/**
 * The three-way match, pointed at the money going out.
 *
 * A wrong sell invoice gets queried by the client. A wrong supplier bill
 * gets paid. The engine had forty-two tests and was never called from bill
 * intake, so a sub-vendor could bill hours nobody accepted against a
 * purchase order with no room left and it went straight in.
 */

import { describe, it, expect } from 'vitest'
import {
  matchVendorBill, exceptionQueue, threeWayMatch,
  type VendorBillMatchInput,
} from '@/lib/three-way-match'
import { liveWaivers, readLines } from '@/lib/money/keyed-lines'
import { overBillCheck as poOverBillCheck } from '@/lib/purchase-order'
import {
  receiptDoors, paymentSays, lineFromWeek, linesAgainstTotal, toMinor, NOBODY_WAIVES,
  type ReceiptFacts, type ReaderRole,
} from '@/lib/money/receipt-screen'
import { recompute, type PricedLine } from '@/lib/invoice-match'
import { carriedOvertime, clientsDecisions, type DecisionRow } from '@/lib/money/client-overtime'
import { payBands, payCut } from '@/lib/money/pay-hours'

const NOW = new Date('2026-08-29T00:00:00Z')

const PO = {
  id: 'po-1',
  number: 'PO-4471',
  status: 'OPEN',
  amountCents: 5_000_000,
  consumedCents: 1_000_000,
  startDate: new Date('2026-06-01T00:00:00Z'),
  endDate: new Date('2026-12-31T00:00:00Z'),
}

function input(over: Partial<VendorBillMatchInput> = {}): VendorBillMatchInput {
  return {
    bill: {
      id: 'b1',
      number: 'SUP-991',
      totalCents: 1_600_000,
      currency: 'USD',
      periodStart: new Date('2026-08-01T00:00:00Z'),
      periodEnd: new Date('2026-08-31T00:00:00Z'),
      hours: 160,
      rateCents: 10_000,
    },
    accepted: {
      hours: 160,
      contractRateCents: 10_000,
      firstDay: new Date('2026-08-03T00:00:00Z'),
      lastDay: new Date('2026-08-28T00:00:00Z'),
      count: 4,
    },
    po: PO,
    poRequired: true,
    ...over,
  }
}

describe('A supplier bill is matched against what we authorized and what we accepted', () => {
  it('a supplier bill matches against the purchase order, the approved hours and the bill itself', () => {
    const r = matchVendorBill(input())
    expect(r.matched).toBe(true)
    expect(r.cleanMatch).toBe(true)
    expect(r.poAfter!.remainingCents).toBe(5_000_000 - 1_000_000 - 1_600_000)
  })

  it('a bill for hours nobody accepted fails the receipt check and cannot be approved', () => {
    const r = matchVendorBill(input({ accepted: null }))
    expect(r.matched).toBe(false)
    const receipt = r.checks.find((c) => c.code === 'RECEIPT')!
    expect(receipt.outcome).toBe('FAIL')
    // No signature unlocks this one.
    expect(receipt.overridable).toBe(false)
  })

  it('the hours matched are the ones we accepted for pay, not the ones the client approved', () => {
    // The client approved 40 and we accepted 38. The supplier billed 40.
    const r = matchVendorBill(
      input({
        bill: { ...input().bill, hours: 40, totalCents: 400_000 },
        accepted: { ...input().accepted!, hours: 38 },
      })
    )
    const q = r.checks.find((c) => c.code === 'QUANTITY')!
    expect(q.outcome).toBe('FAIL')
    expect(q.reason).toContain('what we agreed to pay for')
  })

  it('a bill at a rate the buy contract does not carry fails, and no signature unlocks it', () => {
    const r = matchVendorBill(
      input({ bill: { ...input().bill, rateCents: 11_000, totalCents: 1_760_000 } })
    )
    const price = r.checks.find((c) => c.code === 'PRICE')!
    expect(price.outcome).toBe('FAIL')
    expect(price.overridable).toBe(false)
  })

  it('a bill that exceeds what the purchase order has left fails on balance and may be waived by a person', () => {
    const r = matchVendorBill(
      input({ po: { ...PO, consumedCents: 4_500_000 } })
    )
    const bal = r.checks.find((c) => c.code === 'PO_BALANCE')!
    expect(bal.outcome).toBe('FAIL')
    expect(bal.overridable).toBe(true)
    expect(bal.reason).toContain('over by')
  })

  it('a bill with no purchase order where one is required fails and says so', () => {
    const r = matchVendorBill(input({ po: null, poRequired: true }))
    const req = r.checks.find((c) => c.code === 'PO_REQUIRED')!
    expect(req.outcome).toBe('FAIL')
    expect(req.reason).toContain('no ceiling to draw down')
  })

  it('a second bill carrying a number we already hold fails as a duplicate, unwaivably', () => {
    const r = matchVendorBill(
      input({ bill: { ...input().bill, duplicateOfBillId: 'b0' } })
    )
    const dup = r.checks.find((c) => c.code === 'DUPLICATE')!
    expect(dup.outcome).toBe('FAIL')
    expect(dup.overridable).toBe(false)
  })

  it('an exception recorded by a person resolves a waivable failure without erasing it', () => {
    const r = matchVendorBill(
      input({
        po: { ...PO, consumedCents: 4_500_000 },
        overrides: [
          {
            code: 'PO_BALANCE',
            reason: 'Change order signed 27 August, being raised on Monday.',
            byName: 'Ravi Menon',
            at: NOW,
          },
        ],
      })
    )
    expect(r.matched).toBe(true)
    expect(r.cleanMatch).toBe(false)
    const bal = r.checks.find((c) => c.code === 'PO_BALANCE')!
    expect(bal.outcome).toBe('OVERRIDDEN')
    expect(bal.overriddenBy!.name).toBe('Ravi Menon')
  })
})

describe('Refusing an over-bill at the door', () => {
  it('a bill that would take a purchase order past its ceiling is refused with the amount it is over by', () => {
    const v = poOverBillCheck(
      {
        billCents: 1_000_000,
        billCurrency: 'USD',
        po: { ...PO, consumedCents: 4_500_000, currency: 'USD' },
      },
      NOW
    )
    expect(v.ok).toBe(false)
    expect(v.problems[0].code).toBe('PO_CEILING')
    expect(v.problems[0].says).toContain('over by $5,000.00')
    expect(v.poRemainingAfterCents).toBe(-500_000)
  })

  it('a bill within the remaining balance of a purchase order is accepted', () => {
    const v = poOverBillCheck(
      { billCents: 1_000_000, billCurrency: 'USD', po: { ...PO, currency: 'USD' } },
      NOW
    )
    expect(v.ok).toBe(true)
    expect(v.poRemainingAfterCents).toBe(3_000_000)
  })

  it('a bill against a closed purchase order is refused', () => {
    const v = poOverBillCheck(
      {
        billCents: 100_000,
        billCurrency: 'USD',
        po: { ...PO, currency: 'USD', status: 'CLOSED' },
      },
      NOW
    )
    expect(v.ok).toBe(false)
    expect(v.problems.map((p) => p.code)).toContain('PO_CLOSED')
  })

  it('a bill for work outside the purchase order window is refused', () => {
    const v = poOverBillCheck(
      {
        billCents: 100_000,
        billCurrency: 'USD',
        periodStart: new Date('2026-05-01T00:00:00Z'),
        periodEnd: new Date('2026-05-31T00:00:00Z'),
        po: { ...PO, currency: 'USD' },
      },
      NOW
    )
    expect(v.ok).toBe(false)
    expect(v.problems[0].code).toBe('PO_WINDOW')
  })

  it('a bill larger than the buy contract’s expected amount is refused with both numbers', () => {
    const v = poOverBillCheck(
      {
        billCents: 2_400_000,
        billCurrency: 'USD',
        po: null,
        contractExpectedCents: 1_600_000,
        contractCurrency: 'USD',
      },
      NOW
    )
    expect(v.ok).toBe(false)
    expect(v.problems[0].code).toBe('CONTRACT_AMOUNT')
    expect(v.problems[0].says).toContain('$16,000.00')
    expect(v.problems[0].says).toContain('$24,000.00')
  })

  it('a small overage against a contract is tolerance, not a refusal', () => {
    const v = poOverBillCheck(
      {
        billCents: 1_620_000,
        billCurrency: 'USD',
        po: null,
        contractExpectedCents: 1_600_000,
        contractCurrency: 'USD',
      },
      NOW
    )
    expect(v.ok).toBe(true)
  })

  it('a purchase order and a bill in different currencies are never compared', () => {
    const v = poOverBillCheck(
      {
        billCents: 100_000,
        billCurrency: 'INR',
        po: { ...PO, currency: 'USD' },
      },
      NOW
    )
    expect(v.ok).toBe(false)
    expect(v.problems[0].code).toBe('PO_CURRENCY')
    expect(v.problems[0].overridable).toBe(false)
  })

  it('a contract with no expected amount is left unchecked rather than passed', () => {
    const v = poOverBillCheck(
      { billCents: 9_999_999, billCurrency: 'USD', po: null, contractExpectedCents: null },
      NOW
    )
    expect(v.ok).toBe(true)
    expect(v.says).toContain('Nothing to check it against')
  })
})

describe('The exception queue', () => {
  it('an exception queue lists every bill that failed, worst first', () => {
    const failedHard = matchVendorBill(input({ accepted: null }))
    const failedSoft = matchVendorBill(input({ po: { ...PO, consumedCents: 4_900_000 } }))
    const passed = matchVendorBill(input())

    const q = exceptionQueue(
      [
        {
          id: 'small', reference: 'SUP-002', counterparty: 'Sub A', currency: 'USD',
          amountCents: 90_000, receivedAt: new Date('2026-08-27T00:00:00Z'), result: failedHard,
        },
        {
          id: 'big', reference: 'SUP-003', counterparty: 'Sub B', currency: 'USD',
          amountCents: 4_000_000, receivedAt: new Date('2026-08-20T00:00:00Z'), result: failedSoft,
        },
        {
          id: 'fine', reference: 'SUP-004', counterparty: 'Sub C', currency: 'USD',
          amountCents: 1_600_000, receivedAt: new Date('2026-08-01T00:00:00Z'), result: passed,
        },
      ],
      NOW
    )

    // The passing one is not in the queue at all.
    expect(q.map((e) => e.id)).toEqual(['small', 'big'])
    // The small one is first because nobody can wave it through.
    expect(q[0].hardFailures).toContain('RECEIPT')
    expect(q[0].says).toContain('not a judgment call')
    expect(q[1].waivableFailures).toContain('PO_BALANCE')
    expect(q[1].says).toContain('record an exception and say why')
  })
})

describe('The two engines agree about what a ceiling is', () => {
  it('the match and the intake check refuse the same over-bill', () => {
    const bill = { ...input().bill, totalCents: 1_000_000 }
    const po = { ...PO, consumedCents: 4_500_000 }
    const matched = matchVendorBill(input({ bill, po }))
    const intake = poOverBillCheck(
      { billCents: bill.totalCents, billCurrency: 'USD', po: { ...po, currency: 'USD' } },
      NOW
    )
    expect(matched.checks.find((c) => c.code === 'PO_BALANCE')!.outcome).toBe('FAIL')
    expect(intake.ok).toBe(false)
    expect(matched.poAfter!.remainingCents).toBe(intake.poRemainingAfterCents)
  })
})

describe('A typed-in invoice receipt is paid on the same check as a platform invoice (release walk, 2026-10-18)', () => {
  const totalOnly = (totalCents: number, expectedCents: number | null) =>
    matchVendorBill(input({ bill: { ...input().bill, hours: null, rateCents: null, totalCents }, expectedCents }))

  it('a receipt that states neither hours nor rate is checked on its total against the accepted hours at the agreed rate', () => {
    const r = totalOnly(1_600_000, 1_600_000)
    expect(r.matched).toBe(true)
    expect(r.checks.find((c) => c.code === 'AMOUNT')!.outcome).toBe('PASS')
  })

  it('a total that is not the accepted hours at the agreed rate fails, and nobody may waive it because a total cannot say whether the hours or the rate differ', () => {
    const r = totalOnly(1_640_000, 1_600_000)
    const amount = r.checks.find((c) => c.code === 'AMOUNT')!
    expect(amount.outcome).toBe('FAIL')
    expect(amount.overridable).toBe(false)
    expect(amount.reason).toMatch(/Enter the hours and the rate from the invoice/)
    // A recorded waiver is ignored, exactly as a waiver on a duplicate is.
    const waived = matchVendorBill(input({
      bill: { ...input().bill, hours: null, rateCents: null, totalCents: 1_640_000 },
      expectedCents: 1_600_000,
      overrides: [{ code: 'AMOUNT', reason: 'close enough', byName: 'A clerk', at: NOW }],
    }))
    expect(waived.matched).toBe(false)
  })

  it('a total is never paid within a tolerance: one dollar over is a failure', () => {
    expect(totalOnly(1_600_100, 1_600_000).matched).toBe(false)
  })

  it('where the agreed rate cannot be read in the receipt’s currency, the amount check refuses rather than passes', () => {
    const r = totalOnly(1_600_000, null)
    expect(r.checks.find((c) => c.code === 'AMOUNT')!.outcome).toBe('FAIL')
  })

  it('a receipt that states its hours and its rate is judged on those, and its total is not checked a second time', () => {
    const r = matchVendorBill(input({ expectedCents: 1_500_000 }))
    expect(r.checks.find((c) => c.code === 'AMOUNT')).toBeUndefined()
    expect(r.matched).toBe(true)
  })

  it('the same work on an earlier receipt fails the duplicate check in a sentence naming that receipt, and nobody may waive it', () => {
    const says = 'Helena Marsh’s week of Oct 4 is already on Tecwyn’s invoice TP-A, received Oct 12, 2026, so this invoice would owe it twice.'
    const r = matchVendorBill(input({ bill: { ...input().bill, duplicateOfBillId: 'TP-A', duplicateSays: says } }))
    const dup = r.checks.find((c) => c.code === 'DUPLICATE')!
    expect(dup.outcome).toBe('FAIL')
    expect(dup.overridable).toBe(false)
    expect(dup.reason).toBe(says)
  })
})

describe('A typed-in invoice receipt is matched line by line, like a platform invoice (2026-10-18)', () => {
  const AUG = { start: new Date('2026-08-02T00:00:00Z'), end: new Date('2026-08-08T00:00:00Z') }
  const week = {
    id: 'ts-1', status: 'APPROVED', approvedHours: 40, contractRateCents: 11_800,
    periodStart: AUG.start, periodEnd: AUG.end, alreadyBilledOnInvoiceId: null,
  }
  const hoursLine = (hours: number, amountCents = Math.round(hours * 11_800)) => ({
    id: 'line-1', timesheetId: 'ts-1', personName: 'Helena Marsh', hours, rateCents: 11_800, amountCents,
  })
  const receipt = (lines: Parameters<typeof threeWayMatch>[0]['lines'], extra: Partial<Parameters<typeof threeWayMatch>[0]> = {}) =>
    threeWayMatch({
      invoice: { id: 'vb-1', totalCents: lines.reduce((n, l) => n + l.amountCents, 0), periodStart: AUG.start, periodEnd: AUG.end, contractPeriod: null },
      lines,
      timesheets: { 'ts-1': week },
      po: null,
      poRequired: false,
      ...extra,
    })

  it('a typed-in receipt’s hours line is matched against the hours the paying firm accepted, at the agreed rate', () => {
    const r = receipt([hoursLine(40)])
    expect(r.matched).toBe(true)
    expect(r.cleanMatch).toBe(true)
  })

  it('an hours line for more hours than were accepted fails the hours check, which the paying team may waive with a reason', () => {
    const r = receipt([hoursLine(42)])
    const q = r.checks.find((c) => c.code === 'QUANTITY')!
    expect(q).toMatchObject({ outcome: 'FAIL', overridable: true, reason: 'Helena Marsh: billed 42h, approved 40h' })
    const waived = receipt([hoursLine(42)], { overrides: [{ code: 'QUANTITY', reason: 'Handover hours agreed in writing', byName: 'An AP clerk', at: NOW }] })
    expect(waived.matched).toBe(true)
    expect(waived.cleanMatch).toBe(false)
  })

  it('an hours line for more than its hours at its rate fails the arithmetic, and nobody may waive it', () => {
    const r = receipt([hoursLine(40, 40 * 11_800 + 5_000)])
    const ext = r.checks.find((c) => c.code === 'EXTENSION')!
    expect(ext).toMatchObject({ outcome: 'FAIL', overridable: false })
    expect(receipt([hoursLine(40, 40 * 11_800 + 5_000)], {
      overrides: [{ code: 'EXTENSION', reason: 'overtime, surely', byName: 'An AP clerk', at: NOW }],
    }).matched).toBe(false)
  })

  it('a receipt whose lines do not add up to its total fails, and nobody may waive it', () => {
    const r = threeWayMatch({
      invoice: { id: 'vb-1', totalCents: 40 * 11_800 + 100, periodStart: AUG.start, periodEnd: AUG.end, contractPeriod: null },
      lines: [hoursLine(40)], timesheets: { 'ts-1': week }, po: null, poRequired: false,
    })
    expect(r.checks.find((c) => c.code === 'HEADER_TOTAL')).toMatchObject({ outcome: 'FAIL', overridable: false })
  })

  it('a typed-in receipt’s expense line is paid only against an expense approved on that line, for the amount approved', () => {
    const expenseLine = { id: 'line-2', timesheetId: null, expenseId: 'ex-1', personName: 'Helena Marsh', hours: 0, rateCents: 0, amountCents: 25_000 }
    const approved = { id: 'ex-1', status: 'APPROVED', totalCents: 25_000, periodStart: AUG.start, periodEnd: AUG.start }
    expect(receipt([expenseLine], { expenses: { 'ex-1': approved } }).matched).toBe(true)

    const said = 'Line 1 bills Helena Marsh’s travel expense of Aug 2, 2026, which is submitted, not approved, so it is not paid.'
    const submitted = receipt([expenseLine], { expenses: { 'ex-1': { ...approved, status: 'SUBMITTED' } }, receiptSays: { 'line-2': said } })
    expect(submitted.checks.find((c) => c.code === 'RECEIPT')).toMatchObject({ outcome: 'FAIL', overridable: false, reason: said })

    const more = receipt([{ ...expenseLine, amountCents: 27_500 }], { expenses: { 'ex-1': approved } })
    expect(more.checks.find((c) => c.code === 'RECEIPT')!.outcome).toBe('FAIL')
  })

  it('a typed-in receipt’s expense line matches the paying firm’s own acceptance of the expense, never the supplier’s approval alone', () => {
    const expenseLine = { id: 'line-2', timesheetId: null, expenseId: 'ex-1', personName: 'Helena Marsh', hours: 0, rateCents: 0, amountCents: 25_000 }
    const approved = { id: 'ex-1', status: 'APPROVED', totalCents: 25_000, periodStart: AUG.start, periodEnd: AUG.start }
    const said = 'Line 1 bills Helena Marsh’s travel expense of Aug 2, 2026, which your firm has not accepted. Accept it first, then it is paid.'
    const waiting = receipt([expenseLine], { expenses: { 'ex-1': { ...approved, acceptedCents: null } }, receiptSays: { 'line-2': said } })
    expect(waiting.checks.find((c) => c.code === 'RECEIPT')).toMatchObject({ outcome: 'FAIL', overridable: false, reason: said })
    // Accepted for less: the supplier's invoice for the whole is no receipt.
    expect(receipt([expenseLine], { expenses: { 'ex-1': { ...approved, acceptedCents: 22_000 } } }).matched).toBe(false)
    expect(receipt([{ ...expenseLine, amountCents: 22_000 }], { expenses: { 'ex-1': { ...approved, acceptedCents: 22_000 } } }).checks.find((c) => c.code === 'RECEIPT')!.outcome).toBe('PASS')
  })

  it('an expense incurred outside the receipt’s period fails the period check, as a week would', () => {
    const expenseLine = { id: 'line-2', timesheetId: null, expenseId: 'ex-1', personName: 'Helena Marsh', hours: 0, rateCents: 0, amountCents: 25_000 }
    const july = new Date('2026-07-20T00:00:00Z')
    const r = receipt([expenseLine], { expenses: { 'ex-1': { id: 'ex-1', status: 'APPROVED', totalCents: 25_000, periodStart: july, periodEnd: july } } })
    const period = r.checks.find((c) => c.code === 'PERIOD')!
    expect(period).toMatchObject({ outcome: 'FAIL', overridable: true })
    expect(period.reason).toMatch(/^Helena Marsh: expense incurred Jul 20, 2026 to Jul 20, 2026, billed on a Aug 2, 2026–Aug 8, 2026 invoice$/)
  })

  it('a milestone line passes only against a milestone accepted, for the amount agreed', () => {
    const line = { id: 'line-3', timesheetId: null, milestoneId: 'ms-1', personName: 'Milestone', hours: 0, rateCents: 0, amountCents: 150_000 }
    expect(receipt([line], { milestones: { 'ms-1': { id: 'ms-1', status: 'ACCEPTED', amountCents: 150_000 } } }).matched).toBe(true)
    expect(receipt([line], { milestones: { 'ms-1': { id: 'ms-1', status: 'DELIVERED', amountCents: 150_000 } } }).matched).toBe(false)
  })

  it('work an earlier receipt already holds, or one expense named twice, fails the duplicate check, and nobody may waive it', () => {
    const says = 'Helena Marsh’s expense of $250.00 is already on Tecwyn’s invoice TP-9, received Aug 10, 2026, so this invoice would owe it twice.'
    const expenseLine = { id: 'line-2', timesheetId: null, expenseId: 'ex-1', personName: 'Helena Marsh', hours: 0, rateCents: 0, amountCents: 25_000 }
    const approved = { 'ex-1': { id: 'ex-1', status: 'APPROVED', totalCents: 25_000 } }
    const held = receipt([expenseLine], { expenses: approved, heldElsewhere: says })
    expect(held.checks.find((c) => c.code === 'DUPLICATE')).toMatchObject({ outcome: 'FAIL', overridable: false, reason: says })
    const twice = receipt([expenseLine, { ...expenseLine, id: 'line-3' }], { expenses: approved })
    expect(twice.checks.find((c) => c.code === 'DUPLICATE')!.outcome).toBe('FAIL')
  })

  it('a platform invoice with no caller sentences is matched exactly as before', () => {
    const r = receipt([hoursLine(40)])
    expect(r.checks.find((c) => c.code === 'DUPLICATE')!.reason).toBe('No timesheet is billed more than once')
    expect(r.checks.find((c) => c.code === 'PERIOD')!.reason).toBe('All work was done in the period being billed')
  })
})

describe('Exceptions on a typed-in receipt describe one total', () => {
  const waiver = (code: string, totalCentsAtOverride: number) => ({
    code, reason: 'Order being topped up this week', byName: 'Dana Whitfield', at: NOW, totalCentsAtOverride,
    // Seconded by a different person (M4); an over-bill with no second waits.
    second: { byId: 'dana', secondById: 'raj' },
  })

  it('a difference the paying team waives with a reason stands while the receipt is for the total it was waived at', () => {
    const w = liveWaivers([waiver('PO_BALANCE', 448_400)], 448_400, 'USD')
    expect(w.live.map((x) => x.code)).toEqual(['PO_BALANCE'])
    expect(w.voided).toBeNull()
  })

  it('the waiver dies if the total changes, and the sentence says what it was for and what the receipt is now', () => {
    const w = liveWaivers([waiver('PO_BALANCE', 448_400)], 472_000, 'USD')
    expect(w.live).toEqual([])
    expect(w.voided).toBe(
      'The exception Dana Whitfield recorded was for $4,484.00; the receipt is now $4,720.00, so it no longer covers it. Record the exception again if it still stands.'
    )
  })

  it('a waiver on an invoice a supplier sent here is void once its total changes too, and the sentence says what it was for and what the invoice is now', () => {
    const w = liveWaivers([waiver('QUANTITY', 480_000)], 1_200_000, 'USD', 'invoice')
    expect(w.live).toEqual([])
    expect(w.voided).toBe(
      'The exception Dana Whitfield recorded was for $4,800.00; the invoice is now $12,000.00, so it no longer covers it. Record the exception again if it still stands.'
    )
    expect(liveWaivers([waiver('QUANTITY', 480_000)], 480_000, 'USD', 'invoice').live.map((x) => x.code)).toEqual(['QUANTITY'])
  })

  it('a waiver on the rate, a week nobody accepted, the same work twice or a bare total is never honored, whatever a row says', () => {
    const w = liveWaivers(['PRICE', 'RECEIPT', 'DUPLICATE', 'AMOUNT', 'NO_SUCH_CHECK'].map((c) => waiver(c, 100)), 100, 'USD')
    expect(w.live).toEqual([])
  })
})

describe('The lines a clerk types in', () => {
  it('each line bills exactly one week, expense or milestone, and says so when it does not', () => {
    const none = readLines([{ amount: 100 }], 'USD')
    expect(none).toMatchObject({ ok: false, field: 'lines.0' })
    expect((none as any).says).toMatch(/^Line 1 must bill one thing: .* it names none\.$/)
    const two = readLines([{ timesheetId: 'a', expenseId: 'b', amount: 100, hours: 1, rateCents: 100 }], 'USD')
    expect((two as any).says).toMatch(/it names more than one\.$/)
  })

  it('a week’s line states the hours and the rate the supplier’s invoice states, and an expense or milestone line states only its amount', () => {
    expect(readLines([{ timesheetId: 'a', amount: 100 }], 'USD')).toMatchObject({ ok: false, field: 'lines.0.hours' })
    expect(readLines([{ timesheetId: 'a', hours: 40, amount: 4720 }], 'USD')).toMatchObject({ ok: false, field: 'lines.0.rateCents' })
    expect(readLines([{ timesheetId: 'a', hours: 40.123, rateCents: 11800, amount: 4720 }], 'USD')).toMatchObject({ ok: false, field: 'lines.0.hours' })
    expect(readLines([{ expenseId: 'e', hours: 2, amount: 250 }], 'USD')).toMatchObject({ ok: false, field: 'lines.0' })
  })

  it('an amount typed in whole currency is kept in minor units, and one typed in cents must be whole cents', () => {
    const r = readLines([{ expenseId: 'e', amount: 250.5 }, { timesheetId: 't', hours: 40, rateCents: 11_800, amountCents: 472_000 }], 'USD')
    expect(r).toMatchObject({ ok: true })
    expect((r as any).lines.map((l: any) => l.amountCents)).toEqual([25_050, 472_000])
    expect(readLines([{ expenseId: 'e', amountCents: 250.5 }], 'USD')).toMatchObject({ ok: false, field: 'lines.0.amountCents' })
    // Yen have no minor unit: 2,500 yen is 2,500.
    expect((readLines([{ expenseId: 'e', amount: 2500 }], 'JPY') as any).lines[0].amountCents).toBe(2500)
  })

  it('a receipt with no lines is a total, checked on its amount as before', () => {
    expect(readLines(undefined, 'USD')).toBeNull()
    expect(readLines([], 'USD')).toBeNull()
  })
})

describe('The Accounts payable screen offers on an invoice receipt only what its route would allow, in the route’s own sentences', () => {
  const PAYS: ReaderRole = { mayRecord: true, recordSays: null, mayWaive: true, waiveSays: null, mayPay: true, paySays: null }
  const READS: ReaderRole = {
    mayRecord: false, recordSays: 'Recording what a supplier has invoiced belongs to whoever pays them.',
    mayWaive: false, waiveSays: 'Recording an exception is a decision to pay something that did not match, so it belongs to AP & Payroll at Computer Systems, who pays invoices.',
    mayPay: false, paySays: 'Recording a payment is not part of your role.',
  }
  const held = (over: Partial<ReceiptFacts> = {}): ReceiptFacts => ({
    number: 'CE-HM-L1', vendorName: 'Tecwyn', status: 'DISPUTED', currency: 'USD',
    totalCents: 495_600, paidCents: 0, paymentCount: 0, inRun: null,
    checks: [
      { code: 'QUANTITY', outcome: 'FAIL', reason: 'Helena Marsh: billed 42h, approved 40h', name: 'The hours billed are the hours signed' },
      { code: 'PRICE', outcome: 'PASS', reason: 'Every rate is the agreed rate' },
    ],
    hard: null, waivers: [], ...over,
  })
  const refusedGate = { ok: false, says: 'Tecwyn’s invoice CE-HM-L1 for $4,956.00 does not pass the check now: Helena Marsh: billed 42h, approved 40h.' }

  it('a held invoice receipt offers Waive with a reason only on a check somebody may waive, and only to a role that pays', () => {
    const d = receiptDoors(held(), PAYS, refusedGate)
    expect(d.failing).toEqual([
      expect.objectContaining({ code: 'QUANTITY', reason: 'Helena Marsh: billed 42h, approved 40h', waivable: true, waive: { offered: true, says: null } }),
    ])
    // Pay is not drawn while the check refuses it, and the gate's own sentence is said instead.
    expect(d.pay).toEqual({ offered: false, says: refusedGate.says })
  })

  it('a check nobody may waive is shown failing in its own sentence with no Waive button, and says nobody can wave it through', () => {
    const d = receiptDoors(held({ checks: [{ code: 'PRICE', outcome: 'FAIL', reason: 'Helena Marsh: billed at $125.00, agreed $118.00' }] }), PAYS, refusedGate)
    expect(d.failing[0]).toMatchObject({ code: 'PRICE', reason: 'Helena Marsh: billed at $125.00, agreed $118.00', waivable: false, waive: { offered: false, says: NOBODY_WAIVES } })
    expect(NOBODY_WAIVES).toBe('Nobody can wave this through.')
  })

  it('to a role that does not pay, the screen names who may waive and who may pay instead of drawing the buttons', () => {
    const d = receiptDoors(held(), READS, { ok: true })
    expect(d.failing[0].waive).toEqual({ offered: false, says: READS.waiveSays })
    expect(d.pay).toEqual({ offered: false, says: READS.paySays })
    expect(d.cancel).toEqual({ offered: false, says: READS.recordSays })
  })

  it('an invoice receipt that passes is offered Pay and Cancel to the role that pays', () => {
    const d = receiptDoors(held({ status: 'RECEIVED', checks: [] }), PAYS, { ok: true })
    expect(d.pay).toEqual({ offered: true, says: null })
    expect(d.cancel).toEqual({ offered: true, says: null })
    expect(d.failing).toEqual([])
  })

  it('an invoice receipt with money paid on it offers no Cancel, and says money that went out is undone with the supplier', () => {
    const d = receiptDoors(held({ status: 'APPROVED', paidCents: 100_000, paymentCount: 1 }), PAYS, { ok: true })
    expect(d.cancel).toEqual({
      offered: false,
      says: '$1,000.00 has been paid on Tecwyn’s invoice CE-HM-L1, so it is not cancelled. Money that went out is undone with Tecwyn, not by taking the receipt off the record.',
    })
  })

  it('an invoice receipt in a payment run waiting to be released offers no Cancel until the run is cancelled', () => {
    const d = receiptDoors(held({ inRun: { status: 'APPROVED' } }), PAYS, refusedGate)
    expect(d.cancel.offered).toBe(false)
    expect(d.cancel.says).toBe('Tecwyn’s invoice CE-HM-L1 is in a payment run that is approved and waiting to be released. Cancel the run first, then this receipt.')
  })

  it('a waived difference names who waived it and why, the total it was waived at, and that it no longer covers the receipt if the total changes', () => {
    const at = new Date('2026-10-18T15:00:00Z')
    const w = { code: 'QUANTITY', reason: 'Two hours of handover the client asked for in writing.', byName: 'Dana Park', at, totalCentsAtOverride: 495_600, second: { byId: 'dana', secondById: 'raj' } }
    const live = receiptDoors(held({ status: 'RECEIVED', waivers: [w] }), PAYS, { ok: true })
    expect(live.waivers[0]).toMatchObject({ live: true, byName: 'Dana Park' })
    expect(live.waivers[0].says).toBe(
      'Waived by Dana Park on Oct 18, 2026, at $4,956.00: “Two hours of handover the client asked for in writing.” It no longer covers this invoice receipt if the total changes.'
    )
    const stale = receiptDoors(held({ totalCents: 483_800, waivers: [w] }), PAYS, refusedGate)
    expect(stale.waivers[0].live).toBe(false)
    expect(stale.waivers[0].says).toBe(
      'Waived by Dana Park on Oct 18, 2026, at $4,956.00: “Two hours of handover the client asked for in writing.” The invoice receipt is now $4,838.00, so it no longer covers it.'
    )
    expect(stale.voidedWaiver).toMatch(/^The exception Dana Park recorded was for \$4,956\.00; the receipt is now \$4,838\.00/)
  })

  it('a paid or cancelled invoice receipt offers nothing to waive and nothing to pay', () => {
    for (const status of ['PAID', 'CANCELLED']) {
      const d = receiptDoors(held({ status, paidCents: status === 'PAID' ? 495_600 : 0, paymentCount: status === 'PAID' ? 1 : 0 }), PAYS, { ok: false, says: 'x' })
      expect(d.failing).toEqual([])
      expect(d.pay).toEqual({ offered: false, says: null })
    }
  })

  it('a paid invoice receipt says who paid whom, when, how and the reference', () => {
    expect(paymentSays({
      paidBy: 'Computer Systems', paidTo: 'Tecwyn', amountMinor: 495_600, currency: 'USD',
      at: new Date('2026-10-18T12:00:00Z'), method: 'Wire', reference: 'CS-8102', recordedBy: 'Dana Park',
    })).toBe('Computer Systems paid Tecwyn $4,956.00 on Oct 18, 2026 by Wire, reference CS-8102. Recorded by Dana Park.')
    expect(paymentSays({
      paidBy: 'Computer Systems', paidTo: 'Tecwyn', amountMinor: 100, currency: 'USD',
      at: new Date('2026-10-18T12:00:00Z'), method: null, reference: null, recordedBy: null,
    })).toBe('Computer Systems paid Tecwyn $1.00 on Oct 18, 2026.')
  })

  it('a line picked from an accepted week is filled with the hours accepted at the agreed rate, and its amount is the two multiplied, in whole cents', () => {
    expect(lineFromWeek({ timesheetId: 't', personName: 'Helena Marsh', weekOf: '2026-10-04', hoursAccepted: 38, rateMinor: 11_800 }))
      .toEqual({ hours: 38, rateMinor: 11_800, amountMinor: 448_400 })
    // 7.33 h at $133.33 is $977.3089, kept as $977.31.
    expect(lineFromWeek({ timesheetId: 't', personName: 'A', weekOf: '2026-10-04', hoursAccepted: 7.33, rateMinor: 13_333 })!.amountMinor).toBe(97_731)
    // A week whose rate changed inside it is not filled at one rate.
    expect(lineFromWeek({ timesheetId: 't', personName: 'A', weekOf: '2026-10-04', hoursAccepted: 40, rateMinor: null })).toBeNull()
    expect(toMinor('4,484.00', 'USD')).toBe(448_400)
    expect(toMinor('2500', 'JPY')).toBe(2500)
    expect(toMinor('', 'USD')).toBeNull()
    expect(toMinor('forty', 'USD')).toBeNull()
  })

  it('the screen says before saving when the lines do not add up to the total typed in', () => {
    expect(linesAgainstTotal([448_400, 25_000], 473_400, 'USD')).toBeNull()
    expect(linesAgainstTotal([448_400, 25_000], 472_000, 'USD')).toBe(
      'The lines add up to $4,734.00 and the total typed in is $4,720.00. Type the total and each line as the supplier’s invoice states them; a receipt whose lines do not add up is refused.'
    )
    expect(linesAgainstTotal([], 472_000, 'USD')).toBeNull()
  })
})

/**
 * The founder, 2026-10-19: a sub-vendor's overtime is priced on the
 * decision the client made when it signed the week, carried down the chain
 * the way the hours are; and on a cut week a sub-vendor's invoice loses
 * overtime first, the same as every bill. Which hours are overtime is the
 * client's; what each is worth is the pair's own line.
 *
 * Helena Marsh's week of August 2, 2026: Monday to Friday at nine hours,
 * forty-five in all. Northbend Athletic's line is forty, and Northbend
 * signed the five hours over it at double time on its own leg. Tecwyn
 * invoices Computer Systems at $100 an hour, and their own line says time
 * and a half.
 */
describe('A sub-vendor’s overtime is the client’s decision, at the pair’s own rate (2026-10-19)', () => {
  const TOP = { sellContractId: 'sc-northbend', clientCompanyId: 'co-northbend' }
  const days: Record<string, number> = {
    '2026-08-03': 9, '2026-08-04': 9, '2026-08-05': 9, '2026-08-06': 9, '2026-08-07': 9,
  }
  const decided = (over: Partial<DecisionRow> = {}): DecisionRow => ({
    sellContractId: TOP.sellContractId, weekOf: new Date('2026-08-02T00:00:00Z'), treatment: 'PREMIUM',
    appliedBps: 20_000, overtimeHours: 5, accrualBps: 10_000, afterHours: 40, decidedByCompanyId: TOP.clientCompanyId,
    ...over,
  })
  const RATE = 10_000
  const sheet = (rows: DecisionRow[]): PricedLine['timesheet'] => ({
    id: 'ts-ot', periodStart: new Date('2026-08-02T00:00:00Z'), periodEnd: new Date('2026-08-08T00:00:00Z'),
    totalHours: 45, days, leaveDays: {}, sellContractId: 'sc-tecwyn',
    overtimeDecisions: rows.map((r) => ({ ...r, accrualBps: r.accrualBps ?? 10_000 })),
    sellContract: { overtimeAfterHours: null, overtimeMultiplierBps: 15_000, billStraddle: 'START', requirement: null },
  } as PricedLine['timesheet'])
  const working = (rows: DecisionRow[], cut: { hours: number } | null = null, hours = 45) =>
    recompute(
      {
        hours, rateCents: RATE, amountCents: 0, sellContractId: null,
        sellContract: { overtimeAfterHours: null, overtimeMultiplierBps: 15_000, billStraddle: 'START', workOrder: null, requirement: null },
        timesheet: sheet(rows),
      },
      { start: new Date('2026-08-02T00:00:00Z'), end: new Date('2026-08-08T00:00:00Z'), label: '' },
      cut ? { hours: cut.hours, from: null, to: null } : null,
      carriedOvertime(rows, TOP, 15_000, 'Helena Marsh')
    )
  const receiptOf = (amountCents: number, premiumCents: number | null, approvedHours = 45, hours = 45) =>
    threeWayMatch({
      invoice: { id: 'vb-ot', totalCents: amountCents, periodStart: new Date('2026-08-02T00:00:00Z'), periodEnd: new Date('2026-08-08T00:00:00Z'), contractPeriod: null },
      lines: [{ id: 'line-ot', timesheetId: 'ts-ot', personName: 'Helena Marsh', hours, rateCents: RATE, amountCents, premiumCents }],
      timesheets: {
        'ts-ot': {
          id: 'ts-ot', status: 'APPROVED', approvedHours, contractRateCents: RATE,
          periodStart: new Date('2026-08-02T00:00:00Z'), periodEnd: new Date('2026-08-08T00:00:00Z'), alreadyBilledOnInvoiceId: null,
        },
      },
      po: null,
      poRequired: false,
    })

  it('a sub-vendor’s receipt prices as overtime exactly the hours the client’s signature decided, at the pair’s own rate', () => {
    const w = working([decided()])!
    // Five hours at half again of $100: the pair's time and a half, not
    // Northbend's double time on its own leg.
    expect(w.hours).toBe(45)
    expect(w.premiumCents).toBe(25_000)
    const r = receiptOf(45 * RATE + 25_000, w.premiumCents)
    expect(r.checks.find((c) => c.code === 'EXTENSION')!.outcome).toBe('PASS')
    expect(r.matched).toBe(true)
  })

  it('the client’s own choice of multiplier is a price on its own leg and never reaches the rung below', () => {
    const w = working([decided({ appliedBps: 20_000 })])!
    expect(w.premiumCents).not.toBe(5 * RATE)
    const atDouble = receiptOf(45 * RATE + 5 * RATE, w.premiumCents)
    expect(atDouble.checks.find((c) => c.code === 'EXTENSION')).toMatchObject({ outcome: 'FAIL', overridable: false })
  })

  it('a premium line for hours the client did not decide as overtime is refused', () => {
    // Computer Systems answered on Tecwyn's leg; Northbend answered nothing.
    const theirsOnly = [decided({ sellContractId: 'sc-tecwyn', decidedByCompanyId: 'co-computer-systems', appliedBps: 15_000 })]
    expect(carriedOvertime(theirsOnly, TOP, 15_000)).toMatchObject({ ok: true, decisions: [] })
    const w = working(theirsOnly)
    expect(w).toBeNull()
    const r = receiptOf(45 * RATE + 25_000, w?.premiumCents ?? null)
    expect(r.checks.find((c) => c.code === 'EXTENSION')).toMatchObject({ outcome: 'FAIL', overridable: false })
    expect(r.matched).toBe(false)
    // The same hours at the usual rate pass.
    expect(receiptOf(45 * RATE, w?.premiumCents ?? null).matched).toBe(true)
  })

  it('hours the client signed at the usual rate are no premium at any rung below it', () => {
    const w = working([decided({ treatment: 'SAME_RATE', appliedBps: 10_000 })])!
    expect(w.hours).toBe(45)
    expect(w.premiumCents).toBe(0)
  })

  it('hours the client banked as time off are billed by no rung below it now', () => {
    const w = working([decided({ treatment: 'TIME_OFF', appliedBps: 0 })])!
    expect(w.hours).toBe(40)
    expect(w.premiumCents).toBe(-5 * RATE)
  })

  it('an answer the end client gave on the leg the hours are filed on is still the client’s answer', () => {
    const onHoursLeg = [decided({ sellContractId: 'sc-tecwyn' })]
    expect(clientsDecisions(onHoursLeg, TOP)).toHaveLength(1)
    expect(working(onHoursLeg)!.premiumCents).toBe(25_000)
  })

  it('where the client decided its weeks against two different overtime lines, nothing below it is priced on a guess', () => {
    const two = [decided(), decided({ weekOf: new Date('2026-08-09T00:00:00Z'), afterHours: 45 })]
    const c = carriedOvertime(two, TOP, 15_000, 'Helena Marsh')
    expect(c.ok).toBe(false)
    expect(!c.ok && c.says).toBe(
      'The client decided Helena Marsh’s overtime against two different overtime lines, so which hours are overtime on this invoice cannot be read, and the week is not priced on a guess.'
    )
    expect(carriedOvertime([decided()], null, 15_000).ok).toBe(false)
  })

  it('when fewer hours are accepted on a sub-vendor’s receipt, the cut comes off overtime first, as on any bill', () => {
    // Computer Systems accepted 43 of the 45: the two it did not accept
    // come off the five overtime hours, leaving 40 ordinary and 3 over.
    const w = working([decided()], { hours: 43 }, 43)!
    expect(w.hours).toBe(43)
    expect(w.premiumCents).toBe(3 * RATE * 0.5)
    const r = receiptOf(40 * RATE + 3 * RATE * 1.5, w.premiumCents, 43, 43)
    expect(r.matched).toBe(true)
    // The worker-pay rule (ordinary first) would have left all five over
    // the line, and a receipt priced that way fails the arithmetic.
    expect(receiptOf(38 * RATE + 5 * RATE * 1.5, w.premiumCents, 43, 43).checks.find((c) => c.code === 'EXTENSION')!.outcome).toBe('FAIL')
  })

  it('the worker’s own pay still cuts ordinary hours first where the paying firm keeps the week’s overtime, and its default is untouched', () => {
    const bands = payBands(days, {}, 40)
    const kept = payCut(bands, { hours: 43, from: null, to: null }, 40, 'KEEP_WEEK_OVERTIME')
    expect(kept.weeks[0]).toMatchObject({ regular: 38, over: 5 })
    const byDefault = payCut(bands, { hours: 43, from: null, to: null }, 40, 'ABOVE_THE_LINE')
    expect(byDefault.weeks[0]).toMatchObject({ regular: 40, over: 3 })
  })
})

describe('one expense billed at two rungs, each matched against its own payer’s acceptance (2026-10-19)', () => {
  // Helena Marsh's $250 train fare: Tecwyn bills Computer Systems, and
  // Computer Systems bills Northbend Athletic, each on its own line.
  const bill = (id: string, acceptedCents: number | null, amountCents = 25_000) => threeWayMatch({
    invoice: { id, totalCents: amountCents, periodStart: new Date('2026-09-01T00:00:00Z'), periodEnd: new Date('2026-09-30T00:00:00Z') },
    lines: [{ id: `${id}-l1`, timesheetId: null, expenseId: 'train', personName: 'Helena Marsh', hours: 0, rateCents: 0, amountCents }],
    timesheets: {},
    // The employer's column reads INVOICED once Tecwyn has billed it; the receipt is each payer's own acceptance.
    expenses: { train: { id: 'train', status: 'INVOICED', totalCents: 25_000, acceptedCents } },
    po: null,
    poRequired: false,
  })
  const outcome = (r: ReturnType<typeof threeWayMatch>, code: string) => r.checks.find((c) => c.code === code)!.outcome

  it('the employer’s bill of the same expense to the middle firm is a separate line and both pass their own check', () => {
    const toMiddle = bill('tp-bill', 25_000) // Computer Systems' acceptance
    const toClient = bill('cs-bill', 25_000) // Northbend's acceptance
    for (const r of [toMiddle, toClient]) {
      expect(outcome(r, 'RECEIPT')).toBe('PASS')
      // Not a duplicate of each other: one expense, two rungs, two lines.
      expect(outcome(r, 'DUPLICATE')).toBe('PASS')
    }
  })

  it('a rung’s bill for more than its own payer accepted fails, whatever the rung above accepted', () => {
    // Northbend accepted $240; Computer Systems billing it $250 has no receipt for that number.
    expect(outcome(bill('cs-bill', 24_000), 'RECEIPT')).toBe('FAIL')
    expect(outcome(bill('cs-bill', 24_000, 24_000), 'RECEIPT')).toBe('PASS')
    // And a payer that has not accepted it gives no receipt at all.
    expect(outcome(bill('cs-bill', null), 'RECEIPT')).toBe('FAIL')
  })
})
