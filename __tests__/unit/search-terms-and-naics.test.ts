import { describe, it, expect } from 'vitest'
import {
  NAICS_TITLES, cleanIndustries, cleanNaics, cleanSearchTerms, isNaicsCode, naicsInCommon, naicsSays,
} from '@/lib/naics'
import {
  READ_FIELDS, READ_FIELD_LABELS, RESUME_READ_SYSTEM, cardLines, confirmedBody, confirmedFrom, parseReading,
} from '@/lib/candidate-onboarding/resume-reading'
import { firmViewPatch } from '@/lib/consultant-portfolio/firm-view'

/**
 * Duet package 5 (decision 212): search terms, NAICS codes and industries
 * served. A code names the nature of the work, never the client's industry;
 * the model suggests, and a person confirms each code on the card before it
 * is written.
 */

describe('a NAICS code is one the list knows, with its official title', () => {
  it('a code on the list reads as its number and its 2022 title', () => {
    expect(naicsSays('541512')).toBe('541512 Computer Systems Design Services')
    expect(naicsSays('561320')).toBe('561320 Temporary Help Services')
  })

  it('a code not on the list has no title and is never kept, rather than written with a title nobody checked', () => {
    expect(isNaicsCode('622110')).toBe(false)
    expect(naicsSays('999999')).toBeNull()
    expect(cleanNaics(['541512', '999999', 'hospital', '622110'])).toEqual(['541512'])
  })

  it('codes are kept once each, in the order given, at most six, and a number reads as its digits', () => {
    expect(cleanNaics([541511, '541512', '541512', ' 541519 '])).toEqual(['541511', '541512', '541519'])
    const many = Object.keys(NAICS_TITLES)
    expect(cleanNaics(many)).toHaveLength(6)
  })

  it('every code on the list is six digits and every title is written out', () => {
    for (const [code, title] of Object.entries(NAICS_TITLES)) {
      expect(code).toMatch(/^\d{6}$/)
      expect(title.trim().length).toBeGreaterThan(5)
    }
  })
})

describe('search terms and industries served are kept as a person typed them', () => {
  it('a comma-separated line becomes terms, trimmed, each once whatever its case', () => {
    expect(cleanSearchTerms('SAP FICO, S/4HANA,  sap fico ,Business Analyst')).toEqual(['SAP FICO', 'S/4HANA', 'Business Analyst'])
  })

  it('a list keeps only words, never anything else, and no term runs past sixty letters', () => {
    expect(cleanSearchTerms(['Snowflake', 7, null, '', 'x'.repeat(90)])).toEqual(['Snowflake', 'x'.repeat(60)])
  })

  it('at most forty search terms and ten industries are kept', () => {
    expect(cleanSearchTerms(Array.from({ length: 50 }, (_, i) => `term ${i}`))).toHaveLength(40)
    expect(cleanIndustries(Array.from({ length: 15 }, (_, i) => `industry ${i}`))).toHaveLength(10)
  })

  it('industries served are where the work was done, kept apart from the code', () => {
    expect(cleanIndustries('Healthcare, Banking, healthcare')).toEqual(['Healthcare', 'Banking'])
  })
})

describe('a job’s codes match a candidate who holds them', () => {
  it('the codes they share are the job’s, in the job’s order', () => {
    expect(naicsInCommon(['541512', '541511'], ['541511', '561320', '541512'])).toEqual(['541512', '541511'])
  })
  it('a job with no code shares none with anybody', () => {
    expect(naicsInCommon([], ['541512'])).toEqual([])
  })
})

describe('the résumé reading suggests codes, industries and search terms for a person to confirm', () => {
  it('the reading asks the model for the code of the nature of the work, never the client’s industry, and for industries served apart', () => {
    expect(RESUME_READ_SYSTEM).toMatch(/naicsCodes/)
    expect(RESUME_READ_SYSTEM).toMatch(/nature of the work/i)
    expect(RESUME_READ_SYSTEM).toMatch(/industriesServed/)
    expect(RESUME_READ_SYSTEM).toMatch(/searchTerms/)
    for (const code of Object.keys(NAICS_TITLES)) expect(RESUME_READ_SYSTEM).toContain(code)
  })

  it('the three new fields are on the card, each with its own label', () => {
    expect(READ_FIELDS).toEqual(expect.arrayContaining(['searchTerms', 'naicsCodes', 'industriesServed']))
    expect(READ_FIELD_LABELS.searchTerms).toBe('Search terms')
    expect(READ_FIELD_LABELS.naicsCodes).toBe('NAICS code')
    expect(READ_FIELD_LABELS.industriesServed).toBe('Industries served')
  })

  it('a code the model made up, or one off the list, is dropped from the suggestion', () => {
    const p = parseReading(JSON.stringify({ naicsCodes: ['541512', '622110', '123456'], industriesServed: ['Healthcare'], searchTerms: 'SAP FICO, BRIM' }))
    expect(p.naicsCodes).toEqual(['541512'])
    expect(p.industriesServed).toEqual(['Healthcare'])
    expect(p.searchTerms).toEqual(['SAP FICO', 'BRIM'])
  })

  it('a reading with no code the list knows suggests no code at all', () => {
    expect(parseReading(JSON.stringify({ naicsCodes: ['622110'] })).naicsCodes).toBeUndefined()
  })

  it('each suggested code is its own line on the card, with its title, so a person ticks each one', () => {
    const lines = cardLines({ skills: ['SAP'], naicsCodes: ['541512', '541511'] })
    expect(lines.map((l) => l.key)).toEqual(['skills', 'naics:541512', 'naics:541511'])
    expect(lines.find((l) => l.key === 'naics:541512')!.text).toBe('541512 Computer Systems Design Services')
    expect(lines.find((l) => l.key === 'naics:541512')!.label).toBe('NAICS code')
  })

  it('only the codes a person ticked are sent to be written, and an unticked field is left out', () => {
    const proposal = { skills: ['SAP'], naicsCodes: ['541512', '541511'], industriesServed: ['Healthcare'] }
    expect(confirmedFrom(proposal, new Set(['naics:541511', 'industriesServed']))).toEqual({ naicsCodes: ['541511'], industriesServed: ['Healthcare'] })
    expect(confirmedFrom(proposal, new Set(['skills']))).toEqual({ skills: ['SAP'] })
  })

  it('the save keeps only listed codes, whatever the browser sent', () => {
    const r = confirmedBody({ confirmed: { naicsCodes: ['541512', '622110'] } })
    expect(r).toEqual({ ok: true, data: { naicsCodes: ['541512'] } })
  })
})

