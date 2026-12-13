import type { PaperOnCard } from './onboarding-papers'
/**
 * Decision 211 onboarding: her documents, from her own page.
 *
 * - I-9 Section 1 is hers: the attestation and the facts the form asks of
 *   the employee. Section 2 is the employer's and is never asked here.
 *   Her submission sets `section1CompletedAt`, which the 207/209 start gate
 *   reads (`start-facts`).
 * - Background-check consent is a consent: her typed name and the date.
 *   It is never a verdict; the provider's verdict and HR's decision stay on
 *   their own fields (`provider`, `hrDecision`).
 * - Papers go through the existing paperwork door (`/api/me/papers`).
 *
 * Never asked here: a date of birth (CLAUDE.md, Papers) or a social
 * security number. Pure rules; the routes read them.
 */

export const I9_STATUSES = [
  { key: 'CITIZEN', label: 'A citizen of the United States' },
  { key: 'NONCITIZEN_NATIONAL', label: 'A noncitizen national of the United States' },
  { key: 'PERMANENT_RESIDENT', label: 'A lawful permanent resident' },
  { key: 'AUTHORIZED_ALIEN', label: 'A noncitizen authorized to work' },
] as const
export type I9Status = (typeof I9_STATUSES)[number]['key']

/** Every field of her Section 1 form, with the label her screen prints. The contract test reads this. */
export const SECTION1_FIELDS = [
  { key: 'lastName', label: 'Last name (family name)' },
  { key: 'firstName', label: 'First name (given name)' },
  { key: 'otherLastNames', label: 'Other last names used' },
  { key: 'address', label: 'Street address' },
  { key: 'city', label: 'City or town' },
  { key: 'state', label: 'State' },
  { key: 'zip', label: 'ZIP code' },
  { key: 'status', label: 'I attest that I am' },
  { key: 'uscisNumber', label: 'USCIS or A-Number' },
  { key: 'workUntil', label: 'Authorized to work until' },
  { key: 'signature', label: 'Type your full name to sign' },
  { key: 'attest', label: 'I attest, under penalty of perjury, that this is true' },
] as const
export type Section1Key = (typeof SECTION1_FIELDS)[number]['key']

/** Every field of her consent form. */
export const CONSENT_FIELDS = [
  { key: 'signature', label: 'Type your full name to sign' },
  { key: 'consent', label: 'I consent to a background check' },
] as const
export type ConsentKey = (typeof CONSENT_FIELDS)[number]['key']

export type Section1 = {
  lastName: string; firstName: string; otherLastNames: string | null
  address: string; city: string; state: string; zip: string
  status: I9Status
  /** Kept as its last four characters only; the employer sees the paper at Section 2. */
  uscisLast4: string | null
  workUntil: string | null
  signedName: string
}

type No<K> = { ok: false; field: K; says: string }
const text = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const sameName = (a: string, b: string) => a.toLowerCase().replace(/[^a-z]/g, '') === b.toLowerCase().replace(/[^a-z]/g, '')

