/**
 * Decision 211 addition 2 item 1: supplier-requested onboarding.
 *
 * The firm presses "Request onboarding" on its candidate record. That
 * stamps the ask, tells her in the app and, only where email can leave,
 * emails her the invitation. Her own Accept on her page starts her part:
 * she completes her profile there. Pure rules; the routes read them.
 */

import {
  readCertificates, readExperience, readLinkedin, readRelocation, readTimezone, readWorkType,
  type CertificateEntry, type ExperienceEntry, type WorkType,
} from './profile-entries'

export type OnboardingState = 'NOT_ASKED' | 'ASKED' | 'ACCEPTED'
export type OnboardingFacts = { onboardingAskedAt: Date | null; onboardingAcceptedAt: Date | null }

export const ONBOARDING_BADGE: Record<OnboardingState, { label: string; chip: string }> = {
  NOT_ASKED: { label: 'Not started', chip: 'chip--passive' },
  ASKED: { label: 'Asked, waiting for her yes', chip: 'chip--attention' },
  ACCEPTED: { label: 'Onboarding accepted', chip: 'chip--verified' },
}

export function onboardingState(f: OnboardingFacts): OnboardingState {
  if (f.onboardingAcceptedAt) return 'ACCEPTED'
  if (f.onboardingAskedAt) return 'ASKED'
  return 'NOT_ASKED'
}

/** The firm's card: it reads only its own ask, never another firm's. */
export function onboardingOnCard(
  p: OnboardingFacts & { onboardingAskedByCompanyId: string | null },
  companyId: string | null | undefined,
): { state: OnboardingState; badge: string } {
  const ours = p.onboardingAskedByCompanyId != null && p.onboardingAskedByCompanyId === companyId
  const state = ours ? onboardingState(p) : 'NOT_ASKED'
  return { state, badge: ONBOARDING_BADGE[state].label }
}

/** One firm's ask, as the record keeps it (`OnboardingAsk`): one row per firm and person. */
export type AskRow = { companyId: string; askedAt: Date; acceptedAt: Date | null }

/** A firm's own row as the card's facts. No row reads as not asked. */
export function factsOfAsk(a: AskRow | null | undefined): OnboardingFacts & { onboardingAskedByCompanyId: string | null } {
  return { onboardingAskedAt: a?.askedAt ?? null, onboardingAcceptedAt: a?.acceptedAt ?? null, onboardingAskedByCompanyId: a?.companyId ?? null }
}

/**
 * Her side, over every firm's ask. She is shown one open ask at a time,
 * the oldest first, and her Accept answers that one. Her documents open
 * once she has accepted any firm's onboarding.
 */
export function herOnboarding<A extends AskRow>(asks: A[]): { state: OnboardingState; accepted: boolean; open: A | null } {
  const open = asks.filter((a) => !a.acceptedAt).sort((x, y) => x.askedAt.getTime() - y.askedAt.getTime())[0] ?? null
  const accepted = asks.some((a) => a.acceptedAt)
  return { state: open ? 'ASKED' : accepted ? 'ACCEPTED' : 'NOT_ASKED', accepted, open }
}

export function mayRequestOnboarding(f: OnboardingFacts, name: string): { ok: true } | { ok: false; says: string } {
  const s = onboardingState(f)
  if (s === 'ASKED') return { ok: false, says: `${name} was already asked. Her onboarding waits for her yes.` }
  if (s === 'ACCEPTED') return { ok: false, says: `${name} already accepted her onboarding.` }
  return { ok: true }
}

/**
 * What the firm reads after the request. It says an email went only when
 * the send itself says it left (`EmailSent.state === 'SENT'`), never from a
 * setting alone.
 */
export function onboardingRequestedSays(name: string, mail: 'SENT' | 'NOT_SENT' | 'NO_MAIL'): string {
  if (mail === 'SENT') return `Onboarding requested. ${name}'s invitation was emailed.`
  if (mail === 'NOT_SENT') return `Onboarding requested. The email to ${name} did not leave; she sees the request on her page when she signs in.`
  return `Onboarding requested. Email is not set up here, so ${name} sees the request on her page when she signs in.`
}

export function onboardingLetter(i: { firm: string; name: string; signInUrl: string }): { subject: string; body: string } {
  return {
    subject: `${i.firm} asks you to complete your onboarding`,
    body:
      `Hello ${i.name},\n\n${i.firm} asks you to complete your onboarding on Etyme.\n\n` +
      `Sign in, accept, and fill in your profile: ${i.signInUrl}\n\n` +
      `Your phone, rate and work authorization are never shown publicly.`,
  }
}

// ── Her profile ─────────────────────────────────────────────────────────

/** Every field she completes, with the label her screen prints. The contract test reads this. */
export const PROFILE_FIELDS = [
  { key: 'name', label: 'Full name' },
  { key: 'headline', label: 'Title' },
  { key: 'phone', label: 'Phone' },
  { key: 'workAuth', label: 'Work authorization' },
  { key: 'location', label: 'Location' },
  { key: 'skills', label: 'Skills' },
  { key: 'education', label: 'Education' },
  { key: 'certifications', label: 'Certifications' },
  { key: 'experience', label: 'Experience' },
  // Legacy parity B10: where she works from, and how.
  { key: 'timezone', label: 'Time zone' },
  { key: 'relocation', label: 'Open to relocation' },
  { key: 'workType', label: 'Work type' },
  { key: 'linkedinUrl', label: 'LinkedIn' },
] as const

export type ProfileKey = (typeof PROFILE_FIELDS)[number]['key']

