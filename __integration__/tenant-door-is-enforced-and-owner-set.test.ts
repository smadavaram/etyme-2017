import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest'

/**
 * The tenant's own door (Pax, 2026-11-28; record 145), on the real database
 * and the real seat check. The session is what NextAuth would hand
 * `getServerSession`: an email and the door it signed in through.
 */
const live = vi.hoisted(() => ({ user: null as null | { email: string; door: string | null; issuer: string | null } }))
vi.mock('next-auth/next', () => ({ getServerSession: async () => (live.user ? { user: live.user, expires: '' } : null) }))
vi.mock('next/headers', async (orig) => ({
  ...((await orig()) as object),
  cookies: () => ({ get: () => undefined, set: () => undefined }),
}))

import { req, json, prisma, freshWorld } from './harness'
import { getCallerContext } from '@/lib/api-context'
import { PUT as setStack } from '@/app/api/settings/sign-in/stack/route'

type Seat = { contextId: string; email: string }
let companyId = ''
let owner: Seat
let admin: Seat

async function rows() {
  return prisma.accessLog.findMany({ where: { actorCompanyId: companyId, action: 'AUTH_POLICY_CHANGED' }, orderBy: { at: 'asc' } })
}
const as = (s: Seat, door: string) => { live.user = { email: s.email, door, issuer: null } }
const put = (s: Seat, body: unknown) => setStack(req('PUT', '/api/settings/sign-in/stack', body, { 'x-context-id': s.contextId }))

beforeAll(async () => {
  delete process.env.DEV_BYPASS_AUTH
  delete process.env.CLIENT_SSO_ENFORCED
  await freshWorld()
  const seats = await prisma.context.findMany({
    where: { revokedAt: null, suspendedAt: null, role: { name: { in: ['Owner', 'Admin'] } }, company: { kind: { not: 'CLIENT' } } },
    select: { id: true, companyId: true, role: { select: { name: true } }, person: { select: { primaryEmail: true } } },
  })
  const byCo = new Map<string, typeof seats>()
  for (const s of seats) if (s.companyId) byCo.set(s.companyId, [...(byCo.get(s.companyId) ?? []), s])
  const pick = [...byCo.entries()].find(([, l]) => l.some((s) => s.role?.name === 'Owner') && l.some((s) => s.role?.name === 'Admin'))
  if (!pick) throw new Error('The seeded world has no supplier with both an Owner and an Admin seated.')
  companyId = pick[0]
  const o = pick[1].find((s) => s.role?.name === 'Owner')!
  const a = pick[1].find((s) => s.role?.name === 'Admin')!
  owner = { contextId: o.id, email: o.person.primaryEmail!.toLowerCase() }
  admin = { contextId: a.id, email: a.person.primaryEmail!.toLowerCase() }
  await prisma.company.update({ where: { id: companyId }, data: { signInStack: null, ownerProofRequiredAt: null } })
  await prisma.companySignInPolicy.deleteMany({ where: { companyId } })
  await prisma.identityProvider.deleteMany({ where: { companyId } })
})

beforeEach(async () => {
  await prisma.company.update({ where: { id: companyId }, data: { signInStack: null, ownerProofRequiredAt: null } })
})

describe('a tenant that names its door is signed into by that door on every request', () => {
  it('through the real seat check, a session that came through another door is refused WRONG_TENANT_DOOR, and the refusal is logged first', async () => {
    await prisma.company.update({ where: { id: companyId }, data: { signInStack: 'MICROSOFT' } })
    as(owner, 'GOOGLE_SOCIAL')
    const before = await prisma.accessLog.count({ where: { actorCompanyId: companyId, action: 'JOIN_REFUSED_BY_POLICY', allowed: false } })
    const r = await getCallerContext(req('GET', '/api/me', undefined, { 'x-context-id': owner.contextId }))
    expect(r.caller).toBeNull()
    const body = await r.error!.json()
    expect(r.error!.status).toBe(403)
    expect(body.error.code).toBe('WRONG_TENANT_DOOR')
    expect(body.error.message).toMatch(/signs in with Microsoft/)
    const after = await prisma.accessLog.count({ where: { actorCompanyId: companyId, action: 'JOIN_REFUSED_BY_POLICY', allowed: false } })
    expect(after).toBe(before + 1)
  })

  it('the same seat signed in through the named door is let in', async () => {
    await prisma.company.update({ where: { id: companyId }, data: { signInStack: 'MICROSOFT' } })
    as(owner, 'MICROSOFT_SOCIAL')
    const r = await getCallerContext(req('GET', '/api/me', undefined, { 'x-context-id': owner.contextId }))
    expect(r.error).toBeFalsy()
    expect(r.caller?.company?.id).toBe(companyId)
  })
})

describe('only the Owner chooses the door, and every change is on the ledger', () => {
  it('the Owner can set the door and clear it, and each change writes a ledger row naming who, from and to', async () => {
    as(owner, 'GOOGLE_SOCIAL')
    const start = (await rows()).length
    const set = await json(await put(owner, { stack: 'GOOGLE', reason: 'Our mail is on Google.' }))
    expect(set.status).toBe(200)
    expect((await prisma.company.findUnique({ where: { id: companyId } }))!.signInStack).toBe('GOOGLE')
    const cleared = await json(await put(owner, { stack: null, reason: 'Back to the sign-in mode.' }))
    expect(cleared.status).toBe(200)
    expect((await prisma.company.findUnique({ where: { id: companyId } }))!.signInStack).toBeNull()
    const written = (await rows()).slice(start)
    expect(written).toHaveLength(2)
    expect(written.every((w) => w.allowed)).toBe(true)
    expect(written[0].reason).toMatch(/changed .*sign-in door from any door to Google: Our mail is on Google\./)
    expect(written[1].reason).toMatch(/from Google to any door/)
  })

  it('the door is refused without a reason, in a sentence beside the field', async () => {
    as(owner, 'GOOGLE_SOCIAL')
    const r = await json(await put(owner, { stack: 'GOOGLE' }))
    expect(r.status).toBe(422)
    expect(r.body.error.field).toBe('reason')
  })

  it('an Admin is refused changing the door, and the refusal is logged', async () => {
    as(admin, 'GOOGLE_SOCIAL')
    const start = (await rows()).length
    const r = await json(await put(admin, { stack: 'MICROSOFT', reason: 'Trying.' }))
    expect(r.status).toBe(403)
    expect(r.body.error.message).toMatch(/Only an Owner/)
    expect((await prisma.company.findUnique({ where: { id: companyId } }))!.signInStack).toBeNull()
    const written = (await rows()).slice(start)
    expect(written).toHaveLength(1)
    expect(written[0].allowed).toBe(false)
  })

  it('before the company has a verified Owner, the change is refused naming the step, and logged', async () => {
    await prisma.company.update({ where: { id: companyId }, data: { ownerProofRequiredAt: new Date('2026-11-01'), ownerVerifiedAt: null } })
    as(owner, 'GOOGLE_SOCIAL')
    const start = (await rows()).length
    const r = await json(await put(owner, { stack: 'MICROSOFT', reason: 'We moved.' }))
    expect(r.status).toBe(403)
    expect(r.body.error.code).toBe('OWNER_NOT_VERIFIED')
    expect(r.body.error.href).toBeTruthy()
    expect((await prisma.company.findUnique({ where: { id: companyId } }))!.signInStack).toBeNull()
    const written = (await rows()).slice(start)
    expect(written).toHaveLength(1)
    expect(written[0].allowed).toBe(false)
  })
})
