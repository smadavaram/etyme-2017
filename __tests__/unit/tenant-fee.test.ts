import { describe, it, expect } from 'vitest'
import {
  flowFeeApplies, capForRate, cycle, firstChargedDay, chargedDays, clientCycleFee, supplierCycleFee,
  statementLines, totalFor, etymeInvoiceLineAllowed, absorbNow, creditNoteFor, paymentStep,
  mayApproveRefund, refundTargetValid, splitClientFee, railMatch, type FlowFact, type RateFact, type ConsultantSpan,
} from '@/lib/money/tenant-fee'

const D = (s: string) => new Date(`${s}T00:00:00Z`)
const PAID_IN_ETYME: FlowFact = { clientOnRecord: true, supplierOnRecord: true, issuedInEtyme: true, paymentMatchedInEtyme: true, invoiceStatus: 'PAID' }
const hourly = (dollars: number): RateFact => ({ rateCents: Math.round(dollars * 100), unit: 'HOUR', currency: 'USD' })
// A client activated long ago, so every day of cycle 12 is charged.
const OLD = D('2025-01-10')
const onSite = (...ids: string[]): ConsultantSpan[] => ids.map((contractorId) => ({ contractorId, from: D('2024-01-01'), to: null }))

describe('rule 8: only flow through Etyme carries a fee', () => {
  it('an invoice issued and paid in Etyme between two firms on the record carries a flow fee', () => {
    expect(flowFeeApplies(PAID_IN_ETYME)).toEqual({ applies: true })
  })
  it('flow invoiced outside Etyme carries no flow fee, only seats', () => {
    expect(flowFeeApplies({ ...PAID_IN_ETYME, issuedInEtyme: false })).toMatchObject({ applies: false })
  })
  it('a payment collected outside Etyme carries no flow fee', () => {
    expect(flowFeeApplies({ ...PAID_IN_ETYME, paymentMatchedInEtyme: false })).toMatchObject({ applies: false })
  })
  it('a client not on Etyme means no flow fee', () => {
    expect(flowFeeApplies({ ...PAID_IN_ETYME, clientOnRecord: false })).toMatchObject({ applies: false })
  })
})

