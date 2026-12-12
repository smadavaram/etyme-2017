/**
 * Setup asks five things, then stops.
 *
 * Decided by the founder, 2026-10-07. After the first sign-in a new
 * company walks the five steps the prototype drew
 * (prototypes/Etyme_Onboarding.jsx): sign in; your company; how you work;
 * your people; your team. Every answer has a default, so a company may
 * click through in a minute, and what it answers is recorded with who and
 * when.
 *
 * This file is the rules and the words, with no database in it, so the
 * setup page, the dashboard's reminder and the door
 * (app/api/onboarding/setup) all read one answer. The record itself is
 * `Company.setupSteps`; the dates are `setupStartedAt` and
 * `setupFinishedAt`.
 */

import { TEMPLATE_PACKS } from '@/lib/template-packs'
import { postureWord } from '@/lib/parties'

// ── The steps ─────────────────────────────────────────────────────────

/**
 * The steps that are recorded. Signing in is done on arrival.
 *
 * SITES since 2026-10-28 (founder, "Build it, sites sounds good"): where
 * people work, who hires there and which approved suppliers fill jobs
 * there, confirmed once after the company. Never for a one-person firm,
 * whose one site is herself. Skippable, and skipping stops one thing:
 * a job with no site is posted at the primary site and goes to every
 * approved supplier (`skipStops` in lib/site-rules says so).
 */
export type SetupStep = 'COMPANY' | 'SITES' | 'WORK' | 'PEOPLE' | 'TEAM'
export type StepOutcome = 'DONE' | 'SKIPPED'

export interface StepAnswer {
  outcome: StepOutcome
  /** The person who answered. */
  byId: string
  /** When, as an ISO string, because it is stored as JSON. */
  at: string
}

export type SetupRecord = Partial<Record<SetupStep, StepAnswer>>

export const RECORDED_STEPS: readonly SetupStep[] = ['COMPANY', 'SITES', 'WORK', 'PEOPLE', 'TEAM']

/** The rail, in the prototype's order and words. */
export const SETUP_RAIL: readonly { key: 'SIGN_IN' | SetupStep; label: string }[] = [
  { key: 'SIGN_IN', label: 'Sign in' },
  { key: 'COMPANY', label: 'Your company' },
  { key: 'SITES', label: 'Sites' },
  { key: 'WORK', label: 'How you work' },
  { key: 'PEOPLE', label: 'Your people' },
  { key: 'TEAM', label: 'Your team' },
]

/**
 * The steps a company of this kind walks.
 *
 * A one-person firm is the person and the firm at once: there is no
 * contractor list to import and nobody else to invite, so its setup is
 * three steps — sign in, your company, how you work — and it is never
 * asked for a list or a team, nor reminded of one (sign-up walk, round
 * two, item 37).
 */
export function stepsFor(kind?: string | null): readonly SetupStep[] {
  if (kind === 'CONSULTANT_CORP') return ['COMPANY', 'WORK']
  // A program office runs a client's program and places nobody, so it has
  // no contractor list of its own to bring in (sign-up walk, round four,
  // item 12). It still has a team to invite: its own desks.
  if (kind === 'MSP') return ['COMPANY', 'SITES', 'WORK', 'TEAM']
  return RECORDED_STEPS
}

/** The rail a company of this kind sees: signing in, then its own steps. */
export function railFor(kind?: string | null): readonly { key: 'SIGN_IN' | SetupStep; label: string }[] {
  const mine = stepsFor(kind)
  return SETUP_RAIL.filter((s) => s.key === 'SIGN_IN' || mine.includes(s.key))
}

/** "Step 3 of 3": where a step sits on this company's own rail. */
export function stepLabel(step: SetupStep, kind?: string | null): string {
  const rail = railFor(kind)
  return `Step ${rail.findIndex((s) => s.key === step) + 1} of ${rail.length}`
}

