import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, freshWorld } from './harness'
import { flowLockFor, loadReceivables, customerOf } from '@/app/api/ar/book'
import { recordInvoicePayment } from '@/lib/money/invoice-payment'

/**
 * Decision 208: a sent bill is the customer's open item; a payment clears
 * it, never an edit to the bill. Fourteen days past due unpaid, new work
 * with that customer is paused (the hard lock), and the payment lifts it.
 *
 * SETUP: the due date and the payment row are written here; the payment
 * door has its own tests.
 */
const s: Record<string, any> = {}
const DAY = 86_400_000

describe('a bill fourteen days past due pauses new work with that client until a payment clears it', () => {
  beforeAll(async () => {
    await freshWorld()
    const brightmoor = await prisma.company.findUniqueOrThrow({ where: { slug: 'world-brightmoor' }, select: { id: true } })
    const open = (await loadReceivables(brightmoor.id)).filter((i) => i.status === 'SUBMITTED' && Number(i.paid) === 0)
    const bill = open[0]
    const customerId = customerOf(bill).client!.id
    // Every other open bill to this customer is cleared, so this one bill decides.
    for (const o of open.filter((x) => x.id !== bill.id && customerOf(x).client?.id === customerId)) {
      await prisma.invoice.update({ where: { id: o.id }, data: { dueAt: new Date(Date.now() + 30 * DAY) } })
    }
    Object.assign(s, { supplier: brightmoor.id, bill, customerId })
  }, 240_000)

  it('thirteen days past due, new work goes on', async () => {
    await prisma.invoice.update({ where: { id: s.bill.id }, data: { dueAt: new Date(Date.now() - 13 * DAY) } })
    expect((await flowLockFor(s.supplier, s.customerId)).locked).toBe(false)
  })

  it('fourteen days past due, new work with the client is paused, and the sentence names the bill', async () => {
    await prisma.invoice.update({ where: { id: s.bill.id }, data: { dueAt: new Date(Date.now() - 14 * DAY - 3_600_000) } })
    const lock = await flowLockFor(s.supplier, s.customerId)
    expect(lock.locked).toBe(true)
    if (lock.locked) expect(lock.says).toContain(`bill ${s.bill.number} is 14 days past due`)
  })

  it('a payment that clears the bill lifts the pause, and the bill itself is never edited to say so', async () => {
    const before = await prisma.invoice.findUniqueOrThrow({ where: { id: s.bill.id }, select: { total: true, number: true, periodStart: true } })
    // Through the one payment door: the supplier records the money that arrived.
    const seat = await prisma.person.findUniqueOrThrow({ where: { primaryEmail: 'world-brightmoor@demo.etyme.local' }, select: { id: true, name: true } })
    const r = await prisma.$transaction((tx) => recordInvoicePayment(tx, {
      invoiceId: s.bill.id, amountCents: Math.round(Number(before.total) * 100), method: 'WIRE', reference: 'BANK-CLEAR-1',
      appliedById: seat.id, onBooksOf: s.supplier, seatId: null,
      recordedBy: { companyId: s.supplier, companyName: 'Brightmoor Staffing', personName: seat.name }, reason: 'Payment recorded',
    } as any))
    expect(r.ok, JSON.stringify(r)).toBe(true)
    expect((await flowLockFor(s.supplier, s.customerId)).locked).toBe(false)
    const after = await prisma.invoice.findUniqueOrThrow({ where: { id: s.bill.id }, select: { total: true, number: true, periodStart: true } })
    expect(after).toEqual(before)
  })
})
