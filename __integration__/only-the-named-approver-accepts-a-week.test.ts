import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'

import { POST as approve } from '@/app/api/timesheets/[id]/approve/route'
import { GET as readApprover, POST as nameApprover } from '@/app/api/contracts/[id]/approver/route'

/**
 * Ruled 2026-12-17: in staffing, the approved timesheet is the acceptance
 * event, and only the approver named on the contract accepts it (the
 * hiring manager, or the delegate they hand it to).
 *
 * Helena Marsh works at Northbend Athletic. Northbend has its hiring desk
 * and, for this test, a second seat (Ines Calder) who may also approve
 * hours. Once the contract names Ines, the hiring desk can no longer sign
 * Helena's week, the firm doing the work cannot name anyone, and Ines
 * can hand the weeks back.
 */

const D = '@demo.etyme.local'
const NORTHBEND = `world-northbend-hiring${D}`
const CS = `world-computer-systems${D}`
const INES = `ines-calder${D}`

const s: Record<string, string> = {}
// Helena's week sits on the Tecwyn to Computer Systems leg, with Northbend as the end client.
const ctx = (id: string) => ({ params: Promise.resolve({ id }) })
const sign = async (id: string) => json(await approve(req('POST', `/api/timesheets/${id}/approve`, {}), ctx(id)))
const name = async (contractId: string, personId: string) =>
  json(await nameApprover(req('POST', `/api/contracts/${contractId}/approver`, { personId }), ctx(contractId)))

describe('only the approver the contract names accepts a week', () => {
  beforeAll(async () => {
    await freshWorld()
    const helena = await prisma.person.findFirstOrThrow({ where: { name: 'Helena Marsh' } })
    const week = await prisma.timesheet.findFirstOrThrow({
      where: { personId: helena.id, status: 'SUBMITTED', clientApprovedAt: null },
      orderBy: { periodStart: 'desc' },
      select: { id: true, sellContractId: true, sellContract: { select: { clientCompanyId: true, endClientCompanyId: true } } },
    })
    s.week = week.id
    s.contract = week.sellContractId
    const desk = await prisma.person.findUniqueOrThrow({ where: { primaryEmail: NORTHBEND } })
    s.desk = desk.id
    const deskSeat = await prisma.context.findFirstOrThrow({
      where: { personId: desk.id, companyId: { in: [week.sellContract.clientCompanyId, week.sellContract.endClientCompanyId ?? ''] } },
    })
    const ines = await prisma.person.create({ data: { name: 'Ines Calder', primaryEmail: INES } })
    s.ines = ines.id
    await prisma.context.create({
      data: { personId: ines.id, type: deskSeat.type, companyId: deskSeat.companyId, roleId: deskSeat.roleId, side: deskSeat.side },
    })
    const outsider = await prisma.person.create({ data: { name: 'Owen Pryce', primaryEmail: `owen-pryce${D}` } })
    s.outsider = outsider.id
  }, 240_000)

  it('says nobody is named yet, so the client side approves as before', async () => {
    as(NORTHBEND)
    const r = await json(await readApprover(req('GET', `/api/contracts/${s.contract}/approver`), ctx(s.contract)))
    expect(r.body.data.approverPersonId).toBeNull()
  })

  it('refuses the firm in the middle naming who accepts it: it sells the work on', async () => {
    as(CS)
    const r = await name(s.contract, s.ines)
    expect(r.status).toBe(403)
    expect(r.body.error.message).toMatch(/never picks who accepts it/)
  })

  it('refuses a person with no seat at the client', async () => {
    as(NORTHBEND)
    const r = await name(s.contract, s.outsider)
    expect(r.status).toBe(400)
    expect(r.body.error.message).toMatch(/work at the client/)
  })

  it('lets the client name Ines, and logs who it moved to', async () => {
    as(NORTHBEND)
    const r = await name(s.contract, s.ines)
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    expect(r.body.data.changed).toBe(true)
    const c = await prisma.sellContract.findUniqueOrThrow({ where: { id: s.contract }, select: { approverPersonId: true } })
    expect(c.approverPersonId).toBe(s.ines)
    const log = await prisma.automationLog.findFirst({ where: { action: 'CONTRACT_APPROVER_NAMED' }, orderBy: { at: 'desc' } })
    expect((log?.payload as { to?: string })?.to).toBe(s.ines)
  })

  it('refuses the hiring desk signing the week once Ines is named, and names her', async () => {
    as(NORTHBEND)
    const r = await sign(s.week)
    expect(r.status).toBe(403)
    expect(r.body.error.message).toMatch(/Only Ines Calder can approve this week/)
    const week = await prisma.timesheet.findUniqueOrThrow({ where: { id: s.week }, select: { clientApprovedAt: true } })
    expect(week.clientApprovedAt).toBeNull()
  })

  it('lets Ines approve it', async () => {
    as(INES)
    const r = await sign(s.week)
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    const week = await prisma.timesheet.findUniqueOrThrow({ where: { id: s.week }, select: { clientApprovedAt: true } })
    expect(week.clientApprovedAt).not.toBeNull()
  })

  it('still lets the firm in the middle sign its own turn after her', async () => {
    as(CS)
    const r = await sign(s.week)
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
  })

  it('lets Ines hand the weeks to a delegate at the client', async () => {
    as(INES)
    const r = await name(s.contract, s.desk)
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    const c = await prisma.sellContract.findUniqueOrThrow({ where: { id: s.contract }, select: { approverPersonId: true } })
    expect(c.approverPersonId).toBe(s.desk)
  })
})
