import { describe, it, expect } from 'vitest'
import { balance, wellFormed, onAcceptance, onSupplierInvoice, onPayrollRelease, onInvoice, onReceipt, onCreditNote, onPayment, DEFAULT_ACCOUNTS, type Entry } from '@/lib/gl'
import { bookingFor } from '@/lib/money/ledger-events'
import { acceptanceBookings, bookedOn, type PostingLite, type AcceptanceContext } from '@/lib/money/acceptance-journal'
import { lineOfPosting } from '@/lib/money/ledger-views'
import { ownerFigures, grirFrom, ownerFlags, type LineRow } from '@/lib/money/ledger-views'
import { BOOKS_STATS, JOURNAL_COLUMNS, SOURCE_WORD, marginSays } from '@/app/dashboard/reports/books-words'
import { monthOf } from '@/app/api/ap/books'

/**
 * Records 196 and 197: delivery (COGS) on the sales side, GR/IR on the PO
 * side, and every posting carrying its assignment.
 *
 * The chain in these sentences: Corvane (client) buys Ana's hours from a
 * prime at $100 an hour; the prime buys her from a sub at $80; the sub
 * employs her on W-2 at $60.
 */

const WEEK = new Date('2026-12-06T00:00:00.000Z')
const posting = (over: Partial<PostingLite>): PostingLite => ({
  id: 'p1', companyId: 'prime', kind: 'PAY', txAmountCents: -3_200_00, txCurrency: 'USD', postedAt: WEEK,
  says: '40 hours accepted', source: 'TIMESHEET', sourceId: 'sig-1', reversalOfId: null, projectOrderId: 'order-prime',
  personId: 'ana', clientCompanyId: 'corvane', sellContractId: 'sell-prime', buyContractId: 'buy-prime', ...over,
})
/** The one entry a posting books in the books named (the first, where unnamed). */
const acceptanceBooking = (p: PostingLite, ctx: AcceptanceContext, firm?: string) => {
  const all = acceptanceBookings(p, ctx)
  return (firm ? all.find((b) => b.companyId === firm) : all[0]) ?? null
}
const line = (e: Entry, code: string) => e.lines.find((l) => l.accountCode === code)
const rows = (e: Entry, currency = 'USD'): LineRow[] => e.lines.map((l) => ({ code: l.accountCode, debitCents: l.debitCents, creditCents: l.creditCents, currency }))

