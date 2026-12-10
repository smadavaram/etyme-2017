import { describe, it, expect, vi } from 'vitest'
vi.mock('@/lib/db', () => ({ prisma: {} }))
import { contractClearance } from '@/lib/contract-clearance'
import { factsFrom, section2Open, type FactsRow } from '@/app/api/contracts/[id]/activate/start-facts'
import { startWaitsOn, i9FormMayIssue } from '@/app/api/contracts/[id]/activate/start-waits-on'

/**
 * P4: the strongest-model review of the papers lane (P1 to P3, decisions
 * 207 and 209). Each case is a defect the review confirmed, failing first.
 */
const day = (s: string) => new Date(`${s}T00:00:00Z`)
const row = (over: Partial<FactsRow>): FactsRow => ({
  type: 'I9_EVERIFY', status: 'CLEAR', provider: null, referenceId: null, result: null, issuedAt: null,
  verifiedAt: day('2026-12-01'), createdAt: day('2026-12-01'), section1CompletedAt: null, section2CompletedAt: null,
  hrDecision: null, verifiedYears: null, claimedYears: null, ...over,
})
const base = {
  personName: 'Priya Raman', startDate: day('2026-12-14'), today: day('2026-12-11'),
  mode: 'PARALLEL' as const, requiredQualification: null, companyMinimum: null, jobMinimum: null,
}
const sevenYears = row({ type: 'EXPERIENCE', verifiedYears: 7 })

describe('P1 review: the day a certificate lapsed is the day it ran out', () => {
  const on = new Date('2026-12-09T12:00:00Z')
  const inDays = (n: number) => new Date(on.getTime() + n * 86_400_000)
  const says = (cover: Record<string, unknown>[]) =>
    contractClearance({
      personName: 'Priya Ramesh',
      personVerifications: [{ type: 'I9_EVERIFY', status: 'CLEAR', expiresAt: null }, { type: 'BACKGROUND_CHECK', status: 'CLEAR', expiresAt: inDays(300) }],
      supplierName: 'Tecwyn', supplierCertificates: cover as never, clientName: 'Harlow Health', on,
      extraHeld: [{ key: 'NDA', expiresAt: null, accepted: true }],
    }).says
  const wc = { type: 'INSURANCE_WC', status: 'CLEAR', expiresAt: inDays(200), verifiedAt: on }

  it('a renewal received and not yet verified does not move the lapsed day into next year', () => {
    const s = says([
      { type: 'INSURANCE_GL', status: 'CLEAR', expiresAt: inDays(-3), verifiedAt: inDays(-300) },
      { type: 'INSURANCE_GL', status: 'PENDING', expiresAt: inDays(362) },
      wc,
    ])
    expect(s).toContain('lapsed on Dec 6, 2026')
    expect(s).not.toContain('2027')
  })
})

describe('P3 review: a background check that is ordered and not back is not a result', () => {
  for (const status of ['IN_PROGRESS', 'EXPIRED']) {
    it(`a background check row reading ${status} is not a result on file, so HR has nothing to decide and the I-9 is not issued in sequence`, () => {
      const f = factsFrom({ ...base, rows: [row({}), sevenYears, row({ type: 'BACKGROUND_CHECK', status, provider: 'Screening Co', referenceId: 'R-9' })] })
      expect(f.backgroundCheck.verdict).toBeNull()
      expect(startWaitsOn(f).blocks.map((b) => b.key)).toEqual(['BACKGROUND_CHECK_MISSING'])
      expect(i9FormMayIssue({ ...f.backgroundCheck, mode: 'SEQUENCE_AFTER_BGC' })).toBe(false)
    })
  }
  it('HR’s go-ahead typed against a check still running opens nothing', () => {
    const f = factsFrom({ ...base, rows: [row({}), sevenYears, row({ type: 'BACKGROUND_CHECK', status: 'IN_PROGRESS', provider: 'Screening Co', hrDecision: 'PROCEED' })] })
    expect(startWaitsOn(f).blocks.map((b) => b.key)).toEqual(['BACKGROUND_CHECK_MISSING'])
  })
  it('a flagged report is a result, and waits on HR', () => {
    const f = factsFrom({ ...base, rows: [row({}), sevenYears, row({ type: 'BACKGROUND_CHECK', status: 'FLAGGED', provider: 'Screening Co' })] })
    expect(startWaitsOn(f).blocks.map((b) => b.key)).toEqual(['BACKGROUND_CHECK_UNDECIDED'])
  })
})

describe('P3 review: verified years are the newest verification, not the largest ever typed', () => {
  it('seventeen typed by mistake and corrected to five reads five', () => {
    const f = factsFrom({ ...base, mode: 'NOT_REQUIRED', rows: [
      row({}),
      row({ type: 'EXPERIENCE', verifiedYears: 17, createdAt: day('2026-12-09'), verifiedAt: day('2026-12-09') }),
      row({ type: 'EXPERIENCE', verifiedYears: 5, createdAt: day('2026-12-10'), verifiedAt: day('2026-12-10') }),
    ] })
    expect(f.experience.verifiedYears).toBe(5)
    expect(startWaitsOn(f).blocks.map((b) => b.key)).toEqual(['EXPERIENCE'])
  })
  it('years she claimed after a verification do not replace the verified years', () => {
    const f = factsFrom({ ...base, mode: 'NOT_REQUIRED', rows: [
      row({}),
      row({ type: 'EXPERIENCE', verifiedYears: 8, createdAt: day('2026-12-09') }),
      row({ type: 'EXPERIENCE', status: 'PENDING', claimedYears: 12, createdAt: day('2026-12-10') }),
    ] })
    expect(f.experience).toMatchObject({ verifiedYears: 8, claimedYears: 12 })
  })
})

describe('P3 review: Section 1 opens the start while Section 2 is inside its three business days (207, federal rule)', () => {
  const s1 = { type: 'I9_EVERIFY', status: 'PENDING', section1CompletedAt: day('2026-12-10'), section2CompletedAt: null as Date | null }
  it('a Section 2 date typed with no document examined is not the window: the clearance asks for the examined I-9 as before', () => {
    expect(section2Open([{ ...s1, section2CompletedAt: day('2026-12-11') }], [])).toBe(false)
  })
  it('Section 1 dated on an I-9 nobody has examined yet is open', () => {
    expect(section2Open([s1], [])).toBe(true)
  })
  it('no Section 1 date is not open', () => {
    expect(section2Open([{ ...s1, section1CompletedAt: null }], [{ key: 'I9_SECTION_1' }])).toBe(false)
  })
  it('once Section 2 has lapsed it is not open', () => {
    expect(section2Open([s1], [{ key: 'I9_SECTION_2_LAPSED' }])).toBe(false)
  })
  for (const status of ['FAILED', 'FLAGGED', 'CLEAR']) {
    it(`an I-9 with an answer on it (${status}) is read as that answer, never as open`, () => {
      expect(section2Open([s1, { type: 'I9_EVERIFY', status, section1CompletedAt: null, section2CompletedAt: null }], [])).toBe(false)
    })
  }
})
