import { describe, it, expect, beforeAll, vi } from 'vitest'

vi.mock('next-auth/next', () => ({ getServerSession: async () => null }))
import { as, req, json, prisma, freshWorld } from './harness'
import { GET as assignGet, POST as assignPost } from '@/app/api/learn/[tenant]/assignments/route'
import { POST as progressPost } from '@/app/api/learn/[tenant]/progress/route'
import { trackOf, lessonsOf } from '@/lib/training/courses/index'

/**
 * Record 137 correction (Sharath, 2026-12-05): an Owner assigns training on
 * the firm's own learning site to named people on the firm's record, and
 * finishing it closes the assignment on that record.
 */
const OWNER = 'world-brightmoor@demo.etyme.local'
const SEAT = 'assign.seat@seed.etyme.invalid'
const LISTED = 'assign.listed@seed.etyme.invalid'
const ASKED = 'assign.asked@seed.etyme.invalid'
const STRANGER = 'assign.stranger@seed.etyme.invalid'
const s: Record<string, string> = {}
const at = (slug: string) => ({ params: Promise.resolve({ tenant: slug }) })
const ENTRY = lessonsOf(trackOf('entry')!).map((l) => l.lesson.key)

async function consultant(name: string, email: string, companyId: string, state: string | null) {
  const p = await prisma.person.create({ data: { name, primaryEmail: email } })
  if (state) {
    const prof = await prisma.consultantProfile.create({ data: { personId: p.id } })
    await prisma.benchListing.create({ data: { consultantId: prof.id, companyId, state, tier: 'MARKETING' } })
  }
  return p.id
}

describe('an Owner assigns training to named people on the firm’s own learning site', () => {
  beforeAll(async () => {
    await freshWorld()
    const firm = await prisma.company.findUniqueOrThrow({ where: { slug: 'world-brightmoor' }, select: { id: true, slug: true } })
    s.firm = firm.id; s.slug = firm.slug
    await prisma.company.update({ where: { id: firm.id }, data: { pluginsOn: ['TRAIN_TO_BENCH'] } })
    const role = await prisma.role.create({ data: { companyId: firm.id, name: 'Learner seat', permissions: ['assignments.read', 'timesheets.read'] } })
    const seat = await prisma.person.create({ data: { name: 'Sela Assigned', primaryEmail: SEAT } })
    await prisma.context.create({ data: { personId: seat.id, companyId: firm.id, type: 'EMPLOYEE', side: 'SELL', roleId: role.id, grantReason: 'Learner' } })
    s.seat = seat.id
    s.listed = await consultant('Lior Listed', LISTED, firm.id, 'GRANTED')
    s.asked = await consultant('Asha Asked', ASKED, firm.id, 'INVITED')
    s.stranger = await consultant('Stefan Stranger', STRANGER, firm.id, null)
  }, 240_000)

  it('an owner can assign a track to a named seat and to a consultant on the firm’s record', async () => {
    as(OWNER)
    const list = await json(await assignGet(req('GET', `/api/learn/${s.slug}/assignments?manage=1`), at(s.slug)))
    expect(list.status, JSON.stringify(list.body)).toBe(200)
    const ids = list.body.data.people.map((p: any) => p.personId)
    expect(ids).toContain(s.seat)
    expect(ids).toContain(s.listed)
    const a = await json(await assignPost(req('POST', `/api/learn/${s.slug}/assignments`, { personId: s.seat, trackKey: 'entry' }), at(s.slug)))
    expect(a.status, JSON.stringify(a.body)).toBe(201)
    const b = await json(await assignPost(req('POST', `/api/learn/${s.slug}/assignments`, { personId: s.listed, trackKey: 'entry', lessonKey: ENTRY[0] }), at(s.slug)))
    expect(b.status, JSON.stringify(b.body)).toBe(201)
    const rows = await prisma.trainingAssignment.findMany({ where: { companyId: s.firm } })
    expect(rows.map((r) => r.personId).sort()).toEqual([s.seat, s.listed].sort())
    expect(await prisma.automationLog.count({ where: { companyId: s.firm, action: 'TRAINING_ASSIGNED' } })).toBe(2)
  })

  it('a consultant not on the firm’s record cannot be assigned', async () => {
    as(OWNER)
    const before = await prisma.accessLog.count({ where: { allowed: false } })
    for (const personId of [s.stranger, s.asked]) {
      const r = await json(await assignPost(req('POST', `/api/learn/${s.slug}/assignments`, { personId, trackKey: 'entry' }), at(s.slug)))
      expect(r.status).toBe(404)
      expect(r.body.error.code).toBe('NOT_ON_RECORD')
    }
    const list = await json(await assignGet(req('GET', `/api/learn/${s.slug}/assignments?manage=1`), at(s.slug)))
    const ids = list.body.data.people.map((p: any) => p.personId)
    expect(ids).not.toContain(s.stranger)
    expect(ids).not.toContain(s.asked)
    expect(await prisma.trainingAssignment.count({ where: { personId: { in: [s.stranger, s.asked] } } })).toBe(0)
    expect(await prisma.accessLog.count({ where: { allowed: false } })).toBeGreaterThanOrEqual(before + 2)
  })

  it('a seat that may not assign is refused, and the refusal is logged', async () => {
    as(SEAT)
    const before = await prisma.accessLog.count({ where: { allowed: false } })
    const r = await json(await assignPost(req('POST', `/api/learn/${s.slug}/assignments`, { personId: s.listed, trackKey: 'entry' }), at(s.slug)))
    expect(r.status).toBe(403)
    expect(await prisma.accessLog.count({ where: { allowed: false } })).toBe(before + 1)
  })

  it('an assigned person sees the assignment on the firm’s learning site', async () => {
    as(SEAT)
    const r = await json(await assignGet(req('GET', `/api/learn/${s.slug}/assignments`), at(s.slug)))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(r.body.data.mine).toHaveLength(1)
    expect(r.body.data.mine[0]).toMatchObject({ trackKey: 'entry', completedOn: null })
  })

  it('finishing the assigned lessons marks the assignment complete on the firm’s record', async () => {
    as(SEAT)
    for (const lessonKey of ENTRY.slice(0, -1)) {
      await progressPost(req('POST', `/api/learn/${s.slug}/progress`, { track: 'entry', lessonKey }), at(s.slug))
    }
    expect((await prisma.trainingAssignment.findFirstOrThrow({ where: { personId: s.seat } })).completedAt).toBeNull()
    const last = await json(await progressPost(req('POST', `/api/learn/${s.slug}/progress`, { track: 'entry', lessonKey: ENTRY[ENTRY.length - 1] }), at(s.slug)))
    expect(last.status, JSON.stringify(last.body)).toBe(200)
    expect((await prisma.trainingAssignment.findFirstOrThrow({ where: { personId: s.seat } })).completedAt).not.toBeNull()
    expect(await prisma.automationLog.count({ where: { companyId: s.firm, action: 'TRAINING_ASSIGNMENT_COMPLETED' } })).toBe(1)
    const r = await json(await assignGet(req('GET', `/api/learn/${s.slug}/assignments`), at(s.slug)))
    expect(r.body.data.mine[0].completedOn).not.toBeNull()
  }, 120_000)
})
