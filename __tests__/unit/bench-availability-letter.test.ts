/**
 * The "Who is available" letter from the Bench (D-005): the pure rules.
 */
import { describe, it, expect } from 'vitest'
import {
  FIRMS_ONLY_SAYS, benchAudienceRefusal, benchLines, benchWordsRefusal, emptyBenchSays, personInAudience,
} from '@/lib/outreach/bench-letter-rules'

const today = new Date('2026-12-02T12:00:00Z')
const p = (name: string, skills: string[], shown = true) => ({ personId: name, name, skills, shown })

describe('the audience of a bench letter is firms only', () => {
  it('a letter to customers or suppliers is let through to the audience builder', () => {
    for (const a of ['ALL_CUSTOMERS', 'DORMANT_CUSTOMERS', 'ALL_SUPPLIERS', 'DORMANT_SUPPLIERS']) expect(benchAudienceRefusal({ audience: a })).toBeNull()
  })
  it('a person named in the audience is refused in one sentence that says firms only', () => {
    for (const f of ['personId', 'personIds', 'people', 'candidateIds', 'consultantIds', 'to']) {
      expect(benchAudienceRefusal({ audience: 'ALL_CUSTOMERS', [f]: ['p1'] })).toEqual({ field: f, says: FIRMS_ONLY_SAYS })
    }
  })
  it('an audience of candidates is refused in the same sentence', () => {
    expect(benchAudienceRefusal({ audience: 'CANDIDATES' })).toEqual({ field: 'audience', says: FIRMS_ONLY_SAYS })
  })
  it('an ask with no audience says to choose which firms', () => {
    expect(benchAudienceRefusal({})?.says).toMatch(/Choose which firms/)
  })
  it('a recipient who is a person on the bench, or a row written the way a candidate letter is, is refused', () => {
    const bench = new Set(['person-1'])
    expect(personInAudience([{ contactId: 'c1', atCompanyId: 'co1' }], bench)).toBeNull()
    expect(personInAudience([{ contactId: 'person-1', atCompanyId: 'co1' }], bench)).toBe(FIRMS_ONLY_SAYS)
    expect(personInAudience([{ contactId: 'x', atCompanyId: 'x' }], bench)).toBe(FIRMS_ONLY_SAYS)
  })
})

describe('the letter is built from today’s bench', () => {
  it('each line is skills and available now, grouped where two people read the same', () => {
    const out = benchLines([p('Asha Rao', ['Spark', 'SQL']), p('Ben Ode', ['Spark', 'SQL']), p('Cy Lu', ['Java'])], today)
    expect(out.lines).toEqual([
      { skills: 'Spark, SQL (2 people)', availability: 'available now' },
      { skills: 'Java', availability: 'available now' },
    ])
    expect(out.shown).toBe(3)
  })
  it('somebody kept to the firm is not in the letter, and is counted as kept', () => {
    const out = benchLines([p('Asha Rao', ['Spark']), p('Dee Kept', ['Go'], false)], today)
    expect(out.lines.map((l) => l.skills)).toEqual(['Spark'])
    expect(out.kept).toBe(1)
  })
  it('no line carries a name or a rate', () => {
    const out = benchLines([p('Asha Rao', ['Spark'])], today)
    expect(JSON.stringify(out.lines)).not.toMatch(/Asha|Rao|\$|rate/i)
  })
  it('an empty bench says there is nobody to write about', () => {
    expect(emptyBenchSays(0, 0)).toMatch(/Nobody is on your bench today/)
  })
  it('a bench where everybody is kept to the firm says so and names the yes it waits on', () => {
    expect(emptyBenchSays(2, 2)).toMatch(/All 2 people .* kept to your firm.*said yes to being shown/)
    expect(emptyBenchSays(2, 1)).toBeNull()
  })
})

describe('the words a person edits', () => {
  it('a rate typed into the letter is refused', () => {
    expect(benchWordsRefusal('Two engineers at $90/hr', [])).toMatch(/Take the rate out/)
  })
  it('the name of somebody on today’s bench typed into the letter is refused', () => {
    expect(benchWordsRefusal('Asha is free now.', ['Asha Rao'])).toMatch(/Take the person’s name out/)
    expect(benchWordsRefusal('Spark engineer, Rao, free now.', ['Asha Rao'])).toMatch(/name out/)
  })
  it('a skill that only contains a name inside a word is not refused', () => {
    expect(benchWordsRefusal('Ruby on Rails, available now.', ['Al Ru'])).toBeNull()
  })
})
