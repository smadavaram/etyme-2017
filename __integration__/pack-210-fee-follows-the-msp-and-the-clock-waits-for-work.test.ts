import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, freshWorld } from './harness'
import { createCompany } from '@/lib/company-create'
import { ensureEtymeTenant } from '@/lib/money/etyme-tenant'
import { settleFlowFee } from '@/lib/money/flow-fee-db'
import { issueClientCycle, clientStatementKey } from '@/lib/money/client-cycle-db'
import { cycle } from '@/lib/money/tenant-fee'
import { firstOwnBusinessOn } from '@/lib/money/own-business'
import { startTrialClockIfRunning } from '@/lib/money/affiliate-activation'

/**
 * Decision 210 (the Dec 10 requirements pack, §2), found by the independent
 * review of the money build:
 *
 * - Layer 3: Etyme's 1% / 2% fee applies ONLY when Etyme itself is the MSP in
 *   the flow. The two writers of the fee charged every pair of firms on Etyme.
 * - Platform mechanics: the 60 free days start at the later of the contract's
 *   created date and its actual start. A line nobody activated burned them,
 *   and the day written at activation was the day a bill was sent.
 *
 * SETUP: payments, PAID statuses, seats and lines are written here; how each
 * is recorded on a screen is its own door's test.
 */
const DAY = 86_400_000
const D = (s: string) => new Date(`${s}T00:00:00.000Z`)
const s: Record<string, any> = {}

async function seat(clientId: string, officeId: string, data: { validFrom: Date; revokedAt?: Date | null }) {
  const role = await prisma.role.findFirstOrThrow({ where: { companyId: clientId }, select: { id: true } })
  const by = await prisma.context.findFirstOrThrow({ where: { companyId: clientId }, select: { personId: true } })
  return prisma.programSeat.create({
    data: { clientCompanyId: clientId, officeCompanyId: officeId, roleId: role.id, grantedById: by.personId, grantedAt: data.validFrom, validFrom: data.validFrom, revokedAt: data.revokedAt ?? null, reason: 'Runs our contingent program.' },
  })
}

describe('the supplier’s 2% follows the MSP: it is charged only where Etyme runs the client’s program (decision 210)', () => {
  beforeAll(async () => {
    await freshWorld()
    const inv = await prisma.invoice.findFirstOrThrow({
      where: { status: 'SUBMITTED', currency: 'USD', invoiceLines: { some: { sellContract: { company: { claimedAt: { not: null } }, clientCompany: { claimedAt: { not: null } } } } } },
      select: { id: true, number: true, total: true, currency: true, invoiceLines: { select: { sellContract: { select: { companyId: true, clientCompanyId: true } } }, take: 1 } },
    })
    const sc = inv.invoiceLines[0].sellContract!
    await prisma.company.update({ where: { id: sc.companyId }, data: { activatedAt: new Date(Date.now() - 120 * DAY) } })
    const pay = await prisma.payment.create({ data: { invoiceId: inv.id, payerCompanyId: sc.clientCompanyId, receivedByCompanyId: sc.companyId, amount: inv.total, currency: inv.currency, reference: 'BANK-MSP-1' } })
    await prisma.invoice.update({ where: { id: inv.id }, data: { status: 'PAID', paid: inv.total } })
    await prisma.programSeat.deleteMany({ where: { clientCompanyId: sc.clientCompanyId } })
    const staff = await prisma.person.create({ data: { name: 'Etyme Staff', primaryEmail: 'staff@msp-rule.example' } })
    const etyme = await ensureEtymeTenant(prisma, staff.id)
    const other = await prisma.company.findFirstOrThrow({ where: { kind: 'MSP', id: { notIn: [etyme.id, sc.clientCompanyId, sc.companyId] } }, select: { id: true } })
    Object.assign(s, { inv, client: sc.clientCompanyId, supplier: sc.companyId, payment: pay.id, cents: Math.round(Number(inv.total) * 100), etyme: etyme.id, other: other.id })
  }, 240_000)

  const settle = () => settleFlowFee({ invoiceId: s.inv.id, status: 'PAID', paymentId: s.payment })
  const charges = () => prisma.billingCharge.count({ where: { sourceKey: `flow-seller:${s.inv.id}` } })

  it('a client invoice paid where no MSP runs the program earns Etyme no flow fee, and says so', async () => {
    expect(await settle()).toEqual({ charged: false, says: 'No MSP runs this flow, so it carries no MSP fee.' })
    expect(await charges()).toBe(0)
  })

  it('a client invoice paid where another MSP runs the program earns Etyme no flow fee: that MSP sets its own rules', async () => {
    const other = await seat(s.client, s.other, { validFrom: new Date(Date.now() - 200 * DAY) })
    expect(await settle()).toEqual({ charged: false, says: 'The MSP running this flow has set no fee rules, so it carries no fee.' })
    expect(await charges()).toBe(0)
    await prisma.programSeat.delete({ where: { id: other.id } })
  })

  it('a client invoice paid after the client ended Etyme’s MSP seat earns no flow fee', async () => {
    const ended = await seat(s.client, s.etyme, { validFrom: new Date(Date.now() - 200 * DAY), revokedAt: new Date(Date.now() - 5 * DAY) })
    expect(await settle()).toMatchObject({ charged: false })
    expect(await charges()).toBe(0)
    await prisma.programSeat.delete({ where: { id: ended.id } })
  })

  it('a client invoice paid where Etyme is the MSP earns the 2% of Etyme’s own configuration, once', async () => {
    await seat(s.client, s.etyme, { validFrom: new Date(Date.now() - 200 * DAY) })
    const r = await settle()
    expect(r.charged && r.feeCents).toBe(Math.round(s.cents * 0.02))
    await settle()
    expect(await charges()).toBe(1)
  })
})

