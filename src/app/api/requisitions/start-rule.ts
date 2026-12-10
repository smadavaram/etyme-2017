/**
 * Decision 207: what a job asks of a start, as the job form and the raise
 * write it. The background-check choice (not required, side by side, or
 * the check first) and the minimum years of verified experience, which
 * may raise the company's minimum and never lower it.
 *
 * Pure: no database.
 */

export const BACKGROUND_CHECK_MODES = ['NOT_REQUIRED', 'PARALLEL', 'SEQUENCE_AFTER_BGC'] as const
export type BackgroundCheckModeValue = (typeof BACKGROUND_CHECK_MODES)[number]

/** The form's three choices, in the words on the screen. */
export const BACKGROUND_CHECK_CHOICES: ReadonlyArray<{ value: BackgroundCheckModeValue; label: string }> = [
  { value: 'NOT_REQUIRED', label: 'Not required' },
  { value: 'PARALLEL', label: 'Side by side with the I-9' },
  { value: 'SEQUENCE_AFTER_BGC', label: 'Background check first, then the I-9' },
]

export type StartRuleRead =
  | { ok: true; value: { backgroundCheckMode: BackgroundCheckModeValue; minExperienceYears: number | null } }
  | { ok: false; field: 'backgroundCheckMode' | 'minExperienceYears'; says: string }

/** What the form sent, checked. Absent reads as not required and the company's minimum. */
export function readStartRule(raw: { backgroundCheckMode?: unknown; minExperienceYears?: unknown }): StartRuleRead {
  const mode = raw.backgroundCheckMode ?? 'NOT_REQUIRED'
  if (typeof mode !== 'string' || !(BACKGROUND_CHECK_MODES as readonly string[]).includes(mode)) {
    return { ok: false, field: 'backgroundCheckMode', says: 'Choose whether the job needs a background check: not required, side by side with the I-9, or the check first.' }
  }
  const years = raw.minExperienceYears
  if (years == null || years === '') return { ok: true, value: { backgroundCheckMode: mode as BackgroundCheckModeValue, minExperienceYears: null } }
  const n = typeof years === 'number' ? years : Number(years)
  if (!Number.isInteger(n) || n < 0 || n > 50) {
    return { ok: false, field: 'minExperienceYears', says: 'Say the years of experience as a whole number from 0 to 50, or leave it empty for the company’s minimum.' }
  }
  return { ok: true, value: { backgroundCheckMode: mode as BackgroundCheckModeValue, minExperienceYears: n } }
}
