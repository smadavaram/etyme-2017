import { randomBytes } from 'node:crypto'

/**
 * The public credential page of one completed course (record 133, Phase 1).
 * Shown only with the learner's own yes, checked against the record every
 * time, and hers to take down. Pure apart from the code generator; the
 * route and the page do the reading.
 */

/** An id nobody can guess: 16 random bytes, URL-safe. */
export const newVerificationCode = (): string => randomBytes(16).toString('base64url')

export type CredentialRefusal = 'PLUGIN_OFF' | 'NO_SUCH_CODE' | 'OTHER_FIRM' | 'NOT_COMPLETE' | 'NOT_SHOWN' | 'REVOKED'

/**
 * Whether a credential page may be read. Every refusal reads the same to a
 * stranger (the page is "not found"); the reasons are for the tests and the
 * learner's own screen.
 */
export function mayShowCredential(o: {
  pluginOn: boolean
  row: { companyId: string; shownAt: Date | null; revokedAt: Date | null } | null
  tenantId: string
  enrollmentStatus: string | null | undefined
}): { ok: true } | { ok: false; reason: CredentialRefusal } {
  if (!o.pluginOn) return { ok: false, reason: 'PLUGIN_OFF' }
  if (!o.row) return { ok: false, reason: 'NO_SUCH_CODE' }
  if (o.row.companyId !== o.tenantId) return { ok: false, reason: 'OTHER_FIRM' }
  if (o.enrollmentStatus !== 'COMPLETED') return { ok: false, reason: 'NOT_COMPLETE' }
  if (o.row.revokedAt) return { ok: false, reason: 'REVOKED' }
  if (!o.row.shownAt) return { ok: false, reason: 'NOT_SHOWN' }
  return { ok: true }
}

/**
 * The course's own title for a credential, with no other firm's name in it.
 * A course made by one firm and taken at another carries its creator's name
 * in the title ("... Tapin onboarding"); the page of the issuing firm must
 * not. Names of firms that are not the issuer are cut out; where the issuer
 * is the creator the title stands as written.
 */
export function credentialCourseTitle(title: string, creatorNames: readonly (string | null | undefined)[], issuer: string): string {
  let out = title
  for (const n of creatorNames) {
    const name = n?.trim()
    if (!name || name.toLowerCase() === issuer.trim().toLowerCase()) continue
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    out = out.replace(new RegExp(`(^|[^\\p{L}\\p{N}])${esc}(?![\\p{L}\\p{N}])\\s*`, 'giu'), '$1')
  }
  out = out.replace(/\s{2,}/g, ' ').replace(/\s+([—–:,-])\s*$/, '').replace(/^\s*[—–:,-]\s*/, '').trim()
  return out || title
}

/** What the public page is called, on the page, in its title and in the share (Pax, 2026-12-02). */
export const COMPLETION_PAGE_TITLE = 'Course completion'

/** The address a credential lives at on its firm's learning site. */
export const credentialPath = (tenantSlug: string, code: string): string => `/learn/${tenantSlug}/credential/${code}`

/**
 * The one share a learner may press: a plain post carrying her page's
 * address (Pax, 2026-12-02). The add-to-profile link was dropped: it filed
 * the page under a heading this page never uses, and carried more than the
 * address. Her own click; nothing posts for her.
 */
export const SHARE_KINDS = ['post'] as const
export type ShareKind = (typeof SHARE_KINDS)[number]

/**
 * The firm's public "What are you?" entry. The credential page and the
 * shared post both lead back to it, so a person who sees the credential can
 * start the course.
 */
export const entryPath = (tenantSlug: string): string => `/learn/${tenantSlug}`

/**
 * A "share a post" link: the network's documented share address, carrying
 * the one parameter it documents, the page to share. The credential page
 * is that page; its own address is the public one, and it links back to
 * the entry. Nothing is called and nothing is read back.
 */
export const SHARE_POST_PARAMS = ['url'] as const

export function sharePostUrl(credentialUrl: string): string {
  const q = new URLSearchParams({ url: credentialUrl })
  return `https://www.linkedin.com/sharing/share-offsite/?${q.toString()}`
}

/** Etyme's own name on the completion page of one of its own courses (180 #1). */
export const ETYME_ISSUER = 'Etyme'

/**
 * Who issues a course completion (181, fix for 180 #1). Etyme's own
 * courses (the LearnAI tracks, wherever a firm runs them) read "Issued by
 * Etyme". Every other course reads its publisher, the firm that owns the
 * course, and the page adds "Recorded on Etyme": Etyme keeps the record
 * and never signs a stranger's rubric as its own.
 */
export function completionIssuer(o: { trackKey: string | null | undefined; publisherName: string }): string {
  return o.trackKey ? ETYME_ISSUER : o.publisherName
}

/** The line under a publisher's name: Etyme holds the record, the publisher issues. */
export const RECORDED_ON_ETYME = 'Recorded on Etyme'
