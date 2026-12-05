import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest'
import { req, json, prisma, freshWorld } from './harness'

const sent: { to: string }[] = []
vi.mock('@/lib/senders', () => ({
  emailSender: () =>
    process.env.NOTIFY_FROM_EMAIL ? { channel: 'EMAIL', async send(to: string) { sent.push({ to }) } } : null,
}))

import { POST } from '@/app/api/market/course-door/route'
import { LEARNER_COOKIE, leadIdFromToken } from '@/lib/public-site/course-door'
import { learnersSoFar, learnerFrom } from '@/lib/public-site/course-door-read'
import { packOnRecord } from '@/lib/notify/learner-sequence'

/**
 * Decision 158, item 2, through the real route on the seeded world: one
 * seeded supplier stands in as the course firm, with its learning site on.
 */
const FIRM = 'world-tecwyn'
const SECRET = 'learn-158-secret'
let firmId = ''

const start = (body: object, cookie?: string) =>
  POST(req('POST', '/api/market/course-door', { startTrack: 'non-it', tenant: 'tapin', consent: true, ...body }, cookie ? { cookie } : {}))
const cookieOf = (res: Response) => {
  const m = /etyme_learner=([^;]+)/.exec(res.headers.get('set-cookie') ?? '')
  return m ? decodeURIComponent(m[1]) : null
}
const startRows = async (leadId: string) =>
  (await prisma.automationLog.findMany({ where: { action: 'COURSE_DOOR_LEAD' } })).filter((r: any) => r.payload?.leadId === leadId && r.payload?.startedTrack)

