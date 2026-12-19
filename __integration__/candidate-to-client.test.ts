import { chainRecord } from '@/lib/hop-record'
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest'

const mail = vi.hoisted(() => ({ sent: [] as { to: unknown; text: string }[], outcome: 'SENT' as 'SENT' | 'DEMO_SKIPPED' }))
vi.mock('@/lib/notify/mail-door', async (orig) => {
  const actual = await orig<typeof import('@/lib/notify/mail-door')>()
  return {
    ...actual,
    // The door itself is held by mail-door.test.ts; here only what reached it.
    sendMail: vi.fn(async (m: { to: unknown; text: string }) => {
      mail.sent.push(m)
      return mail.outcome === 'SENT'
        ? { outcome: 'SENT', left: true, note: null, provider: 'Resend', providerMessageId: 'msg_1' }
        : { outcome: 'DEMO_SKIPPED', left: false, note: 'A demo address is never written to.' }
    }),
  }
})

import { as, req, json, prisma, freshWorld } from './harness'
import { POST as clientEmailPost } from '@/app/api/submissions/[id]/client-email/route'
import { GET as sharedGet } from '@/app/api/shared/[token]/route'
import { clientOf } from '@/lib/holds'

/**
 * Duet package 2 (decisions 214 and 215): the firm that put a candidate
 * forward emails a client that is not on Etyme. Through the real route on
 * the seeded world: her yes first, mail must be able to leave, the link is
 * private and expires, every open is on her record, the six safe fields
 * only, and another firm cannot send her.
 */

type Seat = { id: string; companyId: string; person: { primaryEmail: string } }
const s: Record<string, any> = {}
const seatSelect = { id: true, companyId: true, person: { select: { primaryEmail: true } } } as const
const params = (id: string) => ({ params: Promise.resolve({ id }) })
const ENV = { NOTIFY_FROM_EMAIL: 'notices@mail.etyme.test', RESEND_API_KEY: 'k' }

function post(seat: Seat, body: unknown) {
  as(seat.person.primaryEmail)
  return clientEmailPost(req('POST', `/api/submissions/${s.sub.id}/client-email`, body, { 'x-context-id': seat.id }), params(s.sub.id))
}

beforeAll(async () => {
  await freshWorld()
  s.sub = await prisma.submission.findFirstOrThrow({
    orderBy: { id: 'asc' },
    select: { id: true, personId: true, fromCompanyId: true, requirement: { select: { companyId: true, endClientCompanyId: true } } },
  })
  s.sender = await prisma.context.findFirst({
    where: { companyId: s.sub.fromCompanyId, revokedAt: null, role: { name: 'Owner' } }, orderBy: { id: 'asc' }, select: seatSelect,
  })
  s.stranger = await prisma.context.findFirst({
    where: { companyId: { not: s.sub.fromCompanyId }, revokedAt: null, role: { name: 'Owner' } }, orderBy: { id: 'asc' }, select: seatSelect,
  })
  if (!s.sender || !s.stranger) throw new Error('The seeded world holds no owner seats for this test.')
  // The client the submission went to is off Etyme for this story.
  const client = await prisma.company.create({ data: { name: 'Harrowgate Clinic', slug: `harrowgate-clinic-${Date.now()}`, kind: 'CLIENT' }, select: { id: true } })
  await prisma.submission.update({ where: { id: s.sub.id }, data: { toCompanyId: client.id } })
  s.clientKey = clientOf(s.sub.requirement)
  await prisma.representation.deleteMany({ where: { personId: s.sub.personId, companyId: s.sub.fromCompanyId, clientCompanyId: s.clientKey } })
})

beforeEach(() => {
  mail.sent.length = 0
  mail.outcome = 'SENT'
  vi.unstubAllEnvs()
})