describe('a week accepted books delivery on the sales side and a goods receipt on the PO side', () => {
  it('a full week accepted by the client books a goods receipt in the client’s books: contract labor against GR/IR at the PO rate times the hours', () => {
    const b = acceptanceBooking(posting({ id: 'rev-1', companyId: 'prime', kind: 'REVENUE', txAmountCents: 4_000_00 }), { role: 'CLIENT_APPROVAL', ownPayroll: false }, 'corvane')!
    expect(b.companyId).toBe('corvane')
    expect(line(b.entry, '5050')).toMatchObject({ debitCents: 4_000_00 })
    expect(line(b.entry, '2160')).toMatchObject({ creditCents: 4_000_00 })
    expect(b.sourceId).toBe('gr:rev-1')
  })

  it('the prime’s acceptance of hours from its sub books contract labor against GR/IR on its buy line, never on the sales order', () => {
    const b = acceptanceBooking(posting({}), { role: 'PASS_THROUGH', ownPayroll: false })!
    expect(b.companyId).toBe('prime')
    expect(line(b.entry, '5050')).toMatchObject({ debitCents: 3_200_00 })
    expect(line(b.entry, '2160')).toMatchObject({ creditCents: 3_200_00 })
    expect(b.projectOrderId).toBeNull()
    expect(b.personId).toBe('ana')
  })

  it('the employer’s acceptance of its own W-2 person books delivery against accrued wages, not GR/IR', () => {
    const b = acceptanceBooking(posting({ companyId: 'sub', txAmountCents: -2_400_00, buyContractId: 'payroll-sub' }), { role: 'EMPLOYER_ACCEPTANCE', ownPayroll: true })!
    expect(line(b.entry, '5000')).toMatchObject({ debitCents: 2_400_00 })
    expect(line(b.entry, '2150')).toMatchObject({ creditCents: 2_400_00 })
    expect(line(b.entry, '2160')).toBeUndefined()
  })

  it('a partial week accepted posts only the accepted hours, at the same rate', () => {
    const full = acceptanceBooking(posting({ txAmountCents: -3_200_00 }), { role: 'PASS_THROUGH', ownPayroll: false })!
    const partial = acceptanceBooking(posting({ txAmountCents: -2_560_00, says: '32 of 40 hours accepted' }), { role: 'PASS_THROUGH', ownPayroll: false })!
    expect(line(partial.entry, '2160')!.creditCents).toBe(2_560_00)
    expect(line(partial.entry, '2160')!.creditCents / 32).toBe(line(full.entry, '2160')!.creditCents / 40)
  })

  it('a seller’s revenue is earned at approval: unbilled revenue against revenue, in the seller’s books, at hours times the sales order rate', () => {
    const b = acceptanceBooking(posting({ id: 'rev-sub', companyId: 'sub', kind: 'REVENUE', txAmountCents: 3_200_00 }), { role: 'PASS_THROUGH', ownPayroll: false })!
    expect(b).toMatchObject({ companyId: 'sub', source: 'TIMESHEET', sourceId: 'rev-sub', projectOrderId: 'order-prime' })
    expect(line(b.entry, '1150')).toMatchObject({ debitCents: 3_200_00 })
    expect(line(b.entry, '4000')).toMatchObject({ creditCents: 3_200_00 })
  })

  it('the client’s approval books the top seller’s revenue and the client’s goods receipt, each in its own books', () => {
    const all = acceptanceBookings(posting({ id: 'rev-1', kind: 'REVENUE', txAmountCents: 4_000_00 }), { role: 'CLIENT_APPROVAL', ownPayroll: false })
    expect(all.map((b) => [b.companyId, b.sourceId])).toEqual([['prime', 'rev-1'], ['corvane', 'gr:rev-1']])
  })

  it('a firm in the middle posts both its sell line and its buy line for the same week', () => {
    const sold = acceptanceBooking(posting({ id: 'rev-1', kind: 'REVENUE', txAmountCents: 4_000_00 }), { role: 'CLIENT_APPROVAL', ownPayroll: false }, 'prime')!
    const bought = acceptanceBooking(posting({}), { role: 'PASS_THROUGH', ownPayroll: false })!
    const [f] = ownerFigures([...rows(sold.entry), ...rows(bought.entry)])
    expect(f).toMatchObject({ earnedCents: 4_000_00, costCents: 3_200_00, marginCents: 800_00 })
  })

  it('a withdrawn approval reverses the unbilled revenue entry', () => {
    const r = acceptanceBooking(posting({ id: 'rr', kind: 'REVENUE', source: 'REVERSAL', reversalOfId: 'rev-1', txAmountCents: -4_000_00 }), { role: 'PASS_THROUGH', ownPayroll: false })!
    expect(r).toMatchObject({ companyId: 'prime', source: 'REVERSAL', reverses: { source: 'TIMESHEET', sourceId: 'rev-1' } })
    expect(line(r.entry, '4000')).toMatchObject({ debitCents: 4_000_00 })
    expect(line(r.entry, '1150')).toMatchObject({ creditCents: 4_000_00 })
  })

  it('revenue and cost are dated the day worked while that month is open', () => {
    expect(bookedOn(new Date('2026-11-30T00:00:00Z'), null)).toEqual(new Date('2026-11-30T00:00:00Z'))
    expect(bookedOn(new Date('2026-11-30T00:00:00Z'), new Date('2026-10-31T00:00:00Z'))).toEqual(new Date('2026-11-30T00:00:00Z'))
  })

  it('a day worked in a closed month is dated the first day of the first open month', () => {
    expect(bookedOn(new Date('2026-11-30T00:00:00Z'), new Date('2026-11-30T00:00:00Z'))).toEqual(new Date('2026-12-01T00:00:00Z'))
    expect(bookedOn(new Date('2026-10-12T00:00:00Z'), new Date('2026-11-30T00:00:00Z'))).toEqual(new Date('2026-12-01T00:00:00Z'))
    const b = acceptanceBookings(posting({ postedAt: new Date('2026-11-02T00:00:00Z') }), { role: 'PASS_THROUGH', ownPayroll: false }, new Date('2026-11-30T00:00:00Z'))[0]
    expect(b.entry.postedAt).toEqual(new Date('2026-12-01T00:00:00Z'))
  })

  it('a cost reads on its buy line in the journal, and revenue on its sell line', () => {
    expect(lineOfPosting({ sellContractId: 'sell-abc123', buyContractId: 'buy-xyz789' }, false)).toBe('PO line xyz789')
    expect(lineOfPosting({ sellContractId: 'sell-abc123', buyContractId: null }, false)).toBe('SO line abc123')
    expect(lineOfPosting({ sellContractId: 'sell-abc123', buyContractId: null }, true)).toBe('PO line abc123')
  })

  it('an overtime premium accepted goes to its own cost line', () => {
    const b = acceptanceBooking(posting({ kind: 'PREMIUM', txAmountCents: -300_00 }), { role: 'EMPLOYER_ACCEPTANCE', ownPayroll: true })!
    expect(line(b.entry, '5010')).toMatchObject({ debitCents: 300_00 })
  })

  it('employer burden is a margin estimate and books no journal entry: employer taxes wait for payroll release', () => {
    expect(acceptanceBooking(posting({ kind: 'BURDEN', txAmountCents: -200_00 }), { role: 'EMPLOYER_ACCEPTANCE', ownPayroll: true })).toBeNull()
  })
})

