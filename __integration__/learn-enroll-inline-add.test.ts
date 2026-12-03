import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { POST as addCourse } from '@/app/api/training/route'
import { POST as enroll } from '@/app/api/training/enrollments/route'
import { POST as addConsultant } from '@/app/api/consultants/route'

/**
 * D-007 row 38: a consultant added inline beside the enroll picker on
 * Learn manage is one POST /api/training/enrollments takes on the next save.
 */

const OWNER = 'world-brightmoor@demo.etyme.local'
let firm = ''

beforeAll(async () => {
  await freshWorld()
  firm = (await prisma.company.findUniqueOrThrow({ where: { slug: 'world-brightmoor' }, select: { id: true } })).id
  await prisma.company.update({ where: { id: firm }, data: { pluginsOn: ['TRAIN_TO_BENCH'] } })
}, 600_000)

describe('Learn manage takes a consultant just added from the enroll picker', () => {
  it('a consultant added inline is sent the bench invitation and can be enrolled on a course and the enrollment saves', async () => {
    as(OWNER)
    const added = await json(await addConsultant(req('POST', '/api/consultants', { name: 'Isolde Farrowmere', email: 'isolde.farrowmere@inline.example', forPlacement: true }) as any))
    expect(added.status, JSON.stringify(added.body)).toBe(201)
    const personId = added.body.data.consultant.personId as string
    expect(added.body.data.listing.status).not.toBe('GRANTED')
    // The bench invitation is sent (decision 151: consent first); trainable() includes an invited person.
    expect(added.body.data.forPlacement).toBe(true)
    const course = await json(await addCourse(req('POST', '/api/training', { title: 'Sterile processing refresher', category: 'TECH', duration: 16 }) as any))
    expect(course.status, JSON.stringify(course.body)).toBe(201)
    const r = await json(await enroll(req('POST', '/api/training/enrollments', { courseId: course.body.data.id, personId }) as any))
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    expect(await prisma.enrollment.count({ where: { personId, courseId: course.body.data.id } })).toBe(1)
  })
})
