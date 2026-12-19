import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'

vi.mock('next-auth/next', () => ({ getServerSession: async () => null }))
import { as, req, json, prisma, freshWorld } from './harness'
import { GET as consoleGet } from '@/app/api/superadmin/learn-counts/route'

/**
 * 181 §6, ruling #3: the trainings console above all firms shows counts
 * only, to Etyme's staff only. No learner name, no answer, no earnings.
 */
const MAKER = 'world-brightmoor@demo.etyme.local'
const STAFF = 'staff.console@seed.etyme.invalid'
const s: Record<string, any> = {}

describe('the trainings console counts and never names a learner', () => {
  const staffBefore = process.env.ETYME_STAFF_EMAILS
  beforeAll(async () => {
    await freshWorld()
    const c = await prisma.company.findUniqueOrThrow({ where: { slug: 'world-brightmoor' }, select: { id: true, name: true } })
    s.firm = c.name
    const course = await prisma.course.create({ data: { companyId: c.id, title: 'Console count course', isPublic: false } })
    const done = await prisma.person.create({ data: { name: 'Quill Learner', primaryEmail: 'quill.learner@seed.etyme.invalid' } })
    const busy = await prisma.person.create({ data: { name: 'Rowan Learner', primaryEmail: 'rowan.learner@seed.etyme.invalid' } })
    const e = await prisma.enrollment.create({ data: { courseId: course.id, personId: done.id, companyId: c.id, status: 'COMPLETED', completedAt: new Date() } })
    await prisma.enrollment.create({ data: { courseId: course.id, personId: busy.id, companyId: c.id, status: 'IN_PROGRESS' } })
    await prisma.learnCredential.create({ data: { enrollmentId: e.id, companyId: c.id, verificationCode: 'console-count-code', shownAt: new Date() } })
    await prisma.person.create({ data: { name: 'Sam Console', primaryEmail: STAFF } })
    process.env.ETYME_STAFF_EMAILS = STAFF
  }, 240_000)
  afterAll(() => { process.env.ETYME_STAFF_EMAILS = staffBefore })

  it('a firm member is refused, and the refusal is logged first', async () => {
    as(MAKER)
    const r = await json(await consoleGet(req('GET', '/api/superadmin/learn-counts')))
    expect(r.status).toBe(403)
    expect(await prisma.accessLog.count({ where: { reason: { contains: 'Refused the trainings console' } } })).toBeGreaterThan(0)
  })

  it('staff read counts per firm and in total, with no learner in them', async () => {
    as(STAFF)
    const r = await json(await consoleGet(req('GET', '/api/superadmin/learn-counts')))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    const row = r.body.data.firms.find((f: any) => f.firm === s.firm)
    expect(row).toMatchObject({ enrolled: expect.any(Number), finished: expect.any(Number), shown: expect.any(Number) })
    expect(row.courses).toBeGreaterThanOrEqual(1)
    expect(row.enrolled).toBeGreaterThanOrEqual(2)
    expect(row.finished).toBeGreaterThanOrEqual(1)
    expect(row.shown).toBeGreaterThanOrEqual(1)
    expect(Object.keys(row).sort()).toEqual(['courses', 'enrolled', 'finished', 'firm', 'fromAnotherFirm', 'shown'])
    const text = JSON.stringify(r.body)
    expect(text).not.toContain('Quill')
    expect(text).not.toContain('Rowan')
    expect(text).not.toContain('console-count-code')
    expect(await prisma.accessLog.count({ where: { reason: { contains: 'Read the trainings console' } } })).toBeGreaterThan(0)
  })
})
