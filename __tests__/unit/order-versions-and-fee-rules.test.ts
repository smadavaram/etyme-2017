import { describe, it, expect } from 'vitest'
import { supersede, versionOn, priceDays, splitByHours, retroLine, retroLines, sideFor, type OrderVersion } from '@/lib/money/order-versions'
import { feeRulesForFlow, ETYME_MSP_FEE_RULES, invalidRules, capUnder, backPayCountsTowardMinimum, type FeeRules } from '@/lib/money/fee-rules'
import { SEAT_TIERS, tierForSeats, seatMonthCharge, seatMonthPriceCents, seatTierWords, lifetimeCovers, IMPLEMENTATION_PRICING, isBillableSeat, PRICING } from '@/lib/money/pricing-flow'
import { proratedSeats } from '@/lib/money/billing-module'

// Decision 210: the requirements pack of 2026-12-10, §1 (tiers) and §2 (billing layers).
const D = (s: string) => new Date(`${s}T00:00:00.000Z`)
const so: OrderVersion = { id: 'so-1', side: 'SO', lineId: 'sell-1', rateCentsPerHour: 10_000, terms: 'Net 30', effectiveFrom: D('2026-11-01'), effectiveTo: null }
const po: OrderVersion = { id: 'po-1', side: 'PO', lineId: 'buy-1', rateCentsPerHour: 7_000, terms: 'Net 45', effectiveFrom: D('2026-11-01'), effectiveTo: null }

describe('a rate or terms change makes a new sales or purchase order version (decision 210)', () => {
  it('a rate change opens a new version from the change day and closes the old one on the prior day, nothing else changed', () => {
    const r = supersede(so, { newId: 'so-2', effectiveFrom: D('2026-12-10'), rateCentsPerHour: 11_000, terms: 'Net 30', reason: 'Annual raise' })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.closed).toEqual({ ...so, effectiveTo: D('2026-12-09') })
    expect(r.opened).toMatchObject({ id: 'so-2', side: 'SO', lineId: 'sell-1', rateCentsPerHour: 11_000, effectiveFrom: D('2026-12-10'), effectiveTo: null })
  })

  it('a version that is already closed is never changed again', () => {
    const r = supersede({ ...so, effectiveTo: D('2026-11-30') }, { newId: 'x', effectiveFrom: D('2026-12-10'), rateCentsPerHour: 1, terms: '', reason: 'r' })
    expect(r).toEqual({ ok: false, says: expect.stringContaining('closed on 2026-11-30') })
  })

  it('a change with no reason is refused in a sentence', () => {
    expect(supersede(po, { newId: 'po-2', effectiveFrom: D('2026-12-10'), rateCentsPerHour: 7_500, terms: 'Net 45', reason: ' ' })).toEqual({ ok: false, says: 'Give a reason for the change. It is kept on the purchase order.' })
  })

  it('a change dated on or before the version’s own start is refused', () => {
    expect(supersede(so, { newId: 'so-2', effectiveFrom: D('2026-11-01'), rateCentsPerHour: 11_000, terms: '', reason: 'r' }).ok).toBe(false)
  })

  it('the version governing a day is the one whose dates hold it', () => {
    const r = supersede(so, { newId: 'so-2', effectiveFrom: D('2026-12-10'), rateCentsPerHour: 11_000, terms: '', reason: 'r' })
    if (!r.ok) throw new Error(r.says)
    expect(versionOn([r.closed, r.opened], D('2026-12-09'))?.id).toBe('so-1')
    expect(versionOn([r.closed, r.opened], D('2026-12-10'))?.id).toBe('so-2')
    expect(versionOn([r.closed, r.opened], D('2026-10-31'))).toBeNull()
  })
})

