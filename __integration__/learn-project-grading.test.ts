import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'

vi.mock('next-auth/next', () => ({ getServerSession: async () => null }))
import { as, req, json, prisma, freshWorld } from './harness'
import { POST as progressPost, GET as progressGet } from '@/app/api/learn/[tenant]/progress/route'
import { POST as submitPost, GET as submitGet } from '@/app/api/learn/[tenant]/projects/route'
import { GET as queueGet } from '@/app/api/superadmin/learn-grading/route'
import { POST as gradePost } from '@/app/api/superadmin/learn-grading/[id]/route'
import { POST as reviewPost } from '@/app/api/learn/[tenant]/review/route'
import { POST as addConsultant } from '@/app/api/consultants/route'
import { COURSES } from '@/lib/training/courses/index'
import type { Track } from '@/lib/training/courses/types'

/**
 * Decision 168: a LearnAI project is submitted and graded. An agent drafts,
 * a person confirms, and the track is finished only when every lesson is
 * done and every project passed with a person's confirm. Proved on a
 * placeholder track that lives in this file only (one lesson, one project).
 */
const PLACEHOLDER: Track = {
  key: 'kids', title: 'Placeholder track', goodAt: ['Check the plumbing'], placeholder: true,
  levels: [{
    key: 'simple', title: 'Placeholder level',
    project: { key: 'pp', title: 'Placeholder project', checklist: ['Describe one task from your day'], stepChapters: [0] },
    chapters: [{
      key: 'c1', title: 'Placeholder chapter',
      lessons: [
        { key: 'pl-1', title: 'Lesson one', intro: 'One.', introduces: [], uses: [], example: { text: 'An example.' },
          tryIt: { prompt: 'Type a word.', starter: '', rules: [{ kind: 'minWords', value: 1, says: 'Type one word.' }], expected: 'word' },
          exercise: { question: 'Is this one?', choices: ['Yes', 'No'], correctIndex: 0, reason: 'It is.' } },
        { key: 'pl-2', title: 'Lesson two', intro: 'Two.', introduces: [], uses: [], example: { text: 'An example.' },
          tryIt: { prompt: 'Type a word.', starter: '', rules: [{ kind: 'minWords', value: 1, says: 'Type one word.' }], expected: 'word' },
          exercise: { question: 'Is this two?', choices: ['Yes', 'No'], correctIndex: 0, reason: 'It is.' } },
      ],
    }],
  }],
}
const TRACK = 'kids'
let REAL = -1
let REAL_TRACK: Track | null = null
const MAKER = 'world-brightmoor@demo.etyme.local'
const WORKER = 'gina.grader-test@seed.etyme.invalid'
const GRADER = 'staff.grader@seed.etyme.invalid'
const GOOD = 'Every morning I check the fridge readings and write them on the list for the manager.'
const s: Record<string, any> = {}
const route = async (fn: any, method: string, url: string, body?: unknown, params?: Record<string, string>) =>
  json(await fn(req(method, url, body), { params: Promise.resolve(params ?? { tenant: s.slug }) }))
const enrollment = () => prisma.enrollment.findFirstOrThrow({ where: { personId: s.worker, trackKey: TRACK }, select: { id: true, status: true, completedAt: true } })

