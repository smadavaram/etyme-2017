import { describe, it, expect, vi } from 'vitest'
import { createHmac } from 'node:crypto'
import {
  PRICING, PACKAGES, PUBLIC_WORDS_PENDING, isBillableSeat, countSeats, freeUntil, seatMonthCharge, flowCharges, bpOf,
  mayActOnCredits, linkStateFor, EMPTY_BALANCE_SAYS, TOP_UP_PATH,
} from '@/lib/money/pricing-flow'
import { createPaymentLink, signatureOk, paidChargeOf } from '@/lib/money/pay-link'
import { rateBpFor, meetsPayoutMinimum, selfReferral, AFFILIATE_TERMS, PAYOUT_MINIMUM_CENTS } from '@/lib/money/affiliate-commission'
import { writeActivation } from '@/lib/money/affiliate-registry'
import { askForSiteChange, aiEditsFor } from '@/lib/site-settings-ai'

/**
 * Decision 169: pricing, the complete flow. Every money figure here is
 * exact to the cent; every example is labeled as an example.
 */

const DAY = 86_400_000
const start = new Date('2026-01-01T00:00:00Z')

describe('seats (decision 169)', () => {
  const desk = { type: 'EMPLOYEE', revokedAt: null, holdsWork: true, onCompanyEmail: true }

  it('a worker off the firm’s own domain is never billed (ruling 2026-12-14)', () => {
    expect(isBillableSeat({ type: 'EMPLOYEE', revokedAt: null, holdsWork: false }, start)).toBe(false)
  })

  it('a consultant off the firm’s own domain is never a seat, whatever their role (ruling 2026-12-14)', () => {
    expect(isBillableSeat({ type: 'CONSULTANT', revokedAt: null, holdsWork: true }, start)).toBe(false)
  })

  it('admins and users at work today are seats; an ended seat is not', () => {
    expect(countSeats([desk, { ...desk, type: 'PARTNER' }, { ...desk, revokedAt: new Date(start.getTime() - DAY) }], start)).toBe(2)
  })

  it('60 free days, then the seat tier bills: 3 seats are Tier 1, $49 a month (decision 210)', () => {
    expect(freeUntil(start).toISOString()).toBe('2026-03-02T00:00:00.000Z')
    expect(seatMonthCharge({ startedAt: start, monthStart: new Date('2026-02-01T00:00:00Z'), seats: 3 })).toEqual({ owed: false, why: 'Inside the 60 free days.' })
    expect(seatMonthCharge({ startedAt: start, monthStart: new Date('2026-03-01T00:00:00Z'), seats: 3 }).owed).toBe(false)
    expect(seatMonthCharge({ startedAt: start, monthStart: new Date('2026-04-01T00:00:00Z'), seats: 3 })).toMatchObject({ owed: true, amountCents: 4900, seats: 3 })
  })

  it('a month with no team seats owes nothing', () => {
    expect(seatMonthCharge({ startedAt: start, monthStart: new Date('2026-06-01T00:00:00Z'), seats: 0 }).owed).toBe(false)
  })
})

describe('the flow charge (decision 175)', () => {
  it('flow is 1% from the client and 2% from the supplier on the settled amount, in its currency, to the cent', () => {
    // Example: a $10,000.00 invoice paid through Etyme: $100.00 from the client, $200.00 from the supplier.
    expect(flowCharges({ settledCents: 1_000_000, currency: 'usd' })).toMatchObject({ ok: true, currency: 'USD', buyerCents: 10000, sellerCents: 20000 })
    // Example: $1,234.56 → 1% is $12.3456 → $12.35; 2% is $24.6912 → $24.69.
    expect(flowCharges({ settledCents: 123456, currency: 'USD' })).toMatchObject({ ok: true, buyerCents: 1235, sellerCents: 2469 })
    // Example: 0.25 → half a cent rounds up to one cent.
    expect(bpOf(25, 200)).toBe(1)
    // Example: CA$500.00 → CA$5.00 from the client, CA$10.00 from the supplier.
    expect(flowCharges({ settledCents: 50000, currency: 'CAD' })).toMatchObject({ ok: true, currency: 'CAD', buyerCents: 500, sellerCents: 1000 })
  })

  it('refuses a flow charge on nothing, on a fraction of a cent, or without a currency', () => {
    expect(flowCharges({ settledCents: 0, currency: 'USD' }).ok).toBe(false)
    expect(flowCharges({ settledCents: 10.5, currency: 'USD' }).ok).toBe(false)
    expect(flowCharges({ settledCents: 100, currency: 'dollars' }).ok).toBe(false)
  })
})

