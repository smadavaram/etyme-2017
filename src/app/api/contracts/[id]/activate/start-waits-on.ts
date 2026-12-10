/**
 * Decision 207 and its amendment: what a start waits on, as one pure rule
 * the Activate press and its panel both read. Kept beside the route because
 * a route file may export only its handlers.
 *
 * - I-9 Section 1 by the first day gates the start. Section 2 is due three
 *   business days after the start date; once it lapses, a hard block and a
 *   decision-queue card. Nudges come before the deadline and never move it.
 * - The background check, per requirement: not required, parallel, or the
 *   I-9 form issued only after it. Where required it gates the start: the
 *   provider's verdict word for word, then HR's decision. Etyme renders
 *   neither.
 * - A verified degree (where the job asks one) and verified years of
 *   experience (company minimum, default 7, a job may raise it). What she
 *   typed herself reads "Claimed, not verified" and opens nothing.
 */

import { formatDay } from '@/lib/format-date'

export type BackgroundCheckMode = 'NOT_REQUIRED' | 'PARALLEL' | 'SEQUENCE_AFTER_BGC'

export interface BackgroundCheckFacts {
  mode: BackgroundCheckMode
  /** The provider's verdict, recorded word for word. Null until it arrives. */
  verdict: { provider: string; reference: string; on: Date; words: string } | null
  /** The employer's own decision on the verdict. Null until HR decides. */
  hrDecision: 'PROCEED' | 'DECLINE' | null
}

export interface StartFacts {
  personName: string
  startDate: Date
  today: Date
  i9: { section1On: Date | null; section2On: Date | null }
  backgroundCheck: BackgroundCheckFacts
  degree: { required: boolean; verified: boolean; claimed: boolean }
  experience: { verifiedYears: number; claimedYears: number; companyMinimum: number | null; jobMinimum: number | null }
}

export type StartBlockKey =
  | 'I9_SECTION_1' | 'I9_SECTION_2_LAPSED'
  | 'BACKGROUND_CHECK_MISSING' | 'BACKGROUND_CHECK_UNDECIDED' | 'BACKGROUND_CHECK_DECLINED'
  | 'DEGREE' | 'EXPERIENCE'

export interface StartBlock { key: StartBlockKey; says: string }

/** The company default, Sharath's number (decision 207). */
export const DEFAULT_EXPERIENCE_YEARS = 7

const DAY = 86_400_000
const utcDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))

/** The minimum years: the company's (default 7); a job may raise it, never lower it. */
export function experienceMinimum(m: { companyMinimum: number | null; jobMinimum: number | null }): number {
  const company = m.companyMinimum ?? DEFAULT_EXPERIENCE_YEARS
  return Math.max(company, m.jobMinimum ?? 0)
}

/**
 * US federal holidays as observed (decision 209, answer 6): a holiday on a
 * Saturday is kept on the Friday before, on a Sunday on the Monday after.
 * Pure and in UTC, so the due day never moves with a server's zone.
 */
function federalHolidayKeys(year: number): Set<string> {
  const nth = (m: number, wd: number, n: number) => { const d = new Date(Date.UTC(year, m, 1)); d.setUTCDate(1 + ((wd - d.getUTCDay() + 7) % 7) + (n - 1) * 7); return d }
  const last = (m: number, wd: number) => { const d = new Date(Date.UTC(year, m + 1, 0)); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() - wd + 7) % 7)); return d }
  const fixed = (m: number, dd: number) => { const d = new Date(Date.UTC(year, m, dd)); const w = d.getUTCDay(); return new Date(d.getTime() + (w === 6 ? -DAY : w === 0 ? DAY : 0)) }
  const days = [fixed(0, 1), nth(0, 1, 3), nth(1, 1, 3), last(4, 1), fixed(5, 19), fixed(6, 4), nth(8, 1, 1), nth(9, 1, 2), fixed(10, 11), nth(10, 4, 4), fixed(11, 25)]
  return new Set(days.map((d) => d.toISOString().slice(0, 10)))
}

/** Mon to Fri and not a US federal holiday. A company holiday never counts here. */
function isBusinessDay(d: Date): boolean {
  const w = d.getUTCDay()
  if (w === 0 || w === 6) return false
  const y = d.getUTCFullYear()
  const key = d.toISOString().slice(0, 10)
  // New Year's Day on a Saturday is kept on Dec 31 of the year before.
  return !federalHolidayKeys(y).has(key) && !federalHolidayKeys(y + 1).has(key)
}