describe('a firm’s own copy keeps its search terms, codes and industries apart from hers', () => {
  it('the firm’s listing takes the confirmed terms, codes and industries into its own fields', () => {
    expect(firmViewPatch({ searchTerms: ['SAP FICO'], naicsCodes: ['541512'], industriesServed: ['Healthcare'] })).toEqual({
      firmSearchTerms: ['SAP FICO'], firmNaicsCodes: ['541512'], firmIndustriesServed: ['Healthcare'],
    })
  })
})

describe('a person saves search terms, codes and industries in their own words', () => {
  it('saving a code on the list is the person confirming it, and the answer names it with its title', async () => {
    const { readTermsEdit, termsSavedSays } = await import('@/lib/naics')
    const r = readTermsEdit({ naicsCodes: '541512, 541511', searchTerms: 'SAP FICO, BRIM', industriesServed: ['Healthcare'] })
    expect(r).toEqual({ ok: true, data: { naicsCodes: ['541512', '541511'], searchTerms: ['SAP FICO', 'BRIM'], industriesServed: ['Healthcare'] } })
    if (!r.ok) return
    expect(termsSavedSays(r.data)).toEqual([
      'Search terms: SAP FICO, BRIM.',
      'NAICS: 541512 Computer Systems Design Services; 541511 Custom Computer Programming Services.',
      'Industries served: Healthcare.',
    ])
  })

  it('a typed code that is not on the list is refused by name, never dropped quietly', async () => {
    const { readTermsEdit } = await import('@/lib/naics')
    const r = readTermsEdit({ naicsCodes: ['541512', '622110'] })
    expect(r).toEqual({ ok: false, field: 'naicsCodes', says: "622110 is not a code on Etyme's NAICS list. Pick from the list, or leave the code out." })
  })

  it('more than six codes is refused, asking for the ones that say best what the work is', async () => {
    const { readTermsEdit, NAICS_TITLES } = await import('@/lib/naics')
    const r = readTermsEdit({ naicsCodes: Object.keys(NAICS_TITLES).slice(0, 7) })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.says).toMatch(/^At most 6 NAICS codes/)
  })

  it('an empty list clears the field and says so; a field not sent is left alone', async () => {
    const { readTermsEdit, termsSavedSays } = await import('@/lib/naics')
    const r = readTermsEdit({ naicsCodes: [] })
    expect(r).toEqual({ ok: true, data: { naicsCodes: [] } })
    if (r.ok) expect(termsSavedSays(r.data)).toEqual(['NAICS codes cleared.'])
    expect(readTermsEdit({})).toEqual({ ok: true, data: {} })
  })
})

// ── Matching: a job's code matches the people who hold it ──────────────
import { scoreDeterministic, type RequirementData, type CandidateData } from '@/lib/match-engine'

describe('a job’s NAICS code counts in the rules score (decision 212)', () => {
  const job = (naicsCodes?: string[]): RequirementData => ({
    id: 'r1', title: 'Data engineer', skills: ['SQL'], location: null, billMin: null, billMax: null,
    months: null, startDate: null, companyId: 'c1', naicsCodes,
  })
  const person = (id: string, naicsCodes?: string[]): CandidateData => ({
    consultantId: `k${id}`, personId: id, personName: id, headline: null, skills: ['SQL'], location: null,
    workAuth: null, rateFloor: null, availableFrom: null, listingCompanyId: 'c1', listingTier: 'OWN',
    listingRateMin: null, listingRateMax: null, confirmedAt: null, naicsCodes,
  })

  it('ranks the person who holds the job’s code above one who holds another', () => {
    const out = scoreDeterministic(job(['541511']), [person('other', ['541611']), person('holder', ['541511', '541512'])], 5)
    expect(out.map((r) => r.personId)).toEqual(['holder', 'other'])
    const f = out[0].factors.find((x) => x.label === 'Nature of Work')
    expect(f).toMatchObject({ value: 100, detail: 'Holds NAICS 541511' })
  })

  it('scores a person with no code on record in the middle, not as a miss', () => {
    const out = scoreDeterministic(job(['541511']), [person('none')], 5)
    expect(out[0].factors.find((x) => x.label === 'Nature of Work')).toMatchObject({ value: 50, detail: 'No NAICS code on record' })
  })

  it('adds nothing when the job names no code, so its score is as before', () => {
    const withNone = scoreDeterministic(job([]), [person('a', ['541511'])], 5)[0]
    const without = scoreDeterministic(job(undefined), [person('a', ['541511'])], 5)[0]
    expect(withNone.factors.some((x) => x.label === 'Nature of Work')).toBe(false)
    expect(withNone.score).toBe(without.score)
  })
})