describe('rule 3: the fee is charged on settlement only', () => {
  it('an issued but unpaid invoice carries no fee', () => {
    expect(flowFeeApplies({ ...PAID_IN_ETYME, invoiceStatus: 'ISSUED' })).toMatchObject({ applies: false })
  })
  it('a reported but unconfirmed payment carries no fee', () => {
    expect(flowFeeApplies({ ...PAID_IN_ETYME, invoiceStatus: 'REPORTED' })).toMatchObject({ applies: false })
  })
  it('the cap fills across the cycle’s settled payments, not per payment', () => {
    const r = clientCycleFee({ clientActivatedAt: OLD, cycleIndex: 23, consultants: onSite('a'), rates: { a: hourly(75) },
      settlements: [{ contractorId: 'a', cents: 600_000, currency: 'USD', on: D('2026-12-12') }, { contractorId: 'a', cents: 600_000, currency: 'USD', on: D('2026-12-20') }] })
    expect(r).toMatchObject({ ok: true, perContractor: [{ netCents: 1_200_000, capCents: 9900, feeCents: 9900 }] })
  })
  it('a refund inside the cycle frees cap room', () => {
    const r = clientCycleFee({ clientActivatedAt: OLD, cycleIndex: 23, consultants: onSite('a'), rates: { a: hourly(75) },
      settlements: [{ contractorId: 'a', cents: 1_200_000, currency: 'USD', on: D('2026-12-12') }, { contractorId: 'a', cents: -600_000, currency: 'USD', on: D('2026-12-20'), paymentSettledOn: D('2026-12-12'), paymentServiceOn: D('2026-12-12') }] })
    expect(r).toMatchObject({ ok: true, perContractor: [{ netCents: 600_000, feeCents: 6000 }] })
  })
  it('a refund dated after its cycle is counted in the cycle its payment settled in, so the invoiced cycle comes back as a $99 credit note', () => {
    const late = [{ contractorId: 'a', cents: 1_200_000, currency: 'USD', on: D('2026-11-15') }, { contractorId: 'b', cents: 1_200_000, currency: 'USD', on: D('2026-11-15') },
      { contractorId: 'c', cents: 1_200_000, currency: 'USD', on: D('2026-11-15') }, { contractorId: 'a', cents: -1_200_000, currency: 'USD', on: D('2026-12-20'), paymentSettledOn: D('2026-11-15'), paymentServiceOn: D('2026-11-15') }]
    const rates = { a: hourly(75), b: hourly(75), c: hourly(75) }
    const nov = clientCycleFee({ clientActivatedAt: OLD, cycleIndex: 22, consultants: onSite('a', 'b', 'c'), rates, settlements: late })
    expect(nov).toMatchObject({ ok: true, totalCents: 19900, subtotalCents: 19800 })
    const dec = clientCycleFee({ clientActivatedAt: OLD, cycleIndex: 23, consultants: onSite('a'), rates, settlements: late })
    expect(dec).toMatchObject({ ok: true, perContractor: [], totalCents: 19900 })
  })
  it('a refund in a later cycle never cancels the fee on a new payment in that cycle', () => {
    const r = clientCycleFee({ clientActivatedAt: OLD, cycleIndex: 23, consultants: onSite('a'), rates: { a: hourly(75) }, settlements: [
      { contractorId: 'a', cents: -1_200_000, currency: 'USD', on: D('2026-12-12'), paymentSettledOn: D('2026-11-20'), paymentServiceOn: D('2026-11-20') },
      { contractorId: 'a', cents: 1_200_000, currency: 'USD', on: D('2026-12-20') }] })
    expect(r).toMatchObject({ ok: true, perContractor: [{ netCents: 1_200_000, feeCents: 9900 }] })
  })
  it('a refund of a payment settled in the 60 free days frees nothing and leaves the fee on a chargeable payment', () => {
    // Activated Jan 15, day 61 is Mar 16. Mar 15 is free; Mar 20 is charged; the Mar 15 payment is refunded Mar 25.
    const s = [{ contractorId: 'a', cents: 1_000_000, currency: 'USD', on: D('2026-03-15') }, { contractorId: 'a', cents: 1_000_000, currency: 'USD', on: D('2026-03-20') },
      { contractorId: 'a', cents: -1_000_000, currency: 'USD', on: D('2026-03-25'), paymentSettledOn: D('2026-03-15'), paymentServiceOn: D('2026-03-15') }]
    expect(clientCycleFee({ clientActivatedAt: D('2026-01-15'), cycleIndex: 2, consultants: onSite('a'), rates: { a: hourly(75) }, settlements: s })).toMatchObject({ ok: true, subtotalCents: 9900 })
    expect(supplierCycleFee({ supplierActivatedAt: D('2026-01-15'), cycleIndex: 2, settlements: s })).toEqual({ ok: true, netCents: 1_000_000, feeCents: 20000 })
  })
  it('a refund that does not say when its payment settled is refused rather than netted against the wrong payment', () => {
    expect(clientCycleFee({ clientActivatedAt: OLD, cycleIndex: 23, consultants: onSite('a'), rates: { a: hourly(75) },
      settlements: [{ contractorId: 'a', cents: -100, currency: 'USD', on: D('2026-12-12') }] })).toMatchObject({ ok: false })
  })
  it('a refund after the cycle was invoiced comes back as a credit note, and the partner share with it', () => {
    expect(creditNoteFor({ invoicedFeeCents: 9900, creditedBeforeCents: 0, extraBilledBeforeCents: 0, recomputedFeeCents: 6000, partnerShareBpAtInvoice: 3000, partnerPaidCents: 2970, partnerReversedBeforeCents: 0 }))
      .toEqual({ ok: true, creditCents: 3900, partnerReversalCents: 1170, extraLine: null })
  })
  it('a credit note never adds a fee back: a refund that changes nothing credits nothing', () => {
    expect(creditNoteFor({ invoicedFeeCents: 19900, creditedBeforeCents: 0, extraBilledBeforeCents: 0, recomputedFeeCents: 19900, partnerShareBpAtInvoice: 3000, partnerPaidCents: 5970, partnerReversedBeforeCents: 0 })).toMatchObject({ creditCents: 0, partnerReversalCents: 0 })
  })
  it('three partial refunds never take back more than the partner was paid', () => {
    // A 15-cent fee at 30%: the partner was paid 5 cents. Three 5-cent credit notes give back 2, 1 and 2.
    const back: number[] = []
    for (let k = 0; k < 3; k++) {
      const r = creditNoteFor({ invoicedFeeCents: 15, creditedBeforeCents: 5 * k, extraBilledBeforeCents: 0, recomputedFeeCents: 15 - 5 * (k + 1), partnerShareBpAtInvoice: 3000, partnerPaidCents: 5, partnerReversedBeforeCents: back.reduce((a, b) => a + b, 0) })
      back.push(r.ok ? r.partnerReversalCents : -1)
    }
    expect(back.reduce((a, b) => a + b, 0)).toBe(5)
  })
  it('the partner gives back at the rate she was paid at, not today’s rate', () => {
    expect(creditNoteFor({ invoicedFeeCents: 9900, creditedBeforeCents: 0, extraBilledBeforeCents: 0, recomputedFeeCents: 0, partnerShareBpAtInvoice: 3000, partnerPaidCents: 2970, partnerReversedBeforeCents: 0 })).toMatchObject({ partnerReversalCents: 2970 })
  })
  it('a cycle that now owes more than was invoiced becomes an extra line on the next statement, labelled with its month', () => {
    expect(creditNoteFor({ invoicedFeeCents: 9900, creditedBeforeCents: 0, extraBilledBeforeCents: 0, recomputedFeeCents: 19900, partnerShareBpAtInvoice: 3000, partnerPaidCents: 2970, partnerReversedBeforeCents: 0, serviceMonth: '2026-12' }))
      .toEqual({ ok: true, creditCents: 0, partnerReversalCents: 0, extraLine: { cents: 10000, says: expect.stringContaining('2026-12') } })
  })
  it('a late payment with no month named is refused, because its extra line could not be labelled', () => {
    expect(creditNoteFor({ invoicedFeeCents: 9900, creditedBeforeCents: 0, extraBilledBeforeCents: 0, recomputedFeeCents: 19900, partnerShareBpAtInvoice: 0, partnerPaidCents: 0, partnerReversedBeforeCents: 0 })).toMatchObject({ ok: false })
  })
})

