import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest'
import { req, json, prisma, freshWorld, as } from './harness'

const sent: { to: string; subject: string; body: string }[] = []
vi.mock('@/lib/senders', () => ({
  emailSender: () =>
    process.env.NOTIFY_FROM_EMAIL
      ? { channel: 'EMAIL', async send(to: string, subject: string, body: string) { sent.push({ to, subject, body }) } }
      : null,
}))

import { GET, POST } from '@/app/api/letters/learner-sequence/route'
import { runLearnerSequence } from '@/lib/notify/learner-sequence-run'
import { SAYS, SEQ_LEDGER } from '@/lib/notify/learner-sequence'
import { trackOf, lessonsOf } from '@/lib/training/courses/index'

/**
 * The four learner letters through the real route and runner, on the
 * seeded world with one seeded supplier standing in as the course firm.
 */
const FIRM = 'world-tecwyn'
const OWNER = 'world-tecwyn@demo.etyme.local'
let firmId = ''
const run = () => runLearnerSequence(new Date())

beforeAll(async () => {
  await freshWorld()
  const firm = await prisma.company.update({ where: { slug: FIRM }, data: { slug: 'tapin' }, select: { id: true } })
  firmId = firm.id
  await prisma.companyAddress.deleteMany({ where: { companyId: firmId } })
  process.env.NEXTAUTH_SECRET = 'seq-test-secret'
  process.env.NEXT_PUBLIC_APP_URL = 'https://etyme.example'
})
beforeEach(() => {
  sent.length = 0
  process.env.NOTIFY_FROM_EMAIL = 'hello@etyme.example'
  process.env.RESEND_API_KEY = 'key'
})
afterAll(() => {
  delete process.env.NOTIFY_FROM_EMAIL
  delete process.env.RESEND_API_KEY
})

async function doorLead(email: string, track: string) {
  const lead = await prisma.marketingLead.create({ data: { email, source: 'COURSE_DOOR', asked: track } })
  await prisma.automationLog.create({ data: { action: 'COURSE_DOOR_LEAD', summary: 's', reason: 'r', payload: { leadId: lead.id, track }, reversible: false } })
  return lead
}

describe('the learner letter sequence', () => {
  it('nothing sends before the pack is approved, and the screen says so', async () => {
    await doorLead('door-one@visitors-mail.org', 'IT — Upgrade')
    const r = await run()
    expect(r.sent).toBe(0)
    expect(r.says).toBe(SAYS.notApproved)
    expect(sent).toHaveLength(0)
    as(OWNER)
    const g = await json(await GET(req('GET', '/api/letters/learner-sequence')))
    expect(g.body.data.says).toBe(SAYS.notApproved)
    expect(g.body.data.pack.letters.STARTING_POINT.subject).toContain('{firm}')
  })

  it('only an Owner of the course firm approves the pack, and the approval is one ledger row naming the pack and its words', async () => {
    const someone = await prisma.context.findFirstOrThrow({ where: { companyId: firmId, revokedAt: null, role: { name: { not: 'Owner' } } }, select: { person: { select: { primaryEmail: true } } } })
    as(someone.person.primaryEmail)
    const no = await json(await POST(req('POST', '/api/letters/learner-sequence', { approve: true })))
    expect(no.status).toBe(403)
    expect(no.body.error.message).toBe(SAYS.notOwner)
    as(OWNER)
    const yes = await json(await POST(req('POST', '/api/letters/learner-sequence', { approve: true })))
    expect(yes.status).toBe(200)
    const rows = await prisma.automationLog.findMany({ where: { companyId: firmId, action: SEQ_LEDGER.approved } })
    expect(rows).toHaveLength(1)
    expect((rows[0].payload as any).pack).toBe('LEARNER_SEQUENCE')
    expect((rows[0].payload as any).letters.COMPLETION.subject).toBe('You finished the {track} track')
  })

  it('a firm with no postal address in Settings sends nothing and the screen says why', async () => {
    const r = await run()
    expect(r.says).toBe(SAYS.noPostal)
    expect(sent).toHaveLength(0)
  })

  it('the postal address in every letter is the one in the firm’s Settings', async () => {
    await prisma.companyAddress.create({ data: { companyId: firmId, kind: 'LEGAL', street: '3201 Yorktown Ave, Ste 110B', city: 'Durham', state: 'NC', postalCode: '27713' } })
    const r = await run()
    expect(r.sent).toBe(1)
    expect(sent[0].to).toBe('door-one@visitors-mail.org')
    expect(sent[0].body).toContain('3201 Yorktown Ave, Ste 110B, Durham, NC 27713, US')
    expect(sent[0].body).toContain('/api/market/course-door/unsubscribe?email=')
  })

  it('a letter goes once per stage: a second run sends nothing new', async () => {
    const r = await run()
    expect(r.sent).toBe(0)
    expect(sent).toHaveLength(0)
  })

  it('an address that used the course door’s unsubscribe gets nothing more', async () => {
    const lead = await doorLead('door-two@visitors-mail.org', 'Non-IT')
    await prisma.automationLog.create({ data: { action: 'COURSE_DOOR_UNSUBSCRIBED', summary: 's', reason: 'r', payload: { leadId: lead.id }, reversible: false } })
    await run()
    expect(sent.map((s) => s.to)).not.toContain('door-two@visitors-mail.org')
  })

  it('a signed-in learner with a standing yes gets the progress letter with her own count, and one without a yes gets nothing', async () => {
    const track = trackOf('it-upgrade')!
    const keys = lessonsOf(track).map((l) => l.lesson.key)
    const course = await prisma.course.create({ data: { companyId: firmId, title: 't', slug: 'seq-test-it' } as any })
    const yes = await prisma.person.create({ data: { name: 'Asha Learner', primaryEmail: 'asha@visitors-mail.org', updatesYesAt: new Date() } as any })
    const no = await prisma.person.create({ data: { name: 'Ben Learner', primaryEmail: 'ben@visitors-mail.org' } as any })
    for (const p of [yes, no]) await prisma.enrollment.create({ data: { courseId: course.id, personId: p.id, companyId: firmId, trackKey: 'it-upgrade', status: 'IN_PROGRESS', progress: { done: keys.slice(0, 2), ticks: {} } } })
    await run()
    const to = sent.map((s) => s.to)
    expect(to).toContain('asha@visitors-mail.org')
    expect(to).not.toContain('ben@visitors-mail.org')
    const l = sent.find((s) => s.to === 'asha@visitors-mail.org')!
    expect(l.body).toContain(`Your record shows 2 of ${keys.length} lessons finished`)
    expect(l.body).toContain('/answer/updates/')
  })

  it('an edited letter voids the approval: the newest approval on record must name the pack as it reads now', async () => {
    await prisma.automationLog.create({ data: { companyId: firmId, action: SEQ_LEDGER.approved, summary: 's', reason: 'r', payload: { pack: 'LEARNER_SEQUENCE', fingerprint: 'an-older-text' }, reversible: false } })
    const r = await run()
    expect(r.says).toBe(SAYS.textChanged)
    expect(sent).toHaveLength(0)
  })
})
