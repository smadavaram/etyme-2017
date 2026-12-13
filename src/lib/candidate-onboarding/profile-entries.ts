/**
 * Her profile's list entries and work preferences (legacy parity items
 * B9, B10 and B15, docs/plans/legacy-parity-audit-2026-12-11.md).
 *
 * Decision 211 kept her experience and certifications as one line each.
 * An experience entry now carries its employer, its start and end month
 * and what she did; a certificate carries who issued it, the day it was
 * issued and the day it runs out. A line typed the old way is still read,
 * as an entry holding its title or name alone.
 *
 * Pure rules. Her own route reads them (/api/me/onboarding), and her
 * screen draws one input per field named here.
 */

import { isTimeZone } from '@/lib/when'

// ── The fields, with the label her screen prints ────────────────────────

export const EXPERIENCE_FIELDS = [
  { key: 'title', label: 'Job title' },
  { key: 'company', label: 'Employer' },
  { key: 'from', label: 'Start month' },
  { key: 'to', label: 'End month' },
  { key: 'description', label: 'What you did' },
] as const

export const CERTIFICATE_FIELDS = [
  { key: 'name', label: 'Certificate' },
  { key: 'issuer', label: 'Issued by' },
  { key: 'issued', label: 'Issued on' },
  { key: 'expires', label: 'Expires on' },
] as const

export type ExperienceKey = (typeof EXPERIENCE_FIELDS)[number]['key']
export type CertificateKey = (typeof CERTIFICATE_FIELDS)[number]['key']

/** What her form holds for one row: every field a string, blank where she typed nothing. */
export type ExperienceDraft = Record<ExperienceKey, string>
export type CertificateDraft = Record<CertificateKey, string>

/** What the record keeps. A blank field is left off, so an old one-line entry stays as it was. */
export type ExperienceEntry = { title: string; company?: string; from?: string; to?: string; description?: string }
export type CertificateEntry = { name: string; issuer?: string; issued?: string; expires?: string; year?: number }

export const MOST_ENTRIES = 30

type Read<T> = { ok: true; entries: T[] } | { ok: false; row: number; part: string; says: string }

const text = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const para = (v: unknown): string => (typeof v === 'string' ? v.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim() : '')

/** A list sent as rows, or as lines the old way: one line is one row holding its first field. */
function rowsOf(v: unknown, first: string): Record<string, unknown>[] | null {
  if (v == null) return []
  const arr = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/\n|;/) : null
  if (!arr) return null
  return arr.map((x) => (typeof x === 'string' ? { [first]: x } : x && typeof x === 'object' ? (x as Record<string, unknown>) : {}))
}

// ── Experience ──────────────────────────────────────────────────────────

const MONTH = /^(\d{4})(?:-(0[1-9]|1[0-2]))?$/

/** A month as she typed it: 2019-04, or a year alone. Null where it is neither. */
function monthOf(v: string, thisYear: number): string | null {
  const m = MONTH.exec(v)
  if (!m) return null
  const year = Number(m[1])
  if (year < 1950 || year > thisYear + 1) return null
  return v
}

/** The first and the last month a typed month can mean: a year alone covers the whole year. */
const startsAt = (m: string) => (m.length === 4 ? `${m}-01` : m)
const endsAt = (m: string) => (m.length === 4 ? `${m}-12` : m)

/**
 * Her experience entries, as her form sends them. A row with nothing typed
 * is dropped. A row with anything typed needs its job title. An end before
 * its start is refused in a sentence that names the row.
 */
export function readExperience(v: unknown, today: string = new Date().toISOString().slice(0, 10)): Read<ExperienceEntry> {
  const rows = rowsOf(v, 'title')
  if (!rows) return { ok: false, row: 0, part: 'title', says: 'Your experience is a list of roles.' }
  const thisYear = Number(today.slice(0, 4))
  const entries: ExperienceEntry[] = []
  for (const [i, r] of rows.entries()) {
    const title = text(r.title)
    const company = text(r.company)
    const from = text(r.from)
    const to = text(r.to)
    const description = para(r.description)
    if (!title && !company && !from && !to && !description) continue
    const n = entries.length + 1
    if (!title) return { ok: false, row: i, part: 'title', says: `Role ${n} needs its job title.` }
    if (title.length > 120) return { ok: false, row: i, part: 'title', says: `The job title of role ${n} is longer than 120 characters.` }
    if (company.length > 120) return { ok: false, row: i, part: 'company', says: `The employer of ${title} is longer than 120 characters.` }
    if (from && !monthOf(from, thisYear)) return { ok: false, row: i, part: 'from', says: `The start of ${title} is a month, like 2019-04.` }
    if (to && !monthOf(to, thisYear)) return { ok: false, row: i, part: 'to', says: `The end of ${title} is a month, like 2023-11. Leave it blank for a role you are still in.` }
    if (from && to && endsAt(to) < startsAt(from)) return { ok: false, row: i, part: 'to', says: `${title} ends before it starts. Check the two months.` }
    if (description.length > 1000) return { ok: false, row: i, part: 'description', says: `What you did as ${title} is longer than 1,000 characters.` }
    entries.push({ title, ...(company ? { company } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}), ...(description ? { description } : {}) })
  }
  if (entries.length > MOST_ENTRIES) return { ok: false, row: MOST_ENTRIES, part: 'title', says: `Your profile keeps ${MOST_ENTRIES} roles at most.` }
  return { ok: true, entries }
}

