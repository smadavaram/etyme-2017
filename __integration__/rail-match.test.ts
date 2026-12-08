import { describe, it, expect, beforeAll } from 'vitest'
import { Prisma } from '@prisma/client'
import { prisma, resetDatabase } from './harness'
import { amountToCents, recordRailPayment } from '@/lib/money/rail-match-db'
import { railPaymentOf, PAID_EVENT_TYPES } from '@/lib/money/pay-link'

/**
 * B6 (decision 189, answer 5): the rail only matches and records. Every
 * name is made up. Nothing is charged and no money moves.
 */

const NOW = new Date('2026-12-12T15:00:00Z')
let firm = ''
const pay = (amount: string, currency = 'USD') =>
  prisma.payment.create({ data: { amount: new Prisma.Decimal(amount), currency, receivedByCompanyId: firm } })
const report = (eventId: string, paymentId: string, over: Partial<{ paidCents: number | null; paidCurrency: string | null; railReference: string | null; settled: boolean }> = {}) =>
  recordRailPayment({ eventId, type: 'checkout.session.completed', paymentId, paidCents: 19900, paidCurrency: 'USD', railReference: `pi_${eventId}`, ...over }, { db: prisma, now: NOW })

beforeAll(async () => {
  await resetDatabase()
  firm = (await prisma.company.create({ data: { name: 'Marrow Staffing', slug: 'marrow-staffing', kind: 'VENDOR' } })).id
}, 300_000)