export function section1Body(b: Record<string, unknown> | null, today: string): { ok: true; data: Section1 } | No<Section1Key> {
  if (!b || typeof b !== 'object') return { ok: false, field: 'lastName', says: 'Nothing was sent to save.' }
  const lastName = text(b.lastName)
  if (!lastName) return { ok: false, field: 'lastName', says: 'Your last name is needed.' }
  const firstName = text(b.firstName)
  if (!firstName) return { ok: false, field: 'firstName', says: 'Your first name is needed.' }
  const otherLastNames = text(b.otherLastNames) || null
  const address = text(b.address)
  if (!address) return { ok: false, field: 'address', says: 'Your street address is needed.' }
  const city = text(b.city)
  if (!city) return { ok: false, field: 'city', says: 'Your city or town is needed.' }
  const state = text(b.state).toUpperCase()
  if (!/^[A-Z]{2}$/.test(state)) return { ok: false, field: 'state', says: 'Your state is its two-letter code, like TX.' }
  const zip = text(b.zip)
  if (!/^\d{5}(-\d{4})?$/.test(zip)) return { ok: false, field: 'zip', says: 'Your ZIP code is five digits.' }
  const status = text(b.status) as I9Status
  if (!I9_STATUSES.some((s) => s.key === status)) return { ok: false, field: 'status', says: 'Choose which of the four you are.' }
  let uscisLast4: string | null = null
  if (status === 'PERMANENT_RESIDENT' || status === 'AUTHORIZED_ALIEN') {
    const n = text(b.uscisNumber).replace(/[^A-Za-z0-9]/g, '')
    if (!/^A?\d{7,9}$/i.test(n)) return { ok: false, field: 'uscisNumber', says: 'Your USCIS or A-Number is 7 to 9 digits.' }
    uscisLast4 = n.slice(-4)
  }
  let workUntil: string | null = null
  if (status === 'AUTHORIZED_ALIEN') {
    const u = text(b.workUntil)
    if (u.toUpperCase() !== 'N/A') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(u)) return { ok: false, field: 'workUntil', says: 'Give the date your work authorization ends, or N/A.' }
      if (u < today) return { ok: false, field: 'workUntil', says: 'That date has passed. Give the date your work authorization ends now.' }
    }
    workUntil = u.toUpperCase() === 'N/A' ? 'N/A' : u
  }
  const signedName = text(b.signature)
  if (!signedName) return { ok: false, field: 'signature', says: 'Type your full name to sign.' }
  if (!sameName(signedName, `${firstName} ${lastName}`)) {
    return { ok: false, field: 'signature', says: `Sign with the name above: ${firstName} ${lastName}.` }
  }
  if (b.attest !== true) return { ok: false, field: 'attest', says: 'Tick the attestation to submit Section 1.' }
  return { ok: true, data: { lastName, firstName, otherLastNames, address, city, state, zip, status, uscisLast4, workUntil, signedName } }
}

export function consentBody(b: Record<string, unknown> | null, herName: string): { ok: true; signedName: string } | No<ConsentKey> {
  if (!b || typeof b !== 'object') return { ok: false, field: 'signature', says: 'Nothing was sent to save.' }
  const signedName = text(b.signature)
  if (!signedName) return { ok: false, field: 'signature', says: 'Type your full name to sign.' }
  if (!sameName(signedName, herName)) return { ok: false, field: 'signature', says: `Sign with your name on Etyme: ${herName}.` }
  if (b.consent !== true) return { ok: false, field: 'consent', says: 'Tick the box to give your consent.' }
  return { ok: true, signedName }
}

/** Whether Section 1 may be (re)submitted: once the employer has done Section 2, it is closed. */
export function maySubmitSection1(row: { section2CompletedAt: Date | null } | null): { ok: true } | { ok: false; says: string } {
  if (row?.section2CompletedAt) return { ok: false, says: 'Your employer has completed Section 2. Ask HR to correct Section 1.' }
  return { ok: true }
}

export type DocFacts = {
  section1CompletedAt: Date | null
  consentAt: Date | null
  /** The papers she sent this firm during onboarding (decision 215, release 2). */
  papers?: PaperOnCard[]
}

export const DOC_BADGES = {
  i9: { done: { label: 'I-9 Section 1 done', chip: 'chip--verified' }, missing: { label: 'I-9 Section 1 missing', chip: 'chip--attention' } },
  consent: { done: { label: 'Background consent given', chip: 'chip--verified' }, missing: { label: 'No background consent', chip: 'chip--attention' } },
} as const

export function docBadges(f: DocFacts) {
  return {
    i9: f.section1CompletedAt ? DOC_BADGES.i9.done : DOC_BADGES.i9.missing,
    consent: f.consentAt ? DOC_BADGES.consent.done : DOC_BADGES.consent.missing,
  }
}

/** Reads her consent off the background-check rows: the newest with a consent in `result`. */
export function consentOf(rows: { result: unknown }[]): { at: Date; signedName: string } | null {
  for (const r of rows) {
    const c = (r.result as any)?.consent
    if (c && typeof c.at === 'string' && typeof c.signedName === 'string') return { at: new Date(c.at), signedName: c.signedName }
  }
  return null
}

/** The firm's card reads her document badges only after her yes to that firm's onboarding. */
export function docsOnCard(onboarding: 'NOT_ASKED' | 'ASKED' | 'ACCEPTED', f: DocFacts) {
  if (onboarding !== 'ACCEPTED') return null
  const b = docBadges(f)
  return { i9: b.i9.label, i9Done: !!f.section1CompletedAt, consent: b.consent.label, consentDone: !!f.consentAt, papers: f.papers ?? [] }
}