describe('a withdrawn acceptance is reversed, never edited', () => {
  it('a reversed approval books the same lines swapped and points at the entry it reverses', () => {
    const original = acceptanceBooking(posting({}), { role: 'PASS_THROUGH', ownPayroll: false })!
    const reversal = acceptanceBooking(posting({ id: 'rev-p1', source: 'REVERSAL', sourceId: 'p1', reversalOfId: 'p1', txAmountCents: 3_200_00 }), { role: 'PASS_THROUGH', ownPayroll: false })!
    expect(reversal.source).toBe('REVERSAL')
    expect(reversal.reverses).toEqual({ source: 'TIMESHEET', sourceId: 'p1' })
    expect(line(reversal.entry, '2160')).toMatchObject({ debitCents: 3_200_00 })
    expect(line(reversal.entry, '5050')).toMatchObject({ creditCents: 3_200_00 })
    const both = [...rows(original.entry), ...rows(reversal.entry)]
    expect(grirFrom(both)).toEqual([{ currency: 'USD', cents: 0 }])
  })

  it('a reversed client approval reverses the client’s goods receipt too', () => {
    const r = acceptanceBooking(posting({ id: 'rr', kind: 'REVENUE', source: 'REVERSAL', reversalOfId: 'rev-1', txAmountCents: -4_000_00 }), { role: 'CLIENT_APPROVAL', ownPayroll: false }, 'corvane')!
    expect(r.companyId).toBe('corvane')
    expect(r.reverses).toEqual({ source: 'TIMESHEET', sourceId: 'gr:rev-1' })
    expect(line(r.entry, '2160')).toMatchObject({ debitCents: 4_000_00 })
  })
})