/** What is stored, as her form shows it back. */
export function experienceDrafts(stored: unknown): ExperienceDraft[] {
  if (!Array.isArray(stored)) return []
  const out: ExperienceDraft[] = []
  for (const raw of stored) {
    if (!raw || typeof raw !== 'object') continue
    const r = raw as Record<string, unknown>
    const title = text(r.title)
    if (!title) continue
    out.push({ title, company: text(r.company), from: text(r.from), to: text(r.to), description: para(r.description) })
  }
  return out
}

export const blankExperience = (): ExperienceDraft => ({ title: '', company: '', from: '', to: '', description: '' })

// ── Certificates ────────────────────────────────────────────────────────

/** A real calendar day written 2024-03-09. */
function dayOf(v: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null
  const d = new Date(`${v}T00:00:00Z`)
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? null : v
}

/**
 * Her certificates from outside Etyme, as her form sends them. Each needs
 * its name. It cannot be issued on a day that has not come, and it cannot
 * run out before it was issued.
 */
export function readCertificates(v: unknown, today: string = new Date().toISOString().slice(0, 10)): Read<CertificateEntry> {
  const rows = rowsOf(v, 'name')
  if (!rows) return { ok: false, row: 0, part: 'name', says: 'Your certifications are a list.' }
  const entries: CertificateEntry[] = []
  for (const [i, r] of rows.entries()) {
    const name = text(r.name)
    const issuer = text(r.issuer)
    const issued = text(r.issued)
    const expires = text(r.expires)
    if (!name && !issuer && !issued && !expires) continue
    const n = entries.length + 1
    if (!name) return { ok: false, row: i, part: 'name', says: `Certificate ${n} needs its name.` }
    if (name.length > 160) return { ok: false, row: i, part: 'name', says: `The name of certificate ${n} is longer than 160 characters.` }
    if (issuer.length > 120) return { ok: false, row: i, part: 'issuer', says: `Who issued ${name} is longer than 120 characters.` }
    if (issued && !dayOf(issued)) return { ok: false, row: i, part: 'issued', says: `The day ${name} was issued is a date, like 2024-03-09.` }
    if (expires && !dayOf(expires)) return { ok: false, row: i, part: 'expires', says: `The day ${name} expires is a date, like 2027-03-09.` }
    if (issued && issued > today) return { ok: false, row: i, part: 'issued', says: `${name} cannot be issued on a day that has not come.` }
    if (issued && expires && expires < issued) return { ok: false, row: i, part: 'expires', says: `${name} expires before it was issued. Check the two dates.` }
    const year = typeof r.year === 'number' && Number.isInteger(r.year) ? r.year : issued ? Number(issued.slice(0, 4)) : null
    entries.push({ name, ...(issuer ? { issuer } : {}), ...(issued ? { issued } : {}), ...(expires ? { expires } : {}), ...(year !== null ? { year } : {}) })
  }
  if (entries.length > MOST_ENTRIES) return { ok: false, row: MOST_ENTRIES, part: 'name', says: `Your profile keeps ${MOST_ENTRIES} certificates at most.` }
  return { ok: true, entries }
}

export function certificateDrafts(stored: unknown): CertificateDraft[] {
  if (!Array.isArray(stored)) return []
  const out: CertificateDraft[] = []
  for (const raw of stored) {
    if (!raw || typeof raw !== 'object') continue
    const r = raw as Record<string, unknown>
    const name = text(r.name)
    if (!name) continue
    out.push({ name, issuer: text(r.issuer), issued: text(r.issued), expires: text(r.expires) })
  }
  return out
}

export const blankCertificate = (): CertificateDraft => ({ name: '', issuer: '', issued: '', expires: '' })

// ── A certificate's proof ───────────────────────────────────────────────

/** One certification paper she put on file herself (a `Verification` of type CERTIFICATION). */
export type CertificatePaper = { issuer: string | null; status: string }