/**
 * Whether "how you work" asks this company about payroll.
 *
 * A client buys its contractors through suppliers and pays their bills; it
 * runs no contractor payroll on Etyme, so asking it a pay period and pay
 * days is asking a question whose answer nothing reads (sign-up walk,
 * round three, item 2). It is still asked its week, because its approvers
 * sign hours on that week. Every other kind pays somebody.
 */
export function asksPayroll(kind?: string | null): boolean {
  // A program office is the same case from the other side (round four,
  // item 12): it runs the client's program, places nobody and pays no
  // contractor, so its pay period would be an answer nothing reads.
  return kind !== 'CLIENT' && kind !== 'MSP'
}

/** The one line a client reads where the payroll panel would have been. */
export const CLIENT_NO_PAYROLL =
  'There is no payroll to set up. Your suppliers pay their own people, and you pay their bills.'

/** The one line a program office reads there. */
export const OFFICE_NO_PAYROLL =
  'There is no payroll to set up. You run the program and place nobody, so the suppliers pay their own people.'

/** Where the payroll panel would have been, the line this kind reads. Null where it is asked. */
export function noPayrollLine(kind?: string | null): string | null {
  if (kind === 'CLIENT') return CLIENT_NO_PAYROLL
  if (kind === 'MSP') return OFFICE_NO_PAYROLL
  return null
}

/**
 * Which steps may be skipped. A company cannot exist without a name and a
 * type, and how it works always has an answer — the defaults are one —
 * so only what brings things in from outside may wait: the sites, the
 * people and the team.
 */
export const SKIPPABLE: readonly SetupStep[] = ['SITES', 'PEOPLE', 'TEAM']

/** The step words a reminder uses, lower case after "Finish setting up:". */
const REMINDER_WORDS: Record<SetupStep, string> = {
  COMPANY: 'your company',
  SITES: 'your sites',
  WORK: 'how you work',
  PEOPLE: 'your people',
  TEAM: 'your team',
}

/** Whatever was stored, read back as a record. Anything malformed is ignored, never trusted. */
export function readRecord(raw: unknown): SetupRecord {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: SetupRecord = {}
  for (const step of RECORDED_STEPS) {
    const a = (raw as Record<string, any>)[step]
    if (a && (a.outcome === 'DONE' || a.outcome === 'SKIPPED') && typeof a.byId === 'string' && typeof a.at === 'string') {
      out[step] = { outcome: a.outcome, byId: a.byId, at: a.at }
    }
  }
  return out
}

export type RecordVerdict =
  | { ok: true; record: SetupRecord; finished: boolean }
  | { ok: false; message: string }

/**
 * Record one answer, with who and when.
 *
 * Answering a step again replaces the earlier answer — a company that
 * skipped its people and came back to import them has done the step, and
 * the record says so with the later name and date.
 */
export function recordStep(
  record: SetupRecord,
  step: unknown,
  outcome: unknown,
  byId: string,
  at: Date,
  kind?: string | null,
): RecordVerdict {
  if (!RECORDED_STEPS.includes(step as SetupStep)) {
    return { ok: false, message: 'That is not one of the setup steps.' }
  }
  if (!stepsFor(kind).includes(step as SetupStep)) {
    return {
      ok: false,
      message: kind === 'MSP'
        ? 'An MSP places nobody, so it has no contractor list to bring in.'
        : step === 'SITES'
          ? 'A one-person firm works where its client puts it, so it has no sites to confirm.'
          : 'A one-person firm has no contractor list or team to set up.',
    }
  }
  if (outcome !== 'DONE' && outcome !== 'SKIPPED') {
    return { ok: false, message: 'Say whether the step is done or skipped.' }
  }
  const s = step as SetupStep
  if (outcome === 'SKIPPED' && !SKIPPABLE.includes(s)) {
    return {
      ok: false,
      message:
        s === 'COMPANY'
          ? 'Your company cannot be skipped. It needs a name and a type.'
          : 'How you work cannot be skipped, but the defaults are already filled in. Press Continue to keep them.',
    }
  }
  const next: SetupRecord = { ...record, [s]: { outcome, byId, at: at.toISOString() } }
  return { ok: true, record: next, finished: isFinished(next, kind) }
}