describe('rule 1 and rule 2: the worked example Sharath agreed', () => {
  const rates = { a: hourly(75), b: hourly(45), c: hourly(25) }
  const settlements = [
    { contractorId: 'a', cents: 1_200_000, currency: 'USD', on: D('2026-12-15') },
    { contractorId: 'b', cents: 720_000, currency: 'USD', on: D('2026-12-15') },
    { contractorId: 'c', cents: 400_000, currency: 'USD', on: D('2026-12-15') },
  ]
  const client = clientCycleFee({ clientActivatedAt: OLD, cycleIndex: 23, consultants: onSite('a', 'b', 'c'), rates, settlements })
  const lines1 = (absorb: boolean) => { const r = statementLines({ clientFeeCents: 19900, agencies: [{ agencyId: 'A', agencyFeeCents: 46400, absorb }] }); if (!r.ok) throw new Error(r.says); return r.lines }
  const agency = supplierCycleFee({ supplierActivatedAt: OLD, cycleIndex: 23, settlements })

  it('three contractors cap at $99, $49 and $25, and the $173 is raised to the $199 minimum', () => {
    expect(client).toMatchObject({ ok: true, subtotalCents: 17300, totalCents: 19900, raisedToMinimum: true })
  })
  it('the agency’s own 2% on $23,200 is $464', () => {
    expect(agency).toEqual({ ok: true, netCents: 2_320_000, feeCents: 46400 })
  })
  it('with absorb off, the client pays $199 and the agency $464', () => {
    const lines = lines1(false)
    expect([totalFor(lines, 'CLIENT'), totalFor(lines, 'AGENCY')]).toEqual([19900, 46400])
  })
  it('with absorb on, the client pays $0 and the agency $663, the client’s fee on its own line', () => {
    const lines = lines1(true)
    expect([totalFor(lines, 'CLIENT'), totalFor(lines, 'AGENCY')]).toEqual([0, 66300])
    expect(lines).toContainEqual(expect.objectContaining({ tenant: 'AGENCY', kind: 'CLIENT_FEE_ABSORBED', cents: 19900 }))
  })
  it('absorb is never a flat 3%: $696 is not what the agency pays', () => {
    expect(totalFor(lines1(true), 'AGENCY')).not.toBe(69600)
  })
  it('a client with two agencies where one absorbs is refused until each agency’s slice is worked out', () => {
    expect(statementLines({ clientFeeCents: 19900, agencies: [{ agencyId: 'A', agencyFeeCents: 100, absorb: true }, { agencyId: 'B', agencyFeeCents: 100, absorb: false }] })).toMatchObject({ ok: false })
  })
  it('an agency that absorbs pays only its own slice of the client fee, and the client pays the rest', () => {
    const r = statementLines({ clientFeeCents: 19900, slices: { A: 15000, B: 4900 }, agencies: [{ agencyId: 'A', agencyFeeCents: 100, absorb: true }, { agencyId: 'B', agencyFeeCents: 200, absorb: false }] })
    expect(r.ok && [totalFor(r.lines, 'CLIENT'), totalFor(r.lines, 'AGENCY', 'A'), totalFor(r.lines, 'AGENCY', 'B')]).toEqual([4900, 15100, 200])
  })
  it('slices that do not add up to the client fee are refused', () => {
    expect(statementLines({ clientFeeCents: 19900, slices: { A: 15000, B: 4800 }, agencies: [{ agencyId: 'A', agencyFeeCents: 0, absorb: true }, { agencyId: 'B', agencyFeeCents: 0, absorb: false }] })).toMatchObject({ ok: false })
  })
  it('a client with two agencies and no absorb pays its fee once, and each agency pays only its own 2%', () => {
    const r = statementLines({ clientFeeCents: 19900, agencies: [{ agencyId: 'A', agencyFeeCents: 100, absorb: false }, { agencyId: 'B', agencyFeeCents: 200, absorb: false }] })
    expect(r.ok && [totalFor(r.lines, 'CLIENT'), totalFor(r.lines, 'AGENCY', 'A'), totalFor(r.lines, 'AGENCY', 'B')]).toEqual([19900, 100, 200])
  })
  it('the absorb choice now is the ledger entry with the highest sequence, and off where none exists', () => {
    expect(absorbNow([{ seq: 2, absorb: false }, { seq: 3, absorb: true }, { seq: 1, absorb: true }])).toBe(true)
    expect(absorbNow([])).toBe(false)
  })
})

