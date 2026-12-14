/**
 * Search terms, NAICS codes and industries served (decision 212).
 *
 * A NAICS code names the nature of the work a person or firm does, not the
 * industry of the client served (Sharath's correction, 2026-12-11): an ERP
 * consultant on a hospital project carries computer systems design, never a
 * hospital code. Where the work was done is `industriesServed`, a separate
 * field. A named product or module stays in skills and search terms.
 *
 * Pure rules, read by the routes and the cards alike.
 *
 * The code list is a short list of the 2022 NAICS codes for the work this
 * product's firms place and do, with their official titles. It is not the
 * whole classification: a code not on it is refused rather than written
 * with a title nobody checked. The full list comes from the Census Bureau's
 * own file when it is added (see docs/plans/duet-progress.md, For Pax).
 */

export const NAICS_EDITION = 2022

/** Code → official 2022 title. Only codes whose title was checked word for word. */
export const NAICS_TITLES: Readonly<Record<string, string>> = {
  '513210': 'Software Publishers',
  '518210': 'Computing Infrastructure Providers, Data Processing, Web Hosting, and Related Services',
  '541110': 'Offices of Lawyers',
  '541211': 'Offices of Certified Public Accountants',
  '541214': 'Payroll Services',
  '541219': 'Other Accounting Services',
  '541330': 'Engineering Services',
  '541430': 'Graphic Design Services',
  '541511': 'Custom Computer Programming Services',
  '541512': 'Computer Systems Design Services',
  '541513': 'Computer Facilities Management Services',
  '541519': 'Other Computer Related Services',
  '541611': 'Administrative Management and General Management Consulting Services',
  '541612': 'Human Resources Consulting Services',
  '541613': 'Marketing Consulting Services',
  '541614': 'Process, Physical Distribution, and Logistics Consulting Services',
  '541618': 'Other Management Consulting Services',
  '541690': 'Other Scientific and Technical Consulting Services',
  '541990': 'All Other Professional, Scientific, and Technical Services',
  '561110': 'Office Administrative Services',
  '561311': 'Employment Placement Agencies',
  '561312': 'Executive Search Services',
  '561320': 'Temporary Help Services',
  '561330': 'Professional Employer Organizations',
  '611420': 'Computer Training',
  '611430': 'Professional and Management Development Training',
}

export const MAX_NAICS = 6
export const MAX_TERMS = 40
export const MAX_INDUSTRIES = 10
const MAX_WORDS = 60

export function isNaicsCode(code: unknown): code is string {
  return typeof code === 'string' && Object.prototype.hasOwnProperty.call(NAICS_TITLES, code)
}

/** "541512 Computer Systems Design Services", or null for a code not on the list. */
export function naicsSays(code: string): string | null {
  return isNaicsCode(code) ? `${code} ${NAICS_TITLES[code]}` : null
}

/** Codes kept only where they are on the list, each once, in the order given, at most six. */
export function cleanNaics(codes: unknown): string[] {
  if (!Array.isArray(codes)) return []
  const out: string[] = []
  for (const c of codes) {
    const code = typeof c === 'number' ? String(c) : typeof c === 'string' ? c.trim() : ''
    if (isNaicsCode(code) && !out.includes(code)) out.push(code)
    if (out.length === MAX_NAICS) break
  }
  return out
}

/** Words a person typed, kept as typed: trimmed, each once whatever its case, none too long. */
function cleanWords(words: unknown, max: number): string[] {
  const list = typeof words === 'string' ? words.split(/[,\n]/) : Array.isArray(words) ? words : []
  const seen = new Set<string>()
  const out: string[] = []
  for (const w of list) {
    if (typeof w !== 'string') continue
    const word = w.replace(/\s+/g, ' ').trim().slice(0, MAX_WORDS)
    const key = word.toLowerCase()
    if (!word || seen.has(key)) continue
    seen.add(key)
    out.push(word)
    if (out.length === max) break
  }
  return out
}

/** Search terms: tools, domains, past job titles. A list or a comma-separated line. */
export function cleanSearchTerms(terms: unknown): string[] {
  return cleanWords(terms, MAX_TERMS)
}

/** Industries served: where the work was done (healthcare, banking), apart from what the work is. */
export function cleanIndustries(industries: unknown): string[] {
  return cleanWords(industries, MAX_INDUSTRIES)
}

/**
 * What a job's codes and a candidate's codes have in common. A job with no
 * code asks for none, so it matches nobody by code and rules nobody out.
 */
export function naicsInCommon(job: readonly string[], person: readonly string[]): string[] {
  const held = new Set(person)
  return job.filter((c) => held.has(c))
}

export type TermsEdit = { searchTerms?: string[]; naicsCodes?: string[]; industriesServed?: string[] }

/**
 * A person's own save of search terms, codes and industries: on her own
 * profile, a firm's record or a job. Saving a code is the person confirming
 * it. A code off the list is refused by name rather than dropped quietly,
 * because the person typed it and would think it saved.
 */
export function readTermsEdit(body: Record<string, unknown>): { ok: true; data: TermsEdit } | { ok: false; field: string; says: string } {
  const data: TermsEdit = {}
  if (body.searchTerms !== undefined) data.searchTerms = cleanSearchTerms(body.searchTerms)
  if (body.industriesServed !== undefined) data.industriesServed = cleanIndustries(body.industriesServed)
  if (body.naicsCodes !== undefined) {
    const typed = (typeof body.naicsCodes === 'string' ? body.naicsCodes.split(/[,\s]+/) : Array.isArray(body.naicsCodes) ? body.naicsCodes : [])
      .map((c) => (typeof c === 'number' ? String(c) : typeof c === 'string' ? c.trim() : ''))
      .filter(Boolean)
    const unknown = typed.filter((c) => !isNaicsCode(c))
    if (unknown.length) {
      return { ok: false, field: 'naicsCodes', says: `${unknown.join(', ')} ${unknown.length === 1 ? 'is not a code' : 'are not codes'} on Etyme's NAICS list. Pick from the list, or leave the code out.` }
    }
    const codes = cleanNaics(typed)
    if (typed.length > MAX_NAICS && codes.length === MAX_NAICS) {
      return { ok: false, field: 'naicsCodes', says: `At most ${MAX_NAICS} NAICS codes. Keep the ones that say best what the work is.` }
    }
    data.naicsCodes = codes
  }
  return { ok: true, data }
}

/** The sentence a save answers with, naming what was kept. */
export function termsSavedSays(d: TermsEdit): string[] {
  const out: string[] = []
  if (d.searchTerms) out.push(d.searchTerms.length ? `Search terms: ${d.searchTerms.join(', ')}.` : 'Search terms cleared.')
  if (d.naicsCodes) out.push(d.naicsCodes.length ? `NAICS: ${d.naicsCodes.map((c) => naicsSays(c)).join('; ')}.` : 'NAICS codes cleared.')
  if (d.industriesServed) out.push(d.industriesServed.length ? `Industries served: ${d.industriesServed.join(', ')}.` : 'Industries served cleared.')
  return out
}

/** The list as a screen's picker reads it, in code order. */
export const NAICS_LIST: readonly { code: string; says: string }[] = Object.keys(NAICS_TITLES)
  .sort()
  .map((code) => ({ code, says: `${code} ${NAICS_TITLES[code]}` }))