describe('the Viewer (Pax, 2026-12-07)', () => {
  it('a Viewer reads and is never a billed seat, on a firm’s side or a client’s', () => {
    const on = new Date('2026-12-07T00:00:00Z')
    expect(isBillableSeat({ type: 'EMPLOYEE', revokedAt: null, holdsWork: true, roleName: 'Viewer', onCompanyEmail: true }, on)).toBe(false)
    expect(isBillableSeat({ type: 'EMPLOYEE', revokedAt: null, holdsWork: true, roleName: 'Recruiter', onCompanyEmail: true }, on)).toBe(true)
  })
})

describe('credits (decisions 169 and 175)', () => {
  it('packages govern: there is no top-up unit, and Starter at $20.00 is the least a firm can buy (Pax, 2026-12-07)', () => {
    expect('smallTopUpLive' in PRICING).toBe(false)
    expect(Math.min(...Object.values(PACKAGES).map((p) => p.cents))).toBe(2000)
  })

  it('an empty balance stops an AI action and offers a top-up link', () => {
    expect(mayActOnCredits({ ownKey: false, balanceCredits: 0 })).toEqual({ ok: false, says: EMPTY_BALANCE_SAYS, topUp: TOP_UP_PATH })
    expect(mayActOnCredits({ ownKey: false, balanceCredits: 1 })).toEqual({ ok: true, draws: true })
  })

  it('BYOK draws no credits', () => {
    expect(mayActOnCredits({ ownKey: true, balanceCredits: 0 })).toEqual({ ok: true, draws: false })
  })

  const now = { firm: 'Acme Talent', template: 'STATIC', branding: { logoRef: null, primaryColor: null, secondaryColor: null, fontPairing: null }, tagline: null, pages: [] } as never
  const platform = { id: 'etyme-low-1', label: 'Etyme low', adapter: 'fake', tier: 'LOW', classes: ['NON_SENSITIVE', 'TENANT_BUSINESS'], region: 'US', dpaSignedOn: '2026-11-01', keyEnv: 'ETYME_LOW_KEY' }
  const gateway = (rows: unknown[], runs: unknown[], draws: unknown[], balance: number) => ({
    capGate: async () => ({ ok: true as const }),
    env: { ETYME_LOW_KEY: 'x', ETYME_TM_CO1_LOW: 'y' }, models: [platform], adapters: { fake: { call: async () => ({ text: JSON.stringify({ why: 'Warmer, as asked.', branding: { logoRef: null, primaryColor: '#AA5500', secondaryColor: null, fontPairing: null } }), usage: { input_tokens: 100, output_tokens: 20 } }) } },
    timeoutMs: 200, modelOn: async () => true,
    tenantRoutes: async () => ({ rows, models: [] }),
    recordRun: (async (r: unknown) => { runs.push(r); return `run${runs.length}` }) as never,
    logPrompt: (async () => ({ ok: true, id: 'mp', withheld: false })) as never,
    balance: async () => balance,
    draw: async (d: unknown) => { draws.push(d); return null },
  }) as never

  it('every metered action records its serving model, and an edit on Etyme’s AI draws from the credits', async () => {
    const runs: { model?: string }[] = []
    const draws: { servingModel?: string; skillKey?: string; agentRunId?: string }[] = []
    const r = await askForSiteChange({ companyId: 'co1', personId: 'p1', request: 'warmer colors', now }, gateway([], runs, draws, 500))
    expect(r.ok).toBe(true)
    expect(runs[0]).toMatchObject({ model: 'etyme-low-1' })
    expect(draws).toEqual([expect.objectContaining({ companyId: 'co1', servingModel: 'etyme-low-1', skillKey: 'site.edit', agentRunId: 'run1', actionClass: 'WORK', completed: true, ownKey: false, actorPersonId: 'p1' })])
  })

  it('an empty balance stops an AI edit before any model is called', async () => {
    const runs: unknown[] = []
    const draws: unknown[] = []
    const r = await askForSiteChange({ companyId: 'co1', personId: 'p1', request: 'warmer colors', now }, gateway([], runs, draws, 0))
    expect(r).toMatchObject({ ok: false, status: 'AI_OFF' })
    expect(runs).toHaveLength(0)
    expect(draws).toHaveLength(0)
  })

  it('an AI edit with no own key and no credits is off, and points at buying credits', async () => {
    expect(await aiEditsFor('c1', { tenantRoutes: async () => ({ rows: [], models: [] }), balance: async () => 0 })).toMatchObject({ on: false, paidBy: 'OFF', topUp: TOP_UP_PATH })
  })

  it('an AI edit on the firm’s own key is on without any credits', async () => {
    const rows = [{ tier: 'LOW', enabled: true }] as never
    expect(await aiEditsFor('c1', { tenantRoutes: async () => ({ rows, models: [] }), balance: async () => 0 })).toMatchObject({ on: true, paidBy: 'OWN_KEY' })
  })
})

