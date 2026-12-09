import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'

import { PATCH as payBill } from '@/app/api/ap/bills/route'
import { POST as releaseBlock } from '@/app/api/ap/bills/[id]/release-block/route'
import { mayPayKeyedReceipt } from '@/lib/money/keyed-receipt'
import { book } from '@/lib/money/ledger-events'
import { onBankConfirmed } from '@/lib/gl'

/**
 * Record 205 items 1 and 4, held the way an ERP holds them: a payment
 * block stops every way of paying, the person who posted a blocked
 * receipt never releases it, and a closed month takes no new entry.
 */

const D = '@demo.etyme.local'
const PAYROLL = `world-brightmoor-payroll${D}`
const FINANCE = `world-brightmoor-finance${D}`
const s: Record<string, any> = {}

describe('payment blocks and closed months, as an ERP holds them', () => {
  beforeAll(async () => {
    await freshWorld()
    s.brightmoor = (await prisma.company.findUniqueOrThrow({ where: { slug: 'world-brightmoor' }, select: { id: true, booksClosedThrough: true } }))
    const open = await prisma.vendorBill.findMany({
      where: { companyId: s.brightmoor.id, status: { in: ['RECEIVED', 'APPROVED'] }, paidCents: 0 },
      select: { id: true, number: true }, orderBy: { createdAt: 'asc' },
    })
    for (const b of open) if (!s.bill && (await mayPayKeyedReceipt(b.id))?.ok) s.bill = b
    if (!s.bill) throw new Error('The seeded world holds no payable typed-in receipt at Brightmoor.')
    s.payroll = (await prisma.person.findFirstOrThrow({ where: { primaryEmail: PAYROLL }, select: { id: true } })).id
    // Blocked as the intake blocks it, posted by the payroll seat.
    await prisma.vendorBill.update({ where: { id: s.bill.id }, data: { paymentBlockReason: `Payment of ${s.bill.number} is blocked.`, paymentBlockedAt: new Date() } })
    await prisma.automationLog.create({
      data: {
        companyId: s.brightmoor.id, action: 'PAYMENT_BLOCKED', summary: 'blocked', reason: 'test setup',
        payload: { vendorBillId: s.bill.id, postedById: s.payroll },
      },
    })
  }, 600_000)

  afterAll(async () => {
    await prisma.company.update({ where: { id: s.brightmoor.id }, data: { booksClosedThrough: s.brightmoor.booksClosedThrough } })
  })

  it('a blocked invoice receipt cannot be paid from its own row while the block stands', async () => {
    expect((await mayPayKeyedReceipt(s.bill.id))?.ok).toBe(false)
    as(FINANCE)
    const r = await json(await payBill(req('PATCH', '/api/ap/bills', { id: s.bill.id, method: 'ACH', reference: 'BLOCK-ACH-1' })))
    expect(r.status, JSON.stringify(r.body)).toBe(409)
    expect(r.body.error.code).toBe('PAYMENT_BLOCKED')
    const after = await prisma.vendorBill.findUniqueOrThrow({ where: { id: s.bill.id }, select: { paidCents: true } })
    expect(after.paidCents).toBe(0)
  })

  it('the person who posted a blocked invoice receipt cannot release its block', async () => {
    as(PAYROLL)
    const r = await json(await releaseBlock(req('POST', `/api/ap/bills/${s.bill.id}/release-block`, { reason: 'I accept the difference' }), { params: Promise.resolve({ id: s.bill.id }) }))
    expect(r.status, JSON.stringify(r.body)).toBe(409)
    expect(r.body.error.message).toMatch(/somebody else/)
  })

  it('somebody other than the poster releases the block, and then the receipt can be paid', async () => {
    as(FINANCE)
    const r = await json(await releaseBlock(req('POST', `/api/ap/bills/${s.bill.id}/release-block`, { reason: 'The extra hours were agreed by phone' }), { params: Promise.resolve({ id: s.bill.id }) }))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect((await mayPayKeyedReceipt(s.bill.id))?.ok).toBe(true)
  })

  it('a money event dated in a closed month books on the first day of the first open month', async () => {
    await prisma.company.update({ where: { id: s.brightmoor.id }, data: { booksClosedThrough: new Date('2026-11-30') } })
    const id = await book(prisma, {
      companyId: s.brightmoor.id, source: 'PAYMENT_RUN', sourceId: `bank:closed-period-test-${Date.now()}`, currency: 'USD',
      entry: onBankConfirmed({ postedAt: new Date('2026-11-28T00:00:00Z'), ref: 'closed-month test', amountCents: 1000 }),
    })
    const e = await prisma.journalEntry.findUniqueOrThrow({ where: { id }, select: { postedAt: true } })
    expect(e.postedAt.toISOString().slice(0, 10)).toBe('2026-12-01')
  })

  it('a money event dated in an open month keeps its own date', async () => {
    const id = await book(prisma, {
      companyId: s.brightmoor.id, source: 'PAYMENT_RUN', sourceId: `bank:open-period-test-${Date.now()}`, currency: 'USD',
      entry: onBankConfirmed({ postedAt: new Date('2026-12-03T00:00:00Z'), ref: 'open-month test', amountCents: 1000 }),
    })
    const e = await prisma.journalEntry.findUniqueOrThrow({ where: { id }, select: { postedAt: true } })
    expect(e.postedAt.toISOString().slice(0, 10)).toBe('2026-12-03')
  })
})
