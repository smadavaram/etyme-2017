/**
 * The public profile link (decision 211 addition 3, read with decision 170).
 *
 * A candidate's interview-facing profile at /c/<slug>: name, title, skills,
 * experience, education and certifications. Inside the firm by default.
 * A firm asks from its record; only her own yes turns the link on, and she
 * can turn it off. Never on it: rates, phone, email, work authorization or
 * notes. Pure rules only; the routes read and write the record.
 */
import { RESUME_SECTIONS, consentFieldOf, type SectionConsent } from '@/lib/public-site/three-doors'

export type PublicLinkState = 'PUBLIC' | 'ASKED' | 'PRIVATE'

/** The badge on the firm's candidate card. */
export const PUBLIC_LINK_BADGE: Record<PublicLinkState, { label: string; chip: string }> = {
  PUBLIC: { label: 'Public', chip: 'chip--verified' },
  ASKED: { label: 'Asked, waiting for her yes', chip: 'chip--attention' },
  PRIVATE: { label: 'Private', chip: 'chip--passive' },
}

export type LinkFacts = { slug: string | null; pageLiveAt: Date | null; publicAskedAt: Date | null }

/** Public only with an address and her switch on; asked while a firm's ask waits on her. */
export function publicLinkState(f: LinkFacts): PublicLinkState {
  if (f.slug && f.pageLiveAt) return 'PUBLIC'
  if (f.publicAskedAt) return 'ASKED'
  return 'PRIVATE'
}

export function publicLinkPath(f: LinkFacts): string | null {
  return publicLinkState(f) === 'PUBLIC' ? `/c/${f.slug}` : null
}

/** Whether a firm may send the ask now, with the sentence when not. */
export function mayAskPublic(f: LinkFacts, name: string): { ok: true } | { ok: false; says: string } {
  const s = publicLinkState(f)
  if (s === 'PUBLIC') return { ok: false, says: `${name}’s profile is already public.` }
  if (s === 'ASKED') return { ok: false, says: `${name} was asked already. It waits on her yes.` }
  return { ok: true }
}

/** The fields her one yes writes: the page on, every interview section shown, the ask closed. */
export function herYesToPublic(current: SectionConsent & { slug: string | null }, slug: string, now: Date): Record<string, Date | string | null> {
  const data: Record<string, Date | string | null> = { pageLiveAt: now, publicAskedAt: null, publicAskedByCompanyId: null }
  if (!current.slug) data.slug = slug
  for (const s of RESUME_SECTIONS) {
    if (s === 'completions') continue
    const f = consentFieldOf(s)
    data[f] = (current[f] as Date | null | undefined) ?? now
  }
  return data
}

/** Her no, or turning it off later: the page off, the ask closed. Sections stay as she set them. */
export function herNoToPublic(): Record<string, null> {
  return { pageLiveAt: null, publicAskedAt: null, publicAskedByCompanyId: null }
}

// ── What the public page may show ─────────────────────────────────────

/** Never on the public page, whatever the record holds (decision 211 addition 3). */
export const PUBLIC_PROFILE_FORBIDDEN = ['rate', 'phone', 'email', 'workAuth', 'notes'] as const

export type EducationLine = { qualification: string | null; fieldOfStudy: string | null; institution: string | null; year: number | null }

export type PublicProfileInput = {
  name: string
  headline: string | null
  skills: string[]
  education: unknown
  certifications: string[]
  // Read so the rule is tested against a full record; never copied out.
  rate?: unknown
  phone?: unknown
  email?: unknown
  workAuth?: unknown
  notes?: unknown
}

export type PublicProfile = {
  name: string
  title: string | null
  skills: string[]
  education: string[]
  certifications: string[]
}

/** One education line as a sentence, without the résumé quote it was read from. */
export function educationSays(e: EducationLine): string | null {
  const degree = [e.qualification, e.fieldOfStudy && `in ${e.fieldOfStudy}`].filter(Boolean).join(' ')
  const parts = [degree || null, e.institution, e.year != null ? String(e.year) : null].filter(Boolean)
  return parts.length ? parts.join(', ') : null
}

function educationLines(stored: unknown): string[] {
  if (!Array.isArray(stored)) return []
  return stored
    .map((x) => (x && typeof x === 'object' ? educationSays({
      qualification: typeof x.qualification === 'string' ? x.qualification : null,
      fieldOfStudy: typeof x.fieldOfStudy === 'string' ? x.fieldOfStudy : null,
      institution: typeof x.institution === 'string' ? x.institution : null,
      year: typeof x.year === 'number' ? x.year : null,
    }) : null))
    .filter((s): s is string => Boolean(s))
}

/** The interview-facing profile: an allow-list, so a field added to the record later never leaks. */
export function publicProfileOf(i: PublicProfileInput): PublicProfile {
  return {
    name: i.name,
    title: i.headline,
    skills: [...i.skills],
    education: educationLines(i.education),
    certifications: [...new Set(i.certifications.map((c) => c.trim()).filter(Boolean))],
  }
}

/**
 * Her certifications for the public page: the ones Etyme issued her and the
 * ones she typed on her own profile. Never the name of a paper on file: a
 * firm names its own papers, an uploaded paper is nobody's verdict, and a
 * name such as a naturalization certificate or a driver's license would put
 * her work authorization or her identity on a public page.
 */
export function publicCertifications(i: { issued: string[]; typedByHer: unknown }): string[] {
  const typed = (Array.isArray(i.typedByHer) ? i.typedByHer : [])
    .map((r) => (r && typeof r === 'object' ? (r as Record<string, unknown>).name : null))
    .filter((v): v is string => typeof v === 'string')
  return [...new Set([...i.issued, ...typed].map((c) => c.trim()).filter(Boolean))]
}

/** `canAsk` is false before her yes: the ask route refuses such a firm, so the button is not drawn. */
export type CardLink = { state: PublicLinkState; badge: string; url: string | null; canAsk: boolean }

/**
 * The firm's card. Before her yes on a record whose words are not the
 * firm's (`typed`), it reads only its own ask: her page is not read.
 */
export function publicLinkOnCard(
  p: LinkFacts & { publicAskedByCompanyId: string | null },
  typed: boolean,
  companyId: string | null | undefined,
): CardLink {
  const facts: LinkFacts = typed
    ? { slug: null, pageLiveAt: null, publicAskedAt: p.publicAskedByCompanyId === companyId ? p.publicAskedAt : null }
    : p
  const state = publicLinkState(facts)
  return { state, badge: PUBLIC_LINK_BADGE[state].label, url: publicLinkPath(facts), canAsk: !typed }
}
