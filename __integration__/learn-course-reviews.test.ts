import { describe, it, expect, beforeAll, vi } from 'vitest'

vi.mock('next-auth/next', () => ({ getServerSession: async () => null }))
import { as, req, json, prisma, freshWorld, projectsPassedByAPerson } from './harness'
import { POST as progressPost } from '@/app/api/learn/[tenant]/progress/route'
import { POST as reviewPost, DELETE as reviewDelete } from '@/app/api/learn/[tenant]/review/route'
import { POST as addConsultant } from '@/app/api/consultants/route'
import { trackOf, lessonsOf } from '@/lib/training/courses/index'
import { publishedReviews } from '@/lib/public-site/learn-reviews'

const MAKER = 'world-brightmoor@demo.etyme.local'
const DONE = 'rhea.reviewer@seed.etyme.invalid'
const HALF = 'hugo.halfway@seed.etyme.invalid'
const KEYS = lessonsOf(trackOf('it-upgrade')!).map((l) => l.lesson.key)
const TEXT = 'Plain lessons.  I passed the last one on a Sunday!\n'
const s: Record<string, any> = {}
const route = async (fn: any, method: string, url: string, body?: unknown) =>
  json(await fn(req(method, url, body), { params: Promise.resolve({ tenant: s.slug }) }))
const refusals = (personId: string) => prisma.accessLog.count({ where: { actorPersonId: personId, reason: { contains: 'course review' } } })

describe('course reviews on LearnAI, on the learner’s own record', () => {
  beforeAll(async () => {
    await freshWorld()
    const c = await prisma.company.update({ where: { slug: 'world-brightmoor' }, data: { pluginsOn: ['TRAIN_TO_BENCH'] }, select: { id: true, slug: true } })
    s.id = c.id; s.slug = c.slug
    as(MAKER)
    for (const [name, email] of [['Rhea Reviewer', DONE], ['Hugo Halfway', HALF]]) {
      const r = await json(await addConsultant(req('POST', '/api/consultants', { name, email, skills: ['Python'], location: 'Boise, ID', workAuth: 'US_CITIZEN' })))
      expect(r.status, JSON.stringify(r.body)).toBe(201)
    }
    s.done = (await prisma.person.findFirstOrThrow({ where: { primaryEmail: DONE } })).id
    s.half = (await prisma.person.findFirstOrThrow({ where: { primaryEmail: HALF } })).id
    // Decision 168: a completer has every project confirmed by a person with a passing score.
    await projectsPassedByAPerson(s.id, s.done, 'it-upgrade')
    as(DONE)
    for (const lessonKey of KEYS) expect((await route(progressPost, 'POST', '/x', { track: 'it-upgrade', lessonKey })).status).toBe(200)
    as(HALF)
    expect((await route(progressPost, 'POST', '/x', { track: 'it-upgrade', lessonKey: KEYS[0] })).status).toBe(200)
  }, 240_000)

  it('the reviews section does not render until a real review is published', async () => {
    expect(await publishedReviews(s.slug)).toEqual([])
  })

  it('only a completer can review, once per track, and every refusal is logged first', async () => {
    as(HALF)
    const r = await route(reviewPost, 'POST', '/x', { track: 'it-upgrade', stars: 5, text: 'Great', publish: true })
    expect(r.status).toBe(409)
    expect(r.body.error.code).toBe('NOT_COMPLETE')
    expect(await refusals(s.half)).toBe(1)
    expect(await prisma.courseReview.count({ where: { personId: s.half } })).toBe(0)

    as(DONE)
    const ok = await route(reviewPost, 'POST', '/x', { track: 'it-upgrade', stars: 4, text: TEXT, publish: true, showName: false, showTrack: true })
    expect(ok.status, JSON.stringify(ok.body)).toBe(201)
    const again = await route(reviewPost, 'POST', '/x', { track: 'it-upgrade', stars: 1, text: 'Changed my mind', publish: true })
    expect(again.status).toBe(409)
    expect(again.body.error.code).toBe('ALREADY_REVIEWED')
    expect(await refusals(s.done)).toBe(1)
    expect(await prisma.automationLog.count({ where: { companyId: s.id, action: 'COURSE_REVIEW_WRITTEN' } })).toBe(1)
  })

  it('a review is published as written, never edited, and shows only what the learner consented to', async () => {
    const shown = await publishedReviews(s.slug)
    expect(shown).toEqual([{ stars: 4, text: TEXT, name: null, track: trackOf('it-upgrade')!.title }])
    const row = await prisma.courseReview.findFirstOrThrow({ where: { personId: s.done } })
    expect(row).toMatchObject({ text: TEXT, stars: 4, consentName: false, consentTrack: true })
  })

  it('a learner who withdraws her review stops it showing, and the withdrawal is ledgered', async () => {
    as(DONE)
    expect((await route(reviewDelete, 'DELETE', '/x?track=it-upgrade')).status).toBe(200)
    expect(await publishedReviews(s.slug)).toEqual([])
    expect(await prisma.automationLog.count({ where: { companyId: s.id, action: 'COURSE_REVIEW_WITHDRAWN' } })).toBe(1)
    expect((await prisma.courseReview.findFirstOrThrow({ where: { personId: s.done } })).text).toBe(TEXT)
  })
})