describe('a candidate emailed to a client off Etyme', () => {
  it('refuses another firm as if the submission did not exist, and logs the refusal', async () => {
    const before = await prisma.accessLog.count({ where: { action: 'DOCUMENTS_SHARED_EXTERNALLY', allowed: false } })
    const res = await post(s.stranger, { action: 'send', email: 'hiring@harrowgate.example' })
    expect(res.status).toBe(404)
    expect(await prisma.accessLog.count({ where: { action: 'DOCUMENTS_SHARED_EXTERNALLY', allowed: false } })).toBe(before + 1)
  })

  it('sends nothing until she has said yes to being put forward there', async () => {
    for (const [k, v] of Object.entries(ENV)) vi.stubEnv(k, v)
    const res = await post(s.sender, { action: 'send', email: 'hiring@harrowgate.example' })
    expect(res.status).toBe(409)
    expect((await json(res)).body.error.code).toBe('NO_CONSENT')
    expect(mail.sent).toHaveLength(0)
    expect(await prisma.documentShare.count({ where: { subjectPersonId: s.sub.personId, items: { some: { kind: 'CANDIDATE_PROFILE' } } } })).toBe(0)
  })

  it('drafts the email with the six fields and no link yet, once she said yes', async () => {
    await prisma.representation.create({
      data: {
        personId: s.sub.personId, companyId: s.sub.fromCompanyId, clientCompanyId: s.clientKey,
        consentedAt: new Date(), consentVia: 'PORTAL', expiresAt: new Date(Date.now() + 30 * 86_400_000), holdKey: `duet-p2-${Date.now()}`,
      },
    })
    const res = await post(s.sender, { action: 'draft' })
    expect(res.status).toBe(200)
    const { body } = await json(res)
    expect(body.data.fields).toEqual(['name', 'title', 'skills', 'experience', 'education', 'certifications'])
    expect(body.data.text).toContain('[a private link, made when you press Send]')
    expect(body.data.mailCanLeave).toBe(false)
    expect(mail.sent).toHaveLength(0)
  })

  it('makes nothing where no email can leave', async () => {
    const res = await post(s.sender, { action: 'send', email: 'hiring@harrowgate.example' })
    expect(res.status).toBe(409)
    expect((await json(res)).body.error.code).toBe('NO_MAIL')
    expect(await prisma.documentShare.count({ where: { subjectPersonId: s.sub.personId, items: { some: { kind: 'CANDIDATE_PROFILE' } } } })).toBe(0)
  })

  it('refuses an address that is not one address', async () => {
    for (const [k, v] of Object.entries(ENV)) vi.stubEnv(k, v)
    const res = await post(s.sender, { action: 'send', email: 'a@b.example, c@d.example' })
    expect(res.status).toBe(422)
    expect((await json(res)).body.error.field).toBe('email')
  })

  it('withdraws the link at once when the email did not leave', async () => {
    for (const [k, v] of Object.entries(ENV)) vi.stubEnv(k, v)
    mail.outcome = 'DEMO_SKIPPED'
    const res = await post(s.sender, { action: 'send', email: 'hiring@harrowgate.example' })
    expect(res.status).toBe(502)
    const shares = await prisma.documentShare.findMany({ where: { subjectPersonId: s.sub.personId, items: { some: { kind: 'CANDIDATE_PROFILE' } } }, select: { revokedAt: true } })
    expect(shares).toHaveLength(1)
    expect(shares[0].revokedAt).not.toBeNull()
  })

  it('sends one email with a private link, logs it on her record, and the link shows the safe profile', async () => {
    for (const [k, v] of Object.entries(ENV)) vi.stubEnv(k, v)
    const logged = await prisma.accessLog.count({ where: { subjectId: s.sub.personId, action: 'DOCUMENTS_SHARED_EXTERNALLY', allowed: true } })
    const res = await post(s.sender, { action: 'send', email: 'Hiring@Harrowgate.example' })
    expect(res.status).toBe(200)
    expect(mail.sent).toHaveLength(1)
    expect(mail.sent[0].to).toBe('hiring@harrowgate.example')
    const token = /\/shared\/([A-Za-z0-9_-]+)/.exec(mail.sent[0].text)?.[1]
    expect(token).toBeTruthy()
    expect(await prisma.accessLog.count({ where: { subjectId: s.sub.personId, action: 'DOCUMENTS_SHARED_EXTERNALLY', allowed: true } })).toBe(logged + 1)

    const share = await prisma.documentShare.findUniqueOrThrow({ where: { token: token! }, select: { id: true, expiresAt: true, revokedAt: true } })
    expect(share.revokedAt).toBeNull()
    const days = (share.expiresAt.getTime() - Date.now()) / 86_400_000
    expect(days).toBeGreaterThan(6)
    expect(days).toBeLessThanOrEqual(7)
    const row = await prisma.submission.findUniqueOrThrow({ where: { id: s.sub.id }, select: { forwardedVia: true, forwardedToEmail: true } })
    expect(row).toEqual({ forwardedVia: 'EMAIL', forwardedToEmail: 'hiring@harrowgate.example' })
    // The email to the client is a hop of its own, on the record: the seat
    // that sent it and her yes to being put forward there (Pax, 2026-12-14).
    const hop = (await chainRecord(s.sub.id))!.hops.find((h) => h.to === 'hiring@harrowgate.example')!
    const seat = await prisma.person.findUniqueOrThrow({ where: { primaryEmail: s.sender.person.primaryEmail } })
    expect(hop.sender).toMatchObject({ via: 'PERSON', byId: seat.id })
    expect(hop.candidate).toMatchObject({ via: 'REPRESENTATION', byId: s.sub.personId })
    expect(hop.missing).toEqual([])

    const opens = await prisma.accessLog.count({ where: { subjectId: s.sub.personId, action: 'SHARED_DOCUMENTS_OPENED' } })
    const opened = await sharedGet(req('GET', `/api/shared/${token}`), { params: Promise.resolve({ token: token! }) })
    expect(opened.status).toBe(200)
    const { body } = await json(opened)
    expect(Object.keys(body.data.profile)).toEqual(['name', 'title', 'skills', 'experience', 'education', 'certifications'])
    expect(body.data.documents).toEqual([])
    expect(await prisma.accessLog.count({ where: { subjectId: s.sub.personId, action: 'SHARED_DOCUMENTS_OPENED' } })).toBe(opens + 1)
    const person = await prisma.person.findUniqueOrThrow({ where: { id: s.sub.personId }, select: { primaryEmail: true } })
    expect(JSON.stringify(body.data)).not.toContain(person.primaryEmail)

    // Withdrawn, it opens for nobody.
    await prisma.documentShare.update({ where: { id: share.id }, data: { revokedAt: new Date() } })
    const gone = await sharedGet(req('GET', `/api/shared/${token}`), { params: Promise.resolve({ token: token! }) })
    expect(gone.status).toBe(410)
  })

  it('closes a sent link for good the moment her yes no longer stands, and shows nothing of hers', async () => {
    for (const [k, v] of Object.entries(ENV)) vi.stubEnv(k, v)
    const res = await post(s.sender, { action: 'send', email: 'hiring@harrowgate.example' })
    expect(res.status).toBe(200)
    const token = /\/shared\/([A-Za-z0-9_-]+)/.exec(mail.sent[0].text)?.[1]
    const open = () => sharedGet(req('GET', `/api/shared/${token}`), { params: Promise.resolve({ token: token! }) })
    expect((await open()).status).toBe(200)

    // She takes her yes back.
    await prisma.representation.updateMany({
      where: { personId: s.sub.personId, companyId: s.sub.fromCompanyId, clientCompanyId: s.clientKey, endedAt: null },
      data: { state: 'DECLINED', endedAt: new Date(), endedReason: 'She said no.', endedBy: 'PERSON', holdKey: null },
    })
    const opens = await prisma.accessLog.count({ where: { subjectId: s.sub.personId, action: 'SHARED_DOCUMENTS_OPENED' } })
    const closed = await open()
    expect(closed.status).toBe(410)
    const { body } = await json(closed)
    expect(body.error.code).toBe('REVOKED')
    expect(body.data).toBeUndefined()
    const share = await prisma.documentShare.findUniqueOrThrow({ where: { token: token! }, select: { revokedAt: true } })
    expect(share.revokedAt).not.toBeNull()
    // Nothing was shown, so no open is written on her record.
    expect(await prisma.accessLog.count({ where: { subjectId: s.sub.personId, action: 'SHARED_DOCUMENTS_OPENED' } })).toBe(opens)
  })
})
