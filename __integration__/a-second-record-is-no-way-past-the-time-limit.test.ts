import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, resetDatabase, prisma } from './harness'

import { POST as submitCandidate } from '@/app/api/submissions/route'

/**
 * A second record is not a way past the client's time limit, at the door
 * where a person is put forward.
 *
 * Ruled by Pax, 2026-12-14: two records confirmed as the same person
 * have one tenure, read across the placements of both.
 *
 *   Cavanaugh Glassworks  the client. An 18-month time limit and a 90-day
 *                         break, both BLOCK.
 *   Pinnacle Resourcing   has had "R Iyer" on the client's site for 20 months.
 *   Ardent Systems        puts its own employee "Ravi Iyer" forward: a
 *                         record with no time at the client at all.
 *
 * Until the client confirms the two are one person, Ardent's record is
 * new to the client. Once it does, he is 20 months in and still on site.
 */

const CLIENT = 'program@cavanaugh.test'
const ARDENT = 'delivery@ardent.test'
const DAY = 86_400_000
const now = Date.now()
const ago = (d: number) => new Date(now - d * DAY)

const co = { client: '', ardent: '', other: '' }
let clientPerson = ''
let ravi = ''
let rIyer = ''
let lee = ''
let requirementId = ''

async function company(name: string, slug: string, kind: any, email: string) {
  const c = await prisma.company.create({ data: { name, slug, kind, currency: 'USD', defaultPaymentTerms: 45 } })
  const role = await prisma.role.create({ data: { companyId: c.id, name: 'Owner', permissions: ['*'], isDefault: true } })
  const p = await prisma.person.create({ data: { name, primaryEmail: email } })
  await prisma.context.create({ data: { personId: p.id, companyId: c.id, roleId: role.id, type: 'EMPLOYEE', grantReason: 'one tenure walk' } })
  return { id: c.id, personId: p.id }
}

const submit = async (personId: string) => {
  as(ARDENT)
  const r = await json(await submitCandidate(req('POST', '/api/submissions', {
    requirementId, personIds: [personId], rate: 11_000, fromCompanyId: co.ardent,
  })))
  expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
  return r.body.data.results[0]
}

beforeAll(async () => {
  await resetDatabase()
  const client = await company('Cavanaugh Glassworks', 'cavanaugh', 'CLIENT', CLIENT)
  co.client = client.id
  clientPerson = client.personId
  const ardent = await company('Ardent Systems', 'ardent', 'GSI', ARDENT)
  co.ardent = ardent.id
  const other = await company('Pinnacle Resourcing', 'pinnacle', 'VENDOR', 'owner@pinnacle.test')
  co.other = other.id

  for (const type of ['INSURANCE_GL', 'INSURANCE_WC'] as const) {
    await prisma.verification.create({
      data: { companyId: co.ardent, type, status: 'CLEAR', provider: 'Hartford', issuedAt: ago(100), expiresAt: new Date(now + 300 * DAY), uploadedById: ardent.personId },
    })
  }

  const policy = await prisma.governancePolicy.create({ data: { companyId: co.client, name: 'Standard contingent policy' } })
  await prisma.governanceRule.create({
    data: { policyId: policy.id, ruleType: 'TENURE_CAP', enforcementMode: 'BLOCK', description: 'No more than 18 months', parameters: { maxMonths: 18 } },
  })
  await prisma.governanceRule.create({
    data: { policyId: policy.id, ruleType: 'BREAK_IN_SERVICE', enforcementMode: 'BLOCK', description: '90 days away', parameters: { breakDays: 90 } },
  })

  const engineer = await prisma.role.create({ data: { companyId: co.ardent, name: 'Engineer', permissions: ['assignments.read'] } })
  const employee = async (name: string, email: string) => {
    const p = await prisma.person.create({ data: { name, primaryEmail: email } })
    await prisma.context.create({ data: { personId: p.id, companyId: co.ardent, type: 'EMPLOYEE', roleId: engineer.id, grantReason: 'delivery' } })
    await prisma.verification.create({ data: { personId: p.id, type: 'I9_EVERIFY', status: 'CLEAR', provider: 'E-Verify', expiresAt: null, uploadedById: p.id } })
    return p.id
  }
  ravi = await employee('Ravi Iyer', 'ravi.iyer@ardent.test')
  lee = await employee('Lee Okafor', 'lee.okafor@ardent.test')

  // The other record: the same man as Pinnacle knows him, 20 months on
  // the client's site and still there.
  rIyer = (await prisma.person.create({ data: { name: 'R Iyer', primaryEmail: 'r.iyer@pinnacle.test' } })).id
  await prisma.sellContract.create({
    data: { companyId: co.other, clientCompanyId: co.client, personId: rIyer, billRate: 10_000, startDate: ago(610), endDate: new Date(now + 60 * DAY), state: 'IN_PROGRESS' },
  })

  const r = await prisma.requirement.create({
    data: {
      companyId: co.client, title: 'Validation engineer', skills: ['Validation'], status: 'OPEN', approvalState: 'APPROVED',
      headcount: 5, months: 6, startDate: new Date(now + 14 * DAY), raisedById: client.personId, ownerId: client.personId,
    },
  })
  requirementId = r.id
  await prisma.requirementInvitation.create({
    data: { requirementId, fromCompanyId: co.client, toCompanyId: co.ardent, status: 'SENT', payMin: 9_000, payMax: 13_000, expiresAt: new Date(now + 30 * DAY) },
  })
}, 240_000)

