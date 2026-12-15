/**
 * A firm's own Terms and Privacy pages (Sharath, 2026-12-15). Pure: no
 * database, no React.
 *
 * - Every door has both pages from day one, linked from its footer. With no
 *   saved version, a page shows the platform's standard text, named as such.
 * - The Owner edits or replaces the text in Settings. It is the firm's text:
 *   Etyme writes none of it for them, and the standard text is only where
 *   every firm starts.
 * - Every save is a new version on the firm's record (who, when), and every
 *   earlier version is kept. Saving "use the standard text" is a version too.
 *
 * The standard text below needs a lawyer's read before release (For Pax).
 */

export const LEGAL_KINDS = ['TERMS', 'PRIVACY'] as const
export type LegalKind = (typeof LEGAL_KINDS)[number]

export const isLegalKind = (v: unknown): v is LegalKind => typeof v === 'string' && (LEGAL_KINDS as readonly string[]).includes(v)

export const LEGAL_TITLES: Record<LegalKind, string> = { TERMS: 'Terms of use', PRIVACY: 'Privacy notice' }
/** The path segment on the firm's address: /terms and /privacy. */
export const LEGAL_PATHS: Record<LegalKind, string> = { TERMS: 'terms', PRIVACY: 'privacy' }
export const legalKindOfPath = (seg: string): LegalKind | null =>
  (Object.entries(LEGAL_PATHS).find(([, p]) => p === seg)?.[0] as LegalKind | undefined) ?? null

/** Where a firm's legal page lives, from inside its door. */
export const legalHref = (slug: string, kind: LegalKind): string => `/site/${encodeURIComponent(slug)}/${LEGAL_PATHS[kind]}`

/** Longest text the Owner may save, so a page stays a page. */
export const LEGAL_MAX_CHARS = 40_000

/** The footer line under a page still on the standard text. */
export const STANDARD_TEXT_SAYS = 'This is the standard text every firm on the platform starts with, until the firm writes its own.'
/** The footer line under the firm's own text. */
export const OWN_TEXT_SAYS = 'This text is written by the firm itself.'

/** The platform's standard text, paragraphs separated by a blank line. The firm's name is the only thing filled in. */
export function standardLegalText(kind: LegalKind, firm: string): string {
  if (kind === 'TERMS') {
    return [
      `This website belongs to ${firm}. By using it, you agree to these terms.`,
      `The site describes the work ${firm} does, the jobs it has open, and the courses it offers. Nothing on it is an offer of employment, a contract, or a promise of a placement. Any engagement is agreed separately, in writing, with ${firm}.`,
      `Counts and figures on this site are read from work recorded on the platform the site runs on. They describe what happened. They are not a guarantee of what will happen.`,
      `Courses on this site are offered to help you get ready for work. Taking a course is optional and separate from applying for any job, and finishing one does not entitle you to a job.`,
      `Please use the site for its purpose. Do not try to reach parts of it you were not given access to, do not interfere with how it works, and do not use it to send anything unlawful or misleading.`,
      `${firm} may change this site and these terms. The version shown here is the one that applies today.`,
      `If you have a question about these terms, contact ${firm} through the contact details on its site.`,
    ].join('\n\n')
  }
  return [
    `This notice explains what ${firm} collects through this website and what it does with it.`,
    `What you give us: when you send a question, ask to join the bench, apply for a job, or start a course, we keep what you enter, such as your name, your email address, and what you wrote. We use it only to answer you and to do what you asked.`,
    `What we do not do: we do not sell your information. A client of ${firm} sees your details only when you have agreed to be put forward for its job. Your progress in a course is not shown to a client.`,
    `How long we keep it: we keep your information while it is needed for the purpose you gave it for, and as long as the law requires after that.`,
    `Your choices: you can ask ${firm} to show you what it holds about you, to correct it, or to delete it, where the law allows. You can stop receiving messages from ${firm} at any time.`,
    `This site runs on a platform that stores the information on ${firm}'s behalf and uses it only to run the site.`,
    `If you have a question about this notice or your information, contact ${firm} through the contact details on its site.`,
  ].join('\n\n')
}

export type LegalVersion = { version: number; body: string | null; writtenById: string; writtenAt: Date }

/** What a door shows for one kind: the newest version's text, or the standard text where there is none or it says so. */
export function currentLegal(kind: LegalKind, firm: string, versions: readonly LegalVersion[]): { kind: LegalKind; title: string; body: string; isStandard: boolean; version: number | null; since: Date | null } {
  const newest = [...versions].sort((a, b) => b.version - a.version)[0]
  const own = newest && newest.body !== null && newest.body.trim() !== ''
  return {
    kind,
    title: LEGAL_TITLES[kind],
    body: own ? newest!.body! : standardLegalText(kind, firm),
    isStandard: !own,
    version: newest?.version ?? null,
    since: newest?.writtenAt ?? null,
  }
}

/** What the Owner may save: their own text, or null for "back to the standard text". */
export function checkLegalBody(v: unknown): { ok: true; value: string | null } | { ok: false; says: string } {
  if (v === null) return { ok: true, value: null }
  if (typeof v !== 'string') return { ok: false, says: 'Send the text of the page, or none to use the standard text.' }
  const t = v.replace(/\r\n/g, '\n').trim()
  if (!t) return { ok: false, says: 'The page cannot be empty. To use the standard text, choose that instead.' }
  if (t.length > LEGAL_MAX_CHARS) return { ok: false, says: `The page is up to ${LEGAL_MAX_CHARS.toLocaleString('en-US')} characters.` }
  return { ok: true, value: t }
}
