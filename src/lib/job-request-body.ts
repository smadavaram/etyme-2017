/**
 * Decision 211 (defect 4): what the New job request form posts, built in
 * one place the route's reader is tested against. The form gains the job
 * description, the work authorization the job asks for, and the partner it
 * came from; the board keeps its display.
 *
 * Pax's ruling 4 (2026-12-11): the source partner is picked from the
 * firm's own Companies and sent as that company's id. No free text: a
 * typed name is never matched to a company.
 */

/** The work authorizations a job may ask for: the candidate record's own list, so the two read the same words. */
export const JOB_WORK_AUTH_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'Any' },
  { value: 'US_CITIZEN', label: 'US citizen' },
  { value: 'GC', label: 'Green card' },
  { value: 'H1B', label: 'H-1B' },
  { value: 'OPT', label: 'OPT' },
  { value: 'EAD', label: 'EAD' },
  { value: 'TN', label: 'TN' },
  { value: 'L1', label: 'L-1' },
  { value: 'GBP_SW', label: 'UK Skilled Worker' },
]

export interface JobRequestTyped {
  title: string
  skills: string
  location: string
  billMin: string
  billMax: string
  months: string
  marginClass: '' | 'ARBITRAGE' | 'EXPERTISE'
  rateVisible: boolean
  description: string
  workAuthRequired: string
  /** The picked company's id; '' for none. */
  sourcePartnerCompanyId: string
}

/** `cents` is the bill band already turned into minor units by the page (`centsTyped`). */
export function jobRequestBody(f: JobRequestTyped, cents: { billMin: number | null; billMax: number | null }) {
  return {
    title: f.title,
    // A skill keeps its spaces: "Java Developer" is one skill.
    skills: f.skills.split(',').map((s) => s.trim().replace(/\s+/g, ' ')).filter(Boolean),
    location: f.location || null,
    billMin: cents.billMin,
    billMax: cents.billMax,
    months: f.months ? parseInt(f.months, 10) : null,
    marginClass: f.marginClass || null,
    rateVisible: f.rateVisible,
    description: f.description.trim() || null,
    workAuthRequired: f.workAuthRequired || null,
    sourcePartnerCompanyId: f.sourcePartnerCompanyId || null,
  }
}

/** The picker's options: None first, then the firm's Companies by name, never the firm itself. */
export function sourcePartnerOptions(companies: { id: string; name: string }[], ownCompanyId: string | null): { value: string; label: string }[] {
  return [
    { value: '', label: 'None' },
    ...companies.filter((c) => c.id !== ownCompanyId).map((c) => ({ value: c.id, label: c.name })),
  ]
}

export const SOURCE_PARTNER_NOT_LISTED = 'Pick the source partner from your Companies. Add the company there first if it is not listed.'

/**
 * The route's reading of the three new fields; a refusal names its field.
 * `companies` is the firm's own Companies list (`companiesOnList`): a
 * source partner is accepted only from it.
 */
export function readJobRequestExtras(body: Record<string, unknown>, companies: ReadonlySet<string>):
  | { ok: true; description: string | null; workAuthRequired: string | null; sourcePartnerCompanyId: string | null }
  | { ok: false; field: string; message: string } {
  const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)
  const description = text(body.description)
  if (description && description.length > 20000) return { ok: false, field: 'description', message: 'The description is over 20,000 characters. Shorten it.' }
  const wa = text(body.workAuthRequired)
  if (wa && !JOB_WORK_AUTH_OPTIONS.some((o) => o.value === wa)) {
    return { ok: false, field: 'workAuthRequired', message: 'Pick the work authorization from the list.' }
  }
  // Free text is never guessed into a company.
  if (text(body.sourcePartner)) return { ok: false, field: 'sourcePartnerCompanyId', message: SOURCE_PARTNER_NOT_LISTED }
  const sp = text(body.sourcePartnerCompanyId)
  if (sp && !companies.has(sp)) return { ok: false, field: 'sourcePartnerCompanyId', message: SOURCE_PARTNER_NOT_LISTED }
  return { ok: true, description, workAuthRequired: wa, sourcePartnerCompanyId: sp }
}
