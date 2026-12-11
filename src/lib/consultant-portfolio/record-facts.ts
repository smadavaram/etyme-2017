/**
 * Decision 211: every candidate record carries the same lines — title, work
 * authorization, phone and notes, with the résumé beside them — so no record
 * shows a line another lacks. A line nobody filled reads "Not set". Pure,
 * so the screen and its tests read one list.
 */

export const NOT_SET = 'Not set'

/** The lines in the order the record prints them; the résumé is drawn after them. */
export const RECORD_FACT_LABELS = ['Title', 'Work authorization', 'Phone', 'Notes'] as const

const WORK_AUTH_WORDS: Record<string, string> = {
  US_CITIZEN: 'US citizen',
  GC: 'Green card',
  H1B: 'H-1B',
  OPT: 'OPT',
  EAD: 'EAD',
  TN: 'TN',
  L1: 'L-1',
  GBP_SW: 'UK Skilled Worker',
}

/** The words for a stored work authorization; null where nobody said. */
export function workAuthWords(code: string | null | undefined): string | null {
  if (!code) return null
  return WORK_AUTH_WORDS[code] ?? code
}

export function recordFacts(r: {
  headline: string | null
  workAuth: string | null
  phone?: string | null
  notes?: string | null
}): { label: (typeof RECORD_FACT_LABELS)[number]; value: string | null }[] {
  const clean = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null)
  return [
    { label: 'Title', value: clean(r.headline) },
    { label: 'Work authorization', value: workAuthWords(r.workAuth) },
    { label: 'Phone', value: clean(r.phone) },
    { label: 'Notes', value: clean(r.notes) },
  ]
}

/** The current résumé from `GET /api/me/resumes`, or null where none is on file. */
export function currentResume(body: unknown): { label: string; url: string } | null {
  const versions = (body as { data?: { versions?: { label: string; url: string; isCurrent?: boolean; deleted?: boolean }[] } } | null)?.data?.versions ?? []
  const live = versions.filter((v) => !v.deleted)
  const cur = live.find((v) => v.isCurrent) ?? null
  return cur ? { label: cur.label, url: cur.url } : null
}

/** The form `POST /api/me/resumes` reads: the file, and whose résumé it is. */
export function resumeUploadForm(personId: string, file: Blob & { name?: string }): FormData {
  const f = new FormData()
  f.append('file', file)
  f.append('personId', personId)
  return f
}