/** Every step has an answer, done or skipped. */
export function isFinished(record: SetupRecord, kind?: string | null): boolean {
  return stepsFor(kind).every((s) => record[s])
}

/** The first step with no answer yet, or null when every step has one. */
export function nextStep(record: SetupRecord, kind?: string | null): SetupStep | null {
  return stepsFor(kind).find((s) => !record[s]) ?? null
}

// ── What is still owed, and the one line that says so ────────────────

/** Facts read off the company's own rows, so a step done another way counts. */
export interface SetupFacts {
  /** An import of people was committed. */
  peopleImported: boolean
  /** Somebody besides the owner holds a seat or was invited. */
  teammates: number
}

/**
 * The steps still owed: unanswered, or skipped and not since done another
 * way. Importing from the Import page later, or inviting from Users and
 * permissions, finishes the step as surely as doing it here.
 */
export function outstanding(record: SetupRecord, facts: SetupFacts, kind?: string | null): SetupStep[] {
  return stepsFor(kind).filter((s) => {
    if (s === 'PEOPLE' && facts.peopleImported) return false
    if (s === 'TEAM' && facts.teammates > 0) return false
    return record[s]?.outcome !== 'DONE'
  })
}

export interface Reminder {
  says: string
  href: string
}

/**
 * The one line on the dashboard, or nothing.
 *
 * Only for a company that began setup — one formed before the steps
 * existed, or recorded by somebody else as a counterparty, is never asked.
 * One line however many steps are owed, never a line per step.
 */
export function reminderFor(input: {
  startedAt: Date | string | null
  record: SetupRecord
  facts: SetupFacts
  kind?: string | null
}): Reminder | null {
  if (!input.startedAt) return null
  const owed = outstanding(input.record, input.facts, input.kind)
  if (owed.length === 0) return null
  return {
    says: `Finish setting up: ${owed.map((s) => REMINDER_WORDS[s]).join(', ')}.`,
    href: '/setup?finish=1',
  }
}

/**
 * Whether /setup shows the steps to this person.
 *
 * Only to somebody who may change the company's setup. Never to a company
 * that finished, unless they followed the dashboard's link back and there
 * is something still owed.
 */
export function showsSteps(input: {
  startedAt: Date | string | null
  finishedAt: Date | string | null
  mayRun: boolean
  followedLinkBack: boolean
  owed: number
}): boolean {
  if (!input.startedAt || !input.mayRun) return false
  // Decision 213 (signed-in fix pack): the company works at once, and nothing
  // nags. A sign-in lands on the work; the steps open only from the one
  // greeting line's link, finished or not, while something is still owed.
  return input.followedLinkBack && input.owed > 0
}

/**
 * The line over the first step a supplier that took its record from a
 * client's invitation sees: who the client is, and what comes next. That
 * step is Sites since 2026-10-28, then how it works.
 */
export function claimedSentence(client: string): string {
  return `${client} is your client. Next: your sites, then your week and payroll.`
}

// ── Step 2: country, currency and the pack ───────────────────────────

export interface CountryOption {
  code: string
  name: string
  currency: string
}

/**
 * The countries setup offers. The first three have holidays built in
 * (lib/holidays); the rest start with an empty calendar the company fills.
 * Every code `countryFromDomain` can guess is here.
 */
export const COUNTRIES: readonly CountryOption[] = [
  { code: 'US', name: 'United States', currency: 'USD' },
  { code: 'GB', name: 'United Kingdom', currency: 'GBP' },
  { code: 'IN', name: 'India', currency: 'INR' },
  { code: 'CA', name: 'Canada', currency: 'CAD' },
  { code: 'AU', name: 'Australia', currency: 'AUD' },
  { code: 'DE', name: 'Germany', currency: 'EUR' },
  { code: 'IE', name: 'Ireland', currency: 'EUR' },
  { code: 'SG', name: 'Singapore', currency: 'SGD' },
  { code: 'AE', name: 'United Arab Emirates', currency: 'AED' },
]