describe('invoices draw from the sales order only, vendor payments from the purchase order only (decision 210)', () => {
  it('a customer invoice reads the SO side and a vendor payment the PO side', () => {
    expect(sideFor('CUSTOMER_INVOICE')).toBe('SO')
    expect(sideFor('VENDOR_PAYMENT')).toBe('PO')
  })

  it('a customer invoice handed a purchase order is refused', () => {
    expect(priceDays({ doc: 'CUSTOMER_INVOICE', versions: [po], days: [{ on: D('2026-11-02'), hundredths: 800 }] }))
      .toEqual({ ok: false, says: 'A customer invoice prices from the sales order only, never the purchase order.' })
  })

  it('a vendor payment handed a sales order is refused', () => {
    expect(priceDays({ doc: 'VENDOR_PAYMENT', versions: [so], days: [{ on: D('2026-11-02'), hundredths: 800 }] }).ok).toBe(false)
  })

  it('a day no version governs cannot be priced, and says which day', () => {
    expect(priceDays({ doc: 'CUSTOMER_INVOICE', versions: [so], days: [{ on: D('2026-10-30'), hundredths: 800 }] }))
      .toEqual({ ok: false, says: 'No sales order governs 2026-10-30, so that day cannot be priced.' })
  })
})

describe('a split week is prorated by hours (decision 210)', () => {
  it('32 hours in the old period and 8 in the new land 80/20 of a fixed amount', () => {
    expect(splitByHours(100_000, [3200, 800])).toEqual({ ok: true, cents: [80_000, 20_000] })
  })

  it('an uneven split still adds back to the whole, to the cent', () => {
    const r = splitByHours(10_000, [100, 100, 100])
    expect(r).toEqual({ ok: true, cents: [3334, 3333, 3333] })
  })

  it('a week with no hours cannot be split', () => {
    expect(splitByHours(10_000, [0, 0]).ok).toBe(false)
  })

  it('a week split by a rate change prices each day at the version governing it', () => {
    const r = supersede(so, { newId: 'so-2', effectiveFrom: D('2026-12-10'), rateCentsPerHour: 11_000, terms: '', reason: 'Raise' })
    if (!r.ok) throw new Error(r.says)
    const days = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11'].map((d) => ({ on: D(d), hundredths: 800 }))
    const p = priceDays({ doc: 'CUSTOMER_INVOICE', versions: [r.closed, r.opened], days })
    expect(p).toEqual({ ok: true, totalCents: 24 * 10_000 + 16 * 11_000, parts: [
      { versionId: 'so-1', hundredths: 2400, rateCentsPerHour: 10_000, amountCents: 240_000 },
      { versionId: 'so-2', hundredths: 1600, rateCentsPerHour: 11_000, amountCents: 176_000 },
    ] })
  })
})

describe('a retroactive change is an adjustment line, never an edit (decision 210)', () => {
  it('a retro raise on invoiced hours lands on the next statement, attributed to the service month and flagged with its reason', () => {
    expect(retroLine({ side: 'SO', serviceMonth: '2026-11', settledHundredths: 16_000, oldRateCentsPerHour: 10_000, newRateCentsPerHour: 10_500, reason: 'Raise agreed 2026-12-05, dated from 2026-11-01' }))
      .toEqual({ ok: true, line: { side: 'SO', landsOn: 'NEXT_STATEMENT', serviceMonth: '2026-11', cents: 80_000, reason: 'Raise agreed 2026-12-05, dated from 2026-11-01', ledgerFlag: 'RETRO_ADJUSTMENT', says: expect.stringContaining('service month 2026-11') } })
  })

  it('a retro cut is a credit line, never a change to the issued invoice', () => {
    const r = retroLine({ side: 'SO', serviceMonth: '2026-11', settledHundredths: 800, oldRateCentsPerHour: 10_000, newRateCentsPerHour: 9_000, reason: 'Rate corrected' })
    expect(r.ok && r.line?.cents).toBe(-8_000)
  })

  it('a retro change with no reason is refused', () => {
    expect(retroLine({ side: 'PO', serviceMonth: '2026-11', settledHundredths: 800, oldRateCentsPerHour: 1, newRateCentsPerHour: 2, reason: '' }))
      .toEqual({ ok: false, says: 'A retroactive change needs a reason. It is kept on the ledger.' })
  })

  it('a retro sell-side cut writes no purchase order line, so vendor pay is never cut backwards', () => {
    const r = retroLines({ serviceMonth: '2026-11', so: { settledHundredths: 16_000, oldRateCentsPerHour: 10_000, newRateCentsPerHour: 9_000, reason: 'Client cut' } })
    expect(r.ok && r.lines.map((l) => l.side)).toEqual(['SO'])
  })

  it('a recorded purchase order change settles as its own line in the next payment run', () => {
    const r = retroLines({ serviceMonth: '2026-11', po: { settledHundredths: 800, oldRateCentsPerHour: 7_000, newRateCentsPerHour: 7_500, reason: 'Supplier raise' } })
    expect(r.ok && r.lines).toEqual([expect.objectContaining({ side: 'PO', landsOn: 'NEXT_PAYMENT_RUN', cents: 4_000, ledgerFlag: 'RETRO_ADJUSTMENT' })])
  })

  it('a change that moves nothing writes no line', () => {
    expect(retroLine({ side: 'SO', serviceMonth: '2026-11', settledHundredths: 800, oldRateCentsPerHour: 100, newRateCentsPerHour: 100, reason: 'r' })).toEqual({ ok: true, line: null })
  })
})

