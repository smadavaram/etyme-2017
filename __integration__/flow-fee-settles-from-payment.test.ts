import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, freshWorld } from './harness'
import { invoicesRaisedBy } from '@/lib/money/invoice-parties'
import { settleFlowFee, issueFlowStatement, cycleIndexOn } from '@/lib/money/flow-fee-db'
import { seatEtymeAsMsp } from './etyme-msp-seat'

/**
 * Decisions 175, 177 and 189, walk steps 16 and 17: a client invoice paid
 * in Etyme settles the supplier's 2% flow fee from that payment, once, and
 * the cycle's statement is produced from the fees settled in it.
 *
 * Decision 210: the fee applies only where Etyme is the MSP in the flow, so
 * SETUP seats Etyme's own record in the client's program first.
 *
 * SETUP: the payment row and the PAID status are written here, because how
 * a payment is recorded is the payment door's (its own tests); this is about
 * what the fee does afterwards.
 */
const s: Record<string, any> = {}

describe('the flow fee settles from the payment, and the monthly statement is produced from it', () => {
  beforeAll(async () => {
    await freshWorld()
    const inv = await prisma.invoice.findFirstOrThrow({
      where: { status: 'SUBMITTED', invoiceLines: { some: { sellContract: { company: { claimedAt: { not: null } }, clientCompany: { claimedAt: { not: null } } } } } },
      select: { id: true, number: true, total: true, currency: true, invoiceLines: { select: { sellContract: { select: { companyId: true, clientCompanyId: true } } }, take: 1 } },
    })
    const sc = inv.invoiceLines[0].sellContract!
    // A supplier past its 60 free days.
    await prisma.company.update({ where: { id: sc.companyId }, data: { activatedAt: new Date(Date.now() - 120 * 86_400_000) } })
    const pay = await prisma.payment.create({
      data: { invoiceId: inv.id, payerCompanyId: sc.clientCompanyId, receivedByCompanyId: sc.companyId, amount: inv.total, currency: inv.currency, reference: 'BANK-FLOW-1' },
    })
    await prisma.invoice.update({ where: { id: inv.id }, data: { status: 'PAID', paid: inv.total } })
    await seatEtymeAsMsp(sc.clientCompanyId)
    Object.assign(s, { inv, supplier: sc.companyId, payment: pay.id, cents: Math.round(Number(inv.total) * 100) })
  }, 240_000)

  it('an invoice that is not yet paid earns no flow fee', async () => {
    const r = await settleFlowFee({ invoiceId: s.inv.id, status: 'PARTIALLY_PAID', paymentId: s.payment })
    expect(r).toEqual({ charged: false, says: 'The fee is charged only when the client invoice is paid, never when it is issued.' })
  })

  it('the paid invoice settles a flow fee of 2% of what settled, on the supplier, and says so', async () => {
    const r = await settleFlowFee({ invoiceId: s.inv.id, status: 'PAID', paymentId: s.payment })
    expect(r.charged).toBe(true)
    if (!r.charged) return
    expect(r.feeCents).toBe(Math.round(s.cents * 0.02))
    const row = await prisma.billingCharge.findUniqueOrThrow({ where: { id: r.chargeId } })
    expect(row).toMatchObject({ tenantCompanyId: s.supplier, kind: 'FLOW_SELLER', basisCents: s.cents, rateBp: 200, sourceInvoiceId: s.inv.id, sourcePaymentId: s.payment })
    expect(r.says).toMatch(new RegExp(`^Flow fee on ${s.inv.number}: \\$[\\d,]+\\.\\d{2}, 2% of the \\$[\\d,]+\\.\\d{2} settled\\.`))
  })

  it('the same payment told twice settles one fee, never two', async () => {
    await settleFlowFee({ invoiceId: s.inv.id, status: 'PAID', paymentId: s.payment })
    expect(await prisma.billingCharge.count({ where: { sourceKey: `flow-seller:${s.inv.id}` } })).toBe(1)
  })

  it('a payment recorded as settled outside Etyme earns no flow fee', async () => {
    await prisma.payment.update({ where: { id: s.payment }, data: { settledVia: 'OUTSIDE' } })
    await prisma.billingCharge.deleteMany({ where: { sourceKey: `flow-seller:${s.inv.id}` } })
    const r = await settleFlowFee({ invoiceId: s.inv.id, status: 'PAID', paymentId: s.payment })
    expect(r).toEqual({ charged: false, says: 'This payment was collected outside Etyme, so it carries no flow fee. Seats only.' })
    await prisma.payment.update({ where: { id: s.payment }, data: { settledVia: 'UNKNOWN' } })
    await settleFlowFee({ invoiceId: s.inv.id, status: 'PAID', paymentId: s.payment })
  })

  it('the cycle’s statement is not issued while the cycle is still running', async () => {
    const { activatedAt } = await prisma.company.findUniqueOrThrow({ where: { id: s.supplier }, select: { activatedAt: true } })
    const r = await issueFlowStatement({ companyId: s.supplier, cycleIndex: cycleIndexOn(activatedAt!, new Date()) })
    expect(r).toEqual({ ok: false, says: 'This cycle is still running. Its statement is issued the day after it ends.' })
  })

  it('closed, the statement carries one flow-fee line per settled invoice and the $0.00 tax line, and adds up', async () => {
    const r = await issueFlowStatement({ companyId: s.supplier, closeNow: true })
    expect(r.ok, JSON.stringify(r)).toBe(true)
    if (!r.ok) return
    const lines = r.invoice.lines
    const fee = lines.find((l: any) => l.kind === 'FLOW_SELLER' && l.description.includes(s.inv.number))!
    expect(fee.amountCents).toBe(Math.round(s.cents * 0.02))
    expect(lines.find((l: any) => l.kind === 'TAX')).toMatchObject({ amountCents: 0, description: 'Tax not yet calculated' })
    expect(r.invoice.totalCents).toBe(lines.reduce((n: number, l: any) => n + l.amountCents, 0))
    // Issued once: asked again, the same statement comes back.
    const again = await issueFlowStatement({ companyId: s.supplier, closeNow: true })
    expect(again.ok && again.already && again.invoice.id).toBe(r.invoice.id)
  })

  it('a fee stated on the monthly statement leaves Not live and reads as on the statement, never as a payment link sent', async () => {
    const row = await prisma.billingCharge.findUniqueOrThrow({ where: { sourceKey: `flow-seller:${s.inv.id}` } })
    expect(row.status).toBe('ON_STATEMENT')
    expect(row.issuedAt).not.toBeNull()
    expect(row.linkUrl).toBeNull()
  })

  it('a payment recorded today but dated in a cycle that has ended lands on the open cycle, so a closed statement never misses it', async () => {
    const { activatedAt } = await prisma.company.findUniqueOrThrow({ where: { id: s.supplier }, select: { activatedAt: true } })
    await prisma.billingCharge.deleteMany({ where: { sourceKey: `flow-seller:${s.inv.id}` } })
    await prisma.payment.update({ where: { id: s.payment }, data: { receivedAt: new Date(Date.now() - 40 * 86_400_000) } })
    const r = await settleFlowFee({ invoiceId: s.inv.id, status: 'PAID', paymentId: s.payment })
    expect(r.charged).toBe(true)
    if (!r.charged) return
    const row = await prisma.billingCharge.findUniqueOrThrow({ where: { id: r.chargeId } })
    const open = cycleIndexOn(activatedAt!, new Date())
    // The open cycle, or the one after it where the open one was closed early: never a cycle already stated.
    const lands = cycleIndexOn(activatedAt!, row.periodStart!)
    expect(lands).toBeGreaterThanOrEqual(open)
    expect(await prisma.etymeInvoice.findUnique({ where: { sourceKey: `flow-statement:${s.supplier}:${lands}` } })).toBeNull()
  })
  it('a fee recorded after its cycle was closed early lands on the next statement, never on the one already issued', async () => {
    const { activatedAt } = await prisma.company.findUniqueOrThrow({ where: { id: s.supplier }, select: { activatedAt: true } })
    const open = cycleIndexOn(activatedAt!, new Date())
    // The open cycle was closed early above, so its statement is already issued.
    expect(await prisma.etymeInvoice.findUnique({ where: { sourceKey: `flow-statement:${s.supplier}:${open}` } })).not.toBeNull()
    await prisma.billingCharge.deleteMany({ where: { sourceKey: `flow-seller:${s.inv.id}` } })
    await prisma.payment.update({ where: { id: s.payment }, data: { receivedAt: new Date() } })
    const r = await settleFlowFee({ invoiceId: s.inv.id, status: 'PAID', paymentId: s.payment })
    expect(r.charged).toBe(true)
    if (!r.charged) return
    const row = await prisma.billingCharge.findUniqueOrThrow({ where: { id: r.chargeId } })
    expect(cycleIndexOn(activatedAt!, row.periodStart!)).toBe(open + 1)
  })

  // Decision 209, answer 1.
  it('a supplier with no activation date whose first own bill was issued today pays $0.00, inside its 60 free days, whatever day it signed up', async () => {
    await prisma.billingCharge.deleteMany({ where: { sourceKey: `flow-seller:${s.inv.id}` } })
    await prisma.company.update({ where: { id: s.supplier }, data: { activatedAt: null, createdAt: new Date(Date.now() - 400 * 86_400_000) } })
    await prisma.invoice.updateMany({ where: { id: s.inv.id }, data: { issuedAt: new Date() } })
    const r = await settleFlowFee({ invoiceId: s.inv.id, status: 'PAID', paymentId: s.payment })
    expect(r.charged && r.feeCents).toBe(0)
  })

  it('a supplier with no activation date and no own business yet has not started its clock, and the fee is $0.00 with that sentence', async () => {
    await prisma.billingCharge.deleteMany({ where: { sourceKey: `flow-seller:${s.inv.id}` } })
    const ownLines = await prisma.sellContract.findMany({ where: { companyId: s.supplier, state: { not: 'DRAFT' } }, select: { id: true, state: true } })
    const ownBills = await prisma.invoice.findMany({ where: { issuedAt: { not: null }, ...(invoicesRaisedBy(s.supplier) as any) }, select: { id: true, issuedAt: true } })
    // SETUP: take the supplier's own business off the record for this one read, and put it back after.
    await prisma.sellContract.updateMany({ where: { id: { in: ownLines.map((x) => x.id) } }, data: { state: 'DRAFT' } })
    await prisma.invoice.updateMany({ where: { id: { in: ownBills.map((x) => x.id) } }, data: { issuedAt: null } })
    try {
      const r = await settleFlowFee({ invoiceId: s.inv.id, status: 'PAID', paymentId: s.payment })
      expect(r).toEqual({ charged: false, says: `Flow fee on ${s.inv.number}: $0.00. The 60 free days have not started: they start when the firm places someone or issues its own bill.` })
    } finally {
      for (const x of ownLines) await prisma.sellContract.update({ where: { id: x.id }, data: { state: x.state } })
      for (const x of ownBills) await prisma.invoice.update({ where: { id: x.id }, data: { issuedAt: x.issuedAt } })
    }
  })
})

