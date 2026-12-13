import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'

import { DELETE as deleteResume, PATCH as editResume } from '@/app/api/me/resumes/route'
import { POST as postMessage } from '@/app/api/conversations/messages/route'
import { rateMoveRefusal } from '@/lib/rate-move-door'

/**
 * The three-rule check (Pax 2026-12-13), rules 1 and 2 at their doors.
 * Rule 3, the commission cap, is in __tests__/invariants/commission-cap-check.
 */

const KARTHIK = 'karthik.menon@seed.etyme.invalid'
const s: Record<string, any> = {}

describe('rule 1: a person with CVs on file always has a current one', () => {
  beforeAll(async () => {
    await freshWorld()
    const karthik = await prisma.person.findFirstOrThrow({ where: { primaryEmail: KARTHIK } })
    s.karthik = karthik.id
    await prisma.resume.updateMany({ where: { personId: karthik.id }, data: { currentKey: null } })
    const mk = (label: string, day: number, current: boolean) => prisma.resume.create({
      data: {
        personId: karthik.id, label, fileName: `${label}.pdf`, contentType: 'application/pdf', sizeBytes: 10,
        createdAt: new Date(Date.UTC(2026, 10, day)), currentKey: current ? karthik.id : null,
      },
    })
    s.older = (await mk('Rule one older', 2, false)).id
    s.newer = (await mk('Rule one newer', 6, false)).id
    s.current = (await mk('Rule one current', 9, true)).id
  })

  it('deleting the current CV makes the newest one left current, and says so', async () => {
    as(KARTHIK)
    const r = await json(await deleteResume(req('DELETE', `/api/me/resumes?id=${s.current}`)))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(r.body.data.currentId).toBe(s.newer)
    expect(r.body.data.message).toContain('"Rule one newer" is now your current CV.')
    const current = await prisma.resume.findMany({ where: { personId: s.karthik, currentKey: { not: null } }, select: { id: true } })
    expect(current.map((x) => x.id)).toEqual([s.newer])
  })

  it('deleting one that is not current leaves the current one alone', async () => {
    as(KARTHIK)
    const r = await json(await deleteResume(req('DELETE', `/api/me/resumes?id=${s.older}`)))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(r.body.data.currentId).toBeNull()
    const current = await prisma.resume.findFirstOrThrow({ where: { personId: s.karthik, currentKey: { not: null } } })
    expect(current.id).toBe(s.newer)
  })
})

describe('a person with many CVs picks which one is current (owner, 2026-12-13)', () => {
  it('picking an older CV makes it the one that goes out, and only it', async () => {
    as(KARTHIK)
    const extra = await prisma.resume.create({
      data: { personId: s.karthik, label: 'Rule one picked', fileName: 'picked.pdf', contentType: 'application/pdf', sizeBytes: 10, createdAt: new Date(Date.UTC(2026, 9, 1)) },
    })
    const r = await json(await editResume(req('PATCH', '/api/me/resumes', { id: extra.id, makeCurrent: true })))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(r.body.data.message).toBe('"Rule one picked" is the one that goes out now.')
    const current = await prisma.resume.findMany({ where: { personId: s.karthik, currentKey: { not: null } }, select: { id: true } })
    expect(current.map((x) => x.id)).toEqual([extra.id])
  })
})

describe('rule 2: no rate change after the candidate accepts', () => {
  beforeAll(async () => {
    const sub = await prisma.submission.findFirstOrThrow({
      where: { fromCompany: { slug: { startsWith: 'world-' } } },
      orderBy: { id: 'asc' },
      select: { id: true, personId: true, fromCompanyId: true, toCompanyId: true, fromCompany: { select: { slug: true } } },
    })
    s.sub = sub
    s.vendorEmail = `${sub.fromCompany.slug}@demo.etyme.local`
    s.vendor = (await prisma.person.findFirstOrThrow({ where: { primaryEmail: s.vendorEmail } })).id
    const key = { companyId: sub.fromCompanyId, withCompanyId: sub.toCompanyId, topic: 'SUBMISSION', topicId: sub.id }
    const existing = await prisma.conversation.findFirst({ where: key })
    s.thread = existing?.id ?? (await prisma.conversation.create({ data: { ...key, participants: [] } as any })).id
    await prisma.message.deleteMany({ where: { conversationId: s.thread, type: 'RATE_CONFIRMATION' } })
  })

  const post = (move: string, cents?: number) => postMessage(req('POST', '/api/conversations/messages', {
    conversationId: s.thread, body: `Rate ${move.toLowerCase()}`, type: 'RATE_CONFIRMATION', metadata: { move, cents },
  }))
  const rateMoves = () => prisma.message.count({ where: { conversationId: s.thread, type: 'RATE_CONFIRMATION' } })

  it('lets the vendor offer while nothing is agreed', async () => {
    as(s.vendorEmail)
    const r = await json(await post('OFFER', 9000))
    expect(r.status, JSON.stringify(r.body)).toBeLessThan(300)
    expect(await rateMoves()).toBe(1)
  })

  it('once the candidate accepts, the vendor may not post a new rate on the thread', async () => {
    await prisma.message.create({
      data: { conversationId: s.thread, authorId: s.sub.personId, body: 'Accepted', type: 'RATE_CONFIRMATION', metadata: { move: 'ACCEPT' } },
    })
    as(s.vendorEmail)
    const r = await json(await post('OFFER', 9500))
    expect(r.status).toBe(409)
    expect(r.body.error.code).toBe('INVALID_STATE')
    expect(await rateMoves()).toBe(2)
  })

  it('the candidate may not reopen it either, through any door', async () => {
    const reason = await rateMoveRefusal({
      conversation: { id: s.thread, topic: 'SUBMISSION', topicId: s.sub.id },
      authorId: s.sub.personId, type: 'RATE_CONFIRMATION', metadata: { move: 'OFFER', cents: 9900 },
    })
    expect(reason).toBeTruthy()
  })

  it('ordinary messages on the thread are not touched by the rule', async () => {
    as(s.vendorEmail)
    const r = await json(await postMessage(req('POST', '/api/conversations/messages', { conversationId: s.thread, body: 'Start date is Monday.' })))
    expect(r.status, JSON.stringify(r.body)).toBeLessThan(300)
  })
})
