import { describe, it, expect } from 'vitest'
import { readStartRule, BACKGROUND_CHECK_MODES, BACKGROUND_CHECK_CHOICES } from '@/app/api/requisitions/start-rule'
import { readStartFact } from '@/app/api/contracts/[id]/start-facts/read'
import { START_FACT_FIELDS, startFactBody, formsFor, type StartFactKind } from '@/app/dashboard/contracts/start-facts-form'
import { viewBefore } from '@/app/dashboard/contracts/activate-view'

const TODAY = new Date('2026-12-10T12:00:00Z')

describe('decision 207: the job form’s background check field', () => {
  it('each of the three choices the form offers is accepted by the raise', () => {
    for (const c of BACKGROUND_CHECK_CHOICES) expect(readStartRule({ backgroundCheckMode: c.value })).toMatchObject({ ok: true, value: { backgroundCheckMode: c.value } })
  })
  it('the form offers exactly the choices the raise accepts', () => {
    expect(BACKGROUND_CHECK_CHOICES.map((c) => c.value)).toEqual([...BACKGROUND_CHECK_MODES])
  })
  it('no choice sent reads as not required', () => {
    expect(readStartRule({})).toMatchObject({ ok: true, value: { backgroundCheckMode: 'NOT_REQUIRED', minExperienceYears: null } })
  })
  it('a choice the form does not offer is refused in a sentence on the field', () => {
    expect(readStartRule({ backgroundCheckMode: 'SOMETIMES' })).toMatchObject({ ok: false, field: 'backgroundCheckMode' })
  })
})

describe('decision 207: the job form’s minimum years field', () => {
  it('a whole number of years is kept', () => {
    expect(readStartRule({ minExperienceYears: 9 })).toMatchObject({ ok: true, value: { minExperienceYears: 9 } })
  })
  it('empty reads as the company minimum', () => {
    expect(readStartRule({ minExperienceYears: '' })).toMatchObject({ ok: true, value: { minExperienceYears: null } })
  })
  it('a part year or a negative number is refused in a sentence on the field', () => {
    expect(readStartRule({ minExperienceYears: 2.5 })).toMatchObject({ ok: false, field: 'minExperienceYears' })
    expect(readStartRule({ minExperienceYears: -1 })).toMatchObject({ ok: false, field: 'minExperienceYears' })
  })
})

describe('decision 207: the I-9 section date fields', () => {
  it('Section 1 alone is recorded, with Section 2 left for its three business days', () => {
    expect(readStartFact(startFactBody('I9_SECTIONS', { section1On: '2026-12-09' }), TODAY)).toMatchObject({ ok: true, section2On: null })
  })
  it('both sections are recorded together', () => {
    const r = readStartFact(startFactBody('I9_SECTIONS', { section1On: '2026-12-09', section2On: '2026-12-10' }), TODAY)
    expect(r).toMatchObject({ ok: true, kind: 'I9_SECTIONS' })
  })
  it('no Section 1 day is refused on the Section 1 field', () => {
    expect(readStartFact(startFactBody('I9_SECTIONS', {}), TODAY)).toMatchObject({ ok: false, field: 'section1On' })
  })
  it('a Section 1 day that has not happened yet is refused', () => {
    expect(readStartFact(startFactBody('I9_SECTIONS', { section1On: '2026-12-11' }), TODAY)).toMatchObject({ ok: false, field: 'section1On' })
  })
  it('Section 2 before Section 1 is refused on the Section 2 field', () => {
    expect(readStartFact(startFactBody('I9_SECTIONS', { section1On: '2026-12-09', section2On: '2026-12-08' }), TODAY)).toMatchObject({ ok: false, field: 'section2On' })
  })
})

describe('decision 207: HR’s decision field on a background check result', () => {
  it('go ahead and do not go ahead are both recorded', () => {
    expect(readStartFact(startFactBody('BGC_DECISION', { decision: 'PROCEED' }), TODAY)).toMatchObject({ ok: true, decision: 'PROCEED' })
    expect(readStartFact(startFactBody('BGC_DECISION', { decision: 'DECLINE' }), TODAY)).toMatchObject({ ok: true, decision: 'DECLINE' })
  })
  it('no choice is refused on the decision field', () => {
    expect(readStartFact(startFactBody('BGC_DECISION', {}), TODAY)).toMatchObject({ ok: false, field: 'decision' })
  })
})

describe('decision 207: the verified experience fields', () => {
  it('verified years are recorded, with the claimed years beside them', () => {
    expect(readStartFact(startFactBody('EXPERIENCE', { verifiedYears: '8', claimedYears: '10' }), TODAY)).toMatchObject({ ok: true, verifiedYears: 8, claimedYears: 10 })
  })
  it('claimed years are optional', () => {
    expect(readStartFact(startFactBody('EXPERIENCE', { verifiedYears: '8' }), TODAY)).toMatchObject({ ok: true, claimedYears: null })
  })
  it('no verified years is refused on the verified years field', () => {
    expect(readStartFact(startFactBody('EXPERIENCE', {}), TODAY)).toMatchObject({ ok: false, field: 'verifiedYears' })
  })
})

describe('every question the start-facts route asks, its screen has a field for', () => {
  const FILLED: Record<string, string> = { section1On: '2026-12-09', section2On: '2026-12-10', decision: 'PROCEED', verifiedYears: '7', claimedYears: '9' }
  const KINDS = Object.keys(START_FACT_FIELDS) as StartFactKind[]
  it('each form, filled in as drawn and posted as drawn, is accepted by the route', () => {
    for (const k of KINDS) expect(readStartFact(startFactBody(k, FILLED), TODAY).ok, k).toBe(true)
  })
  it('every field the route refuses without is a field the screen draws', () => {
    for (const k of KINDS) {
      const drawn = START_FACT_FIELDS[k].map((f) => f.key)
      for (const f of START_FACT_FIELDS[k].filter((x) => !x.optional)) {
        const r = readStartFact(startFactBody(k, { ...FILLED, [f.key]: '' }), TODAY)
        expect(r.ok, `${k} without ${f.key}`).toBe(false)
        if (!r.ok) expect(drawn).toContain(r.field)
      }
    }
  })
  it('the Activate panel draws the form that answers each start-rule block, and none for a degree', () => {
    expect(formsFor(['I9_SECTION_1', 'I9_SECTION_2_LAPSED', 'BACKGROUND_CHECK_UNDECIDED', 'EXPERIENCE', 'DEGREE'])).toEqual(['I9_SECTIONS', 'BGC_DECISION', 'EXPERIENCE'])
    const v = viewBefore({ may: true, state: 'DRAFT', says: null, terms: null, papers: { outcome: 'BLOCK', says: 'Held.', fix: null, startRule: ['EXPERIENCE'] } })
    expect(v.forms).toEqual(['EXPERIENCE'])
  })
})
