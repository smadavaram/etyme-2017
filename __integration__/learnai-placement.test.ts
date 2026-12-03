import { describe, it, expect, beforeAll, vi } from 'vitest'

vi.mock('next-auth/next', () => ({ getServerSession: async () => null }))
vi.mock('@/lib/senders', () => ({ emailSender: () => null }))
import { as, req, json, prisma, freshWorld } from './harness'
import { POST as placementPost } from '@/app/api/market/course-door/placement/route'
import { POST as doorPost } from '@/app/api/market/course-door/route'
import { trackOf, lessonsOf } from '@/lib/training/courses/index'
import { placementQuestions } from '@/lib/public-site/placement-check'

/**
 * "Where are you starting?" through the real routes (decision 151): what is
 * written for a signed-in learner, and that nothing is written for a
 * visitor unless she leaves her email with the yes.
 */

const track = trackOf('non-it')!
const allRight = Object.fromEntries(placementQuestions(track).map((q) => [q.lessonKey, lessonsOf(track).find((l) => l.lesson.key === q.lessonKey)!.lesson.exercise.correctIndex]))
const ME = 'world-brightmoor@demo.etyme.local'
const place = (body: object) => placementPost(req('POST', '/api/market/course-door/placement', body))
const placements = () => prisma.automationLog.findMany({ where: { action: 'COURSE_PLACEMENT' } })

beforeAll(async () => { await freshWorld() }, 240_000)

describe('the starting check, on the record', () => {
  it('a signed-out visitor is told where she starts and nothing about her answers is stored', async () => {
    delete process.env.DEV_BYPASS_AUTH
    const before = await prisma.automationLog.count()
    const r = await json(await place({ track: 'non-it', answers: allRight }))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(r.body.data).toMatchObject({ kept: false, placement: { level: 'complex' } })
    expect(await prisma.automationLog.count()).toBe(before)
  })

  it('a signed-in learner’s answers and placement are written to her record, worked out again by the route', async () => {
    as(ME)
    const me = await prisma.person.findFirstOrThrow({ where: { primaryEmail: ME }, select: { id: true } })
    const r = await json(await place({ track: 'non-it', answers: {}, level: 'complex' }))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(r.body.data).toMatchObject({ kept: true, placement: { level: 'simple' } })
    const rows = (await placements()).filter((x: any) => x.payload.personId === me.id)
    expect(rows).toHaveLength(1)
    expect(rows[0].payload).toMatchObject({ track: 'non-it', answers: {}, level: 'simple', firstLessonKey: lessonsOf(track)[0].lesson.key })
    delete process.env.DEV_BYPASS_AUTH
  })

  it('a track that is not a course track is refused in a sentence and nothing is written', async () => {
    const before = await prisma.automationLog.count()
    const r = await json(await place({ track: 'nursing', answers: {} }))
    expect(r.status).toBe(404)
    expect(r.body.error.message).toMatch(/not open/)
    expect(await prisma.automationLog.count()).toBe(before)
  })

  it('a visitor who leaves her email with the yes has her answers and placement go with her lead', async () => {
    delete process.env.DEV_BYPASS_AUTH
    const r = await json(await doorPost(req('POST', '/api/market/course-door', {
      leadType: 'Worker', email: 'placed@visitors-mail.org', consent: true, worksInIT: false, guardianEmail: false,
      company_website: '', filledInMs: 5000, placementAnswers: allRight,
    })))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    const lead = await prisma.marketingLead.findUniqueOrThrow({ where: { email: 'placed@visitors-mail.org' } })
    const row = (await prisma.automationLog.findMany({ where: { action: 'COURSE_DOOR_LEAD' } })).find((x: any) => x.payload.leadId === lead.id)!
    expect((row.payload as any).placement).toMatchObject({ track: 'non-it', answers: allRight, level: 'complex' })
  })

  it('a visitor who sends the email without the yes stores neither the lead nor her answers', async () => {
    const before = await prisma.automationLog.count()
    const r = await json(await doorPost(req('POST', '/api/market/course-door', {
      leadType: 'Worker', email: 'noyes2@visitors-mail.org', consent: false, company_website: '', filledInMs: 5000, placementAnswers: allRight,
    })))
    expect(r.status).toBe(400)
    expect(await prisma.marketingLead.findUnique({ where: { email: 'noyes2@visitors-mail.org' } })).toBeNull()
    expect(await prisma.automationLog.count()).toBe(before)
  })
})
