import { describe, it, expect, beforeAll, vi } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { day } from '@/lib/seed-days'

import { POST as raiseRequisition } from '@/app/api/requisitions/route'
import { POST as distribute } from '@/app/api/requisitions/[id]/distribute/route'
import { POST as submitCandidates } from '@/app/api/submissions/route'
import { GET as myAsks } from '@/app/api/me/hop-approvals/route'
import { POST as answerOnPage } from '@/app/api/me/hop-approvals/[id]/route'
import { GET as readLink, POST as answerByLink } from '@/app/api/hop-approval/[token]/route'
import { signHop } from '@/lib/hop-approval'
import { signInvite } from '@/lib/bench-invite'
import { recordHop } from '@/lib/hop-record'
import { POST as acceptNonSolicit } from '@/app/api/submissions/[id]/non-solicit/route'
import { GET as chainOf } from '@/app/api/submissions/[id]/chain/route'

vi.mock('next-auth/next', () => ({ getServerSession: async () => null }))

/**
 * Decision 215, release 2: each hop in a chain approves on the record.
 * She approves one named next firm and one job, with an expiry. The firm
 * asks; it never approves for her. Her own employer is the exception.
 */

const D = '@demo.etyme.local'
const NORTHBEND = { programme: `world-northbend-programme${D}`, hiring: `world-northbend-hiring${D}` }
const PINNACLE = `world-pinnacle${D}`
const WREN = 'wren.hop@seed.etyme.invalid'
const PAT = 'pat.employee@seed.etyme.invalid'

const co: Record<string, string> = {}
const it_: Record<string, any> = {}

const put = async (personId: string) =>
  json(await submitCandidates(req('POST', '/api/submissions', {
    requirementId: it_.requisition, personIds: [personId], rate: 3800, fromCompanyId: co['world-pinnacle'],
  })))
const byLink = (token: string, body?: unknown) =>
  body === undefined
    ? readLink(req('GET', `/api/hop-approval/${token}`), { params: Promise.resolve({ token }) })
    : answerByLink(req('POST', `/api/hop-approval/${token}`, body), { params: Promise.resolve({ token }) })