describe('a supplier invoice clears GR/IR and puts any difference on a named variance', () => {
  it('an invoice for exactly the accepted hours clears GR/IR and owes the supplier, with no variance', () => {
    const e = onSupplierInvoice({ postedAt: WEEK, ref: 'S-1', billedCents: 3_200_00, hoursBilledCents: 3_200_00, hoursBilled: 40, received: { cents: 3_200_00, hours: 40 } })
    expect(line(e, '2160')).toMatchObject({ debitCents: 3_200_00 })
    expect(line(e, '2100')).toMatchObject({ creditCents: 3_200_00 })
    expect(line(e, '5910')).toBeUndefined()
    expect(line(e, '5920')).toBeUndefined()
  })

  it('an invoice above the accepted hours books the extra hours as a quantity variance, never absorbed', () => {
    const e = onSupplierInvoice({ postedAt: WEEK, ref: 'S-2', billedCents: 3_600_00, hoursBilledCents: 3_600_00, hoursBilled: 45, received: { cents: 3_200_00, hours: 40 } })
    expect(line(e, '2160')).toMatchObject({ debitCents: 3_200_00 })
    expect(line(e, '5920')).toMatchObject({ debitCents: 400_00 })
    expect(line(e, '2100')).toMatchObject({ creditCents: 3_600_00 })
    expect(balance(e).balanced).toBe(true)
  })

  it('an invoice below the accepted hours credits the quantity variance', () => {
    const e = onSupplierInvoice({ postedAt: WEEK, ref: 'S-3', billedCents: 2_400_00, hoursBilledCents: 2_400_00, hoursBilled: 30, received: { cents: 3_200_00, hours: 40 } })
    expect(line(e, '5920')).toMatchObject({ creditCents: 800_00 })
    expect(line(e, '2100')).toMatchObject({ creditCents: 2_400_00 })
    expect(balance(e).balanced).toBe(true)
  })

  it('an invoice at a higher rate than the PO books the difference as a price variance', () => {
    const e = onSupplierInvoice({ postedAt: WEEK, ref: 'S-4', billedCents: 3_400_00, hoursBilledCents: 3_400_00, hoursBilled: 40, received: { cents: 3_200_00, hours: 40 } })
    expect(line(e, '5910')).toMatchObject({ debitCents: 200_00 })
    expect(line(e, '5920')).toBeUndefined()
  })

  it('a supplier invoice no longer moves accrued wages to accounts payable', () => {
    const b = bookingFor({ kind: 'RECEIPT_TYPED_IN', vendorBillId: 'v', payerCompanyId: 'prime', amountCents: 3_200_00, currency: 'USD', receivedAt: WEEK, receiptNumber: 'S-5' },
      { hoursBilledCents: 3_200_00, hoursBilled: 40, received: { cents: 3_200_00, hours: 40 } })
    expect(b.entry.lines.some((l) => l.accountCode === '2150')).toBe(false)
  })

  it('weeks with no goods receipt on the books go straight to contract labor and say so', () => {
    const e = onSupplierInvoice({ postedAt: WEEK, ref: 'S-6', billedCents: 1_000_00, hoursBilledCents: 1_000_00, hoursBilled: 10, received: null })
    expect(line(e, '5050')).toMatchObject({ debitCents: 1_000_00 })
    expect(line(e, '5050')!.memo).toMatch(/No goods receipt/)
  })
})