describe('B6: the payment rail marks a payment paid only on a match', () => {
  it('a new payment reads reported until something matches it', async () => {
    const p = await pay('199.00')
    expect(p.status).toBe('REPORTED')
    expect(p.settledAt).toBeNull()
  })

  it('a rail report of the same amount and currency marks the payment paid, through the rail, on the day it matched, with its reference', async () => {
    const p = await pay('199.00')
    expect(await report('e1', p.id)).toEqual({ ok: true, paymentId: p.id, already: false })
    const row = await prisma.payment.findUniqueOrThrow({ where: { id: p.id } })
    expect(row).toMatchObject({ status: 'PAID', settledVia: 'ETYME_RAIL', railReference: 'pi_e1' })
    expect(row.settledAt?.toISOString()).toBe(NOW.toISOString())
  })

  it('the event that marked a payment paid is written as processed in the same step', async () => {
    const ev = await prisma.paymentWebhookEvent.findUniqueOrThrow({ where: { id: 'e1' } })
    expect(ev.processedAt?.toISOString()).toBe(NOW.toISOString())
  })

  it('the same event arriving twice is a no-op the second time', async () => {
    const before = await prisma.payment.count({ where: { status: 'PAID' } })
    const r = await report('e1', 'whatever')
    expect(r).toMatchObject({ ok: true, already: true })
    expect(await prisma.payment.count({ where: { status: 'PAID' } })).toBe(before)
  })

  it('a short payment stays reported, its event stays open for staff, and the reason is said', async () => {
    const p = await pay('199.00')
    const r = await report('e2', p.id, { paidCents: 19800 })
    expect(r).toMatchObject({ ok: false, says: expect.stringContaining('differs') })
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: p.id } })).status).toBe('REPORTED')
    expect((await prisma.paymentWebhookEvent.findUniqueOrThrow({ where: { id: 'e2' } })).processedAt).toBeNull()
  })

  it('rupees never settle a dollar payment: another currency stays reported and is never converted', async () => {
    const p = await pay('199.00')
    expect(await report('e3', p.id, { paidCurrency: 'INR' })).toMatchObject({ ok: false })
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: p.id } })).status).toBe('REPORTED')
  })

  it('a report that does not say how much arrived stays reported', async () => {
    const p = await pay('199.00')
    expect(await report('e4', p.id, { paidCents: null })).toMatchObject({ ok: false })
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: p.id } })).settledAt).toBeNull()
  })

  it('a report with no rail reference stays reported', async () => {
    const p = await pay('199.00')
    expect(await report('e5', p.id, { railReference: '  ' })).toMatchObject({ ok: false })
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: p.id } })).status).toBe('REPORTED')
  })

  it('one rail reference never marks a second payment paid', async () => {
    const p = await pay('199.00')
    const r = await report('e6', p.id, { railReference: 'pi_e1' })
    expect(r).toMatchObject({ ok: false, says: expect.stringContaining('another payment') })
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: p.id } })).status).toBe('REPORTED')
  })

  it('a second report under another reference on a paid payment is left for staff and changes nothing', async () => {
    const p = await prisma.payment.findFirstOrThrow({ where: { railReference: 'pi_e1' } })
    expect(await report('e7', p.id)).toMatchObject({ ok: false, says: expect.stringContaining('already paid') })
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: p.id } })).railReference).toBe('pi_e1')
  })

  it('a report naming a payment that does not exist is left open for staff', async () => {
    expect(await report('e8', 'no-such-payment')).toMatchObject({ ok: false })
    expect((await prisma.paymentWebhookEvent.findUniqueOrThrow({ where: { id: 'e8' } })).processedAt).toBeNull()
  })

  it('an open event is worked again on retry and marks the payment paid once it matches', async () => {
    const p = await pay('250.10')
    expect(await report('e9', p.id, { paidCents: 25000 })).toMatchObject({ ok: false })
    expect(await report('e9', p.id, { paidCents: 25010 })).toMatchObject({ ok: true, already: false })
    expect((await prisma.paymentWebhookEvent.findUniqueOrThrow({ where: { id: 'e9' } })).processedAt).not.toBeNull()
  })

  it('a bank debit whose checkout completed but has not paid stays reported, and is marked paid when the provider says it settled', async () => {
    const p = await pay('199.00')
    const ev = { id: 'evt_ach', type: 'checkout.session.completed', data: { object: { metadata: { paymentId: p.id }, payment_intent: 'pi_ach', amount_total: 19900, currency: 'usd', payment_status: 'unpaid' } } }
    const read = railPaymentOf(ev)!
    expect(read.settled).toBe(false)
    expect(await recordRailPayment(read, { db: prisma, now: NOW })).toMatchObject({ ok: false, says: expect.stringMatching(/not said this money arrived/) })
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: p.id } })).status).toBe('REPORTED')
    expect(PAID_EVENT_TYPES).toContain('checkout.session.async_payment_succeeded')
    const later = railPaymentOf({ ...ev, id: 'evt_ach_ok', type: 'checkout.session.async_payment_succeeded', data: { object: { ...ev.data.object, payment_status: 'paid' } } })!
    expect(await recordRailPayment(later, { db: prisma, now: NOW })).toMatchObject({ ok: true })
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: p.id } })).status).toBe('PAID')
  })

  it('two deliveries of the same report at once mark the payment paid once and leave the event processed, never reopened', async () => {
    const p = await pay('199.00')
    const [a, b] = await Promise.all([report('evt_twin', p.id), report('evt_twin', p.id)])
    expect([a.ok, b.ok]).toEqual([true, true])
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: p.id } })).status).toBe('PAID')
    expect((await prisma.paymentWebhookEvent.findUniqueOrThrow({ where: { id: 'evt_twin' } })).processedAt).not.toBeNull()
  })

  it('a report left open for staff is written on the firm’s own log with the reason and the payment', async () => {
    const p = await pay('100.00')
    await report('evt_short_logged', p.id, { paidCents: 9000 })
    const row = await prisma.automationLog.findFirstOrThrow({ where: { companyId: firm, action: 'RAIL_REPORT_LEFT_OPEN', payload: { path: ['eventId'], equals: 'evt_short_logged' } } })
    expect(row.payload).toMatchObject({ paymentId: p.id })
    expect(row.reason.length).toBeGreaterThan(10)
  })

  it('a payment the rail marks paid is written on the firm’s activity log in a sentence', async () => {
    const p = await pay('199.00')
    await report('evt_logged', p.id)
    const row = await prisma.automationLog.findFirstOrThrow({ where: { companyId: firm, action: 'RAIL_PAYMENT_MATCHED', payload: { path: ['paymentId'], equals: p.id } } })
    expect(row.summary).toContain('pi_evt_logged')
  })

  it('a payment amount in whole currency is read as whole cents, and a fraction of a cent reads as nothing', () => {
    expect(amountToCents('199.00')).toBe(19900)
    expect(amountToCents('0.1')).toBe(10)
    expect(amountToCents('1.005')).toBeNull()
  })
})
