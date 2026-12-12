import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'

vi.mock('next-auth/next', () => ({ getServerSession: async () => null }))
import { as, req, json, prisma, freshWorld } from './harness'
import { GET as mineGet } from '@/app/api/me/trainings/route'
import { GET as searchGet } from '@/app/api/learn/search/route'
import { POST as enrollPost } from '@/app/api/learn/enroll/route'
import { POST as adoptPost } from '@/app/api/learn/adopt/route'
import { GET as adoptionsGet } from '@/app/api/learn/adoptions/route'
import { PATCH as pathPatch } from '@/app/api/learn/paths/[id]/route'
import { GET as assignGet, POST as assignPost } from '@/app/api/learn/[tenant]/assignments/route'
import { POST as progressPost } from '@/app/api/learn/[tenant]/progress/route'
import { POST as submitPost } from '@/app/api/learn/[tenant]/projects/route'
import { POST as credentialPost } from '@/app/api/learn/[tenant]/credential/route'
import { POST as gradePost } from '@/app/api/superadmin/learn-grading/[id]/route'
import { GET as personTrainingGet } from '@/app/api/training/people/[personId]/route'
import { proofsForListings } from '@/lib/training/proof-read'
import { benchPeople } from '@/lib/outreach/bench-letter'
import { ensureCourse } from '@/lib/training/learn-db'
import { COURSES } from '@/lib/training/courses/index'
import type { Track } from '@/lib/training/courses/types'

/**
 * The learner loop, end to end (Pax, 2026-12-12), walked through the real
 * routes and run twice, each time on a fresh world:
 *   the firm assigns → she finds it from her dashboard → finishes it on the
 *   learning site → searches own, named and directory, free and paid →
 *   joins a paid course (intent and price, no money) → joins and finishes a
 *   free course at another firm → shows it → it is on her profile, her bench
 *   card and the availability letter, and the people waiting hear of it.
 * And adopt-a-course: her firm adopts another firm's course, assigns it to a
 * seat, the seat finishes it, the completion stays on the adopter's record
 * and the creator reads counts only.
 * The track is a short placeholder (two lessons, one project) that lives in
 * this file only; a person confirms every grade, as decision 168 asks.
 */