describe('bills, payments and credit notes', () => {
  it('a bill sent moves unbilled revenue to the receivable and never credits revenue a second time', () => {
    const b = bookingFor({ kind: 'BILL_SENT', invoiceId: 'inv-1', issuerCompanyId: 'prime', clientCompanyId: 'corvane', amountCents: 4_000_00, currency: 'USD', sentAt: WEEK, billNumber: 'B-1' })
    expect(b).toMatchObject({ companyId: 'prime', source: 'INVOICE', sourceId: 'inv-1', clientCompanyId: 'corvane' })
    expect(line(b.entry, '1100')).toMatchObject({ debitCents: 4_000_00 })
    expect(line(b.entry, '1150')).toMatchObject({ creditCents: 4_000_00 })
    expect(line(b.entry, '4000')).toBeUndefined()
  })

  it('a voided bill moves the receivable back to unbilled revenue, and revenue stays as earned', () => {
    const billed = onInvoice(4_000_00, WEEK, 'B-1')
    const voided = { ...billed, lines: billed.lines.map((l) => ({ ...l, debitCents: l.creditCents, creditCents: l.debitCents })) }
    const earned = acceptanceBooking(posting({ id: 'rev-1', kind: 'REVENUE', txAmountCents: 4_000_00 }), { role: 'PASS_THROUGH', ownPayroll: false })!.entry
    const [f] = ownerFigures([...rows(earned), ...rows(billed), ...rows(voided)])
    expect(f).toMatchObject({ earnedCents: 4_000_00, owedToYouCents: 0 })
  })

  it('a credit note takes revenue back from the receivable, never from unbilled', () => {
    const e = onCreditNote(500_00, WEEK, 'B-1', 'RATE')
    expect(line(e, '1100')).toMatchObject({ creditCents: 500_00 })
    expect(line(e, '1150')).toBeUndefined()
  })

  it('tax on a bill sent is owed to the state, never revenue', () => {
    const e = onInvoice(1_080_00, WEEK, 'B-2', 80_00)
    expect(line(e, '1150')).toMatchObject({ creditCents: 1_000_00 })
    expect(line(e, '2250')).toMatchObject({ creditCents: 80_00 })
  })

  it('a payment received debits the bank and clears the receivable', () => {
    const e = onReceipt(4_000_00, WEEK, 'B-1')
    expect(line(e, '1200')).toMatchObject({ debitCents: 4_000_00 })
    expect(line(e, '1100')).toMatchObject({ creditCents: 4_000_00 })
  })

  it('a credit note debits sales deductions and reduces the receivable', () => {
    const e = onCreditNote(400_00, WEEK, 'B-1', 'HOURS_DISPUTED')
    expect(line(e, '4900')).toMatchObject({ debitCents: 400_00 })
    expect(line(e, '1100')).toMatchObject({ creditCents: 400_00 })
  })

  it('a supplier payment clears accounts payable against the bank', () => {
    const e = onPayment(3_200_00, WEEK, 'S-1', '2100')
    expect(line(e, '2100')).toMatchObject({ debitCents: 3_200_00 })
    expect(line(e, '1200')).toMatchObject({ creditCents: 3_200_00 })
  })
})

describe('payroll release clears accrued wages and invents no tax', () => {
  it('a payroll release without the provider’s figures posts gross to payroll clearing and says so', () => {
    const b = bookingFor({ kind: 'PAYROLL_RELEASED', releaseKey: 'run-1:cand-1', employerCompanyId: 'sub', personId: 'ana', amountCents: 2_400_00, currency: 'USD', releasedAt: WEEK, label: 'Ana', provider: null })
    expect(b).toMatchObject({ companyId: 'sub', source: 'PAYROLL', personId: 'ana' })
    expect(line(b.entry, '2150')).toMatchObject({ debitCents: 2_400_00 })
    expect(line(b.entry, '2400')).toMatchObject({ creditCents: 2_400_00 })
    expect(b.entry.memo).toMatch(/has not returned/)
    expect(b.entry.lines.some((l) => ['2410', '2420', '2200', '5100'].includes(l.accountCode))).toBe(false)
  })

  it('a payroll release with the provider’s figures splits gross into net pay, withholdings and employer taxes', () => {
    const e = onPayrollRelease({ postedAt: WEEK, ref: 'Ana', grossCents: 2_400_00, provider: { netPayCents: 1_800_00, withholdingsCents: 600_00, employerTaxesCents: 184_00 } })
    expect(line(e, '2150')).toMatchObject({ debitCents: 2_400_00 })
    expect(line(e, '5100')).toMatchObject({ debitCents: 184_00 })
    expect(line(e, '2410')).toMatchObject({ creditCents: 1_800_00 })
    expect(line(e, '2420')).toMatchObject({ creditCents: 600_00 })
    expect(line(e, '2200')).toMatchObject({ creditCents: 184_00 })
    expect(balance(e).balanced).toBe(true)
  })
})

