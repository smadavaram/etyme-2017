/**
 * Decision 207: the fields the Activate panel draws for what a start waits
 * on, and the body each form posts to `POST /api/contracts/:id/start-facts`.
 * Pure, so the field contract fills every field the screen draws, posts
 * exactly this, and runs the route's own reader on it.
 */

export type StartFactKind = 'I9_SECTIONS' | 'BGC_DECISION' | 'EXPERIENCE'

export interface StartFactField { key: string; label: string; kind: 'date' | 'number' | 'choice'; choices?: { value: string; label: string }[]; optional?: boolean }

export const START_FACT_FIELDS: Readonly<Record<StartFactKind, StartFactField[]>> = {
  I9_SECTIONS: [
    { key: 'section1On', label: 'Section 1 completed on', kind: 'date' },
    { key: 'section2On', label: 'Section 2 completed on', kind: 'date', optional: true },
  ],
  BGC_DECISION: [
    { key: 'decision', label: 'HR decision on the result', kind: 'choice', choices: [{ value: 'PROCEED', label: 'Go ahead' }, { value: 'DECLINE', label: 'Do not go ahead' }] },
  ],
  EXPERIENCE: [
    { key: 'verifiedYears', label: 'Years verified', kind: 'number' },
    { key: 'claimedYears', label: 'Years she claims', kind: 'number', optional: true },
  ],
}

/** Which form answers which start-rule block. */
export const FORM_FOR_BLOCK: Readonly<Record<string, StartFactKind>> = {
  I9_SECTION_1: 'I9_SECTIONS',
  I9_SECTION_2_LAPSED: 'I9_SECTIONS',
  BACKGROUND_CHECK_UNDECIDED: 'BGC_DECISION',
  EXPERIENCE: 'EXPERIENCE',
}

/** The forms to draw for the blocks the route named, each once. */
export function formsFor(blockKeys: readonly string[]): StartFactKind[] {
  return [...new Set(blockKeys.map((k) => FORM_FOR_BLOCK[k]).filter(Boolean))]
}

/** What the form posts. A blank optional field is not sent. */
export function startFactBody(kind: StartFactKind, typed: Record<string, string>): Record<string, unknown> {
  const out: Record<string, unknown> = { kind }
  for (const f of START_FACT_FIELDS[kind]) {
    const v = (typed[f.key] ?? '').trim()
    if (!v && f.optional) continue
    out[f.key] = f.kind === 'number' && v !== '' ? Number(v) : v
  }
  return out
}