export type ProofState = 'NONE' | 'NOT_EXAMINED' | 'EXAMINED'

/** The badge beside a certificate. Typing it proves nothing; a paper on file is not examined until somebody examines it. */
export const PROOF_BADGE: Record<ProofState, { label: string; chip: string }> = {
  NONE: { label: 'Self-reported, no proof on file', chip: 'chip--passive' },
  NOT_EXAMINED: { label: 'Arrived, not examined', chip: 'chip--attention' },
  EXAMINED: { label: 'Examined', chip: 'chip--verified' },
}

const same = (a: string | null | undefined, b: string | null | undefined) =>
  !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * Whether a typed certificate has its proof on file. A paper answers for a
 * certificate from the same issuer. A certificate with no issuer typed has
 * no paper that can be told to be its own, so it reads as self-reported.
 */
export function certificateProof(c: { issuer?: string | null }, papers: CertificatePaper[]): ProofState {
  const mine = papers.filter((p) => same(p.issuer, c.issuer))
  if (mine.length === 0) return 'NONE'
  return mine.some((p) => p.status === 'CLEAR' || p.status === 'CONDITIONAL') ? 'EXAMINED' : 'NOT_EXAMINED'
}

// ── Work preferences ────────────────────────────────────────────────────

export const WORK_TYPES = [
  { key: 'ONSITE', label: 'On site' },
  { key: 'HYBRID', label: 'Hybrid' },
  { key: 'REMOTE', label: 'Remote' },
] as const
export type WorkType = (typeof WORK_TYPES)[number]['key']

export const RELOCATION_ANSWERS = [
  { key: 'yes', label: 'Yes' },
  { key: 'no', label: 'No' },
] as const

type Pref<T> = { ok: true; value: T | null } | { ok: false; says: string }

/** A time zone the runtime knows, like America/Denver. Blank clears it. */
export function readTimezone(v: unknown): Pref<string> {
  const zone = text(v)
  if (!zone) return { ok: true, value: null }
  if (!isTimeZone(zone)) {
    return { ok: false, says: `"${zone.slice(0, 60)}" is not a time zone this system knows. Use a name like America/New_York or Asia/Kolkata.` }
  }
  return { ok: true, value: zone }
}

/** Yes, no, or no answer. */
export function readRelocation(v: unknown): Pref<boolean> {
  if (v === true || v === 'yes') return { ok: true, value: true }
  if (v === false || v === 'no') return { ok: true, value: false }
  if (v == null || v === '') return { ok: true, value: null }
  return { ok: false, says: 'Open to relocation is answered yes or no.' }
}

export function readWorkType(v: unknown): Pref<WorkType> {
  const t = text(v).toUpperCase()
  if (!t) return { ok: true, value: null }
  const known = WORK_TYPES.find((w) => w.key === t)
  return known ? { ok: true, value: known.key } : { ok: false, says: 'Work type is on site, hybrid or remote.' }
}

const LINKEDIN_SAYS = 'Your LinkedIn address looks like linkedin.com/in/your-name.'

/** Her LinkedIn profile address, kept as https and without anything after the name. */
export function readLinkedin(v: unknown): Pref<string> {
  const typed = text(v)
  if (!typed) return { ok: true, value: null }
  if (typed.length > 200 || /\s/.test(typed)) return { ok: false, says: LINKEDIN_SAYS }
  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`)
  } catch {
    return { ok: false, says: LINKEDIN_SAYS }
  }
  const host = url.hostname.toLowerCase()
  if (host !== 'linkedin.com' && !host.endsWith('.linkedin.com')) return { ok: false, says: LINKEDIN_SAYS }
  const m = /^\/(in|pub)\/([^/]+)/.exec(url.pathname)
  if (!m || url.username || url.password) return { ok: false, says: LINKEDIN_SAYS }
  return { ok: true, value: `https://www.linkedin.com/${m[1]}/${m[2]}` }
}

/** A LinkedIn profile address written in her résumé's text, offered to her as a suggestion. Null where there is none. */
export function linkedinInText(resumeText: string | null | undefined): string | null {
  if (!resumeText) return null
  const m = /(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/[A-Za-z0-9\-_%]{2,100}/i.exec(resumeText)
  if (!m) return null
  const read = readLinkedin(m[0])
  return read.ok ? read.value : null
}

/** Where a suggested value came from, in the words her screen prints under the field. */
export const SUGGESTED_FROM = {
  DEVICE: 'From this device. Not saved until you press Save profile.',
  RESUME: 'Read from your résumé. Not saved until you press Save profile.',
} as const
