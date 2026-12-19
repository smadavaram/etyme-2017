import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { POST as answerInvitation } from '@/app/api/invitations/[id]/answer/route'
import { POST as answerByLink } from '@/app/api/answer/[token]/route'

/**
 * Answering a job asks her first (Pax, 2026-12-15): "Nothing goes out
 * under a candidate's name without their yes; it's the same consent rule
 * as the masked profile. If they say no, the answer doesn't go." Both
 * doors, signed in and by the emailed link, ask her before the
 * submission is made, need her email to ask her, and stop on her no.
 */

const s: Record<string, any> = {}
const cvFor = (name: string, email: string) => `${name}\n${email}\nData engineer, eight years on warehouse pipelines and reporting.`

async function signedIn(cv: string) {
  as(s.ownerEmail)
  return json(await answerInvitation(
    req('POST', `/api/invitations/${s.invitation}/answer`, { cv, rateCents: 9_500, mayRepresent: true }, { 'x-context-id': s.seat }),
    { params: Promise.resolve({ id: s.invitation }) },
  ))
}

async function byLink(cv: string) {
  return json(await answerByLink(
    req('POST', `/api/answer/${s.token}`, { invitationId: s.invitation, cv, rateCents: 9_500, mayRepresent: true }),
    { params: Promise.resolve({ token: s.token }) },
  ))
}

async function sayYes(email: string) {
  const p = await prisma.person.findUniqueOrThrow({ where: { primaryEmail: email }, select: { id: true } })
  const now = new Date()
  await prisma.hopApproval.updateMany({
    where: { personId: p.id, requirementId: s.requirement, state: 'ASKED' },
    data: { state: 'APPROVED', decidedAt: now, expiresAt: new Date(now.getTime() + 14 * 86_400_000) },
  })
  return p.id
}

async function sayNo(email: string) {
  const p = await prisma.person.findUniqueOrThrow({ where: { primaryEmail: email }, select: { id: true } })
  await prisma.hopApproval.updateMany({
    where: { personId: p.id, requirementId: s.requirement, state: 'ASKED' },
    data: { state: 'DECLINED', decidedAt: new Date() },
  })
  return p.id
}

const sentOn = (personId: string) => prisma.submission.count({ where: { personId, requirementId: s.requirement } })

beforeAll(async () => {
  await freshWorld()
  const invitations = await prisma.requirementInvitation.findMany({
    where: { requirement: { status: 'OPEN' } },
    select: { id: true, toCompanyId: true, requirementId: true, requirement: { select: { companyId: true } } },
    orderBy: { id: 'asc' },
  })
  for (const i of invitations) {
    const seat = await prisma.context.findFirst({
      where: { companyId: i.toCompanyId, revokedAt: null, role: { name: 'Owner' } },
      orderBy: { id: 'asc' },
      select: { id: true, person: { select: { primaryEmail: true } } },
    })
    if (!seat) continue
    s.invitation = i.id
    s.requirement = i.requirementId
    s.supplier = i.toCompanyId
    s.seat = seat.id
    s.ownerEmail = seat.person.primaryEmail
    s.buyer = i.requirement.companyId
    break
  }
  expect(s.invitation, 'an open invitation to a firm with an owner').toBeTruthy()
  s.token = `answer-asks-her-first-${Date.now().toString(36)}`
  await prisma.supplierInvite.create({
    data: { companyId: s.supplier, byId: s.buyer, email: 'answers@supplier.example.invalid', token: s.token },
  })
}, 240_000)