export const CURRENCIES: readonly string[] = Array.from(new Set(COUNTRIES.map((c) => c.currency)))

export function countryName(code: string | null | undefined): string {
  return COUNTRIES.find((c) => c.code === code)?.name ?? (code ?? 'United States')
}

/** The currency a country pays in. Dollars where the country is not on the list. */
export function currencyFor(country: string | null | undefined): string {
  return COUNTRIES.find((c) => c.code === (country ?? '').toUpperCase())?.currency ?? 'USD'
}

/** A two-letter code setup knows, or null. */
export function knownCountry(code: unknown): string | null {
  const c = String(code ?? '').trim().toUpperCase()
  return COUNTRIES.some((x) => x.code === c) ? c : null
}

/**
 * A country as a person types it into an address box, read as the
 * two-letter code the record keeps (fix list A5, 2026-11-15). The box
 * used to cut what was typed to two letters with no word, so "United
 * States" was saved as "UN". Now a name on the list above is read as its
 * code, any two letters are taken as a code (a site may be in a country
 * the list does not hold), and anything else is refused in a sentence.
 * Nothing is cut. Empty is null: the caller keeps its own default.
 */
const COUNTRY_ALSO_CALLED: Readonly<Record<string, string>> = {
  'usa': 'US', 'u.s.': 'US', 'u.s.a.': 'US', 'united states of america': 'US', 'uk': 'GB', 'u.k.': 'GB',
}

export type TypedCountry = { ok: true; code: string | null } | { ok: false; says: string }

export function countryFromTyped(typed: unknown): TypedCountry {
  const t = String(typed ?? '').trim()
  if (!t) return { ok: true, code: null }
  // A name first, so "UK", which is two letters and no country's code, reads as GB.
  const lower = t.toLowerCase()
  const named = COUNTRIES.find((c) => c.name.toLowerCase() === lower)?.code ?? COUNTRY_ALSO_CALLED[lower]
  if (named) return { ok: true, code: named }
  if (/^[A-Za-z]{2}$/.test(t)) return { ok: true, code: t.toUpperCase() }
  return { ok: false, says: countryNotReadSays(t) }
}

/** The refusal for a country that is neither two letters nor a name Etyme knows. */
export function countryNotReadSays(typed: string): string {
  return `Type the country as two letters, such as US, or as its name. “${typed.slice(0, 40)}” is neither.`
}

/** The line under every Country box, so it says what it takes. */
export const COUNTRY_BOX_SAYS = 'Two letters, such as US, or the country’s name.'

/** A three-letter currency, or null. */
export function knownCurrency(code: unknown): string | null {
  const c = String(code ?? '').trim().toUpperCase()
  return /^[A-Z]{3}$/.test(c) ? c : null
}

/**
 * The country guess, said as a guess. A guess shown as a fact is a wrong
 * calendar nobody checks.
 */
export function countryGuessSentence(country: string, domain: string | null): string {
  if (!domain) {
    return `A personal email does not say where you are, so we started with ${countryName(country)}. Change it if that is wrong.`
  }
  return `We guessed ${countryName(country)} from your web address. Change it if that is wrong.`
}

/** How a pack's country is said in one line. */
const PACK_PLACE: Record<string, string> = { US: 'US', IN: 'Indian', GB: 'UK' }

const RHYTHM_WORDS: Record<string, string> = {
  WEEKLY: 'weekly',
  BIWEEKLY: 'every other week',
  SEMIMONTHLY: 'twice a month',
  MONTHLY: 'monthly',
}

/**
 * Which rhythm the dates follow, in one line, read off the pack itself so
 * the sentence cannot drift from what the generator does.
 */
