import { describe, it, expect, beforeAll } from 'vitest'
import { execSync } from 'node:child_process'
import { prisma, freshWorld, resetDatabase } from './harness'

/** Decision 216 (a): on the seeded world, no bill reads paid above its total. */
describe('no seeded bill is paid above its total (decision 216)', () => {
  beforeAll(async () => { await freshWorld() })

  it('on the seeded world no invoice has its paid figure or its payment rows above its total', async () => {
    const invoices = await prisma.invoice.findMany({ select: { number: true, total: true, paid: true, payments: { select: { amount: true } } } })
    expect(invoices.length).toBeGreaterThan(0)
    const over = invoices.filter((i) => {
      const paidCents = Math.round(Number(i.paid) * 100)
      const rowsCents = i.payments.reduce((s, p) => s + Math.round(Number(p.amount) * 100), 0)
      const totalCents = Math.round(Number(i.total) * 100)
      return paidCents > totalCents || rowsCents > totalCents
    }).map((i) => i.number)
    expect(over).toEqual([])
  })
})

/**
 * The demo seed itself (prisma/seed.ts), where IN_BRIM01_001 lives: the
 * world above is built by another seed and never held that bill, so the
 * ruling's check is run on the seed it names (review, 2026-12-13).
 */
describe('the demo seed pays no bill above its total (decision 216)', () => {
  const overTotal = async () => {
    const invoices = await prisma.invoice.findMany({ select: { number: true, status: true, total: true, paid: true, payments: { select: { amount: true } } } })
    const cents = (n: unknown) => Math.round(Number(n) * 100)
    return { invoices, over: invoices.filter((i) => cents(i.paid) > cents(i.total) || i.payments.reduce((t, p) => t + cents(p.amount), 0) > cents(i.total)).map((i) => i.number) }
  }

  beforeAll(async () => {
    await resetDatabase()
    execSync('npx tsx prisma/seed.ts', { env: { ...process.env }, stdio: 'ignore' })
  }, 600_000)

  it('after the demo seed runs, no bill has its paid figure or its payment rows above its total', async () => {
    const { invoices, over } = await overTotal()
    expect(invoices.length).toBeGreaterThan(0)
    expect(over).toEqual([])
  })

  it('IN_BRIM01_001 and IN_NORTHBEND01_001 read paid at exactly their final total, with one payment row for it', async () => {
    const { invoices } = await overTotal()
    for (const number of ['IN_BRIM01_001', 'IN_NORTHBEND01_001']) {
      const bill = invoices.find((i) => i.number === number)!
      expect(bill.status).toBe('PAID')
      expect(Number(bill.paid)).toBe(Number(bill.total))
      expect(bill.payments.map((p) => Number(p.amount))).toEqual([Number(bill.total)])
    }
  })
})
