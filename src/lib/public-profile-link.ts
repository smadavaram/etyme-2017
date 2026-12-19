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
  /** Each with its standing (Pax's ruling 2): `publicCertifications`. */
  certifications: PublicCertification[]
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
  certifications: PublicCertification[]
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
    certifications: [...new Map(i.certifications.filter((c) => c.name.trim()).map((c) => [c.name.trim(), { name: c.name.trim(), standing: c.standing }] as const)).values()],
  }
}

/**
 * Her certifications for the public page: the ones Etyme issued her and the
 * ones she typed on her own profile. Never the name of a paper on file: a
 * firm names its own papers, an uploaded paper is nobody's verdict, and a
 * name such as a naturalization certificate or a driver's license would put
 * her work authorization or her identity on a public page.
 *
Pax's paperwork rulings (2026-12-15, closing the Dec 11 hold), on the
 * converged design's three fact grades:
 *
 * - Proven: a certificate Etyme issued (a person graded it before it was
 *   issued, decisions 168 and 181), or a typed one whose uploaded paper a
 *   person has examined.
 * - Evidenced: she typed it and uploaded the paper; nobody has examined it yet.
 * - Claimed: she typed it and sent no paper.
 *
 * A typed line names its paper by `documentId`; only her own papers are
 * passed in, so a line cannot point at somebody else's. One name is listed
 * once, the higher grade winning. Pure.
 */
export type CertStanding = 'Proven' | 'Evidenced' | 'Claimed'
export type PublicCertification = { name: string; standing: CertStanding }

/** Her own uploaded paper, as the record holds it: sent, and whether a person examined it. */
export type CertPaper = { status: string; examinedAt: Date | string | null }

/** One certification's grade. Etyme's own issue is proven; a typed one is graded by its paper. */
export function certificationGrade(i: { issuedByEtyme: boolean; paper?: CertPaper | null }): CertStanding {
  if (i.issuedByEtyme) return 'Proven'
  const p = i.paper
  if (!p || !['UPLOADED', 'SIGNED'].includes(p.status)) return 'Claimed'
  return p.examinedAt ? 'Proven' : 'Evidenced'
}

const RANK: Record<CertStanding, number> = { Claimed: 0, Evidenced: 1, Proven: 2 }

export function publicCertifications(i: { issued: string[]; typedByHer: unknown; papers?: Readonly<Record<string, CertPaper>> }): PublicCertification[] {
  const typed = (Array.isArray(i.typedByHer) ? i.typedByHer : [])
    .map((r) => (r && typeof r === 'object' ? r as Record<string, unknown> : null))
    .filter((r): r is Record<string, unknown> => !!r && typeof r.name === 'string')
  const out = new Map<string, PublicCertification>()
  const put = (name: string, standing: CertStanding) => {
    const had = out.get(name)
    if (!had || RANK[standing] > RANK[had.standing]) out.set(name, { name, standing })
  }
  for (const n of i.issued.map((c) => c.trim()).filter(Boolean)) put(n, certificationGrade({ issuedByEtyme: true }))
  for (const r of typed) {
    const n = (r.name as string).trim()
    if (!n) continue
    const paper = typeof r.documentId === 'string' ? i.papers?.[r.documentId] ?? null : null
    put(n, certificationGrade({ issuedByEtyme: false, paper }))
  }
  return [...out.values()]
}

/**
 * Issued certificates still in force (review of ruling 2): one past its
 * expiry date is no longer a person's standing verdict, so it is not read
 * as issued and never reads Verified. Pure.
 */
export function issuedInForce(certs: { title: string; expiresAt: Date | null }[], now: Date): string[] {
  return certs.filter((c) => !c.expiresAt || c.expiresAt > now).map((c) => c.title)
}

/**
 * The one conditional write that takes the ask (review of ruling 3): it
 * matches only where no ask waits and the page is not public, the same
 * facts as `mayAskPublic`. Two clicks at once: one write matches, the
 * other matches nothing, so she gets one notice and one email. Pure.
 */
export function publicAskClaim(profileId: string) {
  return { id: profileId, publicAskedAt: null, OR: [{ slug: null }, { pageLiveAt: null }] }
}

export type PublicAskMail = 'SENT' | 'NOT_SENT' | 'NO_MAIL' | 'NO_ADDRESS'

/** What the firm reads after asking: "emailed" only when the send said SENT (ruling 3). Pure. */
export function publicAskedSays(name: string, mail: PublicAskMail): string {
  if (mail === 'SENT') return `${name} was asked and emailed. Her profile stays private until her yes.`
  if (mail === 'NO_ADDRESS') return `${name} was asked. No email address is on her record, so she sees the ask on her page. Her profile stays private until her yes.`
  if (mail === 'NOT_SENT') return `${name} was asked. The email did not leave; she sees the ask on her page. Her profile stays private until her yes.`
  return `${name} was asked. Email is not set up here, so she sees the ask on her page. Her profile stays private until her yes.`
}

/** The one letter for a public-profile ask (ruling 3). Never a reminder. Pure. */
export function publicProfileLetter(i: { firm: string; name: string; signInUrl: string }): { subject: string; body: string } {
  return {
    subject: `${i.firm} asks to share your profile by a public link`,
    body:
      `Hello ${i.name},\n\n${i.firm} asks to share your profile by a public link: name, title, skills, experience, education and certifications.\n\n` +
      `Never your rate, phone, email or work authorization.\n\n` +
      `Sign in and say yes or no on your page: ${i.signInUrl}`,
  }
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

// ── The public page itself (Pax, 2026-12-13) ──────────────────────────

/**
 * Everything the public page and its data address may carry: the six safe
 * fields and nothing else. Pax's build note of 2026-12-13: "shows ONLY the
 * safe fields: name, title, skills, experience, education, certifications".
 * So her own free-text intro, her location, her availability, her photo and
 * the separate list of courses are not on it: free text can carry a phone
 * number or an email address, and the others are not on the list. A course
 * a person confirmed already shows as a Verified certification.
 *
 * Each section still shows only while she shows it (decision 170). Pure.
 */
export const PUBLIC_PAGE_FIELDS = ['name', 'title', 'skills', 'experience', 'education', 'certifications'] as const

export type PublicPageInput = {
  portfolio: {
    name: string
    headline: string
    skills: { skill: string; years: number | null }[]
    engagements: { role: string; skills: string[]; lasted: string; sector: string | null; location: string | null; current: boolean }[]
    totalYears: number | null
  }
  shown: readonly string[]
  education: string[]
  certifications: PublicCertification[]
}

export type PublicPage = {
  name: string
  title: string | null
  skills: { skill: string; years: number | null }[] | null
  experience: { totalYears: number | null; engagements: { role: string; lasted: string; current: boolean; sector: string | null; skills: string[] }[] } | null
  education: string[] | null
  certifications: PublicCertification[] | null
}

export function publicPageOf(r: PublicPageInput): PublicPage {
  const show = (s: string) => r.shown.includes(s)
  const p = r.portfolio
  return {
    name: p.name,
    title: p.headline?.trim() ? p.headline : null,
    skills: show('skills') ? p.skills.map((s) => ({ skill: s.skill, years: s.years })) : null,
    // By sector, never the client and never where the work was done.
    experience: show('placements')
      ? { totalYears: p.totalYears, engagements: p.engagements.map((e) => ({ role: e.role, lasted: e.lasted, current: e.current, sector: e.sector, skills: [...e.skills] })) }
      : null,
    education: show('education') ? [...r.education] : null,
    certifications: show('certifications') ? r.certifications.map((c) => ({ name: c.name, standing: c.standing })) : null,
  }
}