describe('the minimum', () => {
  it('a cycle after the client’s day 60 with an active consultant and no settled payment carries the $199 minimum', () => {
    expect(clientCycleFee({ clientActivatedAt: OLD, cycleIndex: 23, consultants: onSite('a'), rates: {}, settlements: [] })).toMatchObject({ ok: true, totalCents: 19900 })
  })
  it('a cycle with no active consultant carries no minimum', () => {
    expect(clientCycleFee({ clientActivatedAt: OLD, cycleIndex: 23, consultants: [], rates: {}, settlements: [] })).toMatchObject({ ok: true, totalCents: 0 })
  })
  it('a consultant whose last day was a free day does not bring the minimum into a charged cycle', () => {
    // Activated Jan 15, day 61 is Mar 16; her last day is Mar 15.
    expect(clientCycleFee({ clientActivatedAt: D('2026-01-15'), cycleIndex: 2, consultants: [{ contractorId: 'a', from: D('2026-02-01'), to: D('2026-03-15') }], rates: {}, settlements: [] })).toMatchObject({ ok: true, minimumCents: 0, totalCents: 0 })
  })
  it('back pay for a contractor not on site in the month still earns its fee but does not bring the minimum', () => {
    expect(clientCycleFee({ clientActivatedAt: OLD, cycleIndex: 23, consultants: [], rates: { a: hourly(75) },
      settlements: [{ contractorId: 'a', cents: 500_000, currency: 'USD', on: D('2027-01-12'), serviceOn: D('2026-12-12') }] })).toMatchObject({ ok: true, subtotalCents: 5000, minimumCents: 0, totalCents: 5000 })
  })
  it('a payment for a contractor not on site in the cycle that names no service day is refused, never charged under the settlement month’s cap', () => {
    // She ended Dec 20; her last invoice settles Jan 15 with no service day. January must not carry a second cap for December work.
    expect(clientCycleFee({ clientActivatedAt: OLD, cycleIndex: 24, consultants: [{ contractorId: 'a', from: D('2026-06-01'), to: D('2026-12-20') }], rates: { a: hourly(75) },
      settlements: [{ contractorId: 'a', cents: 500_000, currency: 'USD', on: D('2027-01-15') }] })).toMatchObject({ ok: false })
  })
  it('inside the client’s 60 free days nothing is charged, minimum or fee', () => {
    const r = clientCycleFee({ clientActivatedAt: D('2026-12-01'), cycleIndex: 0, consultants: onSite('a', 'b'), rates: { a: hourly(75) },
      settlements: [{ contractorId: 'a', cents: 1_000_000, currency: 'USD', on: D('2026-12-20') }] })
    expect(r).toMatchObject({ ok: true, chargedDays: 0, totalCents: 0 })
  })
})

