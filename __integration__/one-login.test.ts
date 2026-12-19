import { describe, it, expect, beforeAll, vi } from 'vitest'
import { prisma, resetDatabase } from './harness'

const h = vi.hoisted(() => ({ email: null as string | null }))
vi.mock('@/lib/api-context', async (orig) => ({
  ...(await orig<typeof import('@/lib/api-context')>()),
  getSessionEmail: async () => h.email,
}))

import { GET as DOORS } from '@/app/api/auth/doors/route'
import { POST as SWITCH } from '@/app/api/me/context/route'
import { readFileSync } from 'fs'
import { brandingFingerprint } from '@/lib/site-settings'

/**
 * Decision 161: one login on two firms. Made-up firms on reserved domains.
 */
const LOGO_A = 'https://cdn.example/alder.png'
const LOGO_B = 'https://cdn.example/birch.png'
const s: Record<string, string> = {}
const req = (u: string) => ({ nextUrl: new URL(u) }) as any
const brand = (logoRef: string) => ({
  siteLogoRef: logoRef,
  siteBrandingApprovedAt: new Date('2026-12-01'),
  siteBrandingApprovedHash: brandingFingerprint({ logoRef, primaryColor: null, secondaryColor: null, fontPairing: null }),
})
async function firm(slug: string, name: string, look: object = {}) {
  return (await prisma.company.create({ data: { name, slug, kind: 'VENDOR', currency: 'USD', domain: `${slug}.example`, ...look }, select: { id: true } })).id
}
async function ownerSeat(personId: string, companyId: string) {
  const role = await prisma.role.create({ data: { companyId, name: 'Owner', permissions: ['*'] } })
  return (await prisma.context.create({ data: { personId, companyId, type: 'EMPLOYEE', roleId: role.id, lastUsedAt: new Date() } })).id
}

beforeAll(async () => {
  await resetDatabase()
  s.alder = await firm('alder-demo', 'Alder Demo', brand(LOGO_A))
  s.birch = await firm('birch-demo', 'Birch Demo', brand(LOGO_B))
  s.plain = await firm('plain-demo', 'Plain Demo')
  s.both = (await prisma.person.create({ data: { name: 'Robin Both', primaryEmail: 'robin@alder-demo.example' } })).id
  s.one = (await prisma.person.create({ data: { name: 'Casey One', primaryEmail: 'casey@plain-demo.example' } })).id
  s.seatA = await ownerSeat(s.both, s.alder)
  s.seatB = await ownerSeat(s.both, s.birch)
  await ownerSeat(s.one, s.plain)
})

