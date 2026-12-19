import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { NO_SELF_ACCEPTANCE, SAME_FIRM_BOTH_SIDES } from '@/lib/timesheet-authority'
import { HAT_COOKIE, hatCookieValue } from '@/lib/nav-table'

import { POST as approve } from '@/app/api/timesheets/[id]/approve/route'
import { POST as assertHours } from '@/app/api/timesheets/[id]/assert/route'
import { POST as sendOrAttach } from '@/app/api/week-approvals/route'

/**
 * Ruled 2026-12-17: the person who submits work never accepts it, in any
 * hat, in any company, on any hop. The check is on the person.
 *
 * Helena Marsh files her own week. For this test she is also given a seat
 * at Northbend Athletic (the client) and one at Computer Systems (the
 * firm in the middle), both allowed to approve hours. From neither seat,
 * and by no door (the approve button, a firm's answer down the chain, or
 * an emailed link to her own address), does her week get accepted.
 */

const D = '@demo.etyme.local'
const HELENA = 'helena.marsh@seed.etyme.invalid'
const NORTHBEND = `world-northbend-hiring${D}`
const CS = `world-computer-systems${D}`
const s: Record<string, string> = {}
const ctx = (id: string) => ({ params: Promise.resolve({ id }) })

async function seatHelenaLike(email: string) {
  const like = await prisma.person.findUniqueOrThrow({ where: { primaryEmail: email } })
  const seat = await prisma.context.findFirstOrThrow({ where: { personId: like.id, companyId: { not: null } } })
  const made = await prisma.context.create({
    data: { personId: s.helena, type: seat.type, companyId: seat.companyId, roleId: seat.roleId, side: seat.side },
  })
  return made.id
}

// The switcher's own cookie: the hat and the seat. The person stays Helena.
const wearing = (contextId: string) => ({ cookie: `${HAT_COOKIE}=${encodeURIComponent(hatCookieValue('firm', contextId))}` })

describe('the submitter never accepts their own work, whatever the hat', () => {
  beforeAll(async () => {
    await freshWorld()
    process.env.NEXTAUTH_URL ||= 'https://etyme.example'
    process.env.RESEND_API_KEY = 'test-key'
    process.env.NOTIFY_FROM_EMAIL = 'hours@etyme.example'
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }))
    const helena = await prisma.person.findUniqueOrThrow({ where: { primaryEmail: HELENA } })
    s.helena = helena.id
    const week = await prisma.timesheet.findFirstOrThrow({
      where: { personId: helena.id, status: 'SUBMITTED', clientApprovedAt: null },
      orderBy: { periodStart: 'desc' },
    })
    s.week = week.id
    s.northbend = await seatHelenaLike(NORTHBEND)
    s.cs = await seatHelenaLike(CS)
  }, 240_000)

  afterAll(() => {
    vi.unstubAllGlobals()
  })

  it('refuses her approving her own week from the client’s seat', async () => {
    as(HELENA)
    const r = await json(await approve(req('POST', `/api/timesheets/${s.week}/approve`, {}, wearing(s.northbend)), ctx(s.week)))
    expect(r.status).toBe(403)
    expect(r.body.error.message).toBe(NO_SELF_ACCEPTANCE)
  })

  it('refuses her answering her own week from the middle firm’s seat', async () => {
    as(HELENA)
    const r = await json(await assertHours(req('POST', `/api/timesheets/${s.week}/assert`, { hours: 40 }, wearing(s.cs)), ctx(s.week)))
    expect(r.status).toBe(403)
    expect(r.body.error.message).toBe(NO_SELF_ACCEPTANCE)
  })

  it('refuses an emailed approval link to her own address, though she has a seat at the client', async () => {
    as(CS)
    const r = await json(await sendOrAttach(req('POST', '/api/week-approvals', {
      timesheetId: s.week, how: 'LINK', approverName: 'Helena Marsh', approverEmail: HELENA,
    })))
    expect(r.status).toBe(422)
    expect(r.body.error.code).toBe('SELF_ACCEPTANCE')
  })

  it('leaves the week unaccepted after all three', async () => {
    const row = await prisma.timesheet.findUniqueOrThrow({ where: { id: s.week } })
    expect(row.clientApprovedAt).toBeNull()
    expect(await prisma.workAssertion.count({ where: { timesheetId: s.week, byId: s.helena, state: 'LIVE' } })).toBe(0)
  })
})

/**
 * The same ruling, second half: when one firm sits on both sides of a hop,
 * a different named person must accept, and the hop is flagged on the
 * ledger. Helena's week is moved onto a contract its seller also buys, so
 * the seller's own desk is both client and employer.
 */
describe('one firm on both sides of a hop: someone else accepts, and the hop is flagged', () => {
  beforeAll(async () => {
    const week = await prisma.timesheet.findUniqueOrThrow({ where: { id: s.week }, include: { sellContract: true } })
    const seller = await prisma.company.findUniqueOrThrow({ where: { id: week.sellContract.companyId } })
    await prisma.sellContract.update({
      where: { id: week.sellContractId },
      data: { clientCompanyId: seller.id, endClientCompanyId: null, approverPersonId: null },
    })
    s.seller = seller.id
    s.sellerDesk = `${seller.slug}${D}`
    const like = await prisma.person.findUniqueOrThrow({ where: { primaryEmail: s.sellerDesk } })
    const seat = await prisma.context.findFirstOrThrow({ where: { personId: like.id, companyId: seller.id } })
    s.sellerSeat = (await prisma.context.create({
      data: { personId: s.helena, type: seat.type, companyId: seat.companyId, roleId: seat.roleId, side: seat.side },
    })).id
  }, 120_000)

  it('still refuses her, from the firm that is now both sides', async () => {
    as(HELENA)
    const r = await json(await approve(req('POST', `/api/timesheets/${s.week}/approve`, {}, wearing(s.sellerSeat)), ctx(s.week)))
    expect(r.status).toBe(403)
    expect(r.body.error.message).toBe(NO_SELF_ACCEPTANCE)
  })

  it('lets another person at that firm accept, and flags the hop on the ledger', async () => {
    as(s.sellerDesk)
    const r = await json(await approve(req('POST', `/api/timesheets/${s.week}/approve`, {}), ctx(s.week)))
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    const accepted = await prisma.workAssertion.findFirstOrThrow({
      where: { timesheetId: s.week, role: 'EMPLOYER_ACCEPTANCE', state: 'LIVE' },
    })
    expect(accepted.byId).not.toBe(s.helena)
    expect(accepted.note).toBe(SAME_FIRM_BOTH_SIDES)
    const flag = await prisma.automationLog.findFirstOrThrow({
      where: { companyId: s.seller, action: 'HOP_SAME_FIRM_BOTH_SIDES' },
    })
    expect(flag.payload).toMatchObject({ timesheetId: s.week, submittedById: s.helena, assertionId: accepted.id })
  })
})
