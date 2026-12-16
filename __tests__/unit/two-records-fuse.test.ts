import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import {
  survivorOf, signsIn, linksTo, tombstoneFor, isTombstone, FUSED_DOMAIN, WAITS_FOR_THE_PERSON,
} from '@/lib/person-fuse'

/**
 * The rules of a join that need no database: which record stands, who
 * counts as signing in, and which tables a join reaches.
 *
 * Owner's ruling, 2026-12-15: "Fuse with undo".
 */

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')
const at = (iso: string) => new Date(iso)

describe('the older record stands', () => {
  const older = { id: 'zzz', createdAt: at('2025-01-01') }
  const newer = { id: 'aaa', createdAt: at('2026-01-01') }

  it('whichever way round the two are named', () => {
    expect(survivorOf(older, newer)).toEqual([older, newer])
    expect(survivorOf(newer, older)).toEqual([older, newer])
  })

  it('made at the same moment, the smaller id stands, so the answer never depends on the order', () => {
    const a = { id: 'aaa', createdAt: at('2026-01-01') }
    const b = { id: 'bbb', createdAt: at('2026-01-01') }
    expect(survivorOf(a, b)).toEqual([a, b])
    expect(survivorOf(b, a)).toEqual([a, b])
  })
})

describe('somebody signs in to a record', () => {
  const nobody = { passwordHash: null, credentials: 0, linked: 0 }

  it('a record a firm added and nobody ever opened is not signed in to', () => {
    expect(signsIn(nobody)).toBe(false)
  })

  it('a sign-in on file counts', () => {
    expect(signsIn({ ...nobody, credentials: 1 })).toBe(true)
  })

  it('a password counts', () => {
    expect(signsIn({ ...nobody, passwordHash: 'set' })).toBe(true)
  })

  it('a second address the person linked counts', () => {
    expect(signsIn({ ...nobody, linked: 1 })).toBe(true)
  })

  it('the sentence a company is shown says why the join waits and that tenure already counts them as one', () => {
    expect(WAITS_FOR_THE_PERSON).toContain('needs that person’s own yes')
    expect(WAITS_FOR_THE_PERSON).toContain('Tenure already counts them as one person')
  })
})

describe('the copy’s address is parked where nothing can be sent', () => {
  it('on a reserved domain, one address a record, so two copies never collide', () => {
    expect(FUSED_DOMAIN).toBe('fused.invalid')
    expect(tombstoneFor('abc')).toBe('fused-abc@fused.invalid')
    expect(tombstoneFor('abc')).not.toBe(tombstoneFor('abd'))
  })

  it('a parked address is recognized, and a real one is not', () => {
    expect(isTombstone(tombstoneFor('abc'))).toBe(true)
    expect(isTombstone('maya@example.com')).toBe(false)
    expect(isTombstone('erased-abc@erased.invalid')).toBe(false)
  })
})

describe('a join reaches every table that names a person', () => {
  const links = linksTo('Person')
  const has = (model: string, column: string) => links.some((l) => l.model === model && l.column === column)

  it('is read from the data model, so placements, submissions, seats, timesheets and papers are all in it', () => {
    expect(has('SellContract', 'personId')).toBe(true)
    expect(has('Submission', 'personId')).toBe(true)
    expect(has('Context', 'personId')).toBe(true)
    expect(has('Timesheet', 'personId')).toBe(true)
    expect(has('Verification', 'personId')).toBe(true)
    expect(links.length).toBeGreaterThan(100)
  })

  it('what hangs from a profile is reached too: bench listings, matches, groups', () => {
    const fromProfile = linksTo('ConsultantProfile').map((l) => l.model)
    expect(fromProfile).toEqual(expect.arrayContaining(['BenchListing', 'Match', 'CandidateGroupMember']))
  })

  it('the link rows and the two logs are named as never moved', () => {
    const source = read('src/lib/person-fuse.ts')
    expect(source).toContain("const NEVER_MOVED = new Set(['IdentityMatch', 'AccessLog', 'Event'])")
  })
})

describe('the door and the page', () => {
  const route = read('src/app/api/identity/route.ts')
  const page = read('src/app/dashboard/identity/page.tsx')

  it('a join and a split each run inside one transaction, so every row moves or none does', () => {
    expect(route).toMatch(/prisma\.\$transaction\(\s*\(tx\) => fuseRecords\(tx,/)
    expect(route).toMatch(/prisma\.\$transaction\(\s*\(tx\) => splitRecords\(tx,/)
  })

  it('a refused split records nothing: the answer goes back before the pair is saved as two people', () => {
    expect(route.indexOf('if (!answer.split)')).toBeGreaterThan(-1)
    expect(route.indexOf('if (!answer.split)')).toBeLessThan(route.indexOf('prisma.identityMatch.upsert'))
  })

  it('the page no longer says nothing is merged, and offers the split with a reason', () => {
    expect(page).not.toContain('Nothing is merged')
    expect(page).toContain('Joined records')
    expect(page).toContain('Split into two records')
    expect(page).toContain('Why are they not the same person?')
  })

  it('the joined record is one record to tenure: the link is read as naming the record that stands', () => {
    const same = read('src/lib/same-person.ts')
    expect(same).toContain('db.personFusion.findMany')
    expect(same).toContain('splitAt: null')
  })
})
