import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, freshWorld } from './harness'
import { issueClientCycle, clientStatementKey } from '@/lib/money/client-cycle-db'
import { cycle } from '@/lib/money/tenant-fee'
import { seatEtymeAsMsp } from './etyme-msp-seat'

/**
 * Decision 220: the client's 1% flow fee applies only when Etyme is the
 * client's MSP, as the supplier's 2% already does. Proved on the client's
 * statement writer: the same paid bill carries the fee with Etyme running the
 * program, and none with no MSP, with another MSP, or after Etyme's seat ends.
 *
 * SETUP, as in client-cycle-writer: one paid bill inside cycle 4, every other
 * payment of the client marked settled outside Etyme. Every name is made up.
 */
const DAY = 86_400_000
const s: Record<string, any> = {}

/**
 * The client fee for the cycle's own month. A line marked "[service month …]"
 * is a month before it, billed late, and follows that month's own MSP.
 */
async function feeOn(n: number): Promise<number> {
  await issueClientCycle({ clientId: s.client, cycleIndex: n })
  const inv = await prisma.etymeInvoice.findUnique({ where: { sourceKey: clientStatementKey(s.client, n) } })
  if (!inv) return 0
  const lines = await prisma.etymeInvoiceLine.findMany({ where: { invoiceId: inv.id, kind: 'CLIENT_FEE' } })
  return lines.filter((l) => !/\[service month /.test(l.description)).reduce((t, l) => t + l.amountCents, 0)
}

async function resetStatements() {
  const heads = await prisma.etymeInvoice.findMany({ where: { sourceKey: { startsWith: `client-cycle:${s.client}:` } }, select: { id: true } })
  await prisma.etymeInvoiceLine.deleteMany({ where: { invoiceId: { in: heads.map((h) => h.id) } } })
  await prisma.etymeInvoice.deleteMany({ where: { id: { in: heads.map((h) => h.id) } } })
  await prisma.programSeat.deleteMany({ where: { clientCompanyId: s.client } })
}

describe('the client’s 1% applies only where Etyme is the client’s MSP', () => {
  beforeAll(async () => {
    await freshWorld()
    const inv = await prisma.invoice.findFirstOrThrow({
      orderBy: { id: 'asc' },
      where: {
        status: 'SUBMITTED', currency: 'USD',
        invoiceLines: { some: {}, every: { personId: { not: null }, sellContract: { company: { claimedAt: { not: null } }, clientCompany: { claimedAt: { not: null } } } } },
      },
      select: { id: true, total: true, invoiceLines: { select: { sellContract: { select: { companyId: true, clientCompanyId: true } } }, take: 1 } },
    })
    const sc = inv.invoiceLines[0].sellContract!
    const activatedAt = new Date(Date.UTC(2026, 0, 15))
    await prisma.company.update({ where: { id: sc.clientCompanyId }, data: { activatedAt, billingExempt: false } })
    await prisma.payment.updateMany({ where: { payerCompanyId: sc.clientCompanyId }, data: { settledVia: 'OUTSIDE' } })
    const n = 4
    const c = cycle(activatedAt, n)
    await prisma.invoice.update({ where: { id: inv.id }, data: { status: 'PAID', paid: inv.total, periodStart: new Date(c.start.getTime() + 2 * DAY) } })
    await prisma.invoiceLine.updateMany({ where: { invoiceId: inv.id }, data: { servicePeriodStart: new Date(c.start.getTime() + 2 * DAY) } })
    await prisma.payment.create({ data: { invoiceId: inv.id, payerCompanyId: sc.clientCompanyId, receivedByCompanyId: sc.companyId, amount: inv.total, currency: 'USD', reference: 'BANK-MSP-ONLY-1', receivedAt: new Date(c.start.getTime() + 5 * DAY), settledVia: 'UNKNOWN' } })
    // Another firm that runs programs, with no fee rules of its own on Etyme.
    s.otherMsp = (await prisma.company.create({ data: { name: 'Larkspur Program Office', slug: 'larkspur-msp-only-test', kind: 'VENDOR', claimedAt: new Date() } })).id
    Object.assign(s, { client: sc.clientCompanyId, n, c })
  }, 240_000)

  it('with Etyme running the client’s program, the paid bill carries the client fee', async () => {
    await resetStatements()
    await seatEtymeAsMsp(s.client)
    expect(await feeOn(s.n)).toBeGreaterThanOrEqual(19900)
  })

  it('with no MSP on the client’s program, the same bill carries no client fee and no minimum', async () => {
    await resetStatements()
    expect(await feeOn(s.n)).toBe(0)
  })

  it('with another firm as the client’s MSP, Etyme charges no client fee', async () => {
    await resetStatements()
    const role = await prisma.role.findFirstOrThrow({ where: { companyId: s.client }, select: { id: true } })
    const by = await prisma.context.findFirstOrThrow({ where: { companyId: s.client }, select: { personId: true } })
    const from = new Date(Date.UTC(2020, 0, 1))
    await prisma.programSeat.create({ data: { clientCompanyId: s.client, officeCompanyId: s.otherMsp, roleId: role.id, grantedById: by.personId, grantedAt: from, validFrom: from, reason: 'Larkspur runs our program.' } })
    expect(await feeOn(s.n)).toBe(0)
  })

  it('Etyme’s seat ended before the cycle: no client fee for that cycle’s own month', async () => {
    await resetStatements()
    await seatEtymeAsMsp(s.client)
    await prisma.programSeat.updateMany({ where: { clientCompanyId: s.client }, data: { validTo: new Date(s.c.start.getTime() - DAY) } })
    expect(await feeOn(s.n)).toBe(0)
  })
})
