/**
 * What an applicant tells the firm on Apply, beyond her name and address
 * (legacy parity B8): when she can start, the rate she expects, her years
 * of experience and where she works from.
 *
 * Every one is optional, and every one is her own statement: the firm
 * reads it on the application as what she said, never as something
 * checked. The form (`board-forms.tsx`) draws its fields from
 * `APPLY_FIELDS` and sends `applyBody`; the route reads `readApply`. So a
 * question the route asks is a field the form has, and the reverse.
 *
 * The public page still shows no rate: this is her answer going to the
 * firm, not anything the page prints.
 */
import { WORK_TYPES, type WorkType } from '@/lib/candidate-onboarding/profile-entries'

export const APPLY_FIELDS = [
  { key: 'name', label: 'Your name', needed: true },
  { key: 'email', label: 'Your email', needed: true },
  { key: 'availableFrom', label: 'Available from', needed: false },
  { key: 'expectedRate', label: 'Expected hourly rate', needed: false },
  { key: 'rateCurrency', label: 'Currency', needed: false },
  { key: 'yearsTotal', label: 'Years of experience', needed: false },
  { key: 'yearsRelevant', label: 'Years in this kind of work', needed: false },
  { key: 'workType', label: 'Work type', needed: false },
] as const
export type ApplyKey = (typeof APPLY_FIELDS)[number]['key']
export type ApplyForm = Record<ApplyKey, string>

/**
 * The currencies a rate can be given in: the ones setup offers a company
 * (`CURRENCIES` in lib/setup-steps), written out here so the public page
 * does not load the setup rules to draw one menu. A test holds the two equal.
 */
export const APPLY_CURRENCIES: readonly string[] = ['USD', 'GBP', 'INR', 'CAD', 'AUD', 'EUR', 'SGD', 'AED']
export const APPLY_WORK_TYPES = WORK_TYPES

export function blankApply(): ApplyForm {
  return { name: '', email: '', availableFrom: '', expectedRate: '', rateCurrency: 'USD', yearsTotal: '', yearsRelevant: '', workType: '' }
}

/** What the form posts: every field it draws, the job, and her own yes. */
export function applyBody(form: ApplyForm, requirementId: string, consent: boolean): Record<string, unknown> {
  return {
    requirementId,
    name: form.name,
    email: form.email,
    consent,
    availableFrom: form.availableFrom,
    expectedRate: form.expectedRate,
    rateCurrency: form.rateCurrency,
    yearsTotal: form.yearsTotal,
    yearsRelevant: form.yearsRelevant,
    workType: form.workType,
  }
}

export interface ApplyDetail {
  availableFrom: Date | null
  expectedRateCents: number | null
  expectedRateCurrency: string | null
  yearsTotal: number | null
  yearsRelevant: number | null
  workType: WorkType | null
}

export type ApplyRead = { ok: true; detail: ApplyDetail } | { ok: false; field: ApplyKey; says: string }

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '')

/** The highest hourly rate the form takes, in whole units of the currency. Above it is a typing slip. */
export const MOST_RATE = 10_000
/** The most years the form takes. */
export const MOST_YEARS = 60

function day(s: string): Date | null {
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return null
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]))
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? d : null
}

function years(s: string): number | null | 'wrong' {
  if (!s) return null
  if (!/^\d{1,2}$/.test(s)) return 'wrong'
  const n = Number(s)
  return n <= MOST_YEARS ? n : 'wrong'
}

/**
 * Her optional answers, read once. A blank answer is no answer. A wrong
 * one is refused in a sentence naming its field, and nothing is kept.
 */
export function readApply(body: Record<string, unknown>, today: Date = new Date()): ApplyRead {
  const no = (field: ApplyKey, says: string): ApplyRead => ({ ok: false, field, says })

  let availableFrom: Date | null = null
  const from = text(body.availableFrom)
  if (from) {
    availableFrom = day(from)
    if (!availableFrom) return no('availableFrom', 'Give the day you can start as a date, like 2027-01-15.')
    const yesterday = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - 1))
    const far = new Date(Date.UTC(today.getUTCFullYear() + 2, today.getUTCMonth(), today.getUTCDate()))
    if (availableFrom < yesterday) return no('availableFrom', 'The day you can start has passed. Give today or a later day.')
    if (availableFrom > far) return no('availableFrom', 'The day you can start is more than two years away. Check the year.')
  }

  let expectedRateCents: number | null = null
  let expectedRateCurrency: string | null = null
  const rate = text(body.expectedRate).replace(/,/g, '')
  if (rate) {
    if (!/^\d+(\.\d{1,2})?$/.test(rate)) return no('expectedRate', 'Give the hourly rate as a number, like 85 or 85.50.')
    const n = Number(rate)
    if (n <= 0) return no('expectedRate', 'The hourly rate is more than zero, or left blank.')
    if (n > MOST_RATE) return no('expectedRate', `An hourly rate above ${MOST_RATE.toLocaleString('en-US')} looks like a slip. Check the number.`)
    const currency = text(body.rateCurrency).toUpperCase() || 'USD'
    if (!APPLY_CURRENCIES.includes(currency)) return no('rateCurrency', `Pick one of these currencies: ${APPLY_CURRENCIES.join(', ')}.`)
    expectedRateCents = Math.round(n * 100)
    expectedRateCurrency = currency
  }

  const yearsTotal = years(text(body.yearsTotal))
  if (yearsTotal === 'wrong') return no('yearsTotal', `Years of experience is a whole number from 0 to ${MOST_YEARS}.`)
  const yearsRelevant = years(text(body.yearsRelevant))
  if (yearsRelevant === 'wrong') return no('yearsRelevant', `Years in this kind of work is a whole number from 0 to ${MOST_YEARS}.`)
  if (yearsTotal != null && yearsRelevant != null && yearsRelevant > yearsTotal) {
    return no('yearsRelevant', 'Years in this kind of work cannot be more than your years of experience.')
  }

  let workType: WorkType | null = null
  const type = text(body.workType).toUpperCase()
  if (type) {
    const known = APPLY_WORK_TYPES.find((w) => w.key === type)
    if (!known) return no('workType', 'Work type is on site, hybrid or remote.')
    workType = known.key
  }

  return { ok: true, detail: { availableFrom, expectedRateCents, expectedRateCurrency, yearsTotal, yearsRelevant, workType } }
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/**
 * What the firm reads under an application: one short line for each thing
 * she said, in the order the form asks. Nothing she left blank is listed.
 */
export function applyDetailSays(
  d: {
    availableFrom: Date | string | null; expectedRateCents: number | null; expectedRateCurrency: string | null
    yearsTotal: number | null; yearsRelevant: number | null; workType: string | null
  },
  fmt: { day: (d: Date) => string; money: (cents: number, currency: string) => string }
): { label: string; value: string }[] {
  const out: { label: string; value: string }[] = []
  if (d.availableFrom) out.push({ label: 'Available from', value: fmt.day(new Date(d.availableFrom)) })
  if (d.expectedRateCents != null) out.push({ label: 'Expected rate', value: `${fmt.money(d.expectedRateCents, d.expectedRateCurrency || 'USD')} an hour` })
  if (d.yearsTotal != null) out.push({ label: 'Experience', value: plural(d.yearsTotal, 'year') })
  if (d.yearsRelevant != null) out.push({ label: 'In this kind of work', value: plural(d.yearsRelevant, 'year') })
  const type = APPLY_WORK_TYPES.find((w) => w.key === d.workType)
  if (type) out.push({ label: 'Work type', value: type.label })
  return out
}
