import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, resetDatabase } from './harness'
import { activateTenant, correctAttribution, createAffiliate, setPayoutDetails, readOwnAffiliate } from '@/lib/money/affiliate-registry'
import { markSubscriptionPaid, markReversal } from '@/lib/money/affiliate-receipts'
import { closeStatement, draftPayout } from '@/lib/money/affiliate-payout'
import { takePayoutStep } from '@/lib/money/affiliate-payout-door'

/**
 * Record 140, the eight affiliate money answers, on a real Postgres.
 * Every name and figure is made up.
 */

const staff = { personId: 'staff-140', staff: true }
const D = (iso: string) => new Date(`${iso}T00:00:00Z`)
const ENV = { ETYME_DATA_SEAL_KEY: 'b'.repeat(64) }
const paid = (tenantCompanyId: string, start: string, end: string, cents: number, at: string, fee = 0) =>
  markSubscriptionPaid({ tenantCompanyId, periodStart: D(start), periodEnd: D(end), contractorCents: cents, platformFeeCents: fee, paidAt: D(at), reason: 'Bank file matched' }, staff, D(at))

async function affiliate(name: string, accountPersonId?: string) {
  const a = await createAffiliate({ kind: 'PERSON', name, contactEmail: `${name.toLowerCase().replace(/\W+/g, '')}@referrer.example`, accountPersonId }, staff)
  if (!a.ok) throw new Error(a.says)
  await setPayoutDetails(a.affiliateId, { bankName: 'Example Bank', accountName: name, accountNumber: '000111222333' }, staff, ENV)
  return a
}
async function tenantFor(code: string, slug: string, activated: string) {
  const t = await prisma.company.create({ data: { name: `Firm ${slug}`, slug, kind: 'CLIENT' } })
  await activateTenant({ tenantCompanyId: t.id, code, activatedAt: D(activated) }, staff)
  return t
}

