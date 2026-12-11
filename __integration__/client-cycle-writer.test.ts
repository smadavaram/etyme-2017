import { describe, it, expect, beforeAll } from 'vitest'
import { tierForSeats } from '@/lib/money/pricing-flow'
import { prisma, freshWorld } from './harness'
import { issueClientCycle, clientCyclesDue, clientStatementKey } from '@/lib/money/client-cycle-db'
import { cycleIndexOn } from '@/lib/money/flow-fee-db'
import { cycle } from '@/lib/money/tenant-fee'
import { readSeatCount } from '@/lib/money/billing-db'
import { runDunning, etymeFlowPausedFor } from '@/lib/money/etyme-books-db'
import { seatEtymeAsMsp } from './etyme-msp-seat'

/**
 * B1/B2 (decisions 175, 177, 189, 191): the client's cycle is written on
 * Etyme's statement — the seat tier's price (decision 210), its 1% fee raised to the $199 minimum,
 * the $0.00 tax line — once per cycle, a missed night is caught up, and
 * Etyme's own invoice gets nudges on day 3 and day 7 past due and locks new flow on day 14 (decision 210).
 *
 * SETUP: Etyme's own record is seated as the client's MSP (decision 210: the
 * fee applies only where Etyme is the MSP in the flow); the client's activation, one payment and the PAID status are
 * written here; recording a payment is the payment door's (its own tests).
 * The client's other payments are marked settled outside Etyme so only the
 * one this story pays counts.
 */
const DAY = 86_400_000
const s: Record<string, any> = {}

describe('the client’s cycle is written on Etyme’s statement', () => {
  beforeAll(async () => {
    await freshWorld()
    const inv = await prisma.invoice.findFirstOrThrow({
      orderBy: { id: 'asc' },
      where: {
        status: 'SUBMITTED', currency: 'USD',
        invoiceLines: { some: {}, every: { personId: { not: null }, sellContract: { company: { claimedAt: { not: null } }, clientCompany: { claimedAt: { not: null } } } } },
      },
      select: { id: true, total: true, currency: true, invoiceLines: { select: { sellContract: { select: { companyId: true, clientCompanyId: true } } }, take: 1 } },
    })
    const sc = inv.invoiceLines[0].sellContract!
    const activatedAt = new Date(Date.UTC(2026, 0, 15))
    await prisma.company.update({ where: { id: sc.clientCompanyId }, data: { activatedAt, billingExempt: false } })
    await prisma.payment.updateMany({ where: { payerCompanyId: sc.clientCompanyId }, data: { settledVia: 'OUTSIDE' } })
    // Cycle 4 runs 2026-05-15 to 2026-06-14; the payment settles inside it, for work inside it.
    const n = 4
    const c = cycle(activatedAt, n)
    await prisma.invoice.update({ where: { id: inv.id }, data: { status: 'PAID', paid: inv.total, periodStart: new Date(c.start.getTime() + 2 * DAY) } })
    await prisma.invoiceLine.updateMany({ where: { invoiceId: inv.id }, data: { servicePeriodStart: new Date(c.start.getTime() + 2 * DAY) } })
    await prisma.payment.create({ data: { invoiceId: inv.id, payerCompanyId: sc.clientCompanyId, receivedByCompanyId: sc.companyId, amount: inv.total, currency: 'USD', reference: 'BANK-CLIENT-1', receivedAt: new Date(c.start.getTime() + 5 * DAY), settledVia: 'UNKNOWN' } })
    await seatEtymeAsMsp(sc.clientCompanyId)
    Object.assign(s, { client: sc.clientCompanyId, supplier: sc.companyId, activatedAt, n, c })
  }, 240_000)

  it('a cycle still running is refused in a sentence, and nothing is written', async () => {
    const open = cycleIndexOn(s.activatedAt, new Date())
    const r = await issueClientCycle({ clientId: s.client, cycleIndex: open })
    expect(r).toEqual({ ok: false, says: 'This cycle is still running. Its statement is issued the day after it ends.' })
    expect(await prisma.etymeInvoice.findUnique({ where: { sourceKey: clientStatementKey(s.client, open) } })).toBeNull()
  })

  it('the ended cycle is written on the client’s statement: the seat tier’s price, never per seat (decision 210), the client fee at the $199 minimum or more, and a $0.00 tax line, adding up', async () => {
    const r = await issueClientCycle({ clientId: s.client, cycleIndex: s.n })
    expect(r.ok, JSON.stringify(r)).toBe(true)
    const inv = await prisma.etymeInvoice.findUniqueOrThrow({ where: { sourceKey: clientStatementKey(s.client, s.n) } })
    const lines = await prisma.etymeInvoiceLine.findMany({ where: { invoiceId: inv.id }, orderBy: { position: 'asc' } })
    const seats = await readSeatCount(s.client, s.c.start)
    expect(lines.filter((l) => l.kind === 'SEATS').reduce((t, l) => t + l.amountCents, 0)).toBe(seats === 0 ? 0 : (tierForSeats(seats) as { ok: true; tier: { priceCents: number } }).tier.priceCents)
    const fee = lines.filter((l) => l.kind === 'CLIENT_FEE').reduce((t, l) => t + l.amountCents, 0)
    expect(fee).toBeGreaterThanOrEqual(19900)
    expect(lines.at(-1)).toMatchObject({ kind: 'TAX', amountCents: 0, description: 'Tax not yet calculated' })
    expect(inv.totalCents).toBe(lines.reduce((t, l) => t + l.amountCents, 0))
    expect(inv.dueAt.getTime() - inv.issuedAt.getTime()).toBe(30 * DAY)
  })

  it('asked again, the same cycle is never written twice', async () => {
    const r = await issueClientCycle({ clientId: s.client, cycleIndex: s.n })
    expect(r).toMatchObject({ ok: true, already: true })
    expect(await prisma.etymeInvoice.count({ where: { sourceKey: clientStatementKey(s.client, s.n) } })).toBe(1)
  })

  it('a night that did not run is caught up: every ended cycle after the last statement is due, oldest first', async () => {
    const due = await clientCyclesDue(s.client, new Date())
    const open = cycleIndexOn(s.activatedAt, new Date())
    expect(due[0]).toBe(s.n + 1)
    expect(due.at(-1)).toBe(open - 1)
  })

  it('an agency that absorbs the client’s fee gets the client’s whole fee on its own invoice, and the client’s statement carries none', async () => {
    const m = s.n + 1
    const c = cycle(s.activatedAt, m)
    const by = (await prisma.context.findFirstOrThrow({ where: { companyId: s.supplier }, select: { personId: true } })).personId
    await prisma.clientFeeAbsorbChange.create({ data: { supplierCompanyId: s.supplier, clientCompanyId: s.client, seq: 1, fromAbsorb: false, toAbsorb: true, byPersonId: by, reason: 'We pay our client’s fee.', at: c.start } })
    // SETUP: one agency serves the client in this cycle; other agencies' lines are set aside for this read and put back.
    // A client served by two agencies is the pure split's case (client-cycle-statement.test).
    const others = await prisma.sellContract.findMany({ where: { clientCompanyId: s.client, companyId: { not: s.supplier }, state: { not: 'DRAFT' } }, select: { id: true, state: true } })
    await prisma.sellContract.updateMany({ where: { id: { in: others.map((o) => o.id) } }, data: { state: 'DRAFT' } })
    let r
    try { r = await issueClientCycle({ clientId: s.client, cycleIndex: m }) } finally {
      for (const o of others) await prisma.sellContract.update({ where: { id: o.id }, data: { state: o.state } })
    }
    expect(r.ok, JSON.stringify(r)).toBe(true)
    const absorbed = await prisma.etymeInvoice.findUnique({ where: { sourceKey: `client-fee-absorbed:${s.client}:${m}:${s.supplier}` } })
    expect(absorbed?.tenantCompanyId).toBe(s.supplier)
    const clientInv = await prisma.etymeInvoice.findUniqueOrThrow({ where: { sourceKey: clientStatementKey(s.client, m) } })
    expect(await prisma.etymeInvoiceLine.count({ where: { invoiceId: clientInv.id, kind: 'CLIENT_FEE' } })).toBe(0)
  })
})

