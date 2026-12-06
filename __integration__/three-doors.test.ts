import { describe, it, expect, beforeAll, vi } from 'vitest'

vi.mock('next-auth/next', () => ({ getServerSession: async () => null }))
import { as, req, json, prisma, freshWorld } from './harness'
import { GET as bookGet } from '@/app/api/portal/[slug]/book/route'
import { GET as sectionsGet, PATCH as sectionsPatch } from '@/app/api/me/page-sections/route'
import { PATCH as podPatch } from '@/app/api/pods/[id]/route'
import { doorsHeld, listedPods, portalBook, resumeOf } from '@/lib/public-site/three-doors-db'

/**
 * Decision 170, the three doors on the seeded world. The chain: Tecwyn
 * (the sub-vendor) sells to Computer Systems (the prime), which sells to
 * Harlow Health (the client). Computer Systems buys and sells, so it holds
 * the agency door and the vendor portal at once.
 */
const CLIENT = 'world-harlow-health@demo.etyme.local'
const PRIME = 'world-computer-systems@demo.etyme.local'
const s: Record<string, any> = {}
const book = async (slug: string) => json(await bookGet(req('GET', `/api/portal/${slug}/book`), { params: Promise.resolve({ slug }) }))

describe('the three doors read the one record under the same rules (decision 170)', () => {
  beforeAll(async () => {
    await freshWorld()
    const [harlow, cs, tecwyn] = await Promise.all(['world-harlow-health', 'world-computer-systems', 'world-tecwyn'].map((slug) =>
      prisma.company.findFirstOrThrow({ where: { slug }, select: { id: true, name: true, slug: true } })))
    s.harlow = harlow; s.cs = cs; s.tecwyn = tecwyn
  }, 240_000)

  it('a client’s own seat reads its portal book: its suppliers, its jobs, and submissions as counts', async () => {
    as(CLIENT)
    const r = await book(s.harlow.slug)
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(Array.isArray(r.body.data.suppliers)).toBe(true)
    expect(r.body.data.pipeline.map((p: { stage: string }) => p.stage)).toEqual(['submitted', 'interviewing', 'offered', 'placed', 'closed'])
  })

  it('a client’s portal never names the firm below its supplier, and carries no rate', async () => {
    const b = await portalBook(s.harlow.id)
    const text = JSON.stringify(b)
    expect(text).not.toContain(s.tecwyn.name)
    expect(text).not.toContain(s.tecwyn.id)
    expect(text).not.toMatch(/rate/i)
  })

  it('another firm’s seat is refused the client’s book, and the refusal is logged first', async () => {
    as(PRIME)
    const before = await prisma.accessLog.count({ where: { action: 'VENDOR_PORTAL_READ' as never } })
    const r = await book(s.harlow.slug)
    expect(r.status).toBe(403)
    expect(r.body.error.message).toBe('A firm’s portal book is read only by its own team.')
    expect(await prisma.accessLog.count({ where: { action: 'VENDOR_PORTAL_READ' as never } })).toBe(before + 1)
  })

  it('one tenant holds two doors: the prime sells to its client and buys from its supplier', async () => {
    const held = await doorsHeld(s.cs.slug)
    expect(held?.doors).toEqual(['agency', 'vendorPortal'])
    expect((await doorsHeld(s.harlow.slug))?.doors).toEqual(['vendorPortal'])
  })

  it('a team shows on the firm’s page only after its yes, and never a member’s name', async () => {
    await prisma.company.update({ where: { id: s.cs.id }, data: { pluginsOn: ['PODS'] } })
    const pod = await prisma.pod.create({
      data: {
        companyId: s.cs.id, name: 'Data platform team', pricing: 'RATE_CARD',
        roles: { create: [{ title: 'Data engineer', headcount: 2, skills: ['Python'] }] },
      },
      select: { id: true, roles: { select: { id: true } } },
    })
    const member = await prisma.person.findFirstOrThrow({ where: { contexts: { some: { companyId: s.cs.id } } }, select: { id: true, name: true } })
    await prisma.podMember.create({ data: { podRoleId: pod.roles[0].id, personId: member.id } })
    expect(await listedPods(s.cs.id, ['PODS'])).toEqual([])
    as(PRIME)
    const r = await json(await podPatch(req('PATCH', `/api/pods/${pod.id}`, { listed: true }), { params: Promise.resolve({ id: pod.id }) }))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    const cards = await listedPods(s.cs.id, ['PODS'])
    expect(cards.map((c) => c.name)).toEqual(['Data platform team'])
    expect(cards[0].openSeats).toBe(1)
    expect(JSON.stringify(cards)).not.toContain(member.name)
    expect(await listedPods(s.cs.id, [])).toEqual([])
  })

  it('a worker’s page starts private, shows a section only on her yes, and claiming it never makes a second person', async () => {
    const person = await prisma.person.findFirstOrThrow({
      where: { sellContracts: { some: { state: 'IN_PROGRESS' } } },
      select: { id: true, primaryEmail: true },
    })
    as(person.primaryEmail!)
    const people = await prisma.person.count()
    const r1 = await json(await sectionsPatch(req('PATCH', '/api/me/page-sections', { section: 'skills', on: true })))
    expect(r1.status, JSON.stringify(r1.body)).toBe(200)
    await prisma.consultantProfile.update({ where: { personId: person.id }, data: { slug: `three-doors-${person.id.slice(-6)}`, pageLiveAt: new Date() } })
    const again = await json(await sectionsPatch(req('PATCH', '/api/me/page-sections', { section: 'placements', on: false })))
    expect(again.status, JSON.stringify(again.body)).toBe(200)
    expect(await prisma.person.count()).toBe(people)
    expect(await prisma.consultantProfile.count({ where: { personId: person.id } })).toBe(1)
    const read = await json(await sectionsGet(req('GET', '/api/me/page-sections')))
    const shown = read.body.data.sections.filter((x: { on: boolean }) => x.on).map((x: { section: string }) => x.section)
    expect(shown).toEqual(['skills'])
    const page = await resumeOf(`three-doors-${person.id.slice(-6)}`)
    expect(page?.shown).toEqual(['skills'])
  })

  it('a section change is refused without a session: a firm cannot change her page', async () => {
    as('')
    const r = await json(await sectionsPatch(req('PATCH', '/api/me/page-sections', { section: 'skills', on: true })))
    expect(r.status).toBe(401)
  })
})
