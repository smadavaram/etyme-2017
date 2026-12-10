import { describe, it, expect, vi } from 'vitest'
vi.mock('@/lib/db', () => ({ prisma: {} }))
import { factsFrom, withI9Held, type FactsRow } from '@/app/api/contracts/[id]/activate/start-facts'
import { startWaitsOn } from '@/app/api/contracts/[id]/activate/start-waits-on'
import { withStartRule } from '@/app/api/contracts/[id]/activate/papers'

const day = (s: string) => new Date(`${s}T00:00:00Z`)
const row = (over: Partial<FactsRow>): FactsRow => ({
  type: 'I9_EVERIFY', status: 'CLEAR', provider: null, referenceId: null, result: null, issuedAt: null,
  verifiedAt: day('2026-12-01'), createdAt: day('2026-12-01'), section1CompletedAt: null, section2CompletedAt: null,
  hrDecision: null, verifiedYears: null, claimedYears: null, ...over,
})
const base = {
  personName: 'Priya Raman', startDate: day('2026-12-14'), today: day('2026-12-11'),
  mode: 'NOT_REQUIRED' as const, requiredQualification: null, companyMinimum: null, jobMinimum: null,
}
const keys = (rows: FactsRow[], over: Partial<typeof base> = {}) =>
  startWaitsOn(factsFrom({ ...base, ...over, rows } as Parameters<typeof factsFrom>[0])).blocks.map((b) => b.key)
const sevenYears = row({ type: 'EXPERIENCE', verifiedYears: 7 })

describe('decision 207: the start facts read from the record', () => {
  it('an examined I-9 recorded before the section dates reads as both sections done', () => {
    expect(keys([row({}), sevenYears])).toEqual([])
  })
  it('an I-9 row with only Section 1 dated is not yet a lapse inside three business days', () => {
    expect(keys([row({ status: 'PENDING', section1CompletedAt: day('2026-12-10') }), sevenYears])).toEqual([])
  })
  it('an I-9 row with Section 1 dated and no Section 2 lapses after three business days', () => {
    expect(keys([row({ status: 'PENDING', section1CompletedAt: day('2026-12-10') }), sevenYears], { today: day('2026-12-18') })).toEqual(['I9_SECTION_2_LAPSED'])
  })
  it('a pending I-9 with no dates holds the start on Section 1', () => {
    expect(keys([row({ status: 'PENDING', verifiedAt: null }), sevenYears])).toEqual(['I9_SECTION_1'])
  })
  it('a background check the job requires reads the provider verdict word for word and waits on HR', () => {
    const f = factsFrom({ ...base, mode: 'PARALLEL', rows: [row({}), sevenYears, row({ type: 'BACKGROUND_CHECK', provider: 'Screening Co', referenceId: 'R-1', result: { outcome: 'Clear' } })] })
    expect(f.backgroundCheck.verdict).toMatchObject({ provider: 'Screening Co', reference: 'R-1', words: 'Clear' })
    expect(startWaitsOn(f).blocks.map((b) => b.key)).toEqual(['BACKGROUND_CHECK_UNDECIDED'])
  })
  it('HR proceeding on the verdict opens the background-check step', () => {
    expect(keys([row({}), sevenYears, row({ type: 'BACKGROUND_CHECK', provider: 'Screening Co', hrDecision: 'PROCEED' })], { mode: 'PARALLEL' } as never)).toEqual([])
  })
  it('a background check ordered and not back reads as missing', () => {
    expect(keys([row({}), sevenYears, row({ type: 'BACKGROUND_CHECK', status: 'PENDING', provider: 'Screening Co' })], { mode: 'SEQUENCE_AFTER_BGC' } as never)).toEqual(['BACKGROUND_CHECK_MISSING'])
  })
  it('a degree is asked only where the job names a qualification', () => {
    expect(keys([row({}), sevenYears], { requiredQualification: 'BSN' } as never)).toEqual(['DEGREE'])
    expect(keys([row({}), sevenYears, row({ type: 'DEGREE' })], { requiredQualification: 'BSN' } as never)).toEqual([])
  })
  it('years she typed herself are claimed and open nothing', () => {
    const f = factsFrom({ ...base, rows: [row({}), row({ type: 'EXPERIENCE', status: 'PENDING', claimedYears: 9 })] })
    expect(f.experience).toMatchObject({ verifiedYears: 0, claimedYears: 9 })
    expect(startWaitsOn(f).blocks[0].says).toContain('(9 claimed, not verified)')
  })
  it('a job minimum above the company minimum is the one read', () => {
    expect(keys([row({}), sevenYears], { jobMinimum: 10 } as never)).toEqual(['EXPERIENCE'])
  })
})

describe('decision 207: the start rule joins the clearance the Activate button reads', () => {
  const clear = { outcome: 'PASS', says: 'Priya is cleared to start.', blocking: [] as { key: string }[], items: [] as unknown[] }
  it('a clear clearance with a start-rule block becomes a block naming the sentence', () => {
    const r = withStartRule(clear, { blocks: [{ key: 'EXPERIENCE', says: 'Priya cannot start: 3 of the 7 years.' }] })
    expect(r.outcome).toBe('BLOCK')
    expect(r.says).toBe('Priya cannot start: 3 of the 7 years.')
    expect(r.blocking.map((b) => b.key)).toEqual(['EXPERIENCE'])
  })
  it('a missing I-9 the clearance already refuses is not said a second time as Section 1', () => {
    const blocked = { ...clear, outcome: 'BLOCK', says: 'No I-9.', blocking: [{ key: 'I9_EVERIFY' }] }
    const r = withStartRule(blocked, { blocks: [{ key: 'I9_SECTION_1', says: 'Section 1 missing.' }] })
    expect(r).toBe(blocked)
  })
  it('nothing held leaves the clearance as it was', () => {
    expect(withStartRule(clear, { blocks: [] })).toBe(clear)
  })
})

describe('decision 207: background check first holds the I-9 form', () => {
  const asks = [{ key: 'I9_EVERIFY' }, { key: 'RIGHT_TO_WORK' }]
  it('the I-9 form is not asked while the background check result is not in', () => {
    expect(withI9Held(asks, false).map((a) => a.key)).toEqual(['RIGHT_TO_WORK'])
  })
  it('the I-9 form is asked once the result is in, or in any other mode', () => {
    expect(withI9Held(asks, true)).toEqual(asks)
  })
})