describe('each hop is approved by her, on the record', () => {
  beforeAll(async () => {
    process.env.NEXTAUTH_SECRET ||= 'test-secret-for-hop-links'
    process.env.NEXTAUTH_URL ||= 'https://etyme.example'
    await freshWorld()
    for (const slug of ['world-northbend', 'world-pinnacle']) {
      co[slug] = (await prisma.company.findUniqueOrThrow({ where: { slug } })).id
    }
    const wren = await prisma.person.create({ data: { name: 'Wren Hopwood', primaryEmail: WREN } })
    it_.worker = wren.id
    const profile = await prisma.consultantProfile.create({
      data: { personId: wren.id, skills: ['Supply planning'], location: 'Portland, OR', visibility: 'VERIFIED', workAuth: 'USC' },
    })
    await prisma.benchListing.create({
      data: { consultantId: profile.id, companyId: co['world-pinnacle'], tier: 'RETAINED', state: 'GRANTED', invitedAt: day(-20), respondedAt: day(-19), grantedAt: day(-19) },
    })
    await prisma.context.create({
      data: { personId: wren.id, companyId: co['world-pinnacle'], type: 'CONSULTANT', side: 'SELL', grantReason: 'On the bench' },
    })
    const pat = await prisma.person.create({ data: { name: 'Pat Employee', primaryEmail: PAT } })
    it_.employee = pat.id
    await prisma.consultantProfile.create({
      data: { personId: pat.id, skills: ['Supply planning'], location: 'Portland, OR', visibility: 'VERIFIED', workAuth: 'USC' },
    })
    await prisma.context.create({
      data: { personId: pat.id, companyId: co['world-pinnacle'], type: 'EMPLOYEE', side: 'SELL', grantReason: 'On staff' },
    })

    const cc = await prisma.costCenter.findFirstOrThrow({ where: { companyId: co['world-northbend'], code: { startsWith: 'APPS-' } } })
    as(NORTHBEND.hiring)
    const r = await json(await raiseRequisition(req('POST', '/api/requisitions', {
      title: 'Supply planning analyst', skills: ['Supply planning'],
      location: 'Beaverton, OR', billMin: 3200, billMax: 4000, months: 6, headcount: 2, hoursPerWeek: 40,
      costCenterId: cc.id, neededBy: day(7).toISOString(),
    })))
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    it_.requisition = r.body.data.requisition.id
    as(NORTHBEND.programme)
    const sent = await json(await distribute(req('POST', `/api/requisitions/${it_.requisition}/distribute`, {
      vendors: [{ companyId: co['world-pinnacle'], payMin: 3200, payMax: 3900 }],
    }), { params: Promise.resolve({ id: it_.requisition }) }))
    expect(sent.body?.error, JSON.stringify(sent.body)).toBeUndefined()
  }, 240_000)

  it('the firm puts her forward with no yes: nothing is sent, she is asked, and the ask is written down', async () => {
    as(PINNACLE)
    const r = await put(it_.worker)
    const item = r.body.data.results[0]
    expect(item).toMatchObject({ status: 'error', code: 'HOP_ASKED' })
    expect(item.error).toBe('Wren Hopwood has been asked to approve being sent to Northbend Athletic for Supply planning analyst. Send again once they say yes.')
    expect(await prisma.submission.count({ where: { requirementId: it_.requisition, personId: it_.worker } })).toBe(0)
    const rows = await prisma.hopApproval.findMany({ where: { personId: it_.worker } })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      state: 'ASKED', fromCompanyId: co['world-pinnacle'], toCompanyId: co['world-northbend'],
      requirementId: it_.requisition, usedAt: null, submissionId: null, expiresAt: null,
    })
    it_.ask = rows[0].id
    const told = await prisma.notification.count({ where: { personId: it_.worker, entityId: it_.ask, title: 'Approve where you are sent' } })
    expect(told).toBe(1)
  })

  it('she is mailed a link, because she may have no sign-in', async () => {
    await new Promise((r) => setTimeout(r, 300))
    const mail = await prisma.textMessage.findFirst({ where: { personId: it_.worker, body: { contains: '/hop-approval/' } } })
    expect(mail?.body).toContain('Pinnacle')
    expect(mail?.body).toContain('Nothing is sent until you say yes.')
  })

  it('asking again does not ask her twice', async () => {
    as(PINNACLE)
    const r = await put(it_.worker)
    expect(r.body.data.results[0].code).toBe('HOP_ASKED')
    expect(await prisma.hopApproval.count({ where: { personId: it_.worker } })).toBe(1)
  })

  it('the firm cannot answer for her: her ask is not there for anybody else', async () => {
    as(PINNACLE)
    const r = await json(await answerOnPage(req('POST', `/api/me/hop-approvals/${it_.ask}`, { yes: true }), { params: Promise.resolve({ id: it_.ask }) }))
    expect(r.status).toBe(404)
    const list = await json(await myAsks(req('GET', '/api/me/hop-approvals')))
    expect(JSON.stringify(list.body)).not.toContain(it_.ask)
    expect((await prisma.hopApproval.findUniqueOrThrow({ where: { id: it_.ask } })).state).toBe('ASKED')
  })

  it('she sees the ask on her own page, naming the firm, the next firm and the job', async () => {
    as(WREN)
    const r = await json(await myAsks(req('GET', '/api/me/hop-approvals')))
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    const mine = JSON.stringify(r.body.data)
    expect(mine).toContain(it_.ask)
    expect(mine).toContain('Pinnacle')
    expect(mine).toContain('Northbend Athletic')
    expect(mine).toContain('Supply planning analyst')
  })

  it('opening her link changes nothing; only a button answers', async () => {
    const token = signHop(it_.ask)
    const r = await json(await byLink(token))
    expect(r.body.data.state).toBe('ASKED')
    expect(r.body.data.line).toContain('Northbend Athletic')
    expect((await prisma.hopApproval.findUniqueOrThrow({ where: { id: it_.ask } })).state).toBe('ASKED')
  })

  it('a link that is not hers, or not a hop link at all, does nothing', async () => {
    expect((await json(await byLink('nonsense'))).status).toBe(404)
    expect((await json(await byLink(signInvite(it_.ask), { yes: true }))).status).toBe(404)
    expect((await prisma.hopApproval.findUniqueOrThrow({ where: { id: it_.ask } })).state).toBe('ASKED')
  })

  it('she says no by her link with no sign-in, and her no holds the firm back without asking again', async () => {
    const r = await json(await byLink(signHop(it_.ask), { yes: false }))
    expect(r.body.data.state).toBe('DECLINED')
    as(PINNACLE)
    const again = await put(it_.worker)
    expect(again.body.data.results[0].code).toBe('HOP_DECLINED')
    expect(again.body.data.results[0].error).toBe('Wren Hopwood said no to being sent to Northbend Athletic for Supply planning analyst.')
    expect(await prisma.hopApproval.count({ where: { personId: it_.worker } })).toBe(1)
    expect(await prisma.submission.count({ where: { requirementId: it_.requisition, personId: it_.worker } })).toBe(0)
  })

  it('she changes her mind on her own page: a yes for 14 days, and the firm is told', async () => {
    as(WREN)
    const r = await json(await answerOnPage(req('POST', `/api/me/hop-approvals/${it_.ask}`, { yes: true }), { params: Promise.resolve({ id: it_.ask }) }))
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    expect(r.body.data.state).toBe('APPROVED')
    const row = await prisma.hopApproval.findUniqueOrThrow({ where: { id: it_.ask } })
    expect(row.decidedAt).not.toBeNull()
    const days = (row.expiresAt!.getTime() - row.decidedAt!.getTime()) / 86_400_000
    expect(days).toBe(14)
    const firm = await prisma.notification.count({ where: { entityId: it_.ask, title: { contains: 'approved Northbend Athletic' } } })
    expect(firm).toBeGreaterThan(0)
  })

  it('the firm sends her again and it goes, and her yes is written on the hop it let through', async () => {
    as(PINNACLE)
    const r = await put(it_.worker)
    expect(r.body.data.results[0].status, JSON.stringify(r.body.data.results[0])).toBe('created')
    const sub = await prisma.submission.findFirstOrThrow({ where: { requirementId: it_.requisition, personId: it_.worker } })
    const row = await prisma.hopApproval.findUniqueOrThrow({ where: { id: it_.ask } })
    expect(row.submissionId).toBe(sub.id)
    expect(row.usedAt).not.toBeNull()
  })

  it('a used yes cannot be changed after the fact', async () => {
    const r = await json(await byLink(signHop(it_.ask), { yes: false }))
    expect(r.status).toBe(409)
    expect(r.body.error.code).toBe('ALREADY_SENT')
    expect((await prisma.hopApproval.findUniqueOrThrow({ where: { id: it_.ask } })).state).toBe('APPROVED')
  })

  it('the firm’s own employee is staffed without a hop ask: the employment is that consent', async () => {
    as(PINNACLE)
    const r = await put(it_.employee)
    expect(r.body.data.results[0].status, JSON.stringify(r.body.data.results[0])).toBe('created')
    expect(await prisma.hopApproval.count({ where: { personId: it_.employee } })).toBe(0)
  })

  it('each hop carries who approved it, when, and at which hop: the sending seat and her yes', async () => {
    const sub = await prisma.submission.findFirstOrThrow({ where: { requirementId: it_.requisition, personId: it_.worker } })
    const seat = await prisma.person.findUniqueOrThrow({ where: { primaryEmail: PINNACLE } })
    const rows = await prisma.hopSignoff.findMany({ where: { submissionId: sub.id }, orderBy: { party: 'asc' } })
    expect(rows.map((r) => [r.hop, r.party, r.via])).toEqual([[1, 'CANDIDATE', 'HER_YES'], [1, 'SENDER', 'PERSON']])
    const her = rows.find((r) => r.party === 'CANDIDATE')!
    const yes = await prisma.hopApproval.findUniqueOrThrow({ where: { id: it_.ask } })
    expect(her).toMatchObject({ approvedById: it_.worker, hopApprovalId: it_.ask, toCompanyId: co['world-northbend'] })
    expect(her.approvedAt.getTime()).toBe(yes.decidedAt!.getTime())
    expect(rows.find((r) => r.party === 'SENDER')).toMatchObject({ approvedById: seat.id, companyId: co['world-pinnacle'] })
  })

  it('the chain is read back from the record, and the firms see only their own hop', async () => {
    const sub = await prisma.submission.findFirstOrThrow({ where: { requirementId: it_.requisition, personId: it_.worker } })
    const read = async () => json(await chainOf(req('GET', `/api/submissions/${sub.id}/chain`), { params: Promise.resolve({ id: sub.id }) }))
    as(WREN)
    const hers = await read()
    expect(hers.status).toBe(200)
    expect(hers.body.data.hops).toHaveLength(1)
    const pinnacle = await prisma.company.findUniqueOrThrow({ where: { id: co['world-pinnacle'] } })
    expect(hers.body.data.hops[0]).toMatchObject({ hop: 1, from: pinnacle.name, missing: [], waiting: ['RECEIVER'] })
    expect(hers.body.data.hops[0].says).toContain('The candidate said yes on')
    expect(hers.body.data.hops[0].says).not.toContain('Wren')
    as(NORTHBEND.programme)
    expect((await read()).body.data.hops).toHaveLength(1)
    as(PAT)
    const stranger = await read()
    expect([403, 404]).toContain(stranger.status)
    expect(stranger.body.data).toBeUndefined()
  })

  it('the receiving firm accepts the non-solicit, and its approval joins the hop on the record', async () => {
    const sub = await prisma.submission.findFirstOrThrow({ where: { requirementId: it_.requisition, personId: it_.worker } })
    as(NORTHBEND.programme)
    const r = await json(await acceptNonSolicit(req('POST', `/api/submissions/${sub.id}/non-solicit`, { accept: true }), { params: Promise.resolve({ id: sub.id }) }))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    const clicker = await prisma.person.findUniqueOrThrow({ where: { primaryEmail: NORTHBEND.programme } })
    const row = await prisma.hopSignoff.findUniqueOrThrow({ where: { submissionId_hop_party: { submissionId: sub.id, hop: 1, party: 'RECEIVER' } } })
    expect(row).toMatchObject({ via: 'CLICK_ACCEPT', approvedById: clicker.id, companyId: co['world-northbend'] })
    const read = await json(await chainOf(req('GET', `/api/submissions/${sub.id}/chain`), { params: Promise.resolve({ id: sub.id }) }))
    expect(read.body.data.hops[0]).toMatchObject({ missing: [], waiting: [] })
    expect(read.body.data.hops[0].says).toContain('accepted the non-solicit')
  })

  it('the employee hop records the employment as her consent, never a yes she did not give', async () => {
    const sub = await prisma.submission.findFirstOrThrow({ where: { requirementId: it_.requisition, personId: it_.employee } })
    const her = await prisma.hopSignoff.findUniqueOrThrow({ where: { submissionId_hop_party: { submissionId: sub.id, hop: 1, party: 'CANDIDATE' } } })
    expect(her).toMatchObject({ via: 'EMPLOYMENT', approvedById: null, companyId: co['world-pinnacle'] })
  })

  it('the record only grows: a second write of the same approval changes nothing', async () => {
    const sub = await prisma.submission.findFirstOrThrow({ where: { requirementId: it_.requisition, personId: it_.worker } })
    const before = await prisma.hopSignoff.findMany({ where: { submissionId: sub.id }, orderBy: { id: 'asc' } })
    await recordHop([{ submissionId: sub.id, hop: 1, party: 'SENDER', via: 'SERVICE', approvedById: null }])
    expect(await prisma.hopSignoff.findMany({ where: { submissionId: sub.id }, orderBy: { id: 'asc' } })).toEqual(before)
  })
})
