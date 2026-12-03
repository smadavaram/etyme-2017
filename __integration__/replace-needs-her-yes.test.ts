import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { day } from '@/lib/seed-days'
import { POST as replace } from '@/app/api/placements/[id]/replace/route'

/**
 * Decision 151 (2026-12-02): no placement without the person's own yes.
 * Replacing somebody on a seat is a placement, so it asks the one reader
 * (`mayRecordFor`): employed by the firm, a live yes on its bench, or her
 * own company. A withdrawn yes never counts.
 */

const D = '@demo.etyme.local'
const PINNACLE = `world-pinnacle${D}`
const call = async (id: string, body: unknown) =>
  json(await replace(req('POST', `/api/placements/${id}/replace`, body), { params: Promise.resolve({ id }) }))
const ctx: Record<string, string> = {}

describe('replacing somebody on a seat needs the incoming person’s own yes', () => {
  beforeAll(async () => {
    await freshWorld()
    ctx.pinnacle = (await prisma.company.findUniqueOrThrow({ where: { slug: 'world-pinnacle' }, select: { id: true } })).id
    ctx.northbend = (await prisma.company.findUniqueOrThrow({ where: { slug: 'world-northbend' }, select: { id: true } })).id
    ctx.seat = (await prisma.sellContract.findFirstOrThrow({
      where: { companyId: ctx.pinnacle, clientCompanyId: ctx.northbend, state: 'IN_PROGRESS', person: { name: 'Lucía Fernández' } },
      select: { id: true },
    })).id

    const gone = await prisma.person.create({ data: { name: 'Wren Okafor', primaryEmail: 'wren.okafor@seed.etyme.invalid' } })
    const goneProfile = await prisma.consultantProfile.create({ data: { personId: gone.id, skills: ['SQL'], visibility: 'VERIFIED', workAuth: 'USC' } })
    await prisma.benchListing.create({
      data: { consultantId: goneProfile.id, companyId: ctx.pinnacle, tier: 'RETAINED', state: 'GRANTED', invitedAt: day(-30), respondedAt: day(-29), grantedAt: day(-29), revokedAt: day(-2) },
    })
    ctx.withdrawn = gone.id

    const staff = await prisma.person.create({ data: { name: 'Dev Raman', primaryEmail: 'dev.raman@seed.etyme.invalid' } })
    await prisma.context.create({ data: { personId: staff.id, companyId: ctx.pinnacle, type: 'EMPLOYEE', side: 'SELL', grantReason: 'Pinnacle employs him' } })
    ctx.employee = staff.id
  }, 240_000)

  it('a replacement with a withdrawn yes is refused, and the seat is left as it was', async () => {
    as(PINNACLE)
    const r = await call(ctx.seat, { personId: ctx.withdrawn, from: day(0).toISOString().slice(0, 10) })
    expect(r.status).toBe(409)
    expect(r.body.error.code).toBe('AWAITING_HER_YES')
    expect(r.body.error.message).toBe('Wren Okafor left Pinnacle Resourcing’s bench, and can be placed only after saying yes to a new invitation.')
    expect((await prisma.sellContract.findUniqueOrThrow({ where: { id: ctx.seat } })).state).toBe('IN_PROGRESS')
    expect(await prisma.sellContract.count({ where: { personId: ctx.withdrawn } })).toBe(0)
  })

  it('the refusal is on the access log before the answer leaves', async () => {
    const row = await prisma.accessLog.findFirst({ where: { subjectId: ctx.withdrawn, allowed: false, actorCompanyId: ctx.pinnacle } })
    expect(row?.reason).toContain('Refused replacing')
  })

  it('the firm’s own employee can take over the seat without a bench listing', async () => {
    as(PINNACLE)
    const r = await call(ctx.seat, { personId: ctx.employee, from: day(0).toISOString().slice(0, 10) })
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    const next = await prisma.sellContract.findUniqueOrThrow({ where: { id: r.body.data.id } })
    expect([next.personId, next.state]).toEqual([ctx.employee, 'IN_PROGRESS'])
  })
})
