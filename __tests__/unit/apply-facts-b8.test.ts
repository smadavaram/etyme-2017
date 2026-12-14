import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { APPLY_FIELDS, applicationWords, readApplyFacts } from '@/lib/public-site/board'

/**
 * Parity B8: Apply on a tenant's job board may carry the day she can
 * start, the rate she expects with its currency, her years and the work
 * type. All optional; a wrong one is named, never dropped.
 */

describe('readApplyFacts', () => {
  it('blank fields are left out, and nothing is required', () => {
    expect(readApplyFacts({})).toEqual({ ok: true, facts: {} })
    expect(readApplyFacts({ availableFrom: '', expectedRate: ' ', years: '', workType: '' })).toEqual({ ok: true, facts: {} })
  })

  it('reads each fact', () => {
    const r = readApplyFacts({ availableFrom: '2027-01-04', expectedRate: '$85.50', currency: 'cad', years: 0, workType: 'hybrid' })
    expect(r).toEqual({ ok: true, facts: { availableFrom: '2027-01-04', expectedRate: { perHour: 85.5, currency: 'CAD' }, years: 0, workType: 'HYBRID' } })
  })

  it('a rate with no currency is in US dollars', () => {
    const r = readApplyFacts({ expectedRate: '70' })
    expect(r.ok && r.facts.expectedRate).toEqual({ perHour: 70, currency: 'USD' })
  })

  it('names the field she filled wrongly', () => {
    const field = (b: Record<string, unknown>) => { const r = readApplyFacts(b); return r.ok ? null : r.field }
    expect(field({ availableFrom: '2027-02-30' })).toBe('availableFrom')
    expect(field({ availableFrom: 'soon' })).toBe('availableFrom')
    expect(field({ expectedRate: '-5' })).toBe('expectedRate')
    expect(field({ expectedRate: 'lots' })).toBe('expectedRate')
    expect(field({ expectedRate: '80', currency: 'XYZ' })).toBe('currency')
    expect(field({ years: '61' })).toBe('years')
    expect(field({ years: '3.5' })).toBe('years')
    expect(field({ workType: 'MOON' })).toBe('workType')
  })
})

describe('applicationWords', () => {
  it('the job alone reads as before', () => {
    expect(applicationWords('Java developer', {})).toBe('Applied for Java developer.')
  })
  it('each fact is its own plain sentence', () => {
    expect(applicationWords('Java developer', { availableFrom: '2027-01-04', expectedRate: { perHour: 85, currency: 'USD' }, years: 1, workType: 'ONSITE' }))
      .toBe('Applied for Java developer. Available from 2027-01-04. Expects 85 USD an hour. 1 year of experience. Wants on site work.')
    expect(applicationWords('X', { workType: 'ANY' })).toBe('Applied for X. Open to any work type.')
  })
})

describe('the form and the route agree (contract)', () => {
  const root = process.cwd()
  const form = readFileSync(join(root, 'src/app/site/[slug]/board-forms.tsx'), 'utf8')
  const route = readFileSync(join(root, 'src/app/api/site/[slug]/apply/route.ts'), 'utf8')

  it('the form sends every field the route reads, by the one shared list', () => {
    for (const k of Object.keys(APPLY_FIELDS)) expect(form).toContain(`[APPLY_FIELDS.${k}]`)
  })
  it('the route reads them with the same reader and writes them to the application', () => {
    expect(route).toContain('readApplyFacts(body)')
    expect(route).toContain('applicationWords(job.title, facts.facts)')
  })
})