describe('payment links (decision 169)', () => {
  it('no key means no payable link', async () => {
    expect(linkStateFor({ hasKey: false, typeLive: true })).toBe('NOT_LIVE')
    const fetchSpy = vi.fn()
    expect(await createPaymentLink({ chargeId: 'ch1', amountCents: 2000, currency: 'USD', description: 'Credits' }, { env: {}, fetch: fetchSpy as never })).toEqual({ ok: false, says: 'Payment links are not live yet.' })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('money movement waits for a person’s yes per charge type', () => {
    expect(linkStateFor({ hasKey: true, typeLive: false })).toBe('AWAITING_APPROVAL')
    expect(linkStateFor({ hasKey: true, typeLive: true })).toBe('LINK_ISSUED')
  })

  it('a link carries the charge it pays, and never a card', async () => {
    const calls: { url: string; body: string }[] = []
    const fake = (async (url: string, init: { body: string }) => {
      calls.push({ url, body: init.body })
      return { ok: true, json: async () => (url.endsWith('/prices') ? { id: 'price_1' } : { id: 'plink_1', url: 'https://pay.example/1' }) }
    }) as never
    expect(await createPaymentLink({ chargeId: 'ch9', amountCents: 2500, currency: 'USD', description: 'Etyme: Credits' }, { env: { STRIPE_SECRET_KEY: 'sk_test_x' }, fetch: fake })).toEqual({ ok: true, id: 'plink_1', url: 'https://pay.example/1' })
    expect(calls[0].body).toContain('unit_amount=2500')
    expect(calls[1].body).toContain('metadata%5BchargeId%5D=ch9')
    expect(calls.map((c) => c.body).join(' ')).not.toMatch(/card|customer/)
  })

  const secret = 'whsec_test'
  const body = JSON.stringify({ id: 'evt_1', type: 'checkout.session.completed', data: { object: { id: 'cs_1', payment_link: 'plink_1', payment_intent: 'pi_1' } } })
  const signed = (t: number, b = body, key = secret) => `t=${t},v1=${createHmac('sha256', key).update(`${t}.${b}`).digest('hex')}`

  it('a webhook with a bad signature is refused', () => {
    const now = 1_800_000_000
    expect(signatureOk({ body, header: signed(now), secret, nowSec: now })).toBe(true)
    expect(signatureOk({ body, header: signed(now, body, 'whsec_other'), secret, nowSec: now })).toBe(false)
    expect(signatureOk({ body: body + ' ', header: signed(now), secret, nowSec: now })).toBe(false)
    expect(signatureOk({ body, header: signed(now - 600), secret, nowSec: now })).toBe(false)
    expect(signatureOk({ body, header: null, secret, nowSec: now })).toBe(false)
    expect(signatureOk({ body, header: signed(now), secret: undefined, nowSec: now })).toBe(false)
  })

  it('a paid report names its charge by the link it was paid through', () => {
    expect(paidChargeOf(JSON.parse(body))).toEqual({ eventId: 'evt_1', type: 'checkout.session.completed', chargeId: null, linkId: 'plink_1', reference: 'pi_1' })
  })
})

describe('affiliates (decision 176, the referral track)', () => {
  it('a referral partner gets 30% for paid months 1–24 and 15% after', () => {
    expect(AFFILIATE_TERMS).toEqual({ firstYearBp: 3000, afterBp: 1500, firstYearMonths: 24 })
    expect(rateBpFor(1)).toBe(3000)
    expect(rateBpFor(24)).toBe(3000)
    expect(rateBpFor(25)).toBe(1500)
    // Example: a $57.00 basis in paid month 2 earns $17.10; in paid month 26, $8.55.
    expect(Math.floor((5700 * rateBpFor(2)) / 10000)).toBe(1710)
    expect(Math.floor((5700 * rateBpFor(26)) / 10000)).toBe(855)
  })

  it('a payout under $50 waits', () => {
    expect(PAYOUT_MINIMUM_CENTS).toBe(5000)
    expect(meetsPayoutMinimum(4999)).toBe(false)
    expect(meetsPayoutMinimum(5000)).toBe(true)
  })

  it('self-referral is refused', () => {
    expect(selfReferral({ affiliateOwnCompanyId: 't1', affiliateSeatCompanyIds: [], tenantCompanyId: 't1' })).toBe(true)
    expect(selfReferral({ affiliateOwnCompanyId: null, affiliateSeatCompanyIds: ['t1'], tenantCompanyId: 't1' })).toBe(true)
    expect(selfReferral({ affiliateOwnCompanyId: 'x', affiliateSeatCompanyIds: ['y'], tenantCompanyId: 't1' })).toBe(false)
  })

  it('attribution is stamped once and the first referral wins', async () => {
    const rows: { id: string; tenantCompanyId: string; affiliateId: string | null; activatedAt: Date }[] = []
    const affiliates: Record<string, { id: string; name: string; status: string; ownCompanyId: string | null; accountPersonId: string | null }> = {
      first: { id: 'a1', name: 'First', status: 'ACTIVE', ownCompanyId: null, accountPersonId: null },
      second: { id: 'a2', name: 'Second', status: 'ACTIVE', ownCompanyId: null, accountPersonId: null },
    }
    const tx = {
      company: { findUnique: async () => ({ id: 't1', name: 'Tenant', activatedAt: null, billingExempt: false }), update: async () => ({}) },
      affiliateAttribution: {
        findUnique: async ({ where }: { where: { tenantCompanyId: string } }) => rows.find((r) => r.tenantCompanyId === where.tenantCompanyId) ?? null,
        create: async ({ data }: { data: { tenantCompanyId: string; affiliateId: string | null; activatedAt: Date } }) => { const r = { id: `att${rows.length + 1}`, ...data }; rows.push(r); return r },
      },
      affiliateAttributionCorrection: { findFirst: async () => null },
      affiliate: { findUnique: async ({ where }: { where: { code?: string; id?: string } }) => where.code ? affiliates[where.code] ?? null : Object.values(affiliates).find((a) => a.id === where.id) ?? null },
      context: { findMany: async () => [] },
      person: { findUnique: async () => null },
    } as never
    const one = await writeActivation(tx, { tenantCompanyId: 't1', code: 'first', source: 'CODE', activatedAt: start, byPersonId: 'p1', heldAs: 'Owner' })
    const two = await writeActivation(tx, { tenantCompanyId: 't1', code: 'second', source: 'CODE', activatedAt: start, byPersonId: 'p1', heldAs: 'Owner' })
    expect(one).toMatchObject({ ok: true, affiliateId: 'a1', alreadyWritten: false })
    expect(two).toMatchObject({ ok: true, affiliateId: 'a1', alreadyWritten: true })
    expect(rows).toHaveLength(1)
  })
})

describe('the published words (decision 175: public copy waits on Sharath’s yes)', () => {
  it('the public price words read the pending figures, never the live charge, until the new words are approved', () => {
    expect(PUBLIC_WORDS_PENDING).toMatchObject({ seatCentsPerMonth: 1000, freeDays: 60, flowBuyerBp: 200, flowSellerBp: 200, creditMinimumCents: 2000 })
    // Decision 210: the live charge has no per-seat price at all.
    expect('seatCentsPerMonth' in PRICING).toBe(false)
  })
})

import { priceClaims } from '@/lib/positioning'

describe('the price guard after the ruling (decision 169)', () => {
  it('only the ruled seat price passes the price guard; any other price still trips it', () => {
    expect(priceClaims('Team seats $10 a month after 60 days free.')).toEqual([])
    expect(priceClaims('$10 per seat a month')).toEqual([])
    expect(priceClaims('$15 per user a month')).not.toEqual([])
    expect(priceClaims('Pricing starts at $99')).not.toEqual([])
  })
})
