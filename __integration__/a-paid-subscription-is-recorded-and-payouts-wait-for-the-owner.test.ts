import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, resetDatabase } from './harness'
import { activateTenant } from '@/lib/money/affiliate-registry'
import { markSubscriptionPaid } from '@/lib/money/affiliate-receipts'
import { parseReceiptBody, mayRecordReceipt } from '@/lib/money/subscription-door'
import { takePayoutStep } from '@/lib/money/affiliate-payout-door'
import { readOwnStatement } from '@/lib/money/tenant-statement'
import { statementDocument } from '@/lib/money/statement-document'

/** Day 61 needs a way to pay: a person records the money that arrived outside Etyme. Every name is made up. */
const D = (iso: string) => new Date(`${iso}T00:00:00Z`)
const NOW = D('2027-03-10')
const staff = { personId: 'staff-sub', staff: true }

async function body(tenantCompanyId: string, o: Record<string, unknown> = {}) {
  const p = parseReceiptBody({ tenantCompanyId, periodStart: '2027-02-01', periodEnd: '2027-02-28', paidOn: '2027-03-05', contractorCents: 29985, reason: 'Bank transfer arrived', ...o })
  if (!p.ok) throw new Error(p.says)
  return p.body
}

describe('recording a paid subscription', () => {
  let t1: string, t2: string
  beforeAll(async () => {
    await resetDatabase()
    t1 = (await prisma.company.create({ data: { name: 'Firm sub-one', slug: 'sub-one', kind: 'VENDOR', edition: 'STARTER' } })).id
    t2 = (await prisma.company.create({ data: { name: 'Firm sub-two', slug: 'sub-two', kind: 'VENDOR', edition: 'STARTER' } })).id
    await activateTenant({ tenantCompanyId: t1, activatedAt: D('2026-12-01') }, staff)
    await activateTenant({ tenantCompanyId: t2, activatedAt: D('2026-12-01') }, staff)
  })

  it('staff record a paid receipt and the tenant’s paid-through date moves', async () => {
    const r = await markSubscriptionPaid(await body(t1), staff, NOW)
    expect(r.ok).toBe(true)
    expect((await prisma.company.findUniqueOrThrow({ where: { id: t1 } })).paidThrough?.toISOString()).toBe('2027-03-01T00:00:00.000Z')
  })

  it('a tenant’s Owner records her own payment with a reason', async () => {
    const may = mayRecordReceipt({ personId: 'own-2', staff: false, companyId: t2, roleName: 'Owner', asHerself: true }, t2)
    expect(may).toEqual({ ok: true, ownerOfTenant: true })
    const r = await markSubscriptionPaid(await body(t2, { periodStart: '2027-03-01', periodEnd: '2027-03-31' }), { personId: 'own-2', staff: false, ownerOfTenant: true }, NOW)
    expect(r.ok).toBe(true)
    expect((await prisma.subscriptionReceipt.findFirstOrThrow({ where: { tenantCompanyId: t2 } })).reason).toBe('Bank transfer arrived')
  })

  it('a receipt dated in the future is refused', async () => {
    const r = await markSubscriptionPaid(await body(t1, { periodStart: '2027-04-01', periodEnd: '2027-04-30', paidOn: '2027-03-20' }), staff, NOW)
    expect(r).toMatchObject({ ok: false, says: 'A paid date that has not happened yet is not recorded.' })
  })

  it('a second receipt for the same firm and period is refused', async () => {
    const r = await markSubscriptionPaid(await body(t1), staff, NOW)
    expect(r).toMatchObject({ ok: false })
    expect(await prisma.subscriptionReceipt.count({ where: { tenantCompanyId: t1 } })).toBe(1)
  })

  it('a paid firm’s statement document says it is paid through the recorded day', async () => {
    const s = await readOwnStatement(t2, D('2027-03-15'))
    const doc = statementDocument({ firmName: 'Firm sub-two', statement: s!, now: D('2027-03-15') })
    expect(doc).toContain('Paid through 2027-03-31')
  })

  it('a payout can still be drafted while approval is held', async () => {
    const r = await takePayoutStep({ step: 'draft', month: '2027-02' }, { personId: 'staff-sub', staff: true, companyId: null, roleName: null, asHerself: true })
    // Drafting runs its own rules (here: nobody is owed for the month); the approval hold never answers a draft.
    expect((r as { says?: string }).says).toMatch(/Nobody is owed a payout for 2027-02/)
    expect(JSON.stringify(r)).not.toMatch(/owner’s ruling/)
  })
})