const PLACEHOLDER: Track = {
  key: 'kids', title: 'Loop track', goodAt: ['Walk the loop'],
  levels: [{
    key: 'simple', title: 'Loop level',
    project: { key: 'pp', title: 'Loop project', checklist: ['Describe one task from your day'], stepChapters: [0] },
    chapters: [{
      key: 'c1', title: 'Loop chapter',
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
const OWNER_A = 'world-brightmoor@demo.etyme.local'
const OWNER_B = 'world-tecwyn@demo.etyme.local'
const LEARNER = 'lina.loop@seed.etyme.invalid'
const SEAT = 'sami.seat@seed.etyme.invalid'
const GRADER = 'loop.grader@seed.etyme.invalid'
const GOOD = 'Every morning I check the fridge readings and write them on the list for the manager.'

const call = async (fn: any, method: string, url: string, body?: unknown, params?: Record<string, string>) =>
  json(await fn(req(method, url, body), params ? { params: Promise.resolve(params) } : undefined))

let REAL = -1
let REAL_TRACK: Track | null = null
const staffBefore = process.env.ETYME_STAFF_EMAILS
beforeAll(() => {
  REAL = COURSES[0].tracks.findIndex((t) => t.key === TRACK)
  if (REAL >= 0) REAL_TRACK = COURSES[0].tracks.splice(REAL, 1, PLACEHOLDER)[0]; else COURSES[0].tracks.push(PLACEHOLDER)
  process.env.ETYME_STAFF_EMAILS = GRADER
})
afterAll(() => {
  process.env.ETYME_STAFF_EMAILS = staffBefore
  const i = COURSES[0].tracks.indexOf(PLACEHOLDER)
  if (i >= 0) { if (REAL_TRACK) COURSES[0].tracks.splice(i, 1, REAL_TRACK); else COURSES[0].tracks.splice(i, 1) }
})

/** She does both lessons and the project at a firm's learning site; a person confirms a passing grade. */
async function finishAt(email: string, slug: string, personId: string) {
  as(email)
  for (const lessonKey of ['pl-1', 'pl-2']) {
    const r = await call(progressPost, 'POST', '/x', { track: TRACK, lessonKey }, { tenant: slug })
    expect(r.status, JSON.stringify(r.body)).toBe(200)
  }
  const sub = await call(submitPost, 'POST', '/x', { track: TRACK, project: 'pp', answers: { 0: GOOD } }, { tenant: slug })
  expect(sub.status, JSON.stringify(sub.body)).toBe(201)
  const row = await prisma.projectSubmission.findFirstOrThrow({ where: { personId, status: 'SUBMITTED' }, orderBy: { createdAt: 'desc' } })
  as(GRADER)
  const g = await call(gradePost, 'POST', '/x', { action: 'confirm', score: 90 }, { id: row.id })
  expect(g.status, JSON.stringify(g.body)).toBe(200)
  expect(g.body.data.finished).toBe(true)
}

const completionNotices = (personId: string) =>
  prisma.notification.findMany({ where: { personId, type: 'SYSTEM', data: { path: ['kind'], equals: 'TRAINING_COMPLETED' } }, select: { title: true, body: true, companyId: true } })

for (const run of [1, 2]) {
  describe(`the learner loop, run ${run} on fresh data`, () => {
    const s: Record<string, any> = {}

    beforeAll(async () => {
      await freshWorld()
      const a = await prisma.company.update({ where: { slug: 'world-brightmoor' }, data: { pluginsOn: ['TRAIN_TO_BENCH'] }, select: { id: true, slug: true, name: true } })
      const b = await prisma.company.update({ where: { slug: 'world-tecwyn' }, data: { pluginsOn: ['TRAIN_TO_BENCH'] }, select: { id: true, slug: true, name: true } })
      s.a = a; s.b = b
      s.ownerA = (await prisma.person.findFirstOrThrow({ where: { primaryEmail: OWNER_A } })).id
      // Lina is on firm A's record: a consultant whose bench listing she granted.
      const lina = await prisma.person.create({ data: { name: 'Lina Loop', primaryEmail: LEARNER } })
      const prof = await prisma.consultantProfile.create({ data: { personId: lina.id, skills: ['Python'] } })
      s.listing = (await prisma.benchListing.create({ data: { consultantId: prof.id, companyId: a.id, state: 'GRANTED', tier: 'MARKETING' } })).id
      s.lina = lina.id
      // Sami holds a seat at firm A.
      const role = await prisma.role.create({ data: { companyId: a.id, name: 'Learner seat', permissions: ['assignments.read'] } })
      const sami = await prisma.person.create({ data: { name: 'Sami Seat', primaryEmail: SEAT } })
      await prisma.context.create({ data: { personId: sami.id, companyId: a.id, type: 'EMPLOYEE', side: 'SELL', roleId: role.id, grantReason: 'Learner' } })
      s.sami = sami.id
      await prisma.person.create({ data: { name: 'Gale Grader', primaryEmail: GRADER } })
      // Firm B publishes two courses to the directory: its loop track, free, and a paid one.
      const free = (await ensureCourse(b.id, TRACK))!
      await prisma.course.update({ where: { id: free.id }, data: { isPublic: true, price: null } })
      s.freeB = free.id
      s.paidB = (await prisma.course.create({ data: { companyId: b.id, title: 'Loop course with a price', isPublic: true, price: 4900, currency: 'USD', category: 'TECH' } })).id
      // Firm A's own loop track, private to A.
      s.ownA = (await ensureCourse(a.id, TRACK))!.id
    }, 240_000)

    it('1. her firm assigns her the track, and her dashboard entry points her to it', async () => {
      as(OWNER_A)
      const r = await call(assignPost, 'POST', '/x', { personId: s.lina, trackKey: TRACK }, { tenant: s.a.slug })
      expect(r.status, JSON.stringify(r.body)).toBe(201)
      as(LEARNER)
      const mine = await call(mineGet, 'GET', '/api/me/trainings')
      expect(mine.status, JSON.stringify(mine.body)).toBe(200)
      const site = mine.body.data.sites.find((x: any) => x.slug === s.a.slug)
      expect(site).toMatchObject({ href: `/learn/${s.a.slug}/home`, assigned: 1 })
    })

    it('2. on the learning site she sees what she was assigned', async () => {
      as(LEARNER)
      const r = await call(assignGet, 'GET', `/api/learn/${s.a.slug}/assignments`, undefined, { tenant: s.a.slug })
      expect(r.status, JSON.stringify(r.body)).toBe(200)
      expect(r.body.data.mine).toHaveLength(1)
      expect(r.body.data.mine[0]).toMatchObject({ trackKey: TRACK, completedOn: null })
    })

    it('3. she finishes the assigned track; it closes on the firm’s record and the person who assigned it hears', async () => {
      await finishAt(LEARNER, s.a.slug, s.lina)
      const a = await prisma.trainingAssignment.findFirstOrThrow({ where: { personId: s.lina, companyId: s.a.id } })
      expect(a.completedAt).not.toBeNull()
      const notes = await completionNotices(s.ownerA)
      expect(notes.some((n) => /assignment is finished/.test(n.title) && n.body.includes('Lina Loop'))).toBe(true)
      as(LEARNER)
      const mine = await call(mineGet, 'GET', '/api/me/trainings')
      expect(mine.body.data.sites.find((x: any) => x.slug === s.a.slug)).toMatchObject({ assigned: 0, finished: 1 })
    }, 120_000)

    it('4. she searches her own firm, a named firm and the whole directory; free and paid sit side by side', async () => {
      as(LEARNER)
      const own = await call(searchGet, 'GET', '/api/learn/search?scope=OWN&q=loop')
      expect(own.status, JSON.stringify(own.body)).toBe(200)
      expect(own.body.data.found.map((f: any) => f.id)).toEqual([s.ownA])
      const none = await call(searchGet, 'GET', '/api/learn/search?scope=NAMED&q=loop')
      expect(none.status).toBe(422)
      const named = await call(searchGet, 'GET', `/api/learn/search?scope=NAMED&q=loop&firms=${s.b.slug}`)
      const namedIds = named.body.data.found.map((f: any) => f.id)
      expect(namedIds).toEqual(expect.arrayContaining([s.freeB, s.paidB]))
      expect(namedIds).not.toContain(s.ownA)
      const dir = await call(searchGet, 'GET', '/api/learn/search?scope=DIRECTORY&q=loop')
      const byId = new Map(dir.body.data.found.map((f: any) => [f.id, f]))
      expect(byId.get(s.ownA)).toMatchObject({ scope: 'OWN', free: true, enrolled: 'COMPLETED' })
      expect(byId.get(s.freeB)).toMatchObject({ free: true, firmSlug: s.b.slug, startPath: `/learn/${s.b.slug}/${TRACK}` })
      expect(byId.get(s.paidB)).toMatchObject({ free: false })
      // The learning site never says an amount (records 133 and 181): paid is marked, its amount stays on the course.
      expect(JSON.stringify(dir.body)).not.toMatch(/49|USD|\$/)
    })

    it('5. choosing a paid course records her intent, and no money moves', async () => {
      as(LEARNER)
      const r = await call(enrollPost, 'POST', '/api/learn/enroll', { courseId: s.paidB })
      expect(r.status, JSON.stringify(r.body)).toBe(201)
      expect(r.body.data.paid).toBe(true)
      const log = await prisma.automationLog.findFirstOrThrow({ where: { action: 'PAID_COURSE_INTENT', companyId: s.b.id } })
      expect(log.payload).toMatchObject({ courseId: s.paidB, charged: false })
      expect(JSON.stringify(r.body)).not.toMatch(/49|USD|\$/)
      expect(await prisma.enrollment.count({ where: { personId: s.lina, courseId: s.paidB } })).toBe(1)
    })

    it('6. she joins the free course at the other firm, finishes it there and shows it', async () => {
      as(LEARNER)
      const r = await call(enrollPost, 'POST', '/api/learn/enroll', { courseId: s.freeB })
      expect(r.status, JSON.stringify(r.body)).toBe(201)
      expect(r.body.data).toMatchObject({ paid: false, startPath: `/learn/${s.b.slug}/${TRACK}` })
      await finishAt(LEARNER, s.b.slug, s.lina)
      expect((await prisma.enrollment.findFirstOrThrow({ where: { personId: s.lina, courseId: s.freeB } })).status).toBe('COMPLETED')
      as(LEARNER)
      const show = await call(credentialPost, 'POST', '/x', { track: TRACK, action: 'show' }, { tenant: s.b.slug })
      expect(show.status, JSON.stringify(show.body)).toBe(201)
    }, 120_000)

    it('7. the finish posts back to her firm: her profile, her bench card and the availability letter', async () => {
      as(OWNER_A)
      const p = await call(personTrainingGet, 'GET', '/x', undefined, { personId: s.lina })
      expect(p.status, JSON.stringify(p.body)).toBe(200)
      const titles = JSON.stringify(p.body.data.rows)
      expect(p.body.data.heading).toMatch(/^Training/)
      expect(titles).toContain(s.b.name)
      expect(p.body.data.rows.some((r: any) => r.kind === 'ASSIGNMENT' && r.badge && /done|finished/i.test(String(r.badge)))).toBe(true)
      const proofs = await proofsForListings(s.a.id, [{ listingId: s.listing, personId: s.lina, sourceCohortId: null }], new Date())
      const proof = proofs.get(s.listing)
      expect(proof?.completions?.some((c) => c.from === s.b.name)).toBe(true)
      const letter = await benchPeople(s.a.id, new Date())
      const her = letter.find((x) => x.personId === s.lina)
      expect(her?.proof?.some((line) => /^completed: /.test(line))).toBe(true)
    })

    it('8. her firm adopts the other firm’s course, assigns it to a seat, and the mentor approves the path', async () => {
      as(OWNER_A)
      const adopt = await call(adoptPost, 'POST', '/api/learn/adopt', { courseId: s.freeB })
      expect(adopt.status, JSON.stringify(adopt.body)).toBe(201)
      const assign = await call(adoptPost, 'POST', '/api/learn/adopt', { courseId: s.freeB, personIds: [s.sami] })
      expect(assign.status, JSON.stringify(assign.body)).toBe(200)
      expect(assign.body.data).toMatchObject({ assigned: 1, paths: 1 })
      const e = await prisma.enrollment.findFirstOrThrow({ where: { personId: s.sami, courseId: s.freeB } })
      expect(e.companyId).toBe(s.a.id)
      const path = await prisma.learningPath.findFirstOrThrow({ where: { personId: s.sami, enrollmentId: e.id } })
      expect(path.state).toBe('PROPOSED')
      const ok = await call(pathPatch, 'PATCH', '/x', { move: 'approve' }, { id: path.id })
      expect(ok.status, JSON.stringify(ok.body)).toBe(200)
      s.samiPath = path.id
    })

    it('9. the seat finishes it at the creator’s site; it stays on the adopter’s record and the adopter and mentor hear', async () => {
      await finishAt(SEAT, s.b.slug, s.sami)
      const e = await prisma.enrollment.findFirstOrThrow({ where: { personId: s.sami, courseId: s.freeB } })
      expect(e).toMatchObject({ status: 'COMPLETED', companyId: s.a.id })
      expect((await prisma.learningPath.findUniqueOrThrow({ where: { id: s.samiPath } })).state).toBe('COMPLETE')
      const notes = await completionNotices(s.ownerA)
      expect(notes.some((n) => /adopted course is finished/.test(n.title))).toBe(true)
      expect(notes.some((n) => /path is finished/.test(n.title))).toBe(true)
      // The creator's ledger never carries her name.
      const atCreator = await prisma.automationLog.findMany({ where: { companyId: s.b.id, action: 'LEARNING_COMPLETED' }, select: { summary: true } })
      expect(atCreator.some((l) => l.summary.includes('Sami'))).toBe(false)
    }, 120_000)

    it('10. the creator reads counts only for the adoption', async () => {
      as(OWNER_B)
      const r = await call(adoptionsGet, 'GET', '/api/learn/adoptions')
      expect(r.status, JSON.stringify(r.body)).toBe(200)
      const row = r.body.data.asCreator.find((x: any) => x.adopter === s.a.name)
      expect(row).toBeTruthy()
      expect(JSON.stringify(row)).not.toContain('Sami')
      expect(JSON.stringify(row)).toMatch(/1/)
    })
  })
}