describe('the client’s 1% and its $199 minimum follow the MSP too (decision 210)', () => {
  beforeAll(async () => {
    await freshWorld()
    const inv = await prisma.invoice.findFirstOrThrow({
      orderBy: { id: 'asc' },
      where: { status: 'SUBMITTED', currency: 'USD', invoiceLines: { some: {}, every: { personId: { not: null }, sellContract: { company: { claimedAt: { not: null } }, clientCompany: { claimedAt: { not: null } } } } } },
      select: { id: true, total: true, invoiceLines: { select: { sellContract: { select: { companyId: true, clientCompanyId: true } } }, take: 1 } },
    })
    const sc = inv.invoiceLines[0].sellContract!
    const activatedAt = D('2026-01-15')
    await prisma.company.update({ where: { id: sc.clientCompanyId }, data: { activatedAt, billingExempt: false } })
    await prisma.payment.updateMany({ where: { payerCompanyId: sc.clientCompanyId }, data: { settledVia: 'OUTSIDE' } })
    const c4 = cycle(activatedAt, 4)
    await prisma.invoice.update({ where: { id: inv.id }, data: { status: 'PAID', paid: inv.total, periodStart: new Date(c4.start.getTime() + 2 * DAY) } })
    await prisma.invoiceLine.updateMany({ where: { invoiceId: inv.id }, data: { servicePeriodStart: new Date(c4.start.getTime() + 2 * DAY) } })
    await prisma.payment.create({ data: { invoiceId: inv.id, payerCompanyId: sc.clientCompanyId, receivedByCompanyId: sc.companyId, amount: inv.total, currency: 'USD', reference: 'BANK-MSP-2', receivedAt: new Date(c4.start.getTime() + 5 * DAY), settledVia: 'UNKNOWN' } })
    await prisma.programSeat.deleteMany({ where: { clientCompanyId: sc.clientCompanyId } })
    const staff = await prisma.person.create({ data: { name: 'Etyme Staff', primaryEmail: 'staff@msp-cycle.example' } })
    const etyme = await ensureEtymeTenant(prisma, staff.id)
    Object.assign(s, { client: sc.clientCompanyId, etyme: etyme.id, activatedAt })
  }, 240_000)

  it('a client whose program Etyme does not run is billed no client fee and no $199 minimum for the cycle', async () => {
    const r = await issueClientCycle({ clientId: s.client, cycleIndex: 4 })
    const inv = await prisma.etymeInvoice.findUnique({ where: { sourceKey: clientStatementKey(s.client, 4) }, select: { id: true } })
    const fee = inv ? await prisma.etymeInvoiceLine.count({ where: { invoiceId: inv.id, kind: { in: ['CLIENT_FEE', 'CLIENT_FEE_ABSORBED'] } } }) : 0
    expect(fee, JSON.stringify(r)).toBe(0)
    expect(await prisma.etymeInvoice.count({ where: { sourceKey: { startsWith: `client-fee-absorbed:${s.client}:4:` } } })).toBe(0)
  })

  it('from the day the client seats Etyme as its MSP, the cycle carries the client fee, at the $199 minimum or more', async () => {
    await seat(s.client, s.etyme, { validFrom: cycle(s.activatedAt, 5).start })
    // Cycle 5 has a contractor on site and no payment settled in it: the minimum.
    const r = await issueClientCycle({ clientId: s.client, cycleIndex: 5 })
    expect(r.ok, JSON.stringify(r)).toBe(true)
    const inv = await prisma.etymeInvoice.findUniqueOrThrow({ where: { sourceKey: clientStatementKey(s.client, 5) } })
    const lines = await prisma.etymeInvoiceLine.findMany({ where: { invoiceId: inv.id, kind: 'CLIENT_FEE' } })
    expect(lines.reduce((t, l) => t + l.amountCents, 0)).toBeGreaterThanOrEqual(19900)
    // The cycle before the seat is not billed again as a late difference.
    expect(lines.every((l) => !/service month/.test(l.description))).toBe(true)
  })
})