export function packSentence(packId: string, kind?: string | null): string {
  const pack = TEMPLATE_PACKS[packId]
  if (!pack) return 'Your dates follow the usual rhythm.'
  const hours = pack.cycleDefinitions.find((c) => c.kind === 'TIMESHEET_SUBMIT')?.frequency
  const pay = pack.cycleDefinitions.find((c) => c.kind === 'SALARY_PAY')?.frequency
  // The rhythm is said once, after the colon; before it only the country.
  const word = (f: string) => RHYTHM_WORDS[f] ?? f.toLowerCase()
  const parts = [
    hours ? (hours === 'WEEKLY' || hours === 'MONTHLY' ? `${word(hours)} hours` : `hours ${word(hours)}`) : null,
    pay && asksPayroll(kind) ? `pay ${word(pay)}` : null,
  ].filter(Boolean)
  // "Pack" is the system's word for a set of templates, never a buyer's
  // (sign-up walk, round four, item 17).
  return `Your dates follow the usual ${PACK_PLACE[pack.country] ?? countryName(pack.country)} rhythm: ${parts.join(', ')}.`
}

// ── Where a colleague lands ──────────────────────────────────────────

/**
 * The page each desk opens on, best first. A colleague with a role lands
 * on their own desk's page rather than on a dashboard with nothing for
 * them on it. Owner and Admin have no entry: the console is their desk.
 */
export const DESK_PAGES: Record<string, readonly string[]> = {
  Recruiter: ['/dashboard/requirements', '/dashboard/submissions'],
  'Resource Manager': ['/dashboard/bench', '/dashboard/rolloff'],
  'Account Manager': ['/dashboard/requirements', '/dashboard/submissions'],
  HR: ['/dashboard/compliance', '/dashboard/consultants'],
  'Contract Manager': ['/dashboard/contracts'],
  'Accounts Receivable': ['/dashboard/ar', '/dashboard/invoices'],
  'AP & Payroll': ['/dashboard/payroll', '/dashboard/ap'],
  Finance: ['/dashboard/ar', '/dashboard/payroll'],
  'Compliance Officer': ['/dashboard/compliance'],
  'Program Manager': ['/dashboard/program'],
  'Hiring Manager': ['/dashboard/requisitions', '/dashboard/requirements'],
  Approver: ['/dashboard/decisions'],
  'HR Partner': ['/dashboard/requisitions', '/dashboard/requirements'],
  'Procurement Lead': ['/dashboard/suppliers'],
  'AP Clerk': ['/dashboard/ap', '/dashboard/invoices'],
  Viewer: ['/dashboard/program'],
  'Supplier Manager': ['/dashboard/suppliers'],
  Coordinator: ['/dashboard/requirements', '/dashboard/submissions'],
  'Delivery Manager': ['/dashboard/bench', '/dashboard/requirements'],
  'Contractor Sourcing': ['/dashboard/requirements', '/dashboard/consultants'],
  'Team Lead': ['/dashboard/timesheets'],
  Member: ['/dashboard/my-work', '/dashboard/timesheets'],
}

/**
 * The first of the desk's pages that is on this seat's own menu, or the
 * console. Read against the menu so a desk is never sent to a page its
 * own route refuses.
 */
export function deskPageFor(roleName: string | null | undefined, menu: readonly string[], home: string): string {
  const wanted = roleName ? DESK_PAGES[roleName] ?? [] : []
  return wanted.find((href) => menu.includes(href)) ?? home
}

// ── What a new company is, in a sentence ─────────────────────────────

const KIND_NOUNS: Record<string, string> = {
  CLIENT: 'a client',
  GSI: 'an integrator',
  MSP: 'an MSP',
  VENDOR: 'a supplier',
  CONSULTANT_CORP: 'a one-person company',
}

/**
 * "Keel joined Etyme as a program office." The picker's labels are written
 * in the first person ("We run the program for a client") for somebody
 * choosing among them, and pasted after "joined Etyme as" they read as
 * nonsense (sign-up walk, round three, item 14). The sentence names what
 * the company is, with a supplier's starting posture after it.
 */
export function joinedSentence(name: string, kind: string | null | undefined, posture?: string | null): string {
  const noun = (kind && KIND_NOUNS[kind]) || 'a company'
  const how = kind === 'VENDOR' ? postureWord(posture) : null
  return `${name} joined Etyme as ${noun}${how ? ` that ${how}` : ''}`
}