describe('answering a job, signed in', () => {
  it('needs her email, because her email is how she is asked, and makes nothing without it', async () => {
    const before = await prisma.submission.count({ where: { requirementId: s.requirement } })
    const { status, body } = await signedIn('Ask First Nomail\nData engineer, eight years on warehouse pipelines, reporting and data quality work.')
    expect(status, JSON.stringify(body)).toBe(422)
    expect(body.error.code).toBe('NEED_HER_EMAIL')
    expect(body.error.field).toBe('email')
    expect(body.error.message).toMatch(/say yes before anything is sent/)
    expect(await prisma.submission.count({ where: { requirementId: s.requirement } })).toBe(before)
  })

  it('asks her first and sends nothing until she says yes', async () => {
    const email = 'ask.first.one@example.invalid'
    const { status, body } = await signedIn(cvFor('Ask First One', email))
    expect(status, JSON.stringify(body)).toBe(409)
    expect(body.error.code).toBe('HOP_ASKED')
    const p = await prisma.person.findUniqueOrThrow({ where: { primaryEmail: email }, select: { id: true } })
    expect(await sentOn(p.id)).toBe(0)
    const asked = await prisma.hopApproval.findFirstOrThrow({ where: { personId: p.id, requirementId: s.requirement } })
    expect(asked.state).toBe('ASKED')
    expect(asked.fromCompanyId).toBe(s.supplier)
  })

  it('on her yes the answer goes, and her yes is on the record for hop 1', async () => {
    const email = 'ask.first.one@example.invalid'
    const personId = await sayYes(email)
    const { status, body } = await signedIn(cvFor('Ask First One', email))
    expect(status, JSON.stringify(body)).toBe(200)
    const sub = await prisma.submission.findFirstOrThrow({ where: { personId, requirementId: s.requirement }, select: { id: true } })
    const yes = await prisma.hopApproval.findFirstOrThrow({ where: { personId, requirementId: s.requirement, state: 'APPROVED' } })
    expect(yes.submissionId).toBe(sub.id)
    const signoffs = await prisma.hopSignoff.findMany({ where: { submissionId: sub.id } })
    const hers = signoffs.find((r) => r.party === 'CANDIDATE')
    expect(hers?.via).toBe('HER_YES')
    expect(hers?.hop).toBe(1)
    expect(hers?.hopApprovalId).toBe(yes.id)
    expect(signoffs.find((r) => r.party === 'SENDER')?.via).toBe('PERSON')
  })

  it('on her no the answer never goes', async () => {
    const email = 'ask.first.two@example.invalid'
    expect((await signedIn(cvFor('Ask First Two', email))).status).toBe(409)
    const personId = await sayNo(email)
    const { status, body } = await signedIn(cvFor('Ask First Two', email))
    expect(status, JSON.stringify(body)).toBe(409)
    expect(body.error.code).toBe('HOP_DECLINED')
    expect(await sentOn(personId)).toBe(0)
  })
})

describe('answering a job by the emailed link', () => {
  it('needs her email too', async () => {
    const { status, body } = await byLink('Link Nomail\nData engineer, eight years on warehouse pipelines, reporting and data quality work.')
    expect(status, JSON.stringify(body)).toBe(422)
    expect(body.error.code).toBe('NEED_HER_EMAIL')
  })

  it('asks her first, goes on her yes, and records the link as the sender', async () => {
    const email = 'ask.first.link@example.invalid'
    const first = await byLink(cvFor('Ask First Link', email))
    expect(first.status, JSON.stringify(first.body)).toBe(409)
    expect(first.body.error.code).toBe('HOP_ASKED')
    const personId = await sayYes(email)
    expect(await sentOn(personId)).toBe(0)
    const { status, body } = await byLink(cvFor('Ask First Link', email))
    expect(status, JSON.stringify(body)).toBe(200)
    const sub = await prisma.submission.findFirstOrThrow({ where: { personId, requirementId: s.requirement }, select: { id: true } })
    const signoffs = await prisma.hopSignoff.findMany({ where: { submissionId: sub.id } })
    expect(signoffs.find((r) => r.party === 'CANDIDATE')?.via).toBe('HER_YES')
    expect(signoffs.find((r) => r.party === 'SENDER')?.via).toBe('SIGNED_LINK')
  })

  it('on her no the link answer never goes', async () => {
    const email = 'ask.first.link.no@example.invalid'
    expect((await byLink(cvFor('Ask First Link No', email))).status).toBe(409)
    const personId = await sayNo(email)
    const { status, body } = await byLink(cvFor('Ask First Link No', email))
    expect(status, JSON.stringify(body)).toBe(409)
    expect(body.error.code).toBe('HOP_DECLINED')
    expect(await sentOn(personId)).toBe(0)
  })
})