describe('rule 5: day 61, by the day, anchored on activation', () => {
  it('day 61 is sixty days after the activation day', () => {
    expect(firstChargedDay(D('2026-01-01')).toISOString().slice(0, 10)).toBe('2026-03-02')
  })
  it('the first charged cycle is prorated from day 61 to the cycle end', () => {
    // Activated Jan 15; day 61 is Mar 16; cycle 2 runs Mar 15 to Apr 14, 31 days, 30 charged.
    const c = cycle(D('2026-01-15'), 2)
    expect([c.start.toISOString().slice(0, 10), c.end.toISOString().slice(0, 10), c.days]).toEqual(['2026-03-15', '2026-04-14', 31])
    expect(chargedDays(D('2026-01-15'), c)).toBe(30)
    expect(clientCycleFee({ clientActivatedAt: D('2026-01-15'), cycleIndex: 2, consultants: onSite('a'), rates: {}, settlements: [] })).toMatchObject({ ok: true, minimumCents: 19258 })
  })
  it('a firm activated on the 31st is billed on the last day of a shorter month', () => {
    expect(cycle(D('2026-01-31'), 1).start.toISOString().slice(0, 10)).toBe('2026-02-28')
    expect(cycle(D('2026-01-31'), 2).start.toISOString().slice(0, 10)).toBe('2026-03-31')
    expect(cycle(D('2026-01-30'), 1).end.toISOString().slice(0, 10)).toBe('2026-03-29')
  })
  it('a firm activated on the 29th falls on February 29 in a leap year and February 28 otherwise', () => {
    expect(cycle(D('2027-01-29'), 1).start.toISOString().slice(0, 10)).toBe('2027-02-28')
    expect(cycle(D('2028-01-29'), 1).start.toISOString().slice(0, 10)).toBe('2028-02-29')
  })
  it('a payment settled before day 61 earns no fee even inside a charged cycle', () => {
    const r = clientCycleFee({ clientActivatedAt: D('2026-01-15'), cycleIndex: 2, consultants: onSite('a'), rates: { a: hourly(75) },
      settlements: [{ contractorId: 'a', cents: 1_000_000, currency: 'USD', on: D('2026-03-15') }] })
    expect(r).toMatchObject({ ok: true, subtotalCents: 0 })
  })
})

describe('rule 7: the band from a day or month rate', () => {
  it('a day rate converts at 8 hours a day for banding, even where the contract states other hours (decision 210)', () => {
    // $500 a day is $62.50 an hour at 8 hours: the $99 band, whatever hours the contract states.
    expect(capForRate({ rateCents: 50000, unit: 'DAY', currency: 'USD', statedHundredthsPerDay: 1000 })).toMatchObject({ ok: true, capCents: 9900, hundredths: 800 })
  })
  it('a day rate with no stated hours is divided by 8', () => {
    expect(capForRate({ rateCents: 48000, unit: 'DAY', currency: 'USD' })).toMatchObject({ ok: true, capCents: 9900 })
    expect(capForRate({ rateCents: 47999, unit: 'DAY', currency: 'USD' })).toMatchObject({ ok: true, capCents: 4900 })
  })
  it('a month rate is divided by 173.33 unrounded: $10,399.80 is exactly $60 and takes the higher band', () => {
    expect(capForRate({ rateCents: 1_039_980, unit: 'MONTH', currency: 'USD' })).toMatchObject({ ok: true, capCents: 9900 })
  })
  it('a month rate one cent under the line stays in the lower band, though it rounds to $60.00', () => {
    expect(capForRate({ rateCents: 1_039_979, unit: 'MONTH', currency: 'USD' })).toMatchObject({ ok: true, capCents: 4900 })
  })
  it('an hourly rate exactly on $30 takes the higher band', () => {
    expect(capForRate(hourly(30))).toMatchObject({ capCents: 4900 })
  })
  it('a contractor with no rate refuses the whole cycle rather than being guessed', () => {
    const r = clientCycleFee({ clientActivatedAt: OLD, cycleIndex: 23, consultants: onSite('a', 'b'), rates: { a: hourly(75) },
      settlements: [{ contractorId: 'a', cents: 100_000, currency: 'USD', on: D('2026-12-12') }, { contractorId: 'b', cents: 100_000, currency: 'USD', on: D('2026-12-12') }] })
    expect(r.ok).toBe(false)
  })
  it('a payment in rupees is never added to dollar fees', () => {
    const r = clientCycleFee({ clientActivatedAt: OLD, cycleIndex: 23, consultants: onSite('a'), rates: { a: hourly(75) },
      settlements: [{ contractorId: 'a', cents: 100_000, currency: 'INR', on: D('2026-12-12') }] })
    expect(r.ok).toBe(false)
  })
})