describe('the fee applies only when an MSP runs the flow, by that MSP’s own rules (decision 210)', () => {
  const etyme = 'etyme-msp', other = 'other-msp'
  const theirs: FeeRules = { clientBp: 50, capBands: [{ atLeastCents: 0, capCents: 5_000 }], minimumCentsPerClient: 0, supplierBp: 100, chargedOn: 'CLIENT_INVOICE_PAID' }
  const book = new Map([[etyme, ETYME_MSP_FEE_RULES], [other, theirs]])

  it('Etyme’s 1% client, 2% supplier, $99/$49/$25 caps and $199 minimum are its own configuration', () => {
    expect(ETYME_MSP_FEE_RULES).toEqual({ clientBp: 100, supplierBp: 200, minimumCentsPerClient: 19_900, chargedOn: 'CLIENT_INVOICE_PAID',
      capBands: [{ atLeastCents: 6000, capCents: 9900 }, { atLeastCents: 3000, capCents: 4900 }, { atLeastCents: 0, capCents: 2500 }] })
  })

  it('a flow Etyme runs as the MSP carries Etyme’s rules', () => {
    expect(feeRulesForFlow({ mspCompanyId: etyme, rulesByMsp: book })).toEqual({ applies: true, mspCompanyId: etyme, rules: ETYME_MSP_FEE_RULES })
  })

  it('a flow another MSP runs carries that MSP’s own rules, never Etyme’s', () => {
    expect(feeRulesForFlow({ mspCompanyId: other, rulesByMsp: book })).toMatchObject({ applies: true, rules: theirs })
  })

  it('a flow with no MSP carries no fee', () => {
    expect(feeRulesForFlow({ mspCompanyId: null, rulesByMsp: book })).toEqual({ applies: false, why: 'No MSP runs this flow, so it carries no MSP fee.' })
  })

  it('an MSP that configured no fee charges none', () => {
    expect(feeRulesForFlow({ mspCompanyId: 'quiet', rulesByMsp: book }).applies).toBe(false)
  })

  it('a configuration with bands out of order is refused, never charged from', () => {
    expect(invalidRules({ ...theirs, capBands: [{ atLeastCents: 0, capCents: 1 }, { atLeastCents: 3000, capCents: 2 }] })).not.toBeNull()
  })

  it('a rate on a band boundary takes the higher band', () => {
    expect(capUnder(ETYME_MSP_FEE_RULES, 6000)).toBe(9900)
    expect(capUnder(ETYME_MSP_FEE_RULES, 5999)).toBe(4900)
    expect(capUnder(ETYME_MSP_FEE_RULES, 2999)).toBe(2500)
  })

  it('back pay counts toward the minimum only for days actually on site', () => {
    expect(backPayCountsTowardMinimum({ daysOnSiteInServiceMonth: 0 })).toBe(false)
    expect(backPayCountsTowardMinimum({ daysOnSiteInServiceMonth: 3 })).toBe(true)
  })
})

