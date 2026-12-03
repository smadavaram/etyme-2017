import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { as, req, json, prisma, resetDatabase } from './harness'
import { POST as record } from '@/app/api/superadmin/owner-proof/route'

/**
 * Record 138: the Superadmin's "Record an identity check" logs each of its
 * three non-success replies before it sends them, and its replies name no
 * person.
 */

const STAFF = 'idcheck-staff@etyme-staff.example'
const SEATED = 'idcheck-owner@firm.example'
const savedStaff = process.env.ETYME_STAFF_EMAILS
const s: Record<string, string> = {}
const body = (over: Record<string, unknown> = {}) => ({
  company: 'idcheck-firm', email: SEATED, provider: 'Checkwell', reference: 'ref_1', checkedOn: '2026-11-20', result: 'approved', confirmed: true, ...over,
})
const post = async (b: unknown) => { as(STAFF); return json(await record(req('POST', '/api/superadmin/owner-proof', b))) }
const refusals = (where: Record<string, unknown>) =>
  prisma.accessLog.count({ where: { action: 'OWNER_PROOF_RECORD', allowed: false, ...where } })

describe('the identity check logs every reply before sending it, and names no person', () => {
  beforeAll(async () => {
    await resetDatabase()
    process.env.ETYME_STAFF_EMAILS = STAFF
    const firm = await prisma.company.create({ data: { name: 'Idcheck Works', slug: 'idcheck-firm', kind: 'VENDOR', currency: 'USD' } })
    s.firm = firm.id
    const role = await prisma.role.create({ data: { companyId: firm.id, name: 'Admin', permissions: ['settings.read'], isDefault: false } })
    const p = await prisma.person.create({ data: { name: 'Wren Halvorsen', primaryEmail: SEATED } })
    s.person = p.id
    await prisma.context.create({ data: { personId: p.id, type: 'EMPLOYEE', companyId: firm.id, roleId: role.id } })
    const staff = await prisma.person.create({ data: { name: 'Ruth Calder', primaryEmail: STAFF } })
    s.staff = staff.id
  }, 240_000)

  afterAll(() => {
    if (savedStaff === undefined) delete process.env.ETYME_STAFF_EMAILS; else process.env.ETYME_STAFF_EMAILS = savedStaff
  })

  it('an identity check for a firm that does not exist is logged before the refusal is sent', async () => {
    const r = await post(body({ company: 'no-such-firm' }))
    expect(r.status).toBe(422)
    expect(await refusals({ subjectId: s.staff })).toBe(1)
  })

  it('an identity check for an email with no seat is logged before the refusal is sent', async () => {
    const r = await post(body({ email: 'nobody@firm.example' }))
    expect(r.status).toBe(422)
    expect(await refusals({ subjectCompanyId: s.firm })).toBe(1)
  })

  it('the identity check’s reply names no person', async () => {
    const r = await post(body())
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    expect(r.body.data.message).toBe('Recorded for the person at Idcheck Works.')
    expect(JSON.stringify(r.body)).not.toContain('Wren')
  })

  it('a second identity check is logged before the reply is sent, and its reply names no person', async () => {
    const r = await post(body())
    expect(r.status).toBe(409)
    expect(JSON.stringify(r.body)).not.toContain('Wren')
    expect(await refusals({ subjectId: s.person })).toBe(1)
    expect(await prisma.ownerProof.count({ where: { personId: s.person } })).toBe(1)
  })
})