describe('Etyme’s own invoices: soft nudges on day 3 and day 7 past due, hard lock on day 14 (decision 210)', () => {
  it('an unpaid statement gets a nudge on day 3 and day 7 past due, and a third run sends none', async () => {
    const inv = await prisma.etymeInvoice.findUniqueOrThrow({ where: { sourceKey: clientStatementKey(s.client, s.n) } })
    expect((await runDunning(new Date(inv.dueAt.getTime() + 1000))).sent.filter((x) => x.invoiceId === inv.id)).toEqual([])
    const d3 = await runDunning(new Date(inv.dueAt.getTime() + 3 * DAY))
    expect(d3.sent.filter((x) => x.invoiceId === inv.id)).toEqual([{ invoiceId: inv.id, step: 3 }])
    const d7 = await runDunning(new Date(inv.dueAt.getTime() + 7 * DAY))
    expect(d7.sent.filter((x) => x.invoiceId === inv.id)).toEqual([{ invoiceId: inv.id, step: 7 }])
    const again = await runDunning(new Date(inv.dueAt.getTime() + 20 * DAY))
    expect(again.sent.filter((x) => x.invoiceId === inv.id)).toEqual([])
  })

  it('new flow is not locked at 13 days past due, and is locked at 14, in a sentence naming the invoice', async () => {
    const inv = await prisma.etymeInvoice.findUniqueOrThrow({ where: { sourceKey: clientStatementKey(s.client, s.n) } })
    expect(await etymeFlowPausedFor(s.client, new Date(inv.dueAt.getTime() + 13 * DAY))).toEqual({ paused: false })
    const p = await etymeFlowPausedFor(s.client, new Date(inv.dueAt.getTime() + 14 * DAY))
    expect(p).toEqual({ paused: true, says: expect.stringContaining(inv.number) })
  })
})
