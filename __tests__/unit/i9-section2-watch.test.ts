import { describe, it, expect, vi } from 'vitest'
vi.mock('@/lib/db', () => ({ prisma: {} }))
import { section2Findings, type WatchedStart } from '@/lib/watch/i9-section2'
import { section2DueBy } from '@/app/api/contracts/[id]/activate/start-waits-on'
import type { FactsRow } from '@/app/api/contracts/[id]/activate/start-facts'

const day = (s: string) => new Date(`${s}T12:00:00Z`)
const i9 = (over: Partial<FactsRow> = {}): FactsRow => ({
  type: 'I9_EVERIFY', status: 'PENDING', provider: null, referenceId: null, result: null, issuedAt: null, verifiedAt: null,
  createdAt: day('2026-12-10'), section1CompletedAt: day('2026-12-10'), section2CompletedAt: null,
  hrDecision: null, verifiedYears: null, claimedYears: null, ...over,
})
// Start Mon 2026-12-14; Section 2 due Thu 2026-12-17; nudge Wed 2026-12-16.
const start = (rows: FactsRow[]): WatchedStart[] => [{
  contractId: 'c1', companyId: 'firm', personId: 'p1', personName: 'Priya Raman', startDate: day('2026-12-14'), i9Rows: rows,
}]

describe('decision 207: the nightly watch over I-9 Section 2', () => {
  it('the day before Section 2 is due, HR is nudged with the due day named', () => {
    const f = section2Findings(start([i9()]), day('2026-12-16'))
    expect(f.map((x) => [x.kind, x.urgency])).toEqual([['I9_SECTION_2_DUE', 'SOON']])
    expect(f[0].headline).toContain('I-9 Section 2 is due')
  })
  it('a nudge never moves the deadline: the due day stays three business days after the start', () => {
    section2Findings(start([i9()]), day('2026-12-16'))
    expect(section2DueBy(day('2026-12-14')).toISOString().slice(0, 10)).toBe('2026-12-17')
    expect(section2Findings(start([i9()]), day('2026-12-17'))).toEqual([])
  })
  it('the day after the due day with no Section 2, a blocking finding is raised for the card', () => {
    const f = section2Findings(start([i9()]), day('2026-12-18'))
    expect(f.map((x) => [x.kind, x.urgency, x.subjectId])).toEqual([['I9_SECTION_2_LAPSED', 'BLOCKING', 'c1']])
    expect(f[0].headline).toBe('Priya Raman: I-9 Section 2 was due Dec 17')
  })
  it('Section 2 on file raises nothing, on any day', () => {
    const done = i9({ section2CompletedAt: day('2026-12-15') })
    expect(section2Findings(start([done]), day('2026-12-16'))).toEqual([])
    expect(section2Findings(start([done]), day('2026-12-20'))).toEqual([])
  })
  it('an examined I-9 recorded before the section dates counts as Section 2 done', () => {
    expect(section2Findings(start([i9({ status: 'CLEAR', section1CompletedAt: null, verifiedAt: day('2026-12-15') })]), day('2026-12-20'))).toEqual([])
  })
})
