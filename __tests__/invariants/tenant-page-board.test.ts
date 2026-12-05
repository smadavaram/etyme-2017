import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import {
  boardJobs, clientNamedOn, draftPoolRole, internalStateWords, newestFeed, typeOf, BOARD_COPY, BENCH_EMPTY, FEED_EMPTY,
  POOL_SAYS, benchCountSays, applyReply, jobPostedLines, latestYes, type BoardJobRow,
} from '@/lib/public-site/board'
import { benchCardIdentity } from '@/lib/public-site/firm-page'

/** Record 157: the rules of a tenant page's job board, bench and feed. */

const row = (o: Partial<BoardJobRow> = {}): BoardJobRow => ({
  id: 'j1', title: 'Data engineer', skills: ['Spark'], location: null, workMode: null, poolRole: false,
  openToNetwork: true, status: 'OPEN', createdAt: new Date('2026-12-01'), endClientVisible: false,
  endClient: null, mirroredFrom: null, ...o,
})
const harlow = { id: 'c1', name: 'Harlow Mills' }

describe('the job board', () => {
  it('a public-flagged job appears and an unflagged job does not', () => {
    const out = boardJobs([row({ id: 'a' }), row({ id: 'b', openToNetwork: false }), row({ id: 'c', status: 'DRAFT' })])
    expect(out.map((j) => j.id)).toEqual(['a'])
  })

  it('a pipeline role says it is a talent pool and names no client', () => {
    const pool = row({ poolRole: true, endClient: harlow, endClientVisible: true, mirroredFrom: { companyId: 'c1', status: 'OPEN' } })
    expect(boardJobs([pool])[0]).toMatchObject({ kind: 'POOL', client: null })
    expect(POOL_SAYS).toContain('pool for future work')
    expect(POOL_SAYS).toContain('not a named opening')
  })

  it('a client-named job appears only when that client’s requirement is real', () => {
    const real = row({ endClient: harlow, endClientVisible: true, mirroredFrom: { companyId: 'c1', status: 'OPEN' } })
    expect(clientNamedOn(real)).toBe('Harlow Mills')
    expect(clientNamedOn({ ...real, mirroredFrom: null })).toBeNull()
    expect(clientNamedOn({ ...real, mirroredFrom: { companyId: 'other', status: 'OPEN' } })).toBeNull()
    expect(clientNamedOn({ ...real, mirroredFrom: { companyId: 'c1', status: 'CLOSED' } })).toBeNull()
    expect(clientNamedOn({ ...real, endClientVisible: false })).toBeNull()
  })

  it('the board is newest first and each listing says its kind of work', () => {
    const out = boardJobs([row({ id: 'old', createdAt: new Date('2026-01-01') }), row({ id: 'new', workMode: 'REMOTE' })])
    expect(out.map((j) => j.id)).toEqual(['new', 'old'])
    expect(out[0].type).toBe('Contract, remote')
    expect(typeOf(null)).toBe('Contract')
  })

  it('a drafted pipeline role is drafted from the skill family alone, with no client, rate or place', () => {
    expect(draftPoolRole('SAP FICO')).toEqual({ title: 'SAP FICO consultant', skills: ['SAP FICO'] })
    expect(draftPoolRole('Data engineer', ['Spark'])).toEqual({ title: 'Data engineer', skills: ['Data engineer', 'Spark'] })
    expect(draftPoolRole(' ')).toBeNull()
  })

  it('Apply asks for the applicant’s own yes in words that name the firm and the job', () => {
    expect(BOARD_COPY.consent('Tapin', 'Data engineer')).toBe('I agree that Tapin keeps my name and email to consider me for Data engineer.')
    expect(applyReply('Tapin', false)).not.toMatch(/letter/i)
    expect(applyReply('Tapin', true)).toMatch(/yes before you are put forward/)
  })
})

describe('the bench and the feed', () => {
  it('the bench count says what it counts', () => {
    expect(benchCountSays(1)).toBe('1 consultant on this bench agreed to be shown here.')
    expect(benchCountSays(3)).toContain('3 consultants')
  })

  it('a feed item with no record row behind it is never shown, and the feed is newest first', () => {
    const f = newestFeed([
      { kind: 'JOB_POSTED', says: 'a', on: '2026-11-01', source: { type: 'Requirement', id: 'r1' } },
      { kind: 'BENCH_ADDED', says: 'b', on: '2026-12-01', source: { type: 'BenchListing', id: 'b1' } },
      { kind: 'PLACEMENT_MADE', says: 'c', on: '2026-12-02', source: { type: 'SellContract', id: '' } },
    ])
    expect(f.map((x) => x.source.id)).toEqual(['b1', 'r1'])
  })
})

