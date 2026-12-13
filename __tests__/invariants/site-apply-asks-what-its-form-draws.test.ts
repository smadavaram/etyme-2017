import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  APPLY_CURRENCIES, APPLY_FIELDS, APPLY_WORK_TYPES, MOST_RATE, MOST_YEARS,
  applyBody, applyDetailSays, blankApply, readApply, type ApplyForm,
} from '@/lib/public-site/apply-body'
import { CURRENCIES } from '@/lib/setup-steps'
import { WORK_TYPES } from '@/lib/candidate-onboarding/profile-entries'
import { BOARD_COPY } from '@/lib/public-site/board'

/**
 * Legacy parity B8: Apply on a firm's public job asks, beside her name and
 * email, when she can start, the rate she expects, her years and her work
 * type. The contract between the form and its route, and one sentence per
 * field for what the route does with it.
 */

const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const ROUTE = src('src/app/api/site/[slug]/apply/route.ts')
const FORM = src('src/app/site/[slug]/board-forms.tsx')
const STORE = src('src/lib/page-asks.ts')
const QUESTIONS = src('src/app/dashboard/page-asks/page.tsx')
const TODAY = new Date('2026-12-13T12:00:00Z')

const routeReads = new Set([
  ...[...ROUTE.matchAll(/str\('([a-zA-Z_]+)'\)/g)].map((m) => m[1]),
  ...[...ROUTE.matchAll(/body\??\.([a-zA-Z]+)/g)].map((m) => m[1]),
])
// What the page adds to every public form on its own: the hidden trap and the time it took to fill in.
const ADDED_BY_THE_PAGE = ['company_website', 'filledInMs']
const filled: ApplyForm = {
  name: 'Lee Applicant', email: 'lee@apply.example', availableFrom: '2027-01-15', expectedRate: '85.50',
  rateCurrency: 'USD', yearsTotal: '12', yearsRelevant: '7', workType: 'REMOTE',
}
const detail = (body: Record<string, unknown>) => {
  const r = readApply(body, TODAY)
  if (!r.ok) throw new Error(r.says)
  return r.detail
}

describe('every question the public apply route asks, the apply form has a field for', () => {
  it('every field the route reads is one the form sends', () => {
    const sent = new Set([...Object.keys(applyBody(filled, 'job-1', true)), ...ADDED_BY_THE_PAGE])
    expect([...routeReads].filter((f) => !sent.has(f))).toEqual([])
  })
  it('every field the form sends is one the route reads', () => {
    expect(Object.keys(applyBody(filled, 'job-1', true)).filter((f) => !routeReads.has(f))).toEqual([])
  })
  it('the form sends through the one body and draws its fields from the one list', () => {
    expect(FORM).toContain('send(applyBody(form, job.id, consent))')
    expect(FORM).toMatch(/APPLY_FIELDS\.map/)
  })
  for (const f of APPLY_FIELDS) {
    it(`the form draws the field labeled ${f.label} and sends it as ${f.key}`, () => {
      expect(FORM).toMatch(new RegExp(`\\b${f.key}: \\{ type: '(text|date|pick)'`))
      expect(applyBody(filled, 'job-1', true)).toHaveProperty(f.key, filled[f.key])
    })
  }
  it('only her name and email are needed: every new answer is marked optional on the form', () => {
    expect(APPLY_FIELDS.filter((f) => f.needed).map((f) => f.key)).toEqual(['name', 'email'])
    expect(FORM).toContain("{label}{needed ? '' : ' (optional)'}")
    expect(readApply({}, TODAY)).toEqual({
      ok: true,
      detail: { availableFrom: null, expectedRateCents: null, expectedRateCurrency: null, yearsTotal: null, yearsRelevant: null, workType: null },
    })
  })
  it('the form says who reads the optional answers', () => {
    expect(BOARD_COPY.applyOptional('Board Walk Staffing')).toMatch(/goes to Board Walk Staffing with this application, as your own answer/)
    expect(FORM).toContain('BOARD_COPY.applyOptional(firm)')
  })
  it('a blank form starts in dollars with nothing else filled', () => {
    expect(blankApply()).toEqual({ name: '', email: '', availableFrom: '', expectedRate: '', rateCurrency: 'USD', yearsTotal: '', yearsRelevant: '', workType: '' })
  })
})

