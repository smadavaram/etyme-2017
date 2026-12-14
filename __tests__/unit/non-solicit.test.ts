import { describe, it, expect } from 'vitest'
import { nonSolicitApplies, nonSolicitOpen, nonSolicitTerms, nameBeforeAccept, readNonSolicitMonths, nonSolicitWarning, workStateCode, nonSolicitStateSuggestion } from '@/lib/non-solicit'

describe('the non-solicit on a hop across business layers (decision 215)', () => {
  it('fires on a hop up to a firm with no relationship with her, never inside one firm or where the firm holds her', () => {
    expect(nonSolicitApplies({ fromCompanyId: 'a', toCompanyId: 'b', receiverHoldsHer: false })).toBe(true)
    expect(nonSolicitApplies({ fromCompanyId: 'a', toCompanyId: 'b', receiverHoldsHer: true })).toBe(false)
    expect(nonSolicitApplies({ fromCompanyId: 'a', toCompanyId: 'a', receiverHoldsHer: false })).toBe(false)
  })

  it('is open until the receiving firm accepts', () => {
    expect(nonSolicitOpen({ nonSolicitRequired: true, nonSolicitAcceptedAt: null })).toBe(true)
    expect(nonSolicitOpen({ nonSolicitRequired: true, nonSolicitAcceptedAt: new Date() })).toBe(false)
    expect(nonSolicitOpen({ nonSolicitRequired: false, nonSolicitAcceptedAt: null })).toBe(false)
  })

  it('protects the firm that sent her, in plain words, and masks her name until accepted', () => {
    expect(nonSolicitTerms('Example Staffing')).toContain('except through Example Staffing')
    expect(nameBeforeAccept({ nonSolicitRequired: true, nonSolicitAcceptedAt: null }, 'Jo Doe', 'Example Staffing')).toBe('A consultant at Example Staffing')
    expect(nameBeforeAccept({ nonSolicitRequired: true, nonSolicitAcceptedAt: new Date() }, 'Jo Doe', 'Example Staffing')).toBe('Jo Doe')
  })

  it('lasts 12 months unless the firm sets another whole number of months, with no upper limit, or no end date', () => {
    expect(nonSolicitTerms('Example Staffing')).toContain('for 12 months from the day it was sent')
    expect(nonSolicitTerms('Example Staffing', 1)).toContain('for 1 month from the day it was sent')
    expect(nonSolicitTerms('Example Staffing', 18)).toContain('for 18 months')
    expect(readNonSolicitMonths(18)).toEqual({ ok: true, months: 18 })
    expect(readNonSolicitMonths('6')).toEqual({ ok: true, months: 6 })
    expect(readNonSolicitMonths(240)).toEqual({ ok: true, months: 240 })
    expect(readNonSolicitMonths(null)).toEqual({ ok: true, months: null })
    expect(readNonSolicitMonths('none')).toEqual({ ok: true, months: null })
    expect(nonSolicitTerms('Example Staffing', null)).toContain('except through Example Staffing, with no end date.')
    for (const bad of [0, -3, 2.5, 'x', undefined]) expect(readNonSolicitMonths(bad).ok).toBe(false)
  })

  it('warns past 24 months and never before', () => {
    expect(nonSolicitWarning(24)).toBeNull()
    expect(nonSolicitWarning(25)).toContain('For your information only: some states limit how long they will enforce')
    // Information, never a nudge to shorten it (Sharath, 2026-12-13).
    expect(nonSolicitWarning(60)).toContain('runs 60 months, as you set it')
    expect(nonSolicitWarning(60)).not.toMatch(/consider|shorten|reduce|recommend|should/i)
    expect(nonSolicitWarning(null)).toContain('has no end date, as you set it')
  })

  it('suggests, never blocks, where the work is in a state that may not enforce it', () => {
    expect(workStateCode('CA', null)).toBe('CA')
    expect(workStateCode(null, 'Fresno, California')).toBe('CA')
    expect(workStateCode(null, 'Tulsa, OK')).toBe('OK')
    expect(workStateCode(null, 'Beaverton, OR')).toBe('OR')
    expect(workStateCode(null, 'Remote')).toBeNull()
    // A remote job reads the candidate's home state; the job's own state wins when it has one.
    expect(workStateCode(null, 'Remote', 'Oakland, CA')).toBe('CA')
    expect(workStateCode(null, null, 'Fargo, North Dakota')).toBe('ND')
    expect(workStateCode(null, 'Beaverton, OR', 'Oakland, CA')).toBe('OR')
    expect(workStateCode(null, 'Remote', 'Oakland')).toBeNull()
    expect(nonSolicitStateSuggestion('OR')).toBeNull()
    expect(nonSolicitStateSuggestion(null)).toBeNull()
    const ca = nonSolicitStateSuggestion('CA', 2)!
    expect(ca).toMatch(/^Suggestion: 2 submissions of yours/)
    expect(ca).toContain('Nothing changes unless you change it.')
    expect(nonSolicitStateSuggestion('ND')).toContain('North Dakota')
  })
})
