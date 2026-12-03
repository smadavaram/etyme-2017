import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { day } from '@/lib/seed-days'

import { POST as award } from '@/app/api/submissions/[id]/award/route'

/**
 * Closed ruling 151: no placement without the person's own yes. The
 * submission checked her yes when she was put forward; the award reads it
 * again, through the one reader (`mayRecordFor`), for the firm that put
 * her forward. A yes she has withdrawn since does not place her.
 */

const HIRING = 'world-northbend-hiring@demo.etyme.local'
const call = async (id: string, body: unknown) =>
  json(await award(req('POST', `/api/submissions/${id}/award`, body), { params: Promise.resolve({ id }) }))

const s: Record<string, { id: string; personId: string; fromCompanyId: string }> = {}
const start = () => day(23).toISOString().slice(0, 10)

describe('the award reads her bench yes again before placing her', () => {
  beforeAll(async () => {
    await freshWorld()
    const job = await prisma.requirement.findFirstOrThrow({
      where: { title: 'HCM integration lead', company: { slug: 'world-northbend' } },
      select: { id: true },
    })
    for (const name of ['Daniel Okafor']) {
      s[name] = await prisma.submission.findFirstOrThrow({
        where: { requirementId: job.id, person: { name } },
        select: { id: true, personId: true, fromCompanyId: true },
      })
    }
    const d = s['Daniel Okafor']
    // He is on his supplier's bench by his own yes, and not its employee.
    await prisma.context.updateMany({
      where: { personId: d.personId, companyId: d.fromCompanyId, type: 'EMPLOYEE', revokedAt: null },
      data: { revokedAt: new Date() },
    })
  }, 240_000)

  it('an award for a person who withdrew her bench yes since being submitted is refused with the sentence', async () => {
    const d = s['Daniel Okafor']
    await prisma.benchListing.updateMany({
      where: { companyId: d.fromCompanyId, consultant: { personId: d.personId } },
      data: { revokedAt: new Date() },
    })
    as(HIRING)
    const r = await call(d.id, { rate: 13_200, startDate: start() })
    expect(r.status).toBe(422)
    expect(r.body.error.code).toBe('AWAITING_HER_YES')
    const firm = await prisma.company.findUniqueOrThrow({ where: { id: d.fromCompanyId }, select: { name: true } })
    expect(r.body.error.message).toBe(`Daniel Okafor left ${firm.name}\u2019s bench, and can be placed only after saying yes to a new invitation.`)
    expect(await prisma.sellContract.count({ where: { personId: d.personId } })).toBe(0)
  })

  it('the refusal is logged before it is sent', async () => {
    const d = s['Daniel Okafor']
    const row = await prisma.accessLog.findFirst({
      where: { subjectId: d.personId, allowed: false, reason: { startsWith: 'Refused placing Daniel Okafor' } },
    })
    expect(row).not.toBeNull()
  })

  it('an award for a person whose bench yes is live again still succeeds', async () => {
    const d = s['Daniel Okafor']
    await prisma.benchListing.updateMany({
      where: { companyId: d.fromCompanyId, consultant: { personId: d.personId } },
      data: { revokedAt: null, state: 'GRANTED' },
    })
    as(HIRING)
    const r = await call(d.id, { rate: 13_200, startDate: start() })
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    expect(r.status).toBe(201)
  })
})

describe('the award places the firm’s own employee without a bench listing', () => {
  beforeAll(async () => {
    await freshWorld()
  }, 240_000)

  it('an award for the firm’s employee whose listing was withdrawn still succeeds', async () => {
    const job = await prisma.requirement.findFirstOrThrow({
      where: { title: 'HCM integration lead', company: { slug: 'world-northbend' } },
      select: { id: true },
    })
    const d = await prisma.submission.findFirstOrThrow({
      where: { requirementId: job.id, person: { name: 'Daniel Okafor' } },
      select: { id: true, personId: true, fromCompanyId: true },
    })
    await prisma.benchListing.updateMany({
      where: { companyId: d.fromCompanyId, consultant: { personId: d.personId } },
      data: { revokedAt: new Date() },
    })
    const live = await prisma.context.count({
      where: { personId: d.personId, companyId: d.fromCompanyId, type: 'EMPLOYEE', revokedAt: null },
    })
    if (live === 0) {
      await prisma.context.create({
        data: { personId: d.personId, companyId: d.fromCompanyId, type: 'EMPLOYEE' } as any,
      })
    }
    as(HIRING)
    const r = await call(d.id, { rate: 13_200, startDate: start() })
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    expect(r.status).toBe(201)
  })
})
