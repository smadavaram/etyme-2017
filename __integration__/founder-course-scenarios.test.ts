import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'

vi.mock('next-auth/next', () => ({ getServerSession: async () => null }))
import { as, req, json, prisma, freshWorld } from './harness'
import { POST as progressPost } from '@/app/api/learn/[tenant]/progress/route'
import { POST as submitPost } from '@/app/api/learn/[tenant]/projects/route'
import { POST as gradePost } from '@/app/api/superadmin/learn-grading/[id]/route'
import { GET as founderGet, POST as founderPost } from '@/app/api/founder/route'
import { FOUNDER_TRACK } from '@/lib/training/courses/founder'
import { lessonsOf } from '@/lib/training/courses/index'

/**
 * Decision 171 + 173, gate 3: five named scenarios for the founder course's
 * lessons on the seeded world. Lessons and projects run on the course
 * firm's learning site, graded as every LearnAI project is: an agent drafts,
 * a person confirms, pass mark 70. The workbook configures her portal.
 */
const OWNER = 'world-tecwyn@demo.etyme.local'
const GRADER = 'staff.founder-grader@seed.etyme.invalid'
const TRACK = FOUNDER_TRACK.key
const P1 = FOUNDER_TRACK.levels[0].project
const PART1 = lessonsOf(FOUNDER_TRACK).filter((f) => f.level === FOUNDER_TRACK.levels[0].title).map((f) => f.lesson.key)
const ANSWERS = Object.fromEntries(P1.checklist.map((step, i) => [String(i), `For "${step}": I find data engineers for banks, and a hiring manager asked me for two last week.`]))
const s: Record<string, any> = {}
const route = async (fn: any, method: string, url: string, body?: unknown, params?: Record<string, string>) =>
  json(await fn(req(method, url, body), { params: Promise.resolve(params ?? { tenant: s.slug }) }))

describe('founder course scenarios (decision 171, validation gate 3)', () => {
  const staffBefore = process.env.ETYME_STAFF_EMAILS
  beforeAll(async () => {
    await freshWorld()
    const c = await prisma.company.update({ where: { slug: 'world-brightmoor' }, data: { pluginsOn: ['TRAIN_TO_BENCH'] }, select: { id: true, slug: true } })
    s.slug = c.slug
    s.owner = (await prisma.person.findFirstOrThrow({ where: { primaryEmail: OWNER } })).id
    s.grader = (await prisma.person.create({ data: { name: 'Fran Grader', primaryEmail: GRADER } })).id
    process.env.ETYME_STAFF_EMAILS = GRADER
  }, 240_000)
  afterAll(() => { process.env.ETYME_STAFF_EMAILS = staffBefore })

  it('scenario 1, refusal: a project sent before its chapters are done is refused in a sentence and nothing is saved', async () => {
    as(OWNER)
    const r = await route(submitPost, 'POST', '/x', { track: TRACK, project: P1.key, answers: ANSWERS })
    expect(r.status).toBe(409)
    expect(r.body.error.message).toBe('Start the track first: finish its lessons, then submit the project.')
    expect(await prisma.projectSubmission.count({ where: { personId: s.owner, trackKey: TRACK } })).toBe(0)
  })

  it('scenario 2, the walk: she finishes Part 1’s lessons and submits the niche project; with no model set up it waits for a person', async () => {
    as(OWNER)
    // A lesson is done when both halves are in: the try-it and the exercise.
    for (const k of PART1) for (const part of ['try', 'exercise']) {
      const p = await route(progressPost, 'POST', '/x', { track: TRACK, lessonKey: k, part })
      expect(p.status, JSON.stringify(p.body)).toBe(200)
    }
    // Step 1 sent before Chapter 2 is done would be refused; here every Part 1 chapter is done.
    const ok = await route(submitPost, 'POST', '/x', { track: TRACK, project: P1.key, answers: ANSWERS })
    expect(ok.status, JSON.stringify(ok.body)).toBe(201)
    expect(ok.body.data.submission).toMatchObject({ status: 'SUBMITTED', agentScore: null })
    expect(ok.body.data.draftSays).toMatch(/waits for a person/)
    s.sub = (await prisma.projectSubmission.findFirstOrThrow({ where: { personId: s.owner, projectKey: P1.key } })).id
    const course = await prisma.course.findFirstOrThrow({ where: { slug: { endsWith: `:${TRACK}` }, companyId: (await prisma.company.findFirstOrThrow({ where: { slug: s.slug } })).id } })
    expect(course.title).toBe('Start Your AI Agency Tonight')
  })

  it('scenario 3, edge: an agent’s draft alone never passes the project; a person’s confirm of 85 does', async () => {
    await prisma.projectSubmission.update({ where: { id: s.sub }, data: { status: 'AGENT_GRADED', agentScore: 92, agentFeedback: 'Concrete and in her own words.' } })
    expect((await prisma.projectSubmission.findUniqueOrThrow({ where: { id: s.sub } })).confirmedAt).toBeNull()
    as(GRADER)
    const ok = await route(gradePost, 'POST', '/x', { action: 'confirm', score: 85 }, { id: s.sub })
    expect(ok.status, JSON.stringify(ok.body)).toBe(200)
    const row = await prisma.projectSubmission.findUniqueOrThrow({ where: { id: s.sub } })
    expect(row).toMatchObject({ status: 'CONFIRMED', score: 85, confirmedById: s.grader, passMark: 70 })
    // One project of three: the course is not finished.
    expect(ok.body.data.finished).toBe(false)
  })

  it('scenario 4: her workbook answers configure her portal (lanes, freedom target, checklist)', async () => {
    as(OWNER)
    await json(await founderPost(req('POST', '/api/founder', { act: 'section', section: 'strengths', answers: { strengths: 'SQL, Tableau, Python' } })))
    await json(await founderPost(req('POST', '/api/founder', { act: 'section', section: 'freedom', answers: { baseSalary: 96000 }, branch: 'EMPLOYED' })))
    const v = await json(await founderGet(req('GET', '/api/founder')))
    expect(v.status).toBe(200)
    expect(v.body.data.config.lanes.length).toBeGreaterThan(0)
    expect(v.body.data.config.freedomTarget).toBe(8000)
    expect(v.body.data.config.checklist.length).toBe(5)
  })

  it('scenario 5, edge: an owner who skips the course is never blocked; the workbook still opens and saves', async () => {
    as(OWNER)
    const skip = await json(await founderPost(req('POST', '/api/founder', { act: 'skip' })))
    expect(skip.status).toBe(200)
    const save = await json(await founderPost(req('POST', '/api/founder', { act: 'section', section: 'partners', answers: { partner: 'no' } })))
    expect(save.status, JSON.stringify(save.body)).toBe(200)
    expect((await json(await founderGet(req('GET', '/api/founder')))).status).toBe(200)
  })
})