beforeAll(async () => {
  await freshWorld()
  const firm = await prisma.company.update({
    where: { slug: FIRM }, data: { slug: 'tapin', pluginsOn: { push: 'TRAIN_TO_BENCH' } }, select: { id: true },
  })
  firmId = firm.id
  process.env.NEXTAUTH_SECRET = SECRET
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

describe('starting a track asks for an email first (decision 158)', () => {
  it("starting a track asks for an email and writes one consented lead to the firm's record", async () => {
    const r = await start({ email: 'starter@visitors-mail.org' })
    expect(r.status).toBe(200)
    const lead = await prisma.marketingLead.findUnique({ where: { email: 'starter@visitors-mail.org' } })
    expect(lead?.source).toBe('COURSE_DOOR')
    expect(lead?.consentAt).toBeTruthy()
    const rows = await startRows(lead!.id)
    expect(rows).toHaveLength(1)
    expect(rows[0].companyId).toBe(firmId)
    expect((rows[0].payload as any).consentWords).toBe("Email me about Etyme's free training. I can stop anytime.")
    expect((rows[0].payload as any).startedTrack).toBe('non-it')
  })

  it('without the yes nothing is saved and nobody is started', async () => {
    const r = await json(await start({ email: 'noyes@visitors-mail.org', consent: false }))
    expect(r.status).toBe(400)
    expect(r.body.error.code).toBe('CONSENT_NEEDED')
    expect(await prisma.marketingLead.findUnique({ where: { email: 'noyes@visitors-mail.org' } })).toBeNull()
  })

  it('the same session continues into the first lesson after the email', async () => {
    const res = await start({ email: 'same-session@visitors-mail.org' })
    const body = await res.json()
    expect(body.data.started).toBe(true)
    const token = cookieOf(res)
    const lead = await prisma.marketingLead.findUnique({ where: { email: 'same-session@visitors-mail.org' } })
    expect(leadIdFromToken(token, SECRET)).toBe(lead!.id)
    // The track page reads the same cookie and goes straight on, with no second step.
    expect(await learnerFrom(token)).toBe(lead!.id)
    expect(res.headers.get('set-cookie')).toMatch(/HttpOnly/i)
  })

  it("a returning learner's email writes no second lead", async () => {
    const first = await start({ email: 'again@visitors-mail.org' })
    const second = await start({ email: 'Again@Visitors-Mail.org' }, `${LEARNER_COOKIE}=${cookieOf(first)}`)
    expect(await prisma.marketingLead.count({ where: { email: 'again@visitors-mail.org' } })).toBe(1)
    const lead = await prisma.marketingLead.findUnique({ where: { email: 'again@visitors-mail.org' } })
    expect(await startRows(lead!.id)).toHaveLength(1)
    expect((await second.json()).data.started).toBe(true)
  })

  it('the reply is the same for an address on file and one that is not', async () => {
    await start({ email: 'known@visitors-mail.org' })
    const known = await (await start({ email: 'known@visitors-mail.org' })).json()
    const fresh = await (await start({ email: 'unknown-yet@visitors-mail.org' })).json()
    expect(known).toEqual(fresh)
  })

  it('the capture sends no email without an approved pack', async () => {
    await start({ email: 'quiet@visitors-mail.org' })
    expect(sent).toHaveLength(0)
    const lead = await prisma.marketingLead.findUnique({ where: { email: 'quiet@visitors-mail.org' } })
    const confirms = (await prisma.automationLog.findMany({ where: { action: 'COURSE_DOOR_CONFIRMATION' } })).filter((r: any) => r.payload?.leadId === lead!.id)
    expect(confirms).toHaveLength(0)
  })

  it('once the pack is approved the one confirmation may leave', async () => {
    await prisma.automationLog.create({
      data: { companyId: firmId, action: 'LEARNER_PACK_APPROVED', summary: 's', reason: 'r', payload: { fingerprint: packOnRecord().fingerprint }, reversible: false },
    })
    await start({ email: 'after-pack@visitors-mail.org' })
    expect(sent.map((m) => m.to)).toEqual(['after-pack@visitors-mail.org'])
    await prisma.automationLog.deleteMany({ where: { action: 'LEARNER_PACK_APPROVED' } })
  })

  it('the first-100 count is read from the record', async () => {
    const before = await learnersSoFar()
    await start({ email: 'counted@visitors-mail.org' })
    expect(await learnersSoFar()).toBe(before + 1)
    // Asking again, or only leaving an email at the door, counts nobody twice.
    await start({ email: 'counted@visitors-mail.org' })
    await POST(req('POST', '/api/market/course-door', { leadType: 'Worker', email: 'door-only@visitors-mail.org', consent: true }))
    expect(await learnersSoFar()).toBe(before + 1)
  })

  it('two learners starting at the same moment cannot both take the last free place', async () => {
    const taken = await learnersSoFar()
    await prisma.automationLog.createMany({
      data: Array.from({ length: 99 - taken }, (_, i) => ({
        action: 'COURSE_DOOR_LEAD', summary: 's', reason: 'r', reversible: false,
        payload: { leadId: `race-filler-${i}`, startedTrack: 'non-it' },
      })),
    })
    expect(await learnersSoFar()).toBe(99)
    const replies = await Promise.all(
      Array.from({ length: 20 }, (_, i) => start({ email: `racer-${i}@visitors-mail.org` }).then((r) => r.json())),
    )
    expect(replies.filter((b: any) => b.data.started === true)).toHaveLength(1)
    expect(await learnersSoFar()).toBe(100)
  })

  it('once 100 have started, a new browser is told paid places are not open and is not started', async () => {
    const taken = await learnersSoFar()
    await prisma.automationLog.createMany({
      data: Array.from({ length: 100 - taken }, (_, i) => ({
        action: 'COURSE_DOOR_LEAD', summary: 's', reason: 'r', reversible: false,
        payload: { leadId: `filler-${i}`, startedTrack: 'non-it' },
      })),
    })
    const res = await start({ email: 'late@visitors-mail.org' })
    const body = await res.json()
    expect(body.data.started).toBe(false)
    expect(body.data.says).toMatch(/Paid places are not open yet/)
    expect(cookieOf(res)).toBeNull()
  })

  it('a track that is not open, or a firm without the learning site, starts nothing', async () => {
    const r1 = await json(await start({ email: 'x1@visitors-mail.org', startTrack: 'not-a-track' }))
    const r2 = await json(await start({ email: 'x2@visitors-mail.org', tenant: 'no-such-firm' }))
    expect(r1.body.error.code).toBe('TRACK_NOT_OPEN')
    expect(r2.body.error.code).toBe('TRACK_NOT_OPEN')
    expect(await prisma.marketingLead.findUnique({ where: { email: 'x1@visitors-mail.org' } })).toBeNull()
  })
})