describe('record 140: the eight affiliate money answers', () => {
  beforeAll(async () => {
    await resetDatabase()
  })

  it('the 30% runs for 24 paid months from the first paid month (decision 176 as amended)', async () => {
    const a = await affiliate('Gap Referrer')
    const t = await tenantFor(a.code, 'gap-firm', '2026-12-01')
    // Paid January to March, nothing for six months, then back in October.
    for (const [s, e] of [['2027-01-01', '2027-02-01'], ['2027-02-01', '2027-03-01'], ['2027-03-01', '2027-04-01']]) {
      expect(await paid(t.id, s, e, 10000, e)).toMatchObject({ commissionCents: 3000 })
    }
    // Month 11 from activation, the fourth paid month: still thirty.
    const back = await paid(t.id, '2027-10-01', '2027-11-01', 10000, '2027-11-01')
    expect(back).toMatchObject({ commissionCents: 3000 })
    const row = await prisma.affiliateCommissionEntry.findUniqueOrThrow({ where: { sourceKey: `receipt:${(back as { receiptId: string }).receiptId}` } })
    expect(row).toMatchObject({ monthFromActivation: 4, rateBp: 3000 })
    // A year paid up front covers paid months 5 to 16: all twelve at thirty, inside the first 24.
    const y = await paid(t.id, '2027-11-01', '2028-11-01', 0, '2027-11-02', 120000)
    expect(y).toMatchObject({ commissionCents: 12 * 3000 })
  })

  it('commission is rounded down to the cent before tax', async () => {
    const a = await affiliate('Round Referrer')
    const t = await tenantFor(a.code, 'round-firm', '2027-01-01')
    // 12,347 cents at 30% is 3,704.1 cents: 3,704, never 3,705. No tax is on a receipt to take off first.
    expect(await paid(t.id, '2027-01-01', '2027-02-01', 12347, '2027-02-01')).toMatchObject({ commissionCents: 3704 })
  })

  it('a yearly fee earns commission a month at a time', async () => {
    const a = await affiliate('Year Referrer')
    const t = await tenantFor(a.code, 'year-firm', '2027-01-01')
    const r = await paid(t.id, '2027-01-01', '2028-01-01', 0, '2027-01-05', 100000)
    expect(r).toMatchObject({ ok: true, commissionCents: 30000 })
    const rows = await prisma.affiliateCommissionEntry.findMany({ where: { receiptId: (r as { receiptId: string }).receiptId }, orderBy: { statementMonth: 'asc' } })
    expect(rows).toHaveLength(12)
    expect(rows.map((x) => x.statementMonth)).toEqual(['2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06', '2027-07', '2027-08', '2027-09', '2027-10', '2027-11', '2027-12'])
    expect(rows.every((x) => x.commissionCents > 0 && x.kind === 'EARNED')).toBe(true)
    expect(rows.reduce((s, x) => s + x.commissionCents, 0)).toBe(30000)
    // January's statement holds January's month only.
    const jan = await closeStatement({ affiliateId: a.affiliateId, month: '2027-01' }, staff, D('2027-02-01'))
    expect(jan).toMatchObject({ ok: true, netCents: 2500 })
  })

  it('a correction changes commission only from the day it is made', async () => {
    const from = await affiliate('First Claimant')
    const to = await affiliate('Rightful Referrer')
    const t = await tenantFor(from.code, 'moved-firm', '2027-01-01')
    const r = await paid(t.id, '2027-01-01', '2028-01-01', 0, '2027-01-05', 120000)
    const receiptId = (r as { receiptId: string }).receiptId
    const before = await prisma.affiliateCommissionEntry.findMany({ where: { receiptId }, orderBy: { createdAt: 'asc' } })
    // Corrected in April: January to April stay the first claimant's; May to December move.
    const c = await correctAttribution({ tenantCompanyId: t.id, toAffiliateId: to.affiliateId, reason: 'The introduction was the rightful referrer’s' }, staff, undefined, D('2027-04-15'))
    expect(c).toMatchObject({ ok: true, movedCents: 8 * 3000 })
    const after = await prisma.affiliateCommissionEntry.findMany({ where: { receiptId } })
    for (const b of before) expect(after.find((x) => x.id === b.id)).toEqual(b)
    const sum = (aff: string) => after.filter((x) => x.affiliateId === aff).reduce((s, x) => s + x.commissionCents, 0)
    expect(sum(from.affiliateId)).toBe(4 * 3000)
    expect(sum(to.affiliateId)).toBe(8 * 3000)
    expect(after.filter((x) => x.affiliateId === to.affiliateId).every((x) => x.statementMonth > '2027-04')).toBe(true)
  })

  it('a refund after payout is carried against the next payout, never collected', async () => {
    const a = await affiliate('Refund Referrer')
    const t = await tenantFor(a.code, 'refund-firm', '2027-01-01')
    await paid(t.id, '2027-01-01', '2027-02-01', 20000, '2027-01-20')
    expect(await closeStatement({ affiliateId: a.affiliateId, month: '2027-01' }, staff, D('2027-02-02'))).toMatchObject({ netCents: 6000 })
    const jan = await draftPayout({ month: '2027-01' }, staff)
    expect(jan).toMatchObject({ ok: true })
    // February: January is refunded after it went into a payout, and February earns 3,000.
    const rec = await prisma.subscriptionReceipt.findFirstOrThrow({ where: { tenantCompanyId: t.id, periodStart: D('2027-01-01') } })
    await markReversal({ receiptId: rec.id, kind: 'REFUND', contractorCents: 20000, platformFeeCents: 0, reason: 'Refunded in full', reversedAt: D('2027-02-03') }, staff, D('2027-02-03'))
    await paid(t.id, '2027-02-01', '2027-03-01', 10000, '2027-02-20')
    const feb = await closeStatement({ affiliateId: a.affiliateId, month: '2027-02' }, staff, D('2027-03-02'))
    expect(feb).toMatchObject({ ok: true, netCents: -3000 })
    // Nothing is asked of the affiliate: no payout row and no claim for the negative month.
    const d = await draftPayout({ month: '2027-02' }, staff)
    expect(d.ok).toBe(false)
    expect((d as { says: string }).says).toMatch(/negative; it carries into the next statement/)
    // March earns 9,000; the 3,000 is taken off it.
    await paid(t.id, '2027-03-01', '2027-04-01', 30000, '2027-03-20')
    expect(await closeStatement({ affiliateId: a.affiliateId, month: '2027-03' }, staff, D('2027-04-02'))).toMatchObject({ ok: true, netCents: 6000 })
  })

  it('a balance under fifty dollars rolls forward', async () => {
    const a = await affiliate('Small Referrer')
    const t = await tenantFor(a.code, 'small-firm', '2027-06-01')
    await paid(t.id, '2027-06-01', '2027-07-01', 10000, '2027-06-10')
    expect(await closeStatement({ affiliateId: a.affiliateId, month: '2027-06' }, staff, D('2027-07-02'))).toMatchObject({ netCents: 3000 })
    const june = await draftPayout({ month: '2027-06' }, staff)
    expect(june.ok).toBe(false)
    expect((june as { says: string }).says).toMatch(/Small Referrer: The balance is under \$50; it rolls forward/)
    await paid(t.id, '2027-07-01', '2027-08-01', 10000, '2027-07-10')
    const july = await closeStatement({ affiliateId: a.affiliateId, month: '2027-07' }, staff, D('2027-08-02'))
    expect(july).toMatchObject({ ok: true, netCents: 6000 })
    const d = await draftPayout({ month: '2027-07' }, staff)
    expect(d).toMatchObject({ ok: true, totalCents: 6000 })
  })

  it('an affiliate sees the names of the firms it referred', async () => {
    const person = await prisma.person.create({ data: { name: 'Named Viewer', primaryEmail: 'named@referrer.example' } })
    const a = await affiliate('Named Viewer', person.id)
    await tenantFor(a.code, 'named-firm-one', '2027-01-01')
    await tenantFor(a.code, 'named-firm-two', '2027-01-01')
    const view = await readOwnAffiliate(person.id, D('2027-02-01'))
    expect(view?.referrals.map((r) => r.tenantName).sort()).toEqual(['Firm named-firm-one', 'Firm named-firm-two'])
    expect(JSON.stringify(view)).not.toMatch(/Firm gap-firm|Firm year-firm/)
  })

  it('a payout still needs a fresh check and the owner’s yes', async () => {
    const d = await prisma.affiliatePayoutBatch.findFirstOrThrow({ where: { status: 'DRAFT' } })
    const asStaff = { personId: 'staff-140', staff: true, companyId: null, roleName: null, asHerself: true }
    const r = await takePayoutStep({ step: 'approve', batchId: d.id }, asStaff)
    expect(r).toMatchObject({ status: 403 })
    expect((r as { says: string }).says).toMatch(/Only an Owner of Etyme/)
    const issue = await takePayoutStep({ step: 'issue', batchId: d.id }, asStaff)
    expect(issue).toMatchObject({ status: 409 })
    expect((issue as { says: string }).says).toMatch(/only after a verified Owner approved it with a fresh second check/)
    expect((await prisma.affiliatePayoutBatch.findUniqueOrThrow({ where: { id: d.id } })).status).toBe('DRAFT')
  })

  it('nothing in the payout moves money: the route’s draft is a list and its file is the most it produces', async () => {
    const asStaff = { personId: 'staff-140', staff: true, companyId: null, roleName: null, asHerself: true }
    const notStaff = { ...asStaff, staff: false }
    expect(await takePayoutStep({ step: 'draft', month: '2027-09' }, notStaff)).toMatchObject({ status: 403 })
    const r = await takePayoutStep({ step: 'draft', month: '2027-09' }, asStaff)
    expect(r).toMatchObject({ status: 409 })
    expect(await prisma.affiliatePayoutItem.count({ where: { paidOn: { not: null } } })).toBe(0)
  })
})
