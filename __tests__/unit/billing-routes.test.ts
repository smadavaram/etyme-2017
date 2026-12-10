import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createHmac } from 'node:crypto'
import { readFileSync } from 'node:fs'

/** Decision 169: the routes behind credits, the live switches and the provider's paid report. */

const db = vi.hoisted(() => ({
  company: { findUnique: vi.fn(), findMany: vi.fn() }, role: { findUnique: vi.fn() },
  chargeTypeSwitch: { findMany: vi.fn() }, billingCharge: { findMany: vi.fn() },
}))
const billing = vi.hoisted(() => ({ buyPackage: vi.fn(), recordPaid: vi.fn(), setChargeTypeLive: vi.fn(), issueLink: vi.fn() }))
const who = vi.hoisted(() => ({ staff: false, role: 'Owner' }))
vi.mock('@/lib/db', () => ({ prisma: db }))
vi.mock('@/lib/access-log', () => ({ accessActor: () => ({}), recordRefusal: vi.fn(async () => {}), recordAccess: vi.fn(async () => {}) }))
vi.mock('@/lib/money/billing-db', () => billing)
const rail = vi.hoisted(() => ({ recordRailPayment: vi.fn() }))
vi.mock('@/lib/money/rail-match-db', () => rail)
vi.mock('@/lib/api-context', () => ({
  getCallerContext: async () => ({ caller: { company: { id: 'co1' }, context: { roleId: 'r1' }, person: { id: 'p1' }, isService: false, readOnly: false, staff: who.staff } }),
  realPersonId: () => 'p1',
}))

import { POST as buy } from '@/app/api/settings/billing/credits/route'
import { POST as webhook } from '@/app/api/billing/webhook/route'
import { POST as flip } from '@/app/api/superadmin/billing/route'

const req = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(url, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers }) as never

beforeEach(() => {
  who.staff = false
  for (const g of [db.company, db.role, db.chargeTypeSwitch, db.billingCharge]) Object.values(g).forEach((f) => (f as ReturnType<typeof vi.fn>).mockReset())
  Object.values(billing).forEach((f) => f.mockReset())
  db.role.findUnique.mockImplementation(async () => ({ name: who.role }))
  db.company.findUnique.mockResolvedValue({ name: 'Acme Talent', ownerProofRequiredAt: null, ownerVerifiedAt: null })
  who.role = 'Owner'
})

describe('buying credits', () => {
  it('only the firm’s Owner buys credits; any other seat is refused in a sentence', async () => {
    who.role = 'Recruiter'
    const r = await buy(req('http://x/api/settings/billing/credits', { packageKey: 'STARTER', key: 'abcdef12' }))
    expect(r.status).toBe(403)
    expect((await r.json()).error.message).toBe('Credits are bought by the firm’s Owner.')
    expect(billing.buyPackage).not.toHaveBeenCalled()
  })

  it('buying credits waits for a verified Owner, as paying does', async () => {
    db.company.findUnique.mockResolvedValue({ name: 'Acme Talent', ownerProofRequiredAt: new Date(), ownerVerifiedAt: null })
    const r = await buy(req('http://x/api/settings/billing/credits', { packageKey: 'STARTER', key: 'abcdef12' }))
    expect(r.status).toBe(403)
    expect((await r.json()).error.code).toBe('OWNER_NOT_VERIFIED')
  })

  it('a purchase that is not one of the packages is refused by the route in the money module’s sentence (decision 175)', async () => {
    billing.buyPackage.mockResolvedValue({ ok: false, says: 'Choose a package: Starter, Growth or Agency.' })
    const r = await buy(req('http://x/api/settings/billing/credits', { packageKey: 'LOOSE', key: 'abcdef12' }))
    expect(r.status).toBe(422)
    expect((await r.json()).error.message).toBe('Choose a package: Starter, Growth or Agency.')
  })

  it('a charge with no live link shows no link to pay', async () => {
    billing.buyPackage.mockResolvedValue({ ok: true, credits: 100, charge: { id: 'ch1', amountCents: 2000, status: 'NOT_LIVE', linkUrl: 'https://should-not-show' } })
    const r = await buy(req('http://x/api/settings/billing/credits', { packageKey: 'STARTER', key: 'abcdef12' }))
    expect(r.status).toBe(201)
    expect((await r.json()).data).toMatchObject({ status: 'NOT_LIVE', linkUrl: null, credits: 100, says: 'Recorded. Payment links are not live yet.' })
  })

  it('every question the credits route asks, its screen has a field for: the package and the one-press key', () => {
    const screen = readFileSync('src/components/settings/billing-panel.tsx', 'utf8')
    expect(screen).toContain("'/api/settings/billing/credits'")
    expect(screen).toMatch(/JSON\.stringify\(\{ packageKey, key: randomKey\(\) \}\)/)
    expect(screen).toContain('data-buy-package')
  })

  it('every question the caps route asks, its screen has a field for: the act and the person', () => {
    const screen = readFileSync('src/components/settings/billing-panel.tsx', 'utf8')
    expect(screen).toContain("'/api/settings/billing/caps'")
    expect(screen).toMatch(/JSON\.stringify\(\{ act: 'LIFT', personId \}\)/)
  })
})