describe('what the route does with each answer', () => {
  it('the day she can start is kept as that day', () => {
    expect(detail({ availableFrom: '2027-01-15' }).availableFrom?.toISOString()).toBe('2027-01-15T00:00:00.000Z')
  })
  it('a start day that is not a date, has passed, or is more than two years away is refused', () => {
    expect(readApply({ availableFrom: 'January' }, TODAY)).toMatchObject({ ok: false, field: 'availableFrom' })
    expect(readApply({ availableFrom: '2027-02-30' }, TODAY)).toMatchObject({ ok: false, field: 'availableFrom' })
    expect(readApply({ availableFrom: '2026-12-01' }, TODAY)).toMatchObject({ ok: false, field: 'availableFrom' })
    expect(readApply({ availableFrom: '2029-06-01' }, TODAY)).toMatchObject({ ok: false, field: 'availableFrom' })
    expect(readApply({ availableFrom: '2026-12-13' }, TODAY).ok).toBe(true)
  })
  it('the rate she expects is kept in cents with its currency', () => {
    expect(detail({ expectedRate: '85.50', rateCurrency: 'CAD' })).toMatchObject({ expectedRateCents: 8550, expectedRateCurrency: 'CAD' })
    expect(detail({ expectedRate: '1,200' })).toMatchObject({ expectedRateCents: 120000, expectedRateCurrency: 'USD' })
  })
  it('a rate that is not a number, is zero, or is past the limit is refused', () => {
    expect(readApply({ expectedRate: 'eighty' }, TODAY)).toMatchObject({ ok: false, field: 'expectedRate' })
    expect(readApply({ expectedRate: '0' }, TODAY)).toMatchObject({ ok: false, field: 'expectedRate' })
    expect(readApply({ expectedRate: '-5' }, TODAY)).toMatchObject({ ok: false, field: 'expectedRate' })
    expect(readApply({ expectedRate: String(MOST_RATE + 1) }, TODAY)).toMatchObject({ ok: false, field: 'expectedRate' })
  })
  it('a currency is kept only with a rate, and only one the menu offers', () => {
    expect(detail({ rateCurrency: 'USD' })).toMatchObject({ expectedRateCents: null, expectedRateCurrency: null })
    expect(readApply({ expectedRate: '85', rateCurrency: 'XXX' }, TODAY)).toMatchObject({ ok: false, field: 'rateCurrency' })
  })
  it('the currencies the form offers are the ones setup offers a company', () => {
    expect([...APPLY_CURRENCIES]).toEqual([...CURRENCIES])
  })
  it('her years of experience are kept as a whole number', () => {
    expect(detail({ yearsTotal: '12' }).yearsTotal).toBe(12)
    expect(detail({ yearsTotal: '0' }).yearsTotal).toBe(0)
    expect(readApply({ yearsTotal: '12.5' }, TODAY)).toMatchObject({ ok: false, field: 'yearsTotal' })
    expect(readApply({ yearsTotal: String(MOST_YEARS + 1) }, TODAY)).toMatchObject({ ok: false, field: 'yearsTotal' })
  })
  it('her years in this kind of work are kept, and cannot be more than her years of experience', () => {
    expect(detail({ yearsTotal: '12', yearsRelevant: '7' }).yearsRelevant).toBe(7)
    expect(detail({ yearsRelevant: '7' }).yearsRelevant).toBe(7)
    expect(readApply({ yearsTotal: '5', yearsRelevant: '7' }, TODAY)).toMatchObject({ ok: false, field: 'yearsRelevant' })
    expect(readApply({ yearsRelevant: 'many' }, TODAY)).toMatchObject({ ok: false, field: 'yearsRelevant' })
  })
  it('her work type is one of the three her profile offers', () => {
    expect([...APPLY_WORK_TYPES]).toEqual([...WORK_TYPES])
    expect(detail({ workType: 'hybrid' }).workType).toBe('HYBRID')
    expect(readApply({ workType: 'anywhere' }, TODAY)).toMatchObject({ ok: false, field: 'workType' })
  })
  it('a wrong answer is refused before anything is written', () => {
    expect(ROUTE.indexOf('readApply(')).toBeGreaterThan(-1)
    expect(ROUTE.indexOf('readApply(')).toBeLessThan(ROUTE.indexOf('writePageAsk('))
    expect(ROUTE).toContain('...more.detail,')
  })
})

describe('what the firm reads on the application', () => {
  const fmt = { day: (d: Date) => d.toISOString().slice(0, 10), money: (cents: number, currency: string) => `${currency} ${(cents / 100).toFixed(2)}` }
  it('each answer is one short line, in the order the form asks, and a blank answer is no line', () => {
    expect(applyDetailSays({ ...detail(filled), availableFrom: '2027-01-15T00:00:00.000Z' }, fmt)).toEqual([
      { label: 'Available from', value: '2027-01-15' },
      { label: 'Expected rate', value: 'USD 85.50 an hour' },
      { label: 'Experience', value: '12 years' },
      { label: 'In this kind of work', value: '7 years' },
      { label: 'Work type', value: 'Remote' },
    ])
    expect(applyDetailSays(detail({ yearsTotal: '1' }), fmt)).toEqual([{ label: 'Experience', value: '1 year' }])
    expect(applyDetailSays(detail({}), fmt)).toEqual([])
  })
  it('the store keeps and returns every answer, and a plain question carries none', () => {
    for (const col of ['availableFrom', 'expectedRateCents', 'expectedRateCurrency', 'yearsTotal', 'yearsRelevant', 'workType']) {
      expect(STORE, col).toMatch(new RegExp(`${col}: input\\.`))
      expect(STORE, col).toMatch(new RegExp(`\\b${col}: true`))
    }
    expect(STORE).toContain('applied: r.requirementId && said')
  })
  it('the Questions screen prints them as the applicant’s own answers, not as anything checked', () => {
    expect(QUESTIONS).toContain('applyDetailSays(a.applied')
    expect(QUESTIONS).toContain('The applicant’s own answers. Nothing here is checked.')
  })
  it('the public page still prints no rate: the rate goes to the firm’s Questions only', () => {
    const view = src('src/app/site/[slug]/site-view.tsx')
    expect(view).not.toMatch(/expectedRate|applyDetailSays/)
  })
})