describe('LearnAI projects are submitted, drafted by an agent and confirmed by a person (decision 168)', () => {
  const staffBefore = process.env.ETYME_STAFF_EMAILS
  beforeAll(async () => {
    REAL = COURSES[0].tracks.findIndex((t) => t.key === TRACK)
    if (REAL >= 0) REAL_TRACK = COURSES[0].tracks.splice(REAL, 1, PLACEHOLDER)[0]; else COURSES[0].tracks.push(PLACEHOLDER)
    await freshWorld()
    const c = await prisma.company.update({ where: { slug: 'world-brightmoor' }, data: { pluginsOn: ['TRAIN_TO_BENCH'] }, select: { id: true, slug: true } })
    s.id = c.id; s.slug = c.slug
    as(MAKER)
    const r = await json(await addConsultant(req('POST', '/api/consultants', { name: 'Gina Learner', email: WORKER, skills: ['Python'], location: 'Boise, ID', workAuth: 'US_CITIZEN' })))
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    s.worker = (await prisma.person.findFirstOrThrow({ where: { primaryEmail: WORKER } })).id
    s.grader = (await prisma.person.create({ data: { name: 'Sam Grader', primaryEmail: GRADER } })).id
    process.env.ETYME_STAFF_EMAILS = GRADER
  }, 240_000)

  afterAll(() => {
    process.env.ETYME_STAFF_EMAILS = staffBefore
    const i = COURSES[0].tracks.indexOf(PLACEHOLDER)
    if (i >= 0) { if (REAL_TRACK) COURSES[0].tracks.splice(i, 1, REAL_TRACK); else COURSES[0].tracks.splice(i, 1) }
  })

  it('browser progress from before sign-in is merged into her record, never lost', async () => {
    as(WORKER)
    const m = await route(progressPost, 'POST', '/x', { track: TRACK, merge: { done: ['pl-1', 'not-a-lesson'], ticks: {}, parts: { 'pl-2': ['try'] } } })
    expect(m.status, JSON.stringify(m.body)).toBe(200)
    expect(m.body.data.progress.done).toEqual(['pl-1'])
    expect(m.body.data.progress.parts).toEqual({ 'pl-2': ['try'] })
  })

  it('finishing every lesson does not finish the track while the project has no confirmed passing grade', async () => {
    as(WORKER)
    const r = await route(progressPost, 'POST', '/x', { track: TRACK, lessonKey: 'pl-2', part: 'exercise' })
    expect(r.body.data.progress.done.sort()).toEqual(['pl-1', 'pl-2'])
    expect(r.body.data.complete).toBe(false)
    expect((await enrollment()).status).toBe('IN_PROGRESS')
  })

  it('a submission refuses a short answer in a sentence, and with no model set up it waits for a person', async () => {
    as(WORKER)
    const short = await route(submitPost, 'POST', '/x', { track: TRACK, project: 'pp', answers: { 0: 'Too short' } })
    expect(short.status).toBe(422)
    expect(short.body.error).toMatchObject({ field: '0' })
    expect(short.body.error.message).toMatch(/at least 8 words/)
    const ok = await route(submitPost, 'POST', '/x', { track: TRACK, project: 'pp', answers: { 0: GOOD } })
    expect(ok.status, JSON.stringify(ok.body)).toBe(201)
    expect(ok.body.data.submission).toMatchObject({ status: 'SUBMITTED', agentScore: null, attempts: 1 })
    expect(ok.body.data.draftSays).toMatch(/waits for a person/)
    const again = await route(submitPost, 'POST', '/x', { track: TRACK, project: 'pp', answers: { 0: GOOD } })
    expect(again.status).toBe(409)
    s.sub = (await prisma.projectSubmission.findFirstOrThrow({ where: { personId: s.worker, projectKey: 'pp' } })).id
    expect(await prisma.automationLog.count({ where: { companyId: s.id, action: 'LEARNING_PROJECT_SUBMITTED' } })).toBe(1)
  })

  it('an agent grade alone never completes a course', async () => {
    // The agent's draft as the gateway would write it.
    await prisma.projectSubmission.update({ where: { id: s.sub }, data: { status: 'AGENT_GRADED', agentScore: 95, agentFeedback: 'Clear and concrete.' } })
    as(WORKER)
    const r = await route(progressPost, 'POST', '/x', { track: TRACK, lessonKey: 'pl-1' })
    expect(r.body.data.complete).toBe(false)
    expect((await enrollment()).status).toBe('IN_PROGRESS')
    expect(await prisma.learnBadge.count({ where: { personId: s.worker, kind: 'COURSE' } })).toBe(0)
  })

  it('only Etyme staff read the grading queue or grade, and every refusal is logged first', async () => {
    as(WORKER)
    expect((await route(queueGet, 'GET', '/x')).status).toBe(403)
    expect((await route(gradePost, 'POST', '/x', { action: 'confirm', score: 100 }, { id: s.sub })).status).toBe(403)
    expect(await prisma.accessLog.count({ where: { actorPersonId: s.worker, reason: { contains: 'LearnAI' } } })).toBe(2)
    expect((await prisma.projectSubmission.findUniqueOrThrow({ where: { id: s.sub } })).status).toBe('AGENT_GRADED')
    as(GRADER)
    const q = await route(queueGet, 'GET', '/x')
    expect(q.status, JSON.stringify(q.body)).toBe(200)
    const item = q.body.data.items.find((i: any) => i.id === s.sub)
    expect(item).toMatchObject({ projectTitle: 'Placeholder project', agentScore: 95, passMark: 70 })
    // Graded blind: the firm and the work, never the learner's name.
    expect(JSON.stringify(item)).not.toContain('Gina')
  })

  it('a returned project can be changed and submitted again', async () => {
    as(GRADER)
    const bad = await route(gradePost, 'POST', '/x', { action: 'return', reason: 'no' }, { id: s.sub })
    expect(bad.status).toBe(422)
    const ret = await route(gradePost, 'POST', '/x', { action: 'return', reason: 'Name the fridge and the time you check it.' }, { id: s.sub })
    expect(ret.status, JSON.stringify(ret.body)).toBe(200)
    as(WORKER)
    const mine = await route(submitGet, 'GET', `/x?track=${TRACK}`)
    expect(mine.body.data.submissions[0]).toMatchObject({ status: 'RETURNED', returnedReason: 'Name the fridge and the time you check it.' })
    const re = await route(submitPost, 'POST', '/x', { track: TRACK, project: 'pp', answers: { 0: `${GOOD} The walk-in fridge, at 7 am.` } })
    expect(re.status, JSON.stringify(re.body)).toBe(201)
    expect(re.body.data.submission).toMatchObject({ status: 'SUBMITTED', attempts: 2 })
  })

  it('a confirmed grade below the pass mark does not finish the track, and she may submit again', async () => {
    as(GRADER)
    const low = await route(gradePost, 'POST', '/x', { action: 'confirm', score: 60, feedback: 'Add one more detail.' }, { id: s.sub })
    expect(low.status, JSON.stringify(low.body)).toBe(200)
    expect(low.body.data.finished).toBe(false)
    expect((await enrollment()).status).toBe('IN_PROGRESS')
    as(WORKER)
    const re = await route(submitPost, 'POST', '/x', { track: TRACK, project: 'pp', answers: { 0: `${GOOD} The walk-in fridge at 7 am read 37°F.` } })
    expect(re.status).toBe(201)
    expect(re.body.data.submission.attempts).toBe(3)
  })

  it('the certificate waits for a person’s confirm and a passing score; then the track is finished on her record', async () => {
    as(GRADER)
    const ok = await route(gradePost, 'POST', '/x', { action: 'confirm', score: 85 }, { id: s.sub })
    expect(ok.status, JSON.stringify(ok.body)).toBe(200)
    expect(ok.body.data.finished).toBe(true)
    const e = await enrollment()
    expect(e.status).toBe('COMPLETED')
    expect(e.completedAt).not.toBeNull()
    expect(await prisma.learnBadge.count({ where: { personId: s.worker, kind: 'COURSE' } })).toBe(1)
    expect(await prisma.automationLog.count({ where: { companyId: s.id, action: 'LEARNING_COMPLETED' } })).toBe(1)
    const row = await prisma.projectSubmission.findUniqueOrThrow({ where: { id: s.sub } })
    expect(row).toMatchObject({ status: 'CONFIRMED', score: 85, confirmedById: s.grader })
    as(WORKER)
    expect((await route(progressGet, 'GET', `/x?track=${TRACK}`)).body.data.status).toBe('COMPLETED')
    // A passed project is not submitted again.
    expect((await route(submitPost, 'POST', '/x', { track: TRACK, project: 'pp', answers: { 0: GOOD } })).status).toBe(409)
  })

  it('reviews come only from real completers', async () => {
    as(WORKER)
    const r = await route(reviewPost, 'POST', '/x', { track: TRACK, stars: 5, text: 'Graded by a person, which I liked.', publish: false })
    expect(r.status, JSON.stringify(r.body)).toBe(201)
  })
})