describe('one login on two firms', () => {
  it('the sign-in page from a tenant’s address shows that company’s logo and name', async () => {
    const j = await (await DOORS(req('http://localhost/api/auth/doors?from=birch-demo'))).json()
    expect(j.data.brand).toEqual({ name: 'Birch Demo', logoUrl: LOGO_B })
  })

  it('an unbranded or unknown tenant gets the plain Etyme sign-in', async () => {
    for (const from of ['plain-demo', 'nobody-here', '']) {
      const j = await (await DOORS(req(`http://localhost/api/auth/doors?from=${from}`))).json()
      expect(j.data.brand).toBeNull()
    }
  })

  it('the branded sign-in never says whether an address has an account', async () => {
    h.email = null
    const asked = await (await DOORS(req('http://localhost/api/auth/doors?from=birch-demo&email=robin@alder-demo.example'))).json()
    const notAsked = await (await DOORS(req('http://localhost/api/auth/doors?from=birch-demo&email=nobody@nowhere.example'))).json()
    expect(asked).toEqual(notAsked)
  })

  it('a person with seats at two companies is asked which to open, each by its logo', async () => {
    h.email = 'robin@alder-demo.example'
    const j = await (await DOORS(req('http://localhost/api/auth/doors?seats=1'))).json()
    expect(j.data.seats.map((x: any) => [x.companyName, x.logoUrl]).sort()).toEqual([['Alder Demo', LOGO_A], ['Birch Demo', LOGO_B]])
  })

  it('a firm’s own address recognises its signed-in Owner', async () => {
    h.email = 'robin@alder-demo.example'
    const at = await (await DOORS(req('http://localhost/api/auth/doors?seats=1&at=birch-demo'))).json()
    expect(at.data.seatHere).toMatchObject({ contextId: s.seatB, companyName: 'Birch Demo', roleName: 'Owner' })
    h.email = 'casey@plain-demo.example'
    const visitor = await (await DOORS(req('http://localhost/api/auth/doors?seats=1&at=birch-demo'))).json()
    expect(visitor.data.seatHere).toBeNull()
  })

  it('a paused seat is never offered in the switcher', async () => {
    await prisma.context.update({ where: { id: s.seatA }, data: { suspendedAt: new Date() } })
    h.email = 'robin@alder-demo.example'
    const j = await (await DOORS(req('http://localhost/api/auth/doors?seats=1'))).json()
    expect(j.data.seats.map((x: any) => x.companyName)).toEqual(['Birch Demo'])
    await prisma.context.update({ where: { id: s.seatA }, data: { suspendedAt: null } })
  })

  it('a staff address can reach the Superadmin page from the menu', async () => {
    const saved = process.env.ETYME_STAFF_EMAILS
    process.env.ETYME_STAFF_EMAILS = 'robin@alder-demo.example'
    h.email = 'robin@alder-demo.example'
    const j = await (await DOORS(req('http://localhost/api/auth/doors?seats=1'))).json()
    if (saved === undefined) delete process.env.ETYME_STAFF_EMAILS; else process.env.ETYME_STAFF_EMAILS = saved
    expect(j.data.staff).toBe(true)
    expect(j.data.seats).toHaveLength(2)
  })

  it('nobody signed in reads no seats', async () => {
    h.email = null
    const j = await (await DOORS(req('http://localhost/api/auth/doors?seats=1'))).json()
    expect(j.data).toEqual({ signedIn: false, seats: [], staff: false, seatHere: null })
  })
})

/** Decision 216, review of the switcher: every switch is on the record, and so is every refused one. */
describe('every switch between companies is logged', () => {
  const ask = (contextId: string) => SWITCH({ json: async () => ({ contextId }) } as any)
  const rows = (where: object) => prisma.accessLog.findMany({ where: { action: 'CONTEXT_SWITCH', ...where } })

  it('a switch to her own seat is on that firm’s access log when the answer comes back', async () => {
    h.email = 'robin@alder-demo.example'
    expect((await ask(s.seatB)).status).toBe(200)
    expect(await rows({ actorPersonId: s.both, actorCompanyId: s.birch, allowed: true })).toHaveLength(1)
  })

  it('a switch to another person’s seat is refused, and the refusal is on the access log', async () => {
    h.email = 'casey@plain-demo.example'
    expect((await ask(s.seatB)).status).toBe(403)
    const refused = await rows({ actorPersonId: s.one, allowed: false })
    expect(refused).toHaveLength(1)
    expect(refused[0].subjectId).toBe(s.both)
  })

  it('a switch to a paused seat is refused and logged, never recorded as a switch', async () => {
    await prisma.context.update({ where: { id: s.seatA }, data: { suspendedAt: new Date() } })
    h.email = 'robin@alder-demo.example'
    expect((await ask(s.seatA)).status).toBe(403)
    await prisma.context.update({ where: { id: s.seatA }, data: { suspendedAt: null } })
    expect(await rows({ actorPersonId: s.both, actorCompanyId: s.alder, allowed: true })).toHaveLength(0)
    expect(await rows({ actorPersonId: s.both, allowed: false })).toHaveLength(1)
  })

  it('the switch route waits for its log row, so a serverless host cannot drop it', () => {
    const src = readFileSync('src/app/api/me/context/route.ts', 'utf8')
    expect(src).toContain('await recordAccess(')
    expect(src).toContain('await recordRefusal(')
    expect(src).not.toContain('logAccess(')
  })
})