describe('the provider’s paid report', () => {
  const secret = 'whsec_test'
  const body = JSON.stringify({ id: 'evt_1', type: 'checkout.session.completed', data: { object: { id: 'cs_1', payment_link: 'plink_1', payment_intent: 'pi_1' } } })
  const sign = (b: string, key: string) => { const t = Math.floor(Date.now() / 1000); return `t=${t},v1=${createHmac('sha256', key).update(`${t}.${b}`).digest('hex')}` }

  it('a webhook with a bad signature is refused and writes nothing', async () => {
    process.env.STRIPE_WEBHOOK_SECRET = secret
    const r = await webhook(req('http://x/api/billing/webhook', body, { 'stripe-signature': sign(body, 'whsec_wrong') }))
    expect(r.status).toBe(400)
    expect(billing.recordPaid).not.toHaveBeenCalled()
  })

  it('a signed paid report is recorded once, against the charge its link names', async () => {
    process.env.STRIPE_WEBHOOK_SECRET = secret
    billing.recordPaid.mockResolvedValue({ ok: true, chargeId: 'ch1', already: false })
    const r = await webhook(req('http://x/api/billing/webhook', body, { 'stripe-signature': sign(body, secret) }))
    expect(r.status).toBe(200)
    expect(billing.recordPaid).toHaveBeenCalledWith({ eventId: 'evt_1', type: 'checkout.session.completed', chargeId: null, linkId: 'plink_1', reference: 'pi_1' })
  })

  // B7 review: a completed checkout on a bank debit is not money arrived (189, rule 6).
  it('a completed checkout whose bank debit has not paid is passed on as not settled, so the charge is not marked paid', async () => {
    process.env.STRIPE_WEBHOOK_SECRET = secret
    const ach = JSON.stringify({ id: 'evt_ach', type: 'checkout.session.completed', data: { object: { id: 'cs_2', payment_link: 'plink_2', payment_intent: 'pi_2', payment_status: 'unpaid' } } })
    billing.recordPaid.mockReset().mockResolvedValue({ ok: false, says: 'The payment provider has not said this money arrived yet, so the charge stays unpaid.' })
    const r = await webhook(req('http://x/api/billing/webhook', ach, { 'stripe-signature': sign(ach, secret) }))
    expect(r.status).toBe(200)
    expect(billing.recordPaid).toHaveBeenCalledWith({ eventId: 'evt_ach', type: 'checkout.session.completed', chargeId: null, linkId: 'plink_2', reference: 'pi_2', settled: false })
    expect((await r.json()).data).toEqual({ unmatched: true })
  })
})

describe('B6: the rail report of a client payment', () => {
  const secret = 'whsec_test'
  const sign = (b: string, key: string) => { const t = Math.floor(Date.now() / 1000); return `t=${t},v1=${createHmac('sha256', key).update(`${t}.${b}`).digest('hex')}` }
  const body = JSON.stringify({ id: 'evt_9', type: 'checkout.session.completed', data: { object: { id: 'cs_9', payment_intent: 'pi_9', amount_total: 19900, currency: 'usd', payment_status: 'paid', metadata: { paymentId: 'pay1' } } } })

  it('a signed report naming a client payment goes to the rail match with the amount and currency the rail says arrived', async () => {
    process.env.STRIPE_WEBHOOK_SECRET = secret
    rail.recordRailPayment.mockReset().mockResolvedValue({ ok: true, paymentId: 'pay1', already: false })
    billing.recordPaid.mockReset()
    const r = await webhook(req('http://x/api/billing/webhook', body, { 'stripe-signature': sign(body, secret) }))
    expect(r.status).toBe(200)
    expect(rail.recordRailPayment).toHaveBeenCalledWith({ eventId: 'evt_9', type: 'checkout.session.completed', paymentId: 'pay1', paidCents: 19900, paidCurrency: 'USD', railReference: 'pi_9', settled: true })
    expect(billing.recordPaid).not.toHaveBeenCalled()
  })

  it('a rail report that does not match answers unmatched with the reason, and nothing is marked paid', async () => {
    process.env.STRIPE_WEBHOOK_SECRET = secret
    rail.recordRailPayment.mockReset().mockResolvedValue({ ok: false, says: 'The amount that arrived differs from the amount asked, so staff check it before it is marked paid.' })
    const r = await webhook(req('http://x/api/billing/webhook', body, { 'stripe-signature': sign(body, secret) }))
    expect((await r.json()).data).toMatchObject({ unmatched: true, says: expect.stringContaining('differs') })
  })
})

describe('the live switch per charge type', () => {
  it('only Etyme staff switch a charge type on', async () => {
    const r = await flip(req('http://x/api/superadmin/billing', { kind: 'CREDIT_PACK', live: true, reason: 'First pilot firm' }))
    expect(r.status).toBe(403)
    expect(billing.setChargeTypeLive).not.toHaveBeenCalled()
  })

  it('a switch needs a reason, kept on the ledger', async () => {
    who.staff = true
    const r = await flip(req('http://x/api/superadmin/billing', { kind: 'CREDIT_PACK', live: true }))
    expect(r.status).toBe(422)
    expect(billing.setChargeTypeLive).not.toHaveBeenCalled()
  })

  it('with no payment key, switching on sends no link', async () => {
    who.staff = true
    delete process.env.STRIPE_SECRET_KEY
    const r = await flip(req('http://x/api/superadmin/billing', { kind: 'SEATS', live: true, reason: 'Pax approved seats' }))
    expect(r.status).toBe(200)
    expect(billing.setChargeTypeLive).toHaveBeenCalledWith('SEATS', true, 'p1', 'Pax approved seats')
    expect(billing.issueLink).not.toHaveBeenCalled()
    expect((await r.json()).data.says).toBe('On. No payment key is set, so no link is sent yet.')
  })
})