describe('tiers by team seats, no per-seat charge (decision 210, §1)', () => {
  it('Tier 1 is $49 up to 3 seats, Tier 2 $99 up to 10, Tier 3 $199 up to 25', () => {
    expect(SEAT_TIERS.map((t) => [t.name, t.maxSeats, t.priceCents])).toEqual([['Tier 1', 3, 4900], ['Tier 2', 10, 9900], ['Tier 3', 25, 19900]])
  })

  it('a seat count takes the smallest tier that holds it', () => {
    expect(tierForSeats(1)).toMatchObject({ ok: true, tier: { name: 'Tier 1' } })
    expect(tierForSeats(3)).toMatchObject({ ok: true, tier: { name: 'Tier 1' } })
    expect(tierForSeats(4)).toMatchObject({ ok: true, tier: { name: 'Tier 2' } })
    expect(tierForSeats(25)).toMatchObject({ ok: true, tier: { name: 'Tier 3' } })
  })

  // Decision 220 (Sharath via Pax, 2026-12-13): no Tier 4; past 25 a monthly firm stays on Tier 3 and pays $8 a seat past 25.
  it('there is no Tier 4: 26 seats stays on Tier 3, and the month is $199 plus $8 for the one seat past 25', () => {
    expect(tierForSeats(26)).toMatchObject({ ok: true, tier: { name: 'Tier 3' } })
    expect(seatMonthPriceCents(25)).toMatchObject({ ok: true, extraSeats: 0, cents: 19900 })
    expect(seatMonthPriceCents(26)).toMatchObject({ ok: true, extraSeats: 1, cents: 20700 })
    expect(seatMonthPriceCents(40)).toMatchObject({ ok: true, extraSeats: 15, cents: 31900 })
    expect(seatMonthCharge({ startedAt: D('2026-01-01'), monthStart: D('2026-04-01'), seats: 30 })).toMatchObject({ owed: true, amountCents: 23900 })
    expect(seatTierWords(30)).toBe('Tier 3, $239 a month ($199 for the first 25 seats, and $8 for each of the 5 past 25)')
  })

  it('a lifetime plan owes no seat month past 25 here: its cap is held where a seat is given', () => {
    expect(seatMonthCharge({ startedAt: D('2026-01-01'), monthStart: D('2026-04-01'), seats: 30, shape: 'LIFETIME' }).owed).toBe(false)
  })

  it('there is no per-seat price in the price book', () => {
    expect('seatCentsPerMonth' in PRICING).toBe(false)
  })

  it('a month of 7 seats after the free days owes the Tier 2 price, not seven times a seat price', () => {
    expect(seatMonthCharge({ startedAt: D('2026-01-01'), monthStart: D('2026-04-01'), seats: 7 })).toMatchObject({ owed: true, amountCents: 9900 })
  })

  it('a lifetime buyer owes nothing for seats and access, and lifetime never covers AI or implementation', () => {
    expect(seatMonthCharge({ startedAt: D('2026-01-01'), monthStart: D('2026-04-01'), seats: 7, shape: 'LIFETIME' }).owed).toBe(false)
    expect([lifetimeCovers('SEATS'), lifetimeCovers('ACCESS'), lifetimeCovers('AI'), lifetimeCovers('IMPLEMENTATION')]).toEqual([true, true, false, false])
  })

  it('implementation pricing is a hook with no number', () => {
    expect(IMPLEMENTATION_PRICING.priceCents).toBeNull()
    expect(IMPLEMENTATION_PRICING.shape).toBeNull()
  })

  it('workers, client contacts and viewers sit outside the seat count', () => {
    const on = D('2026-04-01')
    expect(isBillableSeat({ type: 'CONSULTANT', revokedAt: null, holdsWork: true }, on)).toBe(false)
    expect(isBillableSeat({ type: 'CLIENT_CONTACT', revokedAt: null, holdsWork: true }, on)).toBe(false)
    expect(isBillableSeat({ type: 'EMPLOYEE', revokedAt: null, holdsWork: true, roleName: 'Viewer' }, on)).toBe(false)
  })

  it('a firm that grows from 3 to 4 seats mid-month pays each tier for its own days', () => {
    // April has 30 days: 15 days at Tier 1 ($49) and 15 at Tier 2 ($99) = $74.00.
    expect(proratedSeats({ monthStart: D('2026-04-01'), startSeats: 3, changes: [{ day: 16, delta: 1 }] })).toMatchObject({ ok: true, amountCents: 7400 })
  })
})
