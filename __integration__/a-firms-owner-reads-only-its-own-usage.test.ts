import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { as, req, json, prisma, resetDatabase } from './harness'
import { GET as usage } from '@/app/api/settings/usage/route'
import { GET as staffUsage } from '@/app/api/superadmin/usage/route'

/**
 * Record 160: a firm's Owner reads her own firm's usage, from the ledger;
 * nobody else's Owner does, and the refusal is logged before it is sent.
 * Etyme's staff read totals per firm and nothing of a firm's records.
 */

const A_OWNER = 'usage-owner@quill.example'
const A_ADMIN = 'usage-admin@quill.example'
const B_OWNER = 'usage-owner@harbor.example'
const STAFF = 'usage-staff@etyme-staff.example'
const savedStaff = process.env.ETYME_STAFF_EMAILS
const s: Record<string, string> = {}
const MONTH = '2026-11'
const IN_MONTH = new Date('2026-11-10T12:00:00Z')

async function firm(name: string, slug: string, owner: string, admin?: string) {
  const c = await prisma.company.create({ data: { name, slug, kind: 'VENDOR', currency: 'USD' } })
  const o = await prisma.role.create({ data: { companyId: c.id, name: 'Owner', permissions: ['*'], isDefault: true } })
  const a = await prisma.role.create({ data: { companyId: c.id, name: 'Admin', permissions: ['settings.read', 'settings.manage'], isDefault: false } })
  for (const [email, roleId] of [[owner, o.id], ...(admin ? [[admin, a.id]] : [])] as const) {
    const p = await prisma.person.create({ data: { name: email.split('@')[0], primaryEmail: email } })
    s[email] = p.id
    await prisma.context.create({ data: { personId: p.id, type: 'EMPLOYEE', companyId: c.id, roleId } })
  }
  return c.id
}
const run = (companyId: string, skillKey: string, costMicros: number | null, model: string | null = 'low-a') => ({
  companyId, agent: skillKey, skillKey, recordType: 'CONSULTANT', recordId: 'c1', verdict: 'PASS', model,
  inputTokens: model ? 100 : null, outputTokens: model ? 20 : null, costMicros, ms: 5, at: IN_MONTH,
})

describe('a firm’s usage is its own Owner’s to read', () => {
  beforeAll(async () => {
    await resetDatabase()
    process.env.ETYME_STAFF_EMAILS = STAFF
    s.a = await firm('Quillbrook Staffing', 'quill-usage', A_OWNER, A_ADMIN)
    s.b = await firm('Harborline Partners', 'harbor-usage', B_OWNER)
    await prisma.person.create({ data: { name: 'Ruth Calder', primaryEmail: STAFF } })
    await prisma.agentRun.createMany({ data: [
      run(s.a, 'lane.tag', 3000), run(s.a, 'lane.tag', 2000), run(s.a, 'site.voice', null),
      run(s.b, 'proposal.draft', 9000),
      { ...run(s.a, 'lane.tag', 5000), at: new Date('2026-10-30T12:00:00Z') },
    ] })
    await prisma.mailSend.createMany({ data: [
      { companyId: s.a, fromAddress: 'a@x.example', toAddresses: ['b@y.example'], bccAddresses: [], subject: 'Your timesheet', template: 't', templateVersion: '1', outcome: 'SENT', createdAt: IN_MONTH },
      { companyId: s.a, fromAddress: 'a@x.example', toAddresses: ['b@y.example'], bccAddresses: [], subject: 'Not sent', template: 't', templateVersion: '1', outcome: 'NOT_CONFIGURED', createdAt: IN_MONTH },
    ] })
  }, 240_000)

  afterAll(() => {
    if (savedStaff === undefined) delete process.env.ETYME_STAFF_EMAILS; else process.env.ETYME_STAFF_EMAILS = savedStaff
  })

  it('an owner sees only their own firm’s usage', async () => {
    as(A_OWNER)
    const r = await json(await usage(req('GET', `/api/settings/usage?month=${MONTH}`)))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    const u = r.body.data
    expect(u.totalMicros).toBe(5000)
    expect(u.rows.find((x: any) => x.key === 'lane.tag')).toMatchObject({ actions: 2, tokens: 240, costMicros: 5000 })
    expect(u.rows.find((x: any) => x.key === 'site.voice')).toMatchObject({ actions: 1, unpriced: 1 })
    expect(u.rows.find((x: any) => x.key === 'email')).toMatchObject({ actions: 1, costMicros: null })
    expect(u.rows.some((x: any) => x.key === 'proposal.draft')).toBe(false)
  })

  it('another firm’s owner is refused and the refusal is logged', async () => {
    as(B_OWNER)
    const r = await json(await usage(req('GET', `/api/settings/usage?month=${MONTH}&companyId=${s.a}`)))
    expect(r.status).toBe(403)
    expect(r.body.error.message).toBe('A firm’s usage is read only by its own Owner.')
    const log = await prisma.accessLog.findFirst({ where: { action: 'TENANT_USAGE_READ', allowed: false, actorPersonId: s[B_OWNER], subjectCompanyId: s.a } })
    expect(log).not.toBeNull()
  })

  it('an Admin is refused her firm’s usage in a sentence naming the Owner, and the refusal is logged', async () => {
    as(A_ADMIN)
    const r = await json(await usage(req('GET', `/api/settings/usage?month=${MONTH}`)))
    expect(r.status).toBe(403)
    expect(r.body.error.message).toMatch(/Owner/)
    expect(await prisma.accessLog.count({ where: { action: 'TENANT_USAGE_READ', allowed: false, actorPersonId: s[A_ADMIN] } })).toBe(1)
  })

  it('the usage page names no price and charges nothing', async () => {
    as(A_OWNER)
    const r = await json(await usage(req('GET', `/api/settings/usage?month=${MONTH}`)))
    expect(r.body.data.billed).toBe(false)
    expect(JSON.stringify(r.body)).not.toMatch(/\bprices?\b|\bcharged?\b|\brates?\b/i)
    expect(await prisma.subscriptionReceipt.count()).toBe(0)
  })

  it('the staff view shows totals only, never a tenant’s records', async () => {
    as(STAFF)
    const r = await json(await staffUsage(req('GET', `/api/superadmin/usage?month=${MONTH}`)))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    for (const row of r.body.data.rows) {
      expect(Object.keys(row).sort()).toEqual(['companyId', 'costMicros', 'emailsSent', 'modelCalls', 'name', 'receivedCents', 'unpriced'])
    }
    const a = r.body.data.rows.find((x: any) => x.companyId === s.a)
    expect(a).toMatchObject({ modelCalls: 3, costMicros: 5000, unpriced: 1, emailsSent: 1, receivedCents: null })
    const text = JSON.stringify(r.body)
    for (const leak of ['lane.tag', 'Your timesheet', 'b@y.example', A_OWNER]) expect(text).not.toContain(leak)
  })

  it('a firm’s Owner is refused the staff view and the refusal is logged', async () => {
    as(A_OWNER)
    const r = await json(await staffUsage(req('GET', `/api/superadmin/usage?month=${MONTH}`)))
    expect(r.status).toBe(403)
    expect(await prisma.accessLog.count({ where: { action: 'SUPERADMIN_USAGE_LIST_READ', allowed: false, actorPersonId: s[A_OWNER] } })).toBe(1)
  })
})
