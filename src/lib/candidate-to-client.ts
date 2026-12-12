import { educationShown } from '@/lib/consultant-portfolio/education'
import { formatDayLong } from '@/lib/format-date'

/**
 * Sending a candidate to a client that is not on Etyme (duet package 2,
 * decisions 214 and 215).
 *
 * A client off Etyme has no seat to open a submission from, so the firm
 * emails them. Three rules hold the email:
 *
 *   What leaves is the NDA-safe set only (decision 214, the decision 211
 *   public-profile rule): name, title, skills, experience, education and
 *   certifications. Never her rate, phone, email, work authorization or
 *   the firm's notes. The résumé file is never attached and never linked,
 *   because the file itself carries her phone and email.
 *
 *   It leaves as a private link (decision 215, Pax 2026-12-12): one that
 *   expires, that the firm can withdraw at once, and that writes a row on
 *   her own record every time it is opened.
 *
 *   Her yes comes first: the representation at this client carries the
 *   day she agreed to be put forward, still held and not expired. The
 *   firm's own recruiter cannot stand in for it.
 *
 * Pure: no database. The route reads, this decides and words.
 */

/** The only fields a client off Etyme is shown, in the order shown. */
export const CLIENT_FIELDS = ['name', 'title', 'skills', 'experience', 'education', 'certifications'] as const

/** Never shown to a client, whatever is on her record. Named so a test can hold the line. */
export const NEVER_TO_CLIENT = ['rate', 'phone', 'email', 'workAuthorization', 'notes'] as const

/** How long the link stays open (Pax, 2026-12-12). */
export const CLIENT_LINK_DAYS = 7

/** The item kind on a share that stands for her profile, not a file. */
export const CANDIDATE_PROFILE = 'CANDIDATE_PROFILE'

export interface ExperienceLine { title: string; company: string | null; from: string | null; to: string | null }
export interface CertificationLine { name: string; issuer: string | null; year: number | null }

export interface ClientProfile {
  name: string
  title: string | null
  skills: string[]
  experience: ExperienceLine[]
  education: string[]
  certifications: CertificationLine[]
}

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 200) : null)

function experienceOf(stored: unknown): ExperienceLine[] {
  if (!Array.isArray(stored)) return []
  const out: ExperienceLine[] = []
  for (const raw of stored) {
    if (!raw || typeof raw !== 'object') continue
    const r = raw as Record<string, unknown>
    const title = text(r.title)
    if (!title) continue
    out.push({ title, company: text(r.company), from: text(r.from), to: text(r.to) })
  }
  return out
}

function certificationsOf(stored: unknown): CertificationLine[] {
  if (!Array.isArray(stored)) return []
  const out: CertificationLine[] = []
  for (const raw of stored) {
    if (!raw || typeof raw !== 'object') continue
    const r = raw as Record<string, unknown>
    const name = text(r.name)
    if (!name) continue
    const year = typeof r.year === 'number' && Number.isInteger(r.year) ? r.year : null
    out.push({ name, issuer: text(r.issuer), year })
  }
  return out
}

/**
 * The profile a client off Etyme reads, built field by field from her
 * record. It takes only the six fields by name, so a field added to her
 * record tomorrow does not reach a client by accident.
 */
export function profileForClient(src: {
  name: string
  headline: string | null
  skills: readonly string[]
  experience: unknown
  education: unknown
  certifications: unknown
}): ClientProfile {
  return {
    name: src.name,
    title: text(src.headline),
    skills: src.skills.map((s) => s.trim()).filter(Boolean).slice(0, 40),
    experience: experienceOf(src.experience),
    education: (educationShown(src.education, 'FIRM') ?? []).map((e) => e.says),
    certifications: certificationsOf(src.certifications),
  }
}

export interface Consent { consentedAt: Date | null; endedAt: Date | null; expiresAt: Date; state: string }

/** Her yes to being put forward at this client, still standing. */
export function consentStands(c: Consent | null, now: Date): boolean {
  if (!c || !c.consentedAt || c.endedAt) return false
  if (c.expiresAt <= now) return false
  return c.state === 'HELD' || c.state === 'REQUESTED'
}

export const NO_CONSENT_SAYS = (name: string, client: string) =>
  `${name} has not said yes to being put forward to ${client}, or that yes has run out. Ask them first; nothing was sent.`
export const ON_ETYME_SAYS = (client: string) =>
  `${client} is on Etyme, so send the candidate on through Etyme rather than by email.`
export const BAD_ADDRESS_SAYS = 'Give the email address of the person at the client who should read this.'

const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/

/** One address, bare, or null when it is not one. */
export function clientAddress(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const a = raw.trim().toLowerCase()
  return a.length <= 254 && EMAIL.test(a) ? a : null
}


/**
 * The email, as the person sending it reads it before pressing Send.
 * Where the link is not made yet, the draft says where it will go.
 *
 * Plain and short (Pax, 2026-12-12): it introduces her by name and title,
 * carries the private link to the rest of the six safe fields, and says
 * three things: the link is private to that client, it expires in
 * CLIENT_LINK_DAYS days, and it closes if she withdraws consent; every
 * open is recorded. Nothing else of hers is in the email itself, so her
 * withdrawal really takes her profile away.
 */
export function clientEmail(i: {
  candidateName: string
  title: string | null
  jobTitle: string
  clientName: string
  firmName: string
  senderName: string
  link: string | null
  expiresAt: Date
}): { subject: string; text: string } {
  const where = i.link ?? '[a private link, made when you press Send]'
  const who = i.title ? `${i.candidateName}, ${i.title},` : i.candidateName
  const subject = `${i.candidateName} for ${i.jobTitle}, from ${i.firmName}`
  const text = [
    'Hello,',
    '',
    `${i.firmName} is putting ${who} forward for ${i.jobTitle}, with ${i.candidateName}'s consent.`,
    '',
    `Their profile (title, skills, experience, education and certifications) is at this private link:`,
    where,
    '',
    `The link is private to ${i.clientName}. Please do not forward it.`,
    `It expires in ${CLIENT_LINK_DAYS} days, on ${formatDayLong(i.expiresAt)}.`,
    `It closes at once if ${i.candidateName} withdraws consent.`,
    'Every open is recorded.',
    '',
    'To talk about rate, availability or an interview, reply to this email.',
    '',
    i.senderName,
    i.firmName,
  ].join('\n')
  return { subject, text }
}

/** One experience line as the client reads it: "Data engineer, at Brackenmoor, 2019 to 2023". */
export function experienceSays(e: ExperienceLine): string {
  const when = e.from && e.to ? `${e.from} to ${e.to}` : e.from ? `from ${e.from}` : e.to ? `until ${e.to}` : null
  return [e.title, e.company ? `at ${e.company}` : null, when].filter(Boolean).join(', ')
}

/** One certification line: "AWS Solutions Architect, Amazon Web Services, 2022". */
export function certificationSays(c: CertificationLine): string {
  return [c.name, c.issuer, c.year !== null ? String(c.year) : null].filter(Boolean).join(', ')
}