describe('rule 6: who says a payment is paid', () => {
  const refund = { recordedBy: { kind: 'PERSON' as const, personId: 'p1' }, requestedByPersonId: 'p3', approverPersonId: 'p2', paymentStatus: 'PAID', refundStatus: 'REQUESTED', refundCents: 100, paymentCents: 1000, alreadyRefundedCents: 0 }
  it('the payer cannot mark its own payment paid', () => {
    expect(paymentStep(null, { by: 'PAYER', act: 'MARK_PAID' }).ok).toBe(false)
  })
  it('an Owner’s report with a reference is reported, staff confirm it against bank proof, and then it is paid', () => {
    expect(paymentStep(null, { by: 'PAYER', act: 'REPORT', reference: 'ACH 0042', personId: 'owner' })).toEqual({ ok: true, to: 'REPORTED' })
    expect(paymentStep('REPORTED', { by: 'STAFF', act: 'CONFIRM', bankProof: 'statement-2026-12.pdf', personId: 'staff' }, 'owner')).toEqual({ ok: true, to: 'PAID' })
  })
  it('the person who reported a payment cannot also confirm it as staff', () => {
    expect(paymentStep('REPORTED', { by: 'STAFF', act: 'CONFIRM', bankProof: 'statement.pdf', personId: 'owner' }, 'owner').ok).toBe(false)
  })
  it('staff may confirm a wire nobody reported, against bank proof', () => {
    expect(paymentStep(null, { by: 'STAFF', act: 'CONFIRM', bankProof: 'bank line 2026-12-04', personId: 'staff' })).toEqual({ ok: true, to: 'PAID' })
  })
  it('staff cannot confirm without bank proof', () => {
    expect(paymentStep('REPORTED', { by: 'STAFF', act: 'CONFIRM', bankProof: ' ', personId: 'staff' }, 'owner').ok).toBe(false)
  })
  it('a rail match marks a payment paid', () => {
    expect(paymentStep(null, { by: 'RAIL', act: 'MATCH', railReference: 'evt_1' })).toEqual({ ok: true, to: 'PAID' })
  })
  it('the person who recorded a payment cannot approve its refund', () => {
    expect(mayApproveRefund({ ...refund, approverPersonId: 'p1' }).ok).toBe(false)
    expect(mayApproveRefund(refund).ok).toBe(true)
  })
  it('the person who asked for a refund cannot approve it', () => {
    expect(mayApproveRefund({ ...refund, requestedByPersonId: 'p2' }).ok).toBe(false)
  })
  it('a payment the rail matched can be refunded, by an approver who did not ask for it', () => {
    expect(mayApproveRefund({ ...refund, recordedBy: { kind: 'RAIL' } }).ok).toBe(true)
    expect(mayApproveRefund({ ...refund, recordedBy: { kind: 'RAIL' }, requestedByPersonId: 'p2' }).ok).toBe(false)
  })
  it('a refund past what is left of the payment is refused', () => {
    expect(mayApproveRefund({ ...refund, refundCents: 600, alreadyRefundedCents: 500 }).ok).toBe(false)
  })
  it('a refund is refused when what was refunded before or the payment is missing or negative', () => {
    expect(mayApproveRefund({ ...refund, refundCents: 500_000, alreadyRefundedCents: undefined as unknown as number }).ok).toBe(false)
    expect(mayApproveRefund({ ...refund, paymentCents: -1 }).ok).toBe(false)
    expect(mayApproveRefund({ ...refund, alreadyRefundedCents: -500 }).ok).toBe(false)
  })
  it('a refund of a payment only reported, never confirmed, or a refund already decided, is refused', () => {
    expect(mayApproveRefund({ ...refund, paymentStatus: 'REPORTED' }).ok).toBe(false)
    expect(mayApproveRefund({ ...refund, refundStatus: 'APPROVED' }).ok).toBe(false)
  })
  it('a refund names exactly one of an Etyme invoice or a client payment', () => {
    expect(refundTargetValid({ etymeInvoiceId: 'i' })).toBe(true)
    expect(refundTargetValid({ etymeInvoiceId: 'i', paymentId: 'p' })).toBe(false)
    expect(refundTargetValid({})).toBe(false)
  })
})

describe('rule 4: Etyme invoices fees only', () => {
  it('an Etyme invoice line never carries gross staffing money', () => {
    expect(etymeInvoiceLineAllowed('STAFFING_GROSS').ok).toBe(false)
    expect(etymeInvoiceLineAllowed('TIMESHEET').ok).toBe(false)
    expect(etymeInvoiceLineAllowed('CLIENT_FEE_ABSORBED').ok).toBe(true)
  })
  it('Etyme’s own fee and service lines already in use are allowed: seats, client fee, both flow sides, packages, consulting, royalties and tax', () => {
    for (const k of ['SEATS', 'CLIENT_FEE', 'FLOW_BUYER', 'FLOW_SELLER', 'CREDIT_PACKAGE', 'CREDIT_PACK', 'SERVICE', 'ROYALTY', 'TAX']) expect(etymeInvoiceLineAllowed(k).ok).toBe(true)
  })
})