describe('the 60 free days never burn before work starts (decision 210)', () => {
  let founderId: string
  let n = 0
  async function firmWith(lines: { state: string; createdAt: Date; startDate: Date }[]) {
    n++
    const supplier = (await createCompany({ name: `Clock Firm ${n}`, kind: 'VENDOR', slug: `pack-clock-firm-${n}`, domain: null, byPersonId: founderId, seatAsOwner: true, claimDomain: false, startsSetup: false })).company.id
    const client = (await createCompany({ name: `Clock Client ${n}`, kind: 'CLIENT', slug: `pack-clock-client-${n}`, domain: null, byPersonId: founderId, seatAsOwner: true, claimDomain: false, startsSetup: false })).company.id
    for (const [k, l] of lines.entries()) {
      const person = (await prisma.person.create({ data: { name: `Clock Person ${n}-${k}`, primaryEmail: `clock-${n}-${k}@pack-clock.example` } })).id
      await prisma.sellContract.create({ data: { companyId: supplier, clientCompanyId: client, personId: person, state: l.state, billRate: 5000, billCurrency: 'USD', startDate: l.startDate, createdAt: l.createdAt } as never })
    }
    return supplier
  }

  beforeAll(async () => {
    await freshWorld()
    founderId = (await prisma.person.create({ data: { name: 'Clock Founder', primaryEmail: 'founder@pack-clock.example' } })).id
  }, 240_000)

  it('a line waiting on its papers and a line called off start no clock: the clock waits for the first line somebody activated', async () => {
    const firm = await firmWith([
      { state: 'PENDING_VERIFICATION', createdAt: D('2026-08-01'), startDate: D('2026-08-15') },
      { state: 'CANCELLED', createdAt: D('2026-08-01'), startDate: D('2026-09-01') },
      { state: 'IN_PROGRESS', createdAt: D('2026-11-01'), startDate: D('2026-12-01') },
    ])
    expect((await firstOwnBusinessOn(firm, prisma))?.toISOString()).toBe(D('2026-12-01').toISOString())
  })

  it('a firm whose only line was never activated has no clock at all, and none is written', async () => {
    const firm = await firmWith([{ state: 'VERIFIED', createdAt: D('2026-08-01'), startDate: D('2026-08-15') }])
    expect(await firstOwnBusinessOn(firm, prisma)).toBeNull()
    const r = await startTrialClockIfRunning({ companyId: firm, byPersonId: founderId, now: D('2026-12-10') })
    expect(r).toMatchObject({ started: false, already: false })
    expect((await prisma.company.findUniqueOrThrow({ where: { id: firm } })).activatedAt).toBeNull()
  })

  it('the day written when the clock starts is the contract’s start day, never the later day its first bill was sent', async () => {
    const firm = await firmWith([{ state: 'IN_PROGRESS', createdAt: D('2026-11-01'), startDate: D('2026-12-01') }])
    const r = await startTrialClockIfRunning({ companyId: firm, byPersonId: founderId, now: D('2027-01-05') })
    expect(r).toMatchObject({ started: true })
    expect((await prisma.company.findUniqueOrThrow({ where: { id: firm } })).activatedAt?.toISOString()).toBe(D('2026-12-01').toISOString())
  })

  it('a contract created after its start day starts the clock on the day it was created', async () => {
    const firm = await firmWith([{ state: 'IN_PROGRESS', createdAt: D('2026-12-05'), startDate: D('2026-12-01') }])
    await startTrialClockIfRunning({ companyId: firm, byPersonId: founderId, now: D('2027-01-05') })
    expect((await prisma.company.findUniqueOrThrow({ where: { id: firm } })).activatedAt?.toISOString()).toBe(D('2026-12-05').toISOString())
  })
})
