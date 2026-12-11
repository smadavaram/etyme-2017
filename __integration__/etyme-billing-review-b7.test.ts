import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, freshWorld } from './harness'
import { recordCharge, recordPaid } from '@/lib/money/billing-db'
import { settleFlowFee, issueFlowStatement } from '@/lib/money/flow-fee-db'
import { firstOwnBusinessOn } from '@/lib/money/own-business'
import { startTrialClockIfRunning } from '@/lib/money/affiliate-activation'
import { seatEtymeAsMsp } from './etyme-msp-seat'
import { chargeUnpaidOf } from '@/lib/money/pay-link'

/**
 * B7: the review of Etyme billing (B1 to B6, decisions 189, 191, 209).
 * Each test here is a defect the review confirmed, written failing first.
 *
 * SETUP: payment rows, PAID statuses and dates are written here, because how
 * a payment is recorded is the payment door's (its own tests); this is about
 * what Etyme's own billing does afterwards.
 */
const DAY = 86_400_000
const s: Record<string, any> = {}

describe('the review of Etyme billing: defects confirmed and fixed', () => {
  beforeAll(async () => {
    await freshWorld()
    const invs = await prisma.invoice.findMany({
      where: { status: { notIn: ['VOID', 'CANCELLED', 'DRAFT'] }, currency: 'USD', invoiceLines: { some: { sellContract: { company: { claimedAt: { not: null }, billingExempt: false }, clientCompany: { claimedAt: { not: null } } } } } },
      select: { id: true, number: true, total: true, currency: true, status: true, invoiceLines: { select: { sellContract: { select: { companyId: true, clientCompanyId: true } } }, take: 1 } },
      orderBy: { number: 'asc' },
    })
    // Three bills of one supplier, so one firm's clock is read across them.
    const bySupplier = new Map<string, typeof invs>()
    for (const i of invs) { const k = i.invoiceLines[0].sellContract!.companyId; bySupplier.set(k, [...(bySupplier.get(k) ?? []), i]) }
    const mine = [...bySupplier.values()].find((v) => v.length >= 3)
    if (!mine) throw new Error(`SETUP: the seeded world has no supplier with three bills to a client on Etyme (${[...bySupplier.values()].map((v) => v.length).join(', ')}).`)
    await prisma.payment.deleteMany({ where: { invoiceId: { in: mine.slice(0, 3).map((x) => x.id) } } })
    const sc = mine[0].invoiceLines[0].sellContract!
    const paid = []
    for (const inv of mine.slice(0, 3)) {
      const c = inv.invoiceLines[0].sellContract!
      // SETUP (decision 210): Etyme is the MSP in this flow, so its fee applies.
      await seatEtymeAsMsp(c.clientCompanyId)
      const pay = await prisma.payment.create({ data: { invoiceId: inv.id, payerCompanyId: c.clientCompanyId, receivedByCompanyId: c.companyId, amount: inv.total, currency: inv.currency, reference: `BANK-${inv.number}` } })
      await prisma.invoice.update({ where: { id: inv.id }, data: { status: 'PAID', paid: inv.total } })
      paid.push({ id: inv.id, number: inv.number, payment: pay.id, cents: Math.round(Number(inv.total) * 100) })
    }
    // SETUP: a firm that has run its own business for 100 days, whose activation date nobody wrote
    // (its bills were sent before sending a bill started the clock).
    await prisma.affiliateAttribution.deleteMany({ where: { tenantCompanyId: sc.companyId } })
    await prisma.company.update({ where: { id: sc.companyId }, data: { activatedAt: null } })
    await prisma.sellContract.updateMany({ where: { companyId: sc.companyId }, data: { createdAt: new Date(Date.now() - 100 * DAY) } })
    Object.assign(s, { supplier: sc.companyId, paid })
  }, 240_000)

  // ── Decision 209, answer 1: one clock, and it never restarts ──────────

  it('a firm 100 days into its own business pays the 2% on a bill settled today', async () => {
    const r = await settleFlowFee({ invoiceId: s.paid[0].id, status: 'PAID', paymentId: s.paid[0].payment })
    expect(r.charged && r.feeCents).toBe(Math.round(s.paid[0].cents * 0.02))
  })

  it('the day written when its next bill starts the clock is its first own-business day, never the day that bill was sent', async () => {
    const first = await firstOwnBusinessOn(s.supplier, prisma)
    const r = await startTrialClockIfRunning({ companyId: s.supplier })
    expect(r).toMatchObject({ started: true })
    const c = await prisma.company.findUniqueOrThrow({ where: { id: s.supplier }, select: { activatedAt: true } })
    expect(c.activatedAt?.toISOString()).toBe(first!.toISOString())
  })

  it('its 60 free days do not start again: the next bill settled still pays the 2%', async () => {
    const r = await settleFlowFee({ invoiceId: s.paid[1].id, status: 'PAID', paymentId: s.paid[1].payment })
    expect(r.charged && r.feeCents).toBe(Math.round(s.paid[1].cents * 0.02))
  })

  it('the fee recorded before the activation date was written is on the cycle’s statement, never left off every statement', async () => {
    const r = await issueFlowStatement({ companyId: s.supplier, closeNow: true })
    expect(r.ok, JSON.stringify(r)).toBe(true)
    if (!r.ok) return
    const said = r.invoice.lines.map((l: any) => l.description).join(' | ')
    expect(said).toContain(s.paid[0].number)
    expect(said).toContain(s.paid[1].number)
  })

  // ── 177: Etyme bills in dollars; 189: a fee never converted by guess ───

  it('a bill in euros adds no fee to a dollar statement: it is left for a person, and says so', async () => {
    const b = s.paid[2]
    await prisma.invoice.update({ where: { id: b.id }, data: { currency: 'EUR' } })
    await prisma.payment.update({ where: { id: b.payment }, data: { currency: 'EUR' } })
    const r = await settleFlowFee({ invoiceId: b.id, status: 'PAID', paymentId: b.payment })
    expect(r).toEqual({ charged: false, says: `Flow fee on ${b.number}: not worked out. It settled in EUR, and Etyme bills in US dollars; a fee is never converted by guess. A person checks it.` })
    expect(await prisma.billingCharge.count({ where: { sourceKey: `flow-seller:${b.id}` } })).toBe(0)
  })

  // ── 191: the fee follows the cash ───────────────────────────────────────

  it('a payment reported inside the free days and matched by the rail after them pays the 2%: the fee reads the day it settled', async () => {
    const b = s.paid[2]
    await prisma.invoice.update({ where: { id: b.id }, data: { currency: 'USD' } })
    const { activatedAt } = await prisma.company.findUniqueOrThrow({ where: { id: s.supplier }, select: { activatedAt: true } })
    // SETUP: typed in on day 59, matched by the rail today.
    await prisma.payment.update({ where: { id: b.payment }, data: { currency: 'USD', receivedAt: new Date(activatedAt!.getTime() + 58 * DAY), status: 'PAID', settledVia: 'ETYME_RAIL', settledAt: new Date() } })
    const r = await settleFlowFee({ invoiceId: b.id, status: 'PAID', paymentId: b.payment })
    expect(r.charged && r.feeCents).toBe(Math.round(b.cents * 0.02))
  })

  // ── 189 rule 5: nothing is owed for the free days ───────────────────────

  it('a cycle whose every payment settled inside the 60 free days gets no statement to pay: nothing is owed, and it says so', async () => {
    const inv = await prisma.invoice.findFirstOrThrow({
      where: { status: { notIn: ['VOID', 'CANCELLED', 'DRAFT'] }, currency: 'USD', invoiceLines: { some: { sellContract: { companyId: { not: s.supplier }, company: { claimedAt: { not: null }, billingExempt: false }, clientCompany: { claimedAt: { not: null } } } } } },
      select: { id: true, total: true, invoiceLines: { select: { sellContract: { select: { companyId: true, clientCompanyId: true } } }, take: 1 } },
    })
    const c = inv.invoiceLines[0].sellContract!
    // SETUP: a firm on day 10 of its free days, with one bill paid today.
    await prisma.company.update({ where: { id: c.companyId }, data: { activatedAt: new Date(Date.now() - 9 * DAY) } })
    await seatEtymeAsMsp(c.clientCompanyId)
    await prisma.payment.deleteMany({ where: { invoiceId: inv.id } })
    const pay = await prisma.payment.create({ data: { invoiceId: inv.id, payerCompanyId: c.clientCompanyId, receivedByCompanyId: c.companyId, amount: inv.total, currency: 'USD', reference: 'BANK-FREE' } })
    await prisma.invoice.update({ where: { id: inv.id }, data: { status: 'PAID', paid: inv.total } })
    const fee = await settleFlowFee({ invoiceId: inv.id, status: 'PAID', paymentId: pay.id })
    expect(fee.charged && fee.feeCents).toBe(0)
    const r = await issueFlowStatement({ companyId: c.companyId, closeNow: true })
    expect(r).toEqual({ ok: false, says: 'Every payment in this cycle settled inside the 60 free days, so nothing is owed and no statement is issued.' })
    expect(await prisma.etymeInvoice.count({ where: { tenantCompanyId: c.companyId } })).toBe(0)
  })

  // ── 189 rule 6, B6: paid only when the money arrived ───────────────────

  it('a credits package bought by bank debit is not paid, and adds no credits, while the provider says the money has not arrived', async () => {
    const charge = await recordCharge({ tenantCompanyId: s.supplier, kind: 'CREDIT_PACK', amountCents: 2_000, sourceKey: `credits:${s.supplier}:b7-ach` }, { db: prisma as never, env: {} })
    const ev = { id: 'evt_b7_ach', type: 'checkout.session.completed', data: { object: { id: 'cs_b7', payment_intent: 'pi_b7', payment_status: 'unpaid', metadata: { chargeId: charge.id } } } }
    expect(chargeUnpaidOf(ev)).toBe(true)
    const r = await recordPaid({ eventId: ev.id, type: ev.type, chargeId: charge.id, linkId: null, reference: 'pi_b7', settled: false }, { db: prisma as never })
    expect(r).toEqual({ ok: false, says: 'The payment provider has not said this money arrived yet, so the charge stays unpaid.' })
    expect((await prisma.billingCharge.findUniqueOrThrow({ where: { id: charge.id } })).status).not.toBe('PAID')
    expect(await prisma.creditLedgerEntry.count({ where: { chargeId: charge.id } })).toBe(0)
    // The event stays open, so it is never read as done.
    expect((await prisma.paymentWebhookEvent.findUniqueOrThrow({ where: { id: ev.id } })).processedAt).toBeNull()
  })

  it('the same package is paid, once, when the provider says the debit settled', async () => {
    const charge = await prisma.billingCharge.findUniqueOrThrow({ where: { sourceKey: `credits:${s.supplier}:b7-ach` } })
    const ok = { id: 'evt_b7_ach_ok', type: 'checkout.session.async_payment_succeeded', data: { object: { id: 'cs_b7', payment_intent: 'pi_b7', payment_status: 'paid', metadata: { chargeId: charge.id } } } }
    expect(chargeUnpaidOf(ok)).toBe(false)
    const r = await recordPaid({ eventId: ok.id, type: ok.type, chargeId: charge.id, linkId: null, reference: 'pi_b7' }, { db: prisma as never })
    expect(r).toMatchObject({ ok: true, already: false })
    expect((await prisma.billingCharge.findUniqueOrThrow({ where: { id: charge.id } })).status).toBe('PAID')
    expect(await prisma.creditLedgerEntry.count({ where: { chargeId: charge.id } })).toBe(1)
  })
})