/** Count `n` business days after `from`: Mon to Fri, federal holidays excluded. */
function addBusinessDays(from: Date, n: number): Date {
  let d = utcDay(from)
  while (n > 0) {
    d = new Date(d.getTime() + DAY)
    if (isBusinessDay(d)) n--
  }
  return d
}

/** The last day Section 2 may be completed: three business days after the start date (federal holidays excluded; company holidays never extend it). */
export function section2DueBy(startDate: Date): Date {
  return addBusinessDays(startDate, 3)
}

/** Whether the I-9 form may be issued yet: in sequence mode, only once the check is complete. */
export function i9FormMayIssue(bgc: BackgroundCheckFacts): boolean {
  return bgc.mode !== 'SEQUENCE_AFTER_BGC' || bgc.verdict !== null
}

/** The nudges ahead of each paperwork deadline. A nudge never moves the deadline. */
export function nudgesFor(f: StartFacts): { key: 'I9_SECTION_2'; nudgeOn: Date; dueBy: Date }[] {
  if (f.i9.section2On) return []
  const dueBy = section2DueBy(f.startDate)
  // One business day ahead of the due day, and never before the start.
  const start = utcDay(f.startDate)
  let nudgeOn = new Date(dueBy.getTime() - DAY)
  while (!isBusinessDay(nudgeOn)) nudgeOn = new Date(nudgeOn.getTime() - DAY)
  if (nudgeOn < start) nudgeOn = start
  return [{ key: 'I9_SECTION_2', nudgeOn, dueBy }]
}

/** Everything that holds the start today, one sentence each, and the card a lapse puts on the queue. */
export function startWaitsOn(f: StartFacts): { blocks: StartBlock[]; card: { key: 'I9_SECTION_2_LAPSED'; says: string } | null } {
  const name = f.personName
  const whose = `${name}’s`
  const blocks: StartBlock[] = []
  let card: { key: 'I9_SECTION_2_LAPSED'; says: string } | null = null
  const today = utcDay(f.today)

  if (!f.i9.section1On) {
    blocks.push({ key: 'I9_SECTION_1', says: `${name} cannot start: Section 1 of ${whose} I-9 is not on file. Get it on file, then activate.` })
  }
  const due = section2DueBy(f.startDate)
  if (!f.i9.section2On && today > due) {
    const on = formatDay(due, { year: due.getUTCFullYear() === today.getUTCFullYear() ? false : undefined })
    blocks.push({ key: 'I9_SECTION_2_LAPSED', says: `${name} cannot work: Section 2 of ${whose} I-9 was due ${on} and is not on file. Record it, then continue.` })
    card = { key: 'I9_SECTION_2_LAPSED', says: `${name}: I-9 Section 2 was due ${on}` }
  }

  const bgc = f.backgroundCheck
  if (bgc.mode !== 'NOT_REQUIRED') {
    if (!bgc.verdict) {
      blocks.push({ key: 'BACKGROUND_CHECK_MISSING', says: `${name} cannot start: ${whose} background check result is not on file. Get it on file, then activate.` })
    } else if (bgc.hrDecision === null) {
      blocks.push({ key: 'BACKGROUND_CHECK_UNDECIDED', says: `${name} cannot start: ${whose} background check reads Result received, waiting on HR. HR decides, then activate.` })
    } else if (bgc.hrDecision === 'DECLINE') {
      blocks.push({ key: 'BACKGROUND_CHECK_DECLINED', says: `${name} cannot start: HR decided not to proceed on ${whose} background check.` })
    }
  }

  if (f.degree.required && !f.degree.verified) {
    const state = f.degree.claimed ? 'Claimed, not verified' : 'not on file'
    blocks.push({ key: 'DEGREE', says: `${name} cannot start: ${whose} degree is ${state}. Verify it, then activate.` })
  }

  const min = experienceMinimum(f.experience)
  if (f.experience.verifiedYears < min) {
    const claimed = f.experience.claimedYears > f.experience.verifiedYears ? ` (${f.experience.claimedYears} claimed, not verified)` : ''
    blocks.push({ key: 'EXPERIENCE', says: `${name} cannot start: ${f.experience.verifiedYears} of the ${min} years of experience this job needs are verified${claimed}. Verify them, then activate.` })
  }

  return { blocks, card }
}
