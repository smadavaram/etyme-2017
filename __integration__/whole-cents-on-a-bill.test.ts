import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { POST as pay } from '@/app/api/invoices/[id]/payments/route'
import { fromPrismaDecimal } from '@/lib/money'

/**
 * Whole cents on a bill (M1). Two payments whose whole-currency figures a
 * float sum leaves short of the total settle it to the cent, and the
 * Decimal columns hold exactly what the cents say.
 *
 * Built on the same world as invoice-payment.test.ts.
 */

const w = {
  invoice: '',
  number: '',
  currency: 'USD',
  vendor: '',
  vendorName: '',
  ownerEmail: '',
  ownerContext: '',
  ownerId: '',
  ownerName: '',
}

async function owedCents() {
  const inv = await prisma.invoice.findUniqueOrThrow({ where: { id: w.invoice } })
  return fromPrismaDecimal(inv.total, inv.currency).minor - fromPrismaDecimal(inv.paid, inv.currency).minor
}

async function viaRoute(amount: number, reference: string) {
  as(w.ownerEmail)
  return json(
    await pay(
      req('POST', `/api/invoices/${w.invoice}/payments`, { amount, method: 'ACH', reference }, { 'x-context-id': w.ownerContext }),
      { params: Promise.resolve({ id: w.invoice }) }
    )
  )
}

beforeAll(async () => {
  await freshWorld()
  // A bill a supplier raised on an agreement, with more than $100 still
  // owed, whose firm has an owner who can record what arrived.
  const candidates = await prisma.invoice.findMany({
    where: { status: { in: ['ISSUED', 'SUBMITTED'] }, engagement: { msaId: { not: null } } },
    select: { id: true, number: true, total: true, paid: true, currency: true, engagement: { select: { msa: { select: { vendorId: true } } } } },
    orderBy: { number: 'asc' },
  })
  for (const c of candidates) {
    const owed = fromPrismaDecimal(c.total, c.currency).minor - fromPrismaDecimal(c.paid, c.currency).minor
    const vendorId = c.engagement.msa?.vendorId
    if (!vendorId || owed < 10_000) continue
    const owner = await prisma.context.findFirst({
      where: { companyId: vendorId, role: { name: 'Owner' } },
      select: { id: true, person: { select: { id: true, name: true, primaryEmail: true } }, company: { select: { name: true } } },
    })
    if (!owner?.person.primaryEmail) continue
    Object.assign(w, {
      invoice: c.id, number: c.number, currency: c.currency, vendor: vendorId, vendorName: owner.company?.name ?? '',
      ownerEmail: owner.person.primaryEmail, ownerContext: owner.id, ownerId: owner.person.id, ownerName: owner.person.name,
    })
    break
  }
  expect(w.invoice, 'the seeded world has a supplier bill with money still owed').not.toBe('')
})

describe('whole cents on a bill', () => {
  it('payments of 100.10 and 200.20 dollars settle a 300.30 dollar bill to the cent, and it reads paid', async () => {
    await prisma.payment.deleteMany({ where: { invoiceId: w.invoice } })
    await prisma.invoice.update({ where: { id: w.invoice }, data: { total: '300.30', paid: '0', currency: 'USD', status: 'SUBMITTED' } })

    const first = await viaRoute(100.1, 'M1-first')
    expect(first.status, JSON.stringify(first.body)).toBe(201)
    expect(await owedCents()).toBe(20020)

    const second = await viaRoute(200.2, 'M1-second')
    expect(second.status, JSON.stringify(second.body)).toBe(201)

    const inv = await prisma.invoice.findUniqueOrThrow({ where: { id: w.invoice } })
    expect(inv.status).toBe('PAID')
    expect(inv.paid.toString()).toBe(inv.total.toString())
    expect(await owedCents()).toBe(0)

    const rows = await prisma.payment.findMany({ where: { invoiceId: w.invoice }, select: { amount: true, currency: true } })
    expect(rows.reduce((n, r) => n + fromPrismaDecimal(r.amount, r.currency).minor, 0)).toBe(30030)
  })

  it('a payment of one cent more than is owed is refused and nothing is written', async () => {
    await prisma.payment.deleteMany({ where: { invoiceId: w.invoice } })
    await prisma.invoice.update({ where: { id: w.invoice }, data: { total: '300.30', paid: '100.10', currency: 'USD', status: 'PARTIALLY_PAID' } })
    const r = await viaRoute(200.21, 'M1-over')
    expect(r.status).not.toBe(201)
    expect(await owedCents()).toBe(20020)
    expect(await prisma.payment.count({ where: { invoiceId: w.invoice } })).toBe(0)
  })
})