export type ProfileData = {
  name?: string
  headline?: string | null
  phone?: string | null
  workAuth?: string | null
  location?: string | null
  skills?: string[]
  /** Her own education lines; merged with the résumé's by `mergeEducation`. */
  education?: string[]
  certifications?: CertificateEntry[] | null
  experience?: ExperienceEntry[] | null
  timezone?: string | null
  relocation?: boolean | null
  workType?: WorkType | null
  linkedinUrl?: string | null
}

type Refused = { ok: false; field: ProfileKey; says: string }

const text = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : null)
const lines = (v: unknown): string[] | null => {
  if (v == null) return null
  const arr = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/\n|;/) : null
  if (!arr) return null
  return arr.map((x) => text(typeof x === 'string' ? x : (x as any)?.name ?? (x as any)?.title ?? (x as any)?.institution ?? '')).filter((x): x is string => !!x)
}

/**
 * Reads the body her profile form sends. Only the fields present are
 * changed. A field she empties is cleared, never refused, except her name.
 * Education takes one line each. Certifications and experience take one
 * entry each, with its own fields (`profile-entries`); a line typed the
 * old way is an entry holding its name or title alone.
 */
export function profileBody(b: Record<string, unknown> | null, today?: string): { ok: true; data: ProfileData } | Refused {
  if (!b || typeof b !== 'object') return { ok: false, field: 'name', says: 'Nothing was sent to save.' }
  const data: ProfileData = {}
  if ('name' in b) {
    const n = text(b.name)
    if (!n || n.length < 2) return { ok: false, field: 'name', says: 'Your full name is needed.' }
    if (n.length > 120) return { ok: false, field: 'name', says: 'Your full name is longer than 120 characters.' }
    data.name = n
  }
  if ('headline' in b) {
    const t = text(b.headline)
    if (t && t.length > 120) return { ok: false, field: 'headline', says: 'Your title is longer than 120 characters.' }
    data.headline = t || null
  }
  if ('phone' in b) {
    const ph = text(b.phone)
    if (ph && !/^\+?[0-9 ().-]{7,20}$/.test(ph)) return { ok: false, field: 'phone', says: 'Your phone holds only digits, spaces, dashes and a leading +.' }
    data.phone = ph || null
  }
  if ('workAuth' in b) {
    const w = text(b.workAuth)
    if (w && w.length > 60) return { ok: false, field: 'workAuth', says: 'Your work authorization is longer than 60 characters.' }
    data.workAuth = w || null
  }
  if ('location' in b) {
    const l = text(b.location)
    if (l && l.length > 120) return { ok: false, field: 'location', says: 'Your location is longer than 120 characters.' }
    data.location = l || null
  }
  if ('skills' in b) {
    const s = Array.isArray(b.skills) ? b.skills : typeof b.skills === 'string' ? b.skills.split(',') : null
    if (!s) return { ok: false, field: 'skills', says: 'Your skills are a list, separated by commas.' }
    data.skills = [...new Set(s.map(text).filter((x): x is string => !!x))].slice(0, 50)
  }
  if ('education' in b) {
    const e = lines(b.education)
    data.education = e ?? []
  }
  if ('certifications' in b) {
    const c = readCertificates(b.certifications, today)
    if (!c.ok) return { ok: false, field: 'certifications', says: c.says }
    data.certifications = c.entries.length ? c.entries : null
  }
  if ('experience' in b) {
    const x = readExperience(b.experience, today)
    if (!x.ok) return { ok: false, field: 'experience', says: x.says }
    data.experience = x.entries.length ? x.entries : null
  }
  if ('timezone' in b) {
    const z = readTimezone(b.timezone)
    if (!z.ok) return { ok: false, field: 'timezone', says: z.says }
    data.timezone = z.value
  }
  if ('relocation' in b) {
    const r = readRelocation(b.relocation)
    if (!r.ok) return { ok: false, field: 'relocation', says: r.says }
    data.relocation = r.value
  }
  if ('workType' in b) {
    const w = readWorkType(b.workType)
    if (!w.ok) return { ok: false, field: 'workType', says: w.says }
    data.workType = w.value
  }
  if ('linkedinUrl' in b) {
    const l = readLinkedin(b.linkedinUrl)
    if (!l.ok) return { ok: false, field: 'linkedinUrl', says: l.says }
    data.linkedinUrl = l.value
  }
  return { ok: true, data }
}

/**
 * Her education lines join the résumé's: lines read off a résumé, and her
 * corrections of them, are kept; her own added lines are replaced by what
 * she typed now. Stored in the shape `educationOf` reads.
 */
export function mergeEducation(stored: unknown, typed: string[], today: string): unknown[] {
  const kept = (Array.isArray(stored) ? stored : []).filter((r) => {
    const x = r as Record<string, unknown> | null
    return x && typeof x === 'object' && !(x.source === 'PERSON' && !x.corrects)
  })
  const mine = typed.map((line) => ({ institution: line, qualification: null, fieldOfStudy: null, year: null, quote: line, source: 'PERSON', corrects: null, saidOn: today }))
  return [...kept, ...mine]
}

/** Her own added education lines, for the form to show back. */
export function ownEducationLines(stored: unknown): string[] {
  return (Array.isArray(stored) ? stored : [])
    .map((r) => r as Record<string, unknown> | null)
    .filter((x) => x && x.source === 'PERSON' && !x.corrects && typeof x.quote === 'string')
    .map((x) => String(x!.quote))
}

export function namesOf(stored: unknown, key: 'name' | 'title'): string[] {
  return (Array.isArray(stored) ? stored : [])
    .map((r) => (r && typeof r === 'object' ? (r as Record<string, unknown>)[key] : null))
    .filter((v): v is string => typeof v === 'string' && v.trim() !== '')
}
