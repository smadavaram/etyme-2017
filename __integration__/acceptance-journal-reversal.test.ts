import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, freshWorld } from './harness'
import { acceptanceBookings, bookReversals, contextsFor } from '@/lib/money/acceptance-journal'
import { bookMany } from '@/lib/money/ledger-events'

/** Record 203, row 1 (reversals, never edits), against the database. */

const SELECT = {
  id: true, companyId: true, kind: true, txAmountCents: true, txCurrency: true, postedAt: true, says: true,
  source: true, reversalOfId: true, projectOrderId: true, personId: true, clientCompanyId: true,
  sellContractId: true, buyContractId: true, sourceId: true,
} as const

/** A seeded accepted REVENUE week with its journal entries taken away, as before the books existed. */
async function revenueWithoutBooks(skip: number) {
  const p = await prisma.orderPosting.findMany({
    where: { source: 'TIMESHEET', kind: 'REVENUE', reverses: null, txAmountCents: { gt: 0 } },
    orderBy: { id: 'asc' }, skip, take: 1, select: SELECT,
  }).then((r) => r[0])
  if (!p) throw new Error('The seeded world has no accepted revenue week.')
  await prisma.journalLine.deleteMany({ where: { entry: { sourceId: { in: [p.id, `gr:${p.id}`] } } } })
  await prisma.journalEntry.deleteMany({ where: { sourceId: { in: [p.id, `gr:${p.id}`] } } })
  return p
}

beforeAll(async () => { await freshWorld() }, 300_000)

describe('a withdrawn acceptance is booked as a reversal of its original', () => {
  it('withdrawing a week accepted before the books existed books the original too, so the reversal points at it and revenue is not driven below zero', async () => {
    const p = await revenueWithoutBooks(0)
    const rev = await prisma.orderPosting.create({
      data: {
        projectOrderId: p.projectOrderId, companyId: p.companyId, kind: 'REVENUE', amountCents: -p.txAmountCents,
        txCurrency: p.txCurrency, txAmountCents: -p.txAmountCents, postedAt: p.postedAt, source: 'REVERSAL',
        sourceId: `withdrawn:${p.id}`, says: 'Acceptance withdrawn (test setup)', reversalOfId: p.id,
        personId: p.personId, clientCompanyId: p.clientCompanyId, sellContractId: p.sellContractId,
      },
      select: { id: true },
    })
    await bookReversals([rev.id])
    const original = await prisma.journalEntry.findUnique({ where: { source_sourceId: { source: 'TIMESHEET', sourceId: p.id } }, select: { id: true } })
    expect(original).not.toBeNull()
    const reversal = await prisma.journalEntry.findUniqueOrThrow({ where: { source_sourceId: { source: 'REVERSAL', sourceId: rev.id } }, select: { reversalOfId: true } })
    expect(reversal.reversalOfId).toBe(original!.id)
    const revenue = await prisma.journalLine.findMany({ where: { account: { code: '4000' }, entry: { sourceId: { in: [p.id, rev.id] } } }, select: { debitCents: true, creditCents: true } })
    expect(revenue.reduce((n, l) => n + l.creditCents - l.debitCents, 0)).toBe(0)
  })
})

describe('booking the same postings twice at once', () => {
  it('two bookings of the same week at the same moment both finish and the week is on the books once', async () => {
    const p = await revenueWithoutBooks(1)
    const ctx = await contextsFor([p])
    const b = acceptanceBookings(p, ctx.get(p.id)!)
    const r = await Promise.allSettled([bookMany(b), bookMany(b), bookMany(b)])
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled', 'fulfilled'])
    expect(await prisma.journalEntry.count({ where: { source: 'TIMESHEET', sourceId: p.id } })).toBe(1)
  })
})