describe('month end and the two views', () => {
  it('the month-end GR/IR balance is the accepted hours not yet invoiced', () => {
    const received = acceptanceBooking(posting({}), { role: 'PASS_THROUGH', ownPayroll: false })!.entry
    const second = acceptanceBooking(posting({ id: 'p2', txAmountCents: -1_600_00 }), { role: 'PASS_THROUGH', ownPayroll: false })!.entry
    const invoiced = onSupplierInvoice({ postedAt: WEEK, ref: 'S-1', billedCents: 3_200_00, hoursBilledCents: 3_200_00, hoursBilled: 40, received: { cents: 3_200_00, hours: 40 } })
    expect(grirFrom([...rows(received), ...rows(second), ...rows(invoiced)])).toEqual([{ currency: 'USD', cents: 1_600_00 }])
  })

  it('the owner reads earned, cost, margin and what is owed both ways, with no debit or credit', () => {
    const delivered = acceptanceBooking(posting({}), { role: 'PASS_THROUGH', ownPayroll: false })!.entry
    const earned = acceptanceBooking(posting({ id: 'rev-1', kind: 'REVENUE', txAmountCents: 4_000_00 }), { role: 'CLIENT_APPROVAL', ownPayroll: false }, 'prime')!.entry
    const billed = onInvoice(4_000_00, WEEK, 'B-1')
    const [f] = ownerFigures([...rows(delivered), ...rows(earned), ...rows(billed)])
    expect(f).toMatchObject({ currency: 'USD', earnedCents: 4_000_00, costCents: 3_200_00, marginCents: 800_00, marginBps: 2_000, owedToYouCents: 4_000_00, deliveredNotInvoicedCents: 3_200_00 })
    expect(Object.keys(f).some((k) => /debit|credit/i.test(k))).toBe(false)
  })

  it('each currency is its own figure on the owner’s view, never added together', () => {
    const earned = (n: number) => acceptanceBooking(posting({ kind: 'REVENUE', txAmountCents: n }), { role: 'PASS_THROUGH', ownPayroll: false })!.entry
    const usd = rows(earned(1_000_00))
    const inr = rows(earned(50_000_00), 'INR')
    expect(ownerFigures([...usd, ...inr]).map((f) => [f.currency, f.earnedCents])).toEqual([['INR', 50_000_00], ['USD', 1_000_00]])
  })

  it('a margin under target is flagged as a badge, not a paragraph', () => {
    const [f] = ownerFigures([...rows(acceptanceBooking(posting({ kind: 'REVENUE', txAmountCents: 1_000_00 }), { role: 'PASS_THROUGH', ownPayroll: false })!.entry), ...rows(acceptanceBooking(posting({ txAmountCents: -950_00 }), { role: 'PASS_THROUGH', ownPayroll: false })!.entry)])
    expect(ownerFlags(f)).toEqual(['Margin under target'])
  })
})

describe('every entry balances and carries its assignment', () => {
  const all = (): { entry: Entry; assignment?: Record<string, unknown> }[] => {
    const acc = [
      acceptanceBooking(posting({}), { role: 'PASS_THROUGH', ownPayroll: false })!,
      acceptanceBooking(posting({ companyId: 'sub' }), { role: 'EMPLOYER_ACCEPTANCE', ownPayroll: true })!,
      ...acceptanceBookings(posting({ id: 'r', kind: 'REVENUE', txAmountCents: 4_000_00 }), { role: 'CLIENT_APPROVAL', ownPayroll: false }),
      acceptanceBooking(posting({ id: 'x', source: 'REVERSAL', reversalOfId: 'p1', txAmountCents: 3_200_00 }), { role: 'PASS_THROUGH', ownPayroll: false })!,
    ]
    return [
      ...acc.map((b) => ({ entry: b.entry, assignment: { firm: b.companyId, person: b.personId, period: b.entry.postedAt, source: b.sourceId } })),
      { entry: onSupplierInvoice({ postedAt: WEEK, ref: 'S', billedCents: 3_650_33, hoursBilledCents: 3_500_33, hoursBilled: 43.5, received: { cents: 3_200_00, hours: 40 } }) },
      { entry: onInvoice(4_000_00, WEEK, 'B', 1) },
      { entry: onCreditNote(1, WEEK, 'B', 'R') },
      { entry: onPayrollRelease({ postedAt: WEEK, ref: 'x', grossCents: 7, provider: null }) },
    ]
  }

  it('every entry balances, debits equal to credits, and is well formed', () => {
    for (const { entry } of all()) expect(wellFormed(entry), entry.memo).toEqual([])
  })

  it('every acceptance entry carries its assignment: firm, person, period and the posting it came from', () => {
    for (const { assignment } of all().filter((x) => x.assignment)) {
      expect(assignment!.firm).toBeTruthy()
      expect(assignment!.person).toBe('ana')
      expect(assignment!.period).toEqual(WEEK)
      expect(assignment!.source).toBeTruthy()
    }
    const sales = acceptanceBooking(posting({}), { role: 'PASS_THROUGH', ownPayroll: false })!
    expect(sales).toMatchObject({ companyId: 'prime', clientCompanyId: 'corvane', projectOrderId: null, personId: 'ana', sourceId: 'p1' })
  })

  it('every account an entry reaches is on the starting chart', () => {
    const known = new Set(DEFAULT_ACCOUNTS.map((a) => a.code))
    for (const { entry } of all()) for (const l of entry.lines) expect(known.has(l.accountCode), l.accountCode).toBe(true)
  })

  it('an acceptance of nothing books nothing', () => {
    expect(acceptanceBooking(posting({ txAmountCents: 0 }), { role: 'PASS_THROUGH', ownPayroll: false })).toBeNull()
  })

  it('a deliberately lopsided entry is refused before it is written', () => {
    const e = onAcceptance({ kind: 'DELIVERY_SUB', amountCents: 100, postedAt: WEEK, says: 'x' })
    e.lines[0].debitCents = 101
    expect(wellFormed(e).length).toBeGreaterThan(0)
  })
})