describe('the words', () => {
  it('no tenant page carries internal-state language', () => {
    for (const said of [BOARD_COPY.empty('Tapin'), BENCH_EMPTY('Tapin'), FEED_EMPTY('Tapin'), POOL_SAYS]) {
      expect(internalStateWords(said)).toEqual([])
    }
    expect(internalStateWords('Jobs: coming soon')).toEqual(['coming soon'])
    for (const f of ['src/app/site/[slug]/site-view.tsx', 'src/app/site/[slug]/board-forms.tsx', 'src/lib/public-site/board.ts']) {
      const src = readFileSync(join(process.cwd(), f), 'utf8')
        // The banned list itself, and comments, are not page text.
        .replace(/export const INTERNAL_STATE_WORDS[\s\S]*?as const/, '')
        .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
      expect(internalStateWords(src), f).toEqual([])
    }
  })

  it('an empty board, bench and feed each say what the visitor can do', () => {
    expect(BOARD_COPY.empty('Tapin')).toMatch(/Ask the firm.*join the bench/)
    expect(BENCH_EMPTY('Tapin')).toMatch(/Ask the firm.*join the bench/)
    expect(FEED_EMPTY('Tapin')).toContain('Jobs posted')
  })
})

describe('the posted date and her card (record 158)', () => {
  const ev = (type: string, id: string, at: string) => ({ type, subjectId: id, occurredAt: new Date(at) })

  it('job posted is dated by the owner’s latest yes, never the day the job was typed', () => {
    const out = boardJobs([row({ id: 'a', createdAt: new Date('2026-01-01'), publishedAt: new Date('2026-12-03T10:00:00Z') })])
    expect(out[0].postedOn).toBe('2026-12-03')
    expect(boardJobs([row({ id: 'b' })])[0].postedOn).toBeNull()
  })

  it('a take-down never re-dates the posted line and drops its title', () => {
    const events = [ev('requirement.published', 'a', '2026-12-01'), ev('requirement.unpublished', 'a', '2026-12-04')]
    expect(latestYes(events).get('a')!.toISOString().slice(0, 10)).toBe('2026-12-01')
    expect(jobPostedLines(events, new Map())).toEqual([
      { kind: 'JOB_POSTED', says: 'Job posted', on: '2026-12-01', source: { type: 'Requirement', id: 'a' } },
    ])
    expect(jobPostedLines(events, new Map([['a', 'Data engineer']]))[0].says).toBe('Job posted: Data engineer')
  })

  const listing = { companyId: 'f1', state: 'GRANTED', revokedAt: null, showNameOnPageAt: new Date(), showPhotoOnPageAt: new Date() }
  const her = { name: 'Nia Named', photoUrl: 'https://img.example/n.jpg' }

  it('a bench card shows the name only when cardIdentity allows it', () => {
    expect(benchCardIdentity('f1', listing, her).name).toBe('Nia Named')
    expect(benchCardIdentity('f2', listing, her).name).toBeNull()
    expect(benchCardIdentity('f1', { ...listing, showNameOnPageAt: null }, her).name).toBeNull()
  })

  it('a card without consent still shows no name or photo', () => {
    expect(benchCardIdentity('f1', { ...listing, showNameOnPageAt: null, showPhotoOnPageAt: null }, her)).toEqual({ name: null, photoUrl: null })
    expect(benchCardIdentity('f1', { ...listing, revokedAt: new Date() }, her)).toEqual({ name: null, photoUrl: null })
  })

  it('a photo renders only from her consented https address', () => {
    expect(benchCardIdentity('f1', listing, her).photoUrl).toBe('https://img.example/n.jpg')
    expect(benchCardIdentity('f1', listing, { ...her, photoUrl: 'http://img.example/n.jpg' }).photoUrl).toBeNull()
    expect(benchCardIdentity('f1', listing, { ...her, photoUrl: 'javascript:alert(1)' }).photoUrl).toBeNull()
    expect(benchCardIdentity('f1', { ...listing, showPhotoOnPageAt: null }, her).photoUrl).toBeNull()
  })
})
