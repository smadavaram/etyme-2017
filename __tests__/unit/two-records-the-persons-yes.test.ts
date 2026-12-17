import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { standingOf } from '@/lib/person-fuse'

/**
 * The rules of the person's own yes that need no database: which record
 * stands when one is signed in to, and that the yes is read where the
 * join happens and nowhere a caller can supply it.
 *
 * Owner's ruling, 2026-12-16: "Build it".
 */

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')
const at = (iso: string) => new Date(iso)
const record = (id: string, createdAt: string, signs: Partial<{ passwordHash: string | null; credentials: number; linked: number }> = {}) => ({
  id, createdAt: at(createdAt), passwordHash: null, credentials: 0, linked: 0, ...signs,
})

describe('which record stands when a person says yes', () => {
  const older = record('old', '2025-01-01')
  const newer = record('new', '2026-01-01')

  it('the one somebody signs in to, even when it is the newer record', () => {
    const signedIn = { ...newer, credentials: 1 }
    expect(standingOf(older, signedIn)).toEqual([signedIn, older])
    expect(standingOf(signedIn, older)).toEqual([signedIn, older])
  })

  it('a password or a linked address counts the same as a sign-in', () => {
    const withPassword = { ...newer, passwordHash: 'set' }
    const withLink = { ...newer, linked: 1 }
    expect(standingOf(older, withPassword)[0]).toBe(withPassword)
    expect(standingOf(older, withLink)[0]).toBe(withLink)
  })

  it('the older record when both are signed in to, or neither', () => {
    expect(standingOf({ ...newer, credentials: 1 }, { ...older, credentials: 1 })[0].id).toBe('old')
    expect(standingOf(newer, older)[0].id).toBe('old')
  })
})

describe('the yes is read at the join, not handed in', () => {
  const engine = read('src/lib/person-fuse.ts')

  it('the join counts the yeses to this very question itself', () => {
    expect(engine).toContain("where: { identityMatchId: input.identityMatchId, personId: { in: signing.map((r) => r.id) }, answer: 'YES' }")
    expect(engine).toContain("if (yes < signing.length) return { fused: false, why: 'SIGNS_IN', says: WAITS_FOR_THE_PERSON }")
  })

  it('the join takes no flag that says the person agreed', () => {
    const takes = engine.slice(engine.indexOf('export async function fuseRecords('), engine.indexOf('): Promise<FuseAnswer>'))
    expect(takes).toContain('input: { companyId: string; identityMatchId: string; aId: string; bId: string; actorPersonId: string; now?: Date }')
  })

  it('a question is answered only by the record it was put to', () => {
    expect(engine).toContain('if (!ask || ask.personId !== input.personId)')
  })

  it('taking the question back keeps a no', () => {
    expect(engine).toContain("where: { identityMatchId, OR: [{ answer: null }, { answer: 'YES' }] }")
  })
})

describe('the person’s own door', () => {
  const door = read('src/app/api/account/record-joins/route.ts')

  it('reads the person from the session and never from the request', () => {
    expect(door).toContain('getToken({ req: request })')
    expect(door).toContain('where: { primaryEmail: token.email }')
    expect(door).not.toMatch(/body\??\.personId/)
  })

  it('takes only true or false as an answer', () => {
    expect(door).toContain("typeof body?.yes !== 'boolean'")
  })

  it('answers and joins in one transaction', () => {
    expect(door).toContain('(tx) => answerAsk(tx, { askId, personId: person.id, yes: body.yes })')
  })
})

describe('what each side reads', () => {
  it('the person is shown the company and the other record’s name, with a yes and a no', () => {
    const panel = read('src/components/shell/join-ask.tsx')
    expect(panel).toContain('Is this record also you?')
    expect(panel).toContain('Yes, that is me too')
    expect(panel).toContain('No, that is not me')
    expect(panel).not.toMatch(/email/i)
  })

  it('the question is on the account page and has a line in both account menus', () => {
    expect(read('src/app/dashboard/settings/password/page.tsx')).toContain('<JoinAsks />')
    expect(read('src/components/shell/header.tsx')).toContain('<JoinAskLine onPicked={() => setAccountOpen(false)} />')
    expect(read('src/components/shell/mobile-nav.tsx')).toContain('<JoinAskLine roomy />')
  })

  it('the client’s page lists who it waits on', () => {
    const page = read('src/app/dashboard/identity/page.tsx')
    expect(page).toContain('Waiting on the person')
    expect(page).toContain('Take the question back')
    expect(read('src/app/api/identity/route.ts')).toContain('if (!same) await withdrawAsks(prisma, saved.id)')
  })
})