describe('the Books and Journal tabs show every field in plain words', () => {
  it('the Books tab shows earned, cost, margin, owed to you, owed to suppliers, accepted-not-invoiced and wages owed', () => {
    expect(BOOKS_STATS.map((s) => s.label)).toEqual(['Earned', 'Cost of the hours', 'Margin', 'Owed to you', 'You owe suppliers', 'Accepted, not invoiced yet', 'Wages owed'])
    expect(BOOKS_STATS.every((s) => !/debit|credit|GR\/IR/i.test(s.label))).toBe(true)
  })

  it('the margin reads as a share of what was earned, or says nothing was billed', () => {
    expect(marginSays(2_000)).toBe('20.0% of earned')
    expect(marginSays(null)).toBe('Nothing billed yet')
  })

  it('the Journal tab shows date, event, person, client, order, line, period, lines, amount and a balance check', () => {
    expect(JOURNAL_COLUMNS.map((c) => c.label)).toEqual(['Date', 'Event', 'Person', 'Client', 'Order', 'Line', 'Period', 'Lines', 'Amount', 'Check'])
    const row = {
      id: 'e', postedAt: '2026-12-06', source: 'TIMESHEET', memo: 'm', reverses: false, balanced: true,
      assignment: { firm: 'Prime', client: 'Corvane', order: 'Plant 4', line: 'PO line abc123', person: 'Ana', period: '2026-12' },
      lines: [
        { code: '5000', account: 'Consultant pay', debitCents: 100, creditCents: 0, currency: 'USD', memo: null },
        { code: '2160', account: 'GR/IR', debitCents: 0, creditCents: 100, currency: 'USD', memo: null },
      ],
    }
    expect(JOURNAL_COLUMNS.map((c) => c.value(row))).toEqual(['2026-12-06', 'Week accepted', 'Ana', 'Corvane', 'Plant 4', 'PO line abc123', '2026-12', 'Dr 5000 100; Cr 2160 100', 100, 'Balanced'])
  })

  it('every journal event has a plain name', () => {
    for (const s of ['TIMESHEET', 'REVERSAL', 'INVOICE', 'VENDOR_BILL', 'PAYMENT', 'PAYMENT_RUN', 'CREDIT_NOTE', 'PAYROLL']) expect(SOURCE_WORD[s]).toBeTruthy()
  })

  it('the month picker reads a calendar month and falls back to this month on anything else', () => {
    expect(monthOf('2026-11')).toMatchObject({ label: '2026-11', from: new Date('2026-11-01T00:00:00Z'), to: new Date('2026-12-01T00:00:00Z') })
    expect(monthOf('nonsense', new Date('2026-12-09T00:00:00Z')).label).toBe('2026-12')
  })
})
