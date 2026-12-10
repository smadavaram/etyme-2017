import { describe, it, expect } from 'vitest'
import { startWaitsOn, section2DueBy, nudgesFor, i9FormMayIssue, experienceMinimum, type StartFacts } from '@/app/api/contracts/[id]/activate/start-waits-on'

const day = (s: string) => new Date(`${s}T00:00:00Z`)
// Mon 2026-12-14 start.
const cleared: StartFacts = {
  personName: 'Priya Raman',
  startDate: day('2026-12-14'),
  today: day('2026-12-11'),
  i9: { section1On: day('2026-12-10'), section2On: null },
  backgroundCheck: { mode: 'PARALLEL', verdict: { provider: 'Screening Co', reference: 'R-1', on: day('2026-12-09'), words: 'Clear' }, hrDecision: 'PROCEED' },
  degree: { required: true, verified: true, claimed: true },
  experience: { verifiedYears: 8, claimedYears: 8, companyMinimum: null, jobMinimum: null },
}
const keys = (f: StartFacts) => startWaitsOn(f).blocks.map((b) => b.key)

describe('decision 207: what a start waits on', () => {
  it('a person with Section 1, a decided background check, a verified degree and 7 verified years may start', () => {
    expect(keys(cleared)).toEqual([])
  })
  it('a start is refused without I-9 Section 1 by the first day', () => {
    const r = startWaitsOn({ ...cleared, i9: { section1On: null, section2On: null } })
    expect(r.blocks.map((b) => b.key)).toEqual(['I9_SECTION_1'])
    expect(r.blocks[0].says).toBe('Priya Raman cannot start: Section 1 of Priya Raman’s I-9 is not on file. Get it on file, then activate.')
  })
  it('Section 2 not yet done does not stop a start inside its three business days', () => {
    expect(keys({ ...cleared, today: day('2026-12-16') })).toEqual([])
  })
  it('Section 2 is due three business days after the start date, skipping the weekend', () => {
    expect(section2DueBy(day('2026-12-14')).toISOString().slice(0, 10)).toBe('2026-12-17')
    expect(section2DueBy(day('2026-12-17')).toISOString().slice(0, 10)).toBe('2026-12-22')
  })
  // Decision 209, answer 6: Mon to Fri, federal holidays excluded; company holidays never extend it.
  it('a US federal holiday is not a business day for Section 2: a start on Wed Dec 23 is due Tue Dec 29, past Christmas', () => {
    expect(section2DueBy(day('2026-12-23')).toISOString().slice(0, 10)).toBe('2026-12-29')
  })
  it('a federal holiday on a Saturday is kept on the Friday before: a start on Wed Jul 1 2026 is due Tue Jul 7', () => {
    expect(section2DueBy(day('2026-07-01')).toISOString().slice(0, 10)).toBe('2026-07-07')
  })
  it('Thanksgiving is skipped: a start on Tue Nov 24 2026 is due Mon Nov 30', () => {
    expect(section2DueBy(day('2026-11-24')).toISOString().slice(0, 10)).toBe('2026-11-30')
  })
  it('a company holiday never extends the Section 2 deadline: the due day is read from the start date alone', () => {
    expect(section2DueBy.length).toBe(1)
    expect(section2DueBy(day('2026-12-14')).toISOString().slice(0, 10)).toBe('2026-12-17')
  })
  it('the nudge before a Section 2 deadline never lands on a federal holiday', () => {
    const n = nudgesFor({ ...cleared, startDate: day('2026-12-23'), today: day('2026-12-23') })
    expect(n[0].dueBy.toISOString().slice(0, 10)).toBe('2026-12-29')
    expect(n[0].nudgeOn.toISOString().slice(0, 10)).toBe('2026-12-28')
    const m = nudgesFor({ ...cleared, startDate: day('2026-11-24'), today: day('2026-11-24') })
    expect(m[0].nudgeOn.toISOString().slice(0, 10)).toBe('2026-11-27')
  })
  it('a lapsed Section 2 is a hard block and puts a card on the decision queue', () => {
    const r = startWaitsOn({ ...cleared, today: day('2026-12-18') })
    expect(r.blocks.map((b) => b.key)).toEqual(['I9_SECTION_2_LAPSED'])
    expect(r.card).toEqual({ key: 'I9_SECTION_2_LAPSED', says: 'Priya Raman: I-9 Section 2 was due Dec 17' })
  })
  it('Section 2 recorded on time leaves no block and no card', () => {
    const r = startWaitsOn({ ...cleared, today: day('2026-12-20'), i9: { section1On: day('2026-12-10'), section2On: day('2026-12-15') } })
    expect(r.blocks).toEqual([]); expect(r.card).toBeNull()
  })
  it('a nudge comes before the Section 2 deadline and never moves it', () => {
    const n = nudgesFor(cleared)
    expect(n.map((x) => x.key)).toEqual(['I9_SECTION_2'])
    expect(n[0].dueBy.toISOString().slice(0, 10)).toBe('2026-12-17')
    expect(n[0].nudgeOn.getTime()).toBeLessThan(n[0].dueBy.getTime())
    expect(section2DueBy(cleared.startDate).toISOString().slice(0, 10)).toBe('2026-12-17')
  })
  it('no background check is asked where the job does not require one', () => {
    expect(keys({ ...cleared, backgroundCheck: { mode: 'NOT_REQUIRED', verdict: null, hrDecision: null } })).toEqual([])
  })
  it('a required background check with no verdict stops the start', () => {
    const r = startWaitsOn({ ...cleared, backgroundCheck: { mode: 'PARALLEL', verdict: null, hrDecision: null } })
    expect(r.blocks[0].says).toBe('Priya Raman cannot start: Priya Raman’s background check result is not on file. Get it on file, then activate.')
  })
  it('a verdict HR has not decided on reads "Result received, waiting on HR" and stops the start', () => {
    const r = startWaitsOn({ ...cleared, backgroundCheck: { ...cleared.backgroundCheck, hrDecision: null } })
    expect(r.blocks.map((b) => b.key)).toEqual(['BACKGROUND_CHECK_UNDECIDED'])
    expect(r.blocks[0].says).toContain('Result received, waiting on HR')
  })
  it('HR deciding not to proceed stops the start', () => {
    expect(keys({ ...cleared, backgroundCheck: { ...cleared.backgroundCheck, hrDecision: 'DECLINE' } })).toEqual(['BACKGROUND_CHECK_DECLINED'])
  })
  it('in sequence mode the I-9 form issues only after the background check completes', () => {
    expect(i9FormMayIssue({ mode: 'SEQUENCE_AFTER_BGC', verdict: null, hrDecision: null })).toBe(false)
    expect(i9FormMayIssue(cleared.backgroundCheck)).toBe(true)
    expect(i9FormMayIssue({ mode: 'SEQUENCE_AFTER_BGC', verdict: cleared.backgroundCheck.verdict, hrDecision: null })).toBe(true)
    expect(i9FormMayIssue({ mode: 'NOT_REQUIRED', verdict: null, hrDecision: null })).toBe(true)
  })
  it('a degree she typed herself reads "Claimed, not verified" and stops the start', () => {
    const r = startWaitsOn({ ...cleared, degree: { required: true, verified: false, claimed: true } })
    expect(r.blocks[0].says).toBe('Priya Raman cannot start: Priya Raman’s degree is Claimed, not verified. Verify it, then activate.')
  })
  it('a job that asks no degree does not wait on one', () => {
    expect(keys({ ...cleared, degree: { required: false, verified: false, claimed: false } })).toEqual([])
  })
  it('the experience minimum is 7 years by default, the company sets it, and a job may only raise it', () => {
    expect(experienceMinimum({ companyMinimum: null, jobMinimum: null })).toBe(7)
    expect(experienceMinimum({ companyMinimum: 5, jobMinimum: null })).toBe(5)
    expect(experienceMinimum({ companyMinimum: 5, jobMinimum: 10 })).toBe(10)
    expect(experienceMinimum({ companyMinimum: 7, jobMinimum: 3 })).toBe(7)
  })
  it('claimed years do not count toward the minimum, only verified years', () => {
    const r = startWaitsOn({ ...cleared, experience: { verifiedYears: 4, claimedYears: 12, companyMinimum: null, jobMinimum: null } })
    expect(r.blocks[0].says).toBe('Priya Raman cannot start: 4 of the 7 years of experience this job needs are verified (12 claimed, not verified). Verify them, then activate.')
  })
  it('every missing item is named at once, one sentence each', () => {
    const r = startWaitsOn({ ...cleared, i9: { section1On: null, section2On: null }, degree: { required: true, verified: false, claimed: false }, experience: { verifiedYears: 0, claimedYears: 0, companyMinimum: null, jobMinimum: null } })
    expect(r.blocks.map((b) => b.key)).toEqual(['I9_SECTION_1', 'DEGREE', 'EXPERIENCE'])
    for (const b of r.blocks) expect(b.says.split('. ').length).toBeLessThanOrEqual(2)
  })
})