describe('decision 191: the shared minimum, back pay and late payment', () => {
  const rates = { a: hourly(75), b: hourly(25) }
  it('a payment settled in January for December work counts in December, under December’s cap', () => {
    const s = [{ contractorId: 'a', cents: 1_200_000, currency: 'USD', on: D('2027-01-15'), serviceOn: D('2026-12-15') }]
    expect(clientCycleFee({ clientActivatedAt: OLD, cycleIndex: 23, consultants: onSite('a'), rates, settlements: s })).toMatchObject({ ok: true, subtotalCents: 9900 })
    expect(clientCycleFee({ clientActivatedAt: OLD, cycleIndex: 24, consultants: onSite('a'), rates, settlements: s })).toMatchObject({ ok: true, subtotalCents: 0 })
  })
  it('one $199 minimum per client is split between agencies by their share of settled payments', () => {
    const fee = clientCycleFee({ clientActivatedAt: OLD, cycleIndex: 23, consultants: onSite('a', 'b'), rates, settlements: [
      { contractorId: 'a', cents: 300_000, currency: 'USD', on: D('2026-12-15') }, { contractorId: 'b', cents: 100_000, currency: 'USD', on: D('2026-12-15') }] })
    if (!fee.ok) throw new Error(fee.says)
    // a: $30 fee, b: $10 fee; $159 top-up split 3:1.
    const r = splitClientFee({ fee, agencyOf: { a: 'A', b: 'B' }, agencyIds: ['A', 'B'], settlements: [] })
    expect(r).toEqual({ ok: true, slices: { A: 3000 + 11925, B: 1000 + 3975 } })
  })
  it('the slices always add to the client fee to the cent', () => {
    const fee = clientCycleFee({ clientActivatedAt: OLD, cycleIndex: 23, consultants: onSite('a', 'b'), rates, settlements: [
      { contractorId: 'a', cents: 100_000, currency: 'USD', on: D('2026-12-15') }, { contractorId: 'b', cents: 200_000, currency: 'USD', on: D('2026-12-15') }] })
    if (!fee.ok) throw new Error(fee.says)
    const r = splitClientFee({ fee, agencyOf: { a: 'A', b: 'B' }, agencyIds: ['A', 'B', 'C'], settlements: [] })
    expect(r.ok && Object.values(r.slices).reduce((t, v) => t + v, 0)).toBe(fee.totalCents)
    expect(r.ok && r.slices.C).toBe(0)
  })
  it('a minimum with nothing settled has no share to split by, and is refused', () => {
    const fee = clientCycleFee({ clientActivatedAt: OLD, cycleIndex: 23, consultants: onSite('a'), rates: {}, settlements: [] })
    if (!fee.ok) throw new Error(fee.says)
    expect(splitClientFee({ fee, agencyOf: {}, agencyIds: ['A', 'B'], settlements: [] })).toMatchObject({ ok: false })
  })
  it('a paid contractor with no supplying agency on the record is refused, never guessed', () => {
    const fee = clientCycleFee({ clientActivatedAt: OLD, cycleIndex: 23, consultants: onSite('a'), rates, settlements: [{ contractorId: 'a', cents: 100_000, currency: 'USD', on: D('2026-12-15') }] })
    if (!fee.ok) throw new Error(fee.says)
    expect(splitClientFee({ fee, agencyOf: {}, agencyIds: ['A'], settlements: [] })).toMatchObject({ ok: false })
  })
})

describe('B6: the rail marks paid only on a match', () => {
  const ask = { askedCents: 19900, askedCurrency: 'USD', paidCents: 19900, paidCurrency: 'USD', railReference: 'r-1' }
  it('a payment that arrives for the exact amount, currency and with a reference matches', () => {
    expect(railMatch(ask)).toEqual({ ok: true })
  })
  it('a short payment is left for staff', () => { expect(railMatch({ ...ask, paidCents: 19800 })).toMatchObject({ ok: false }) })
  it('a payment in another currency is left for staff, never converted', () => { expect(railMatch({ ...ask, paidCurrency: 'INR' })).toMatchObject({ ok: false }) })
  it('a payment with no rail reference is left for staff', () => { expect(railMatch({ ...ask, railReference: ' ' })).toMatchObject({ ok: false }) })
})