describe('two records confirmed as one person are held to one time limit when put forward', () => {
  it('once the client confirms the two records are one person, the record with no time of its own is refused as past the limit', async () => {
    const [personAId, personBId] = [ravi, rIyer].sort()
    await prisma.identityMatch.create({
      data: {
        companyId: co.client, personAId, personBId, confidence: 'LIKELY', score: 80, signals: [], monthsIfSame: 0,
        state: 'CONFIRMED', decidedById: clientPerson, decidedAt: new Date(),
      },
    })
    const result = await submit(ravi)
    expect(result.status).toBe('error')
    expect(result.code).toBe('TIME_LIMIT_REACHED')
    expect(result.error).toContain('Cavanaugh Glassworks')
    // The break runs from the day after the other record's last day on site.
    expect(result.eligibleOn).toBe(new Date(now + 60 * DAY + DAY + 90 * DAY).toISOString().slice(0, 10))
    expect(await prisma.submission.count({ where: { personId: ravi } })).toBe(0)
  })

  it('the refusal is logged against the record that was put forward', async () => {
    const log = await prisma.accessLog.findFirstOrThrow({ where: { subjectId: ravi, action: 'SUBMIT', allowed: false } })
    expect(log.reason).toContain('TIME_LIMIT_REACHED')
  })

  it('somebody nobody is linked to is not held to another person’s time', async () => {
    const result = await submit(lee)
    expect(result.code).not.toBe('TIME_LIMIT_REACHED')
    expect(result.code).not.toBe('RUNS_PAST_LIMIT')
  })

  it('a confirmation at a different company does not hold him at this client', async () => {
    await prisma.identityMatch.deleteMany({ where: { companyId: co.client } })
    const [personAId, personBId] = [ravi, rIyer].sort()
    await prisma.identityMatch.create({
      data: {
        companyId: co.other, personAId, personBId, confidence: 'LIKELY', score: 80, signals: [], monthsIfSame: 0,
        state: 'CONFIRMED', decidedById: clientPerson, decidedAt: new Date(),
      },
    })
    const result = await submit(ravi)
    expect(result.code).not.toBe('TIME_LIMIT_REACHED')
    expect(result.code).not.toBe('RUNS_PAST_LIMIT')
  })
})
