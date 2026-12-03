/**
 * The home page's Ask Etyme sample is Tapin's own record, read when the
 * page renders (Sharath's order, 2026-12-02), and it replaced the
 * invented sample company. Counts only: never a person's name, a rate, a
 * client's name or anything else about a person. No figure is typed: a
 * number on the panel is a count the reader returned, and where the
 * tenant is missing the panel says so and shows no figure at all.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  homeSampleFrom, homeSampleLines, readTapinCounts, SAMPLE_FIRM, SAMPLE_NOT_AVAILABLE, type CountsDb, type TapinCounts,
} from '@/lib/public-site/home-sample'
import { HomeAsk } from '@/lib/public-site/home-ask'

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const COUNTS: TapinCounts = {
  bench: { GRANTED: 7, INVITED: 2, DECLINED: 1 },
  contracts: { IN_PROGRESS: 4, VERIFIED: 1, ENDED: 3 },
  timesheets: { APPROVED: 23, SUBMITTED: 5, OPEN: 2 },
  jobs: { OPEN: 6, FILLED: 2, CANCELLED: 1 },
}
const S = homeSampleFrom(COUNTS)
const q = (k: string) => S.questions.find((x) => x.key === k)!
const text = (h: string) => h.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('The Ask Etyme sample on the home page is Tapin’s record, counts only', () => {
  it('has four questions: who is on the bench, contracts in progress, timesheets approved and open jobs', () => {
    expect(S.questions.map((x) => x.key)).toEqual(['bench', 'working', 'timesheets', 'jobs'])
  })

  it('names the firm as "Tapin, our own staffing firm, running on Etyme" and names no founder', () => {
    // Pax's ruling, 2026-12-02 (record 150): the sample is labeled as our own firm on its live record.
    expect(SAMPLE_FIRM).toBe('Tapin, our own staffing firm, running on Etyme')
    expect(S.context.startsWith(SAMPLE_FIRM)).toBe(true)
    const all = homeSampleLines(S).join(' ')
    expect(all).not.toMatch(/founder|owned by/i)
  })

  it('each answer’s figure is the count the reader returned for that state', () => {
    expect(`${q('bench').lead} ${q('bench').rest}`).toBe('7 people have said yes to the bench')
    expect(`${q('working').lead} ${q('working').rest}`).toBe('4 contracts in progress today')
    expect(`${q('timesheets').lead} ${q('timesheets').rest}`).toBe('23 timesheets approved')
    expect(`${q('jobs').lead} ${q('jobs').rest}`).toBe('6 open jobs on the record today')
  })

  it('each table adds up to every row the reader counted, so nothing is dropped from the record behind the answer', () => {
    const total = (k: keyof TapinCounts) => Object.values(COUNTS[k]).reduce((n, v) => n + v, 0)
    const sum = (key: string) => q(key).rows.reduce((n, r) => n + Number(r[1]), 0)
    expect(sum('bench')).toBe(total('bench'))
    expect(sum('working')).toBe(total('contracts'))
    expect(sum('timesheets')).toBe(total('timesheets'))
    expect(sum('jobs')).toBe(total('jobs'))
  })

  it('a state the page has no word for is counted under Other, never left out', () => {
    const s = homeSampleFrom({ ...COUNTS, timesheets: { APPROVED: 1, SOMETHING_NEW: 4 } })
    expect(s.questions.find((x) => x.key === 'timesheets')!.rows).toContainEqual(['Other', '4'])
  })

  it('where Tapin has none of something, the answer says "none yet" in words and invents no figure', () => {
    const s = homeSampleFrom({ bench: {}, contracts: {}, timesheets: {}, jobs: {} })
    const lead = (k: string) => s.questions.find((x) => x.key === k)!
    expect(`${lead('bench').lead} ${lead('bench').rest}`).toBe('Nobody yet has said yes to the bench')
    expect(lead('working').lead).toBe('No contracts yet')
    expect(lead('timesheets').lead).toBe('No timesheets yet')
    expect(lead('jobs').lead).toBe('No open jobs yet')
  })

  it('a missing tenant draws the honest "sample not available" line and no figure at all, never a stand-in', () => {
    const s = homeSampleFrom(null)
    expect(s.available).toBe(false)
    expect(s.questions).toEqual([])
    expect(s.context).toBe(SAMPLE_NOT_AVAILABLE)
    const ask = renderToStaticMarkup(createElement(HomeAsk, { sample: s }))
    const t = text(ask)
    expect(t).toContain(SAMPLE_NOT_AVAILABLE)
    expect(t).not.toMatch(/\d/)
    expect(ask).not.toContain('data-q=')
  })

  it('the reader asks the database for counts by state and nothing else: no name, rate, client or person field is selected', async () => {
    const asked: unknown[] = []
    const groupBy = (rows: any[]) => async (a: any) => { asked.push(a); return rows }
    const db: CountsDb = {
      company: { findUnique: async (a) => { asked.push(a); return { id: 'c1' } } },
      benchListing: { groupBy: groupBy([{ state: 'GRANTED', _count: { _all: 3 } }]) },
      sellContract: { groupBy: groupBy([{ state: 'IN_PROGRESS', _count: { _all: 2 } }]) },
      timesheet: { groupBy: groupBy([{ status: 'APPROVED', _count: { _all: 9 } }]) },
      requirement: { groupBy: groupBy([]) },
    }
    const c = await readTapinCounts(db)
    expect(c).toEqual({ bench: { GRANTED: 3 }, contracts: { IN_PROGRESS: 2 }, timesheets: { APPROVED: 9 }, jobs: {} })
    for (const a of asked.slice(1) as any[]) {
      expect(Object.keys(a).sort()).toEqual(['_count', 'by', 'where'])
      expect(a.by.every((f: string) => f === 'state' || f === 'status')).toBe(true)
    }
    expect(JSON.stringify(asked)).not.toMatch(/name|rate|email|client|ssn|bank/i)
  })

  it('a tenant that is not there, or a read that fails, gives no counts rather than a guess', async () => {
    const none = { company: { findUnique: async () => null } } as unknown as CountsDb
    expect(await readTapinCounts(none)).toBeNull()
    const broken = { company: { findUnique: async () => { throw new Error('down') } } } as unknown as CountsDb
    expect(await readTapinCounts(broken)).toBeNull()
  })

  it('no figure is typed into the page, the panel or the sample: every digit on the panel comes from the record', () => {
    const strip = (s: string) => s.replace(/\/\*\*[\s\S]*?\*\/|\/\/.*$/gm, '')
    const sample = strip(read('src/lib/public-site/home-sample.ts'))
    // Only the plural rule's 1 and the counting's 0 are numbers in the sample's code.
    expect(sample.match(/\b\d+\b/g)!.every((d) => d === '0' || d === '1')).toBe(true)
    // The words file and the panel type no count either.
    expect(read('src/lib/public-site/home-ask.tsx')).not.toMatch(/['"`][^'"`]*\b\d+\s+(people|contracts?|timesheets?|jobs?)\b/)
    // Every digit the panel shows changes when the counts change.
    const other = homeSampleFrom({ bench: { GRANTED: 71 }, contracts: { IN_PROGRESS: 41 }, timesheets: { APPROVED: 231 }, jobs: { OPEN: 61 } })
    expect(homeSampleLines(other).join(' ')).toContain('231 timesheets approved')
    expect(homeSampleLines(other).join(' ')).not.toContain('23 timesheets')
  })

  it('the page reads Tapin’s counts from the database each time it renders', () => {
    const page = read('src/app/page.tsx')
    expect(page).toContain("export const dynamic = 'force-dynamic'")
    expect(page).toContain('<TapinAsk />')
    expect(read('src/lib/public-site/home-tapin-ask.tsx')).toContain('readTapinCounts(prisma)')
    expect(page).not.toMatch(/corvane/i)
  })
})