describe('billing findings of 2026-12-08: no fee vanishes, none is charged twice', () => {
  it('a slice of the client fee belonging to an agency not on the statement is refused, so no part of the fee is billed to nobody', () => {
    expect(statementLines({ clientFeeCents: 19900, slices: { A: 15000, B: 4000, C: 900 },
      agencies: [{ agencyId: 'A', agencyFeeCents: 0, absorb: true }, { agencyId: 'B', agencyFeeCents: 0, absorb: false }] })).toMatchObject({ ok: false })
  })
  it('an extra line already billed is never billed again when the month is worked out again', () => {
    expect(creditNoteFor({ invoicedFeeCents: 9900, creditedBeforeCents: 0, extraBilledBeforeCents: 10000, recomputedFeeCents: 19900, partnerShareBpAtInvoice: 0, partnerPaidCents: 0, partnerReversedBeforeCents: 0, serviceMonth: '2026-12' }))
      .toEqual({ ok: true, creditCents: 0, partnerReversalCents: 0, extraLine: null })
  })
  it('a second late payment bills only what it adds on top of the extra line already billed', () => {
    expect(creditNoteFor({ invoicedFeeCents: 9900, creditedBeforeCents: 0, extraBilledBeforeCents: 5000, recomputedFeeCents: 19900, partnerShareBpAtInvoice: 0, partnerPaidCents: 0, partnerReversedBeforeCents: 0, serviceMonth: '2026-12' }))
      .toMatchObject({ ok: true, extraLine: { cents: 5000 } })
  })
  it('a refund after an extra line was billed is never turned into another charge; its partner split waits for a ruling', () => {
    const r = creditNoteFor({ invoicedFeeCents: 9900, creditedBeforeCents: 0, extraBilledBeforeCents: 10000, recomputedFeeCents: 15000, partnerShareBpAtInvoice: 3000, partnerPaidCents: 2970, partnerReversedBeforeCents: 0, serviceMonth: '2026-12' })
    expect(r).toMatchObject({ ok: false })
  })
  it('a refund that names only the day its payment settled, not its service day, is refused rather than counted in the wrong month', () => {
    const s = [{ contractorId: 'a', cents: 1_200_000, currency: 'USD', on: D('2027-01-15'), serviceOn: D('2026-12-15') },
      { contractorId: 'a', cents: -1_200_000, currency: 'USD', on: D('2027-01-20'), paymentSettledOn: D('2027-01-15') }]
    expect(clientCycleFee({ clientActivatedAt: OLD, cycleIndex: 23, consultants: onSite('a'), rates: { a: hourly(75) }, settlements: s })).toMatchObject({ ok: false })
    expect(supplierCycleFee({ supplierActivatedAt: OLD, cycleIndex: 24, settlements: s })).toMatchObject({ ok: false })
  })
  it('a refund naming its payment’s service day reverses the fee in the service month', () => {
    const s = [{ contractorId: 'a', cents: 1_200_000, currency: 'USD', on: D('2027-01-15'), serviceOn: D('2026-12-15') },
      { contractorId: 'a', cents: -1_200_000, currency: 'USD', on: D('2027-01-20'), paymentServiceOn: D('2026-12-15') }]
    expect(clientCycleFee({ clientActivatedAt: OLD, cycleIndex: 23, consultants: onSite('a'), rates: { a: hourly(75) }, settlements: s })).toMatchObject({ ok: true, subtotalCents: 0 })
  })
  it('a contractor paid through two agencies in one cycle is refused, because how her one capped fee divides is not ruled', () => {
    const settlements = [{ contractorId: 'a', agencyId: 'A', cents: 300_000, currency: 'USD', on: D('2026-12-05') }, { contractorId: 'a', agencyId: 'B', cents: 300_000, currency: 'USD', on: D('2026-12-20') }]
    const fee = clientCycleFee({ clientActivatedAt: OLD, cycleIndex: 23, consultants: onSite('a'), rates: { a: hourly(75) }, settlements })
    if (!fee.ok) throw new Error(fee.says)
    expect(splitClientFee({ fee, agencyOf: { a: 'A' }, agencyIds: ['A', 'B'], settlements })).toMatchObject({ ok: false })
  })
  it('work done in the 60 free days and paid after them is refused until it is ruled, for the client fee and the supplier fee', () => {
    // Activated Jan 1, day 61 is Mar 2. Work Feb 20, settled Mar 10.
    const s = [{ contractorId: 'a', cents: 1_000_000, currency: 'USD', on: D('2026-03-10'), serviceOn: D('2026-02-20') }]
    expect(clientCycleFee({ clientActivatedAt: D('2026-01-01'), cycleIndex: 2, consultants: onSite('a'), rates: { a: hourly(75) }, settlements: s })).toMatchObject({ ok: false })
    expect(supplierCycleFee({ supplierActivatedAt: D('2026-01-01'), cycleIndex: 2, settlements: s })).toMatchObject({ ok: false })
  })
})
