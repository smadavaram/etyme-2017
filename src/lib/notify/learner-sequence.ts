/**
 * The four letters to a learner on the free course (Phase 4.2, Pax's
 * rulings of 2026-12-02): starting point, first lesson, progress,
 * completion.
 *
 * The rules, all held here so a letter and its gate cannot disagree:
 *   - The four texts are approved once, as one pack, by an Owner of the
 *     course tenant. Until a recorded approval names the pack as it reads
 *     today, nothing is sent. Changing a word of any letter changes the
 *     pack's fingerprint, and the old approval no longer covers it.
 *   - Each letter carries the tenant's own postal address, read from its
 *     Settings. A tenant with none sends nothing and is told why.
 *   - Only people who said yes: a course door lead (letters 1 and 2 only,
 *     because the door records no progress) and a signed-in learner whose
 *     yes to updates stands (all four, read from her own record).
 *   - Each letter says what her own record shows. No countdown, no price,
 *     no discount, no hurry, and never "certification".
 *   - At most one letter per stage per person, ever, and at most one
 *     letter per person per run.
 *
 * Pure: no database, no mail. `learner-sequence-run` does those.
 */
import { createHash } from 'crypto'

export type Stage = 'STARTING_POINT' | 'FIRST_LESSON' | 'PROGRESS' | 'COMPLETION'
export const STAGES: readonly Stage[] = ['STARTING_POINT', 'FIRST_LESSON', 'PROGRESS', 'COMPLETION']

/** Days between the first letter and the second, so two never arrive together. */
export const FIRST_LESSON_AFTER_DAYS = 3

// ── The letters, as approved ─────────────────────────────────────────

export interface LetterText { subject: string; body: string }

/**
 * The four texts. A word changed here changes `packFingerprint`, which
 * voids the approval on record until an Owner approves the new pack.
 * `{…}` is filled from her record and the tenant's Settings.
 */
export const LETTERS: Readonly<Record<Stage, LetterText>> = {
  STARTING_POINT: {
    subject: 'Your starting point in the free course from {firm}',
    body: [
      'Hello,',
      '',
      'You asked to hear about the free course from {firm}. You start on the {track} track.',
      'The first lesson is "{firstLesson}". Open it here: {trackUrl}',
    ].join('\n'),
  },
  FIRST_LESSON: {
    subject: 'The first lesson of your {track} track',
    body: [
      'Hello,',
      '',
      'The first lesson of your {track} track is "{firstLesson}".{recordLine}',
      'Open it here: {trackUrl}',
    ].join('\n'),
  },
  PROGRESS: {
    subject: 'Your progress on the {track} track',
    body: [
      'Hello,',
      '',
      'Your record shows {done} of {total} lessons finished on the {track} track.',
      'Your next lesson is "{nextLesson}". Open it here: {trackUrl}',
    ].join('\n'),
  },
  COMPLETION: {
    subject: 'You finished the {track} track',
    body: [
      'Hello,',
      '',
      'Your record shows all {total} lessons of the {track} track finished.',
      'Your learning home is here: {homeUrl}{completionLine}',
    ].join('\n'),
  },
}

/** The lines every letter ends with: who sent it, where they are, and how to stop. */
export const FOOTER = [
  '',
  'This email came from {firm}, {postal}.',
  'To stop these emails, open this link and they end at once: {stopUrl}',
].join('\n')

/** The sentence letter 2 adds for a signed-in learner, read off her record. A door lead gets none: the door keeps no progress. */
export const NO_LESSON_YET_LINE = ' Your record shows no lessons finished yet.'
/** The sentence letter 4 adds only where she chose to show her Course completion page. */
export const COMPLETION_PAGE_LINE = '\nYour Course completion page, which you chose to show, is here: {completionUrl}'

/** The fingerprint of the pack: the four texts, the footer and the two record lines. Any change gives a new one. */
export function packFingerprint(letters: Readonly<Record<Stage, LetterText>> = LETTERS): string {
  const h = createHash('sha256')
  for (const s of STAGES) h.update(`${s}\u0000${letters[s].subject}\u0000${letters[s].body}\u0000`)
  h.update(`${FOOTER}\u0000${NO_LESSON_YET_LINE}\u0000${COMPLETION_PAGE_LINE}`)
  return h.digest('hex')
}

/** What the approval row carries, so the ledger names the pack and the exact words approved. */
export function packOnRecord(letters: Readonly<Record<Stage, LetterText>> = LETTERS) {
  return { pack: 'LEARNER_SEQUENCE', fingerprint: packFingerprint(letters), letters, footer: FOOTER, noLessonYetLine: NO_LESSON_YET_LINE, completionPageLine: COMPLETION_PAGE_LINE }
}

/** Does an approval on record cover the pack as it reads now. */
export function approvalCovers(approved: { fingerprint?: unknown } | null | undefined, now: string = packFingerprint()): boolean {
  return !!approved && approved.fingerprint === now
}

// ── Why nothing sends ───────────────────────────────────────────────

export const SAYS = {
  notApproved: 'Nothing is sent. The four learner letters wait for an Owner to approve them as one pack.',
  textChanged: 'Nothing is sent. A letter changed after the pack was approved, so an Owner approves the new pack first.',
  noPostal: 'Nothing is sent. Add the firm’s postal address in Settings, Company, so every letter can carry it.',
  noLink: 'Nothing is sent. This deployment has no public address, so a letter would carry broken links.',
  noMail: 'Nothing is sent. No email can be sent from here yet.',
  noTenant: 'Nothing is sent. The course firm is not on this deployment.',
  ready: 'The four learner letters are approved and send as each person reaches a stage.',
  approved: 'The learner letter pack is approved. Each letter now sends once, as each person reaches its stage.',
  notOwner: 'Only an Owner of the course firm approves the learner letter pack.',
  alreadyApproved: 'This pack is already approved. Nothing changed.',
} as const

/** The first reason nothing may send, or null when the sequence may run. Order: the approval, then the address, then the links, then mail. */
export function sequenceBlock(i: { approval: { fingerprint?: unknown } | null; postal: string | null; base: string | null; mail: boolean; fingerprint?: string }): string | null {
  if (!i.approval) return SAYS.notApproved
  if (!approvalCovers(i.approval, i.fingerprint ?? packFingerprint())) return SAYS.textChanged
  if (!i.postal) return SAYS.noPostal
  if (!i.base) return SAYS.noLink
  if (!i.mail) return SAYS.noMail
  return null
}

// ── Who is due which letter ─────────────────────────────────────────

const DAY = 86_400_000

export interface DoorLeadFacts {
  kind: 'DOOR'
  consentAt: Date | null
  unsubscribed: boolean
  bounced: boolean
  /** Lower-case stage names already sent (or tried) to this person. */
  sent: Partial<Record<Stage, Date>>
  /** Whether the door's track is open to learners. */
  trackOpen: boolean
}

export interface LearnerFacts {
  kind: 'LEARNER'
  saidYes: boolean
  unsubscribed: boolean
  bounced: boolean
  sent: Partial<Record<Stage, Date>>
  trackOpen: boolean
  done: number
  total: number
}

/** The one letter this person is due now, or null. Never a stage already sent; never two in one run. */
export function dueStage(f: DoorLeadFacts | LearnerFacts, now: Date): Stage | null {
  if (f.unsubscribed || f.bounced || !f.trackOpen) return null
  const secondDue = (first: Date | undefined) => !!first && now.getTime() - first.getTime() >= FIRST_LESSON_AFTER_DAYS * DAY
  if (f.kind === 'DOOR') {
    if (!f.consentAt) return null
    if (!f.sent.STARTING_POINT) return 'STARTING_POINT'
    if (!f.sent.FIRST_LESSON && secondDue(f.sent.STARTING_POINT)) return 'FIRST_LESSON'
    return null
  }
  if (!f.saidYes || f.total === 0) return null
  if (f.done >= f.total) return f.sent.COMPLETION ? null : 'COMPLETION'
  if (f.done > 0) return f.sent.PROGRESS ? null : 'PROGRESS'
  if (!f.sent.STARTING_POINT) return 'STARTING_POINT'
  if (!f.sent.FIRST_LESSON && secondDue(f.sent.STARTING_POINT)) return 'FIRST_LESSON'
  return null
}

// ── Writing one letter ──────────────────────────────────────────────

export interface LetterFill {
  firm: string
  postal: string
  stopUrl: string
  track: string
  trackUrl: string
  firstLesson: string
  /** Signed-in learner only. */
  learner?: { done: number; total: number; nextLesson: string | null; homeUrl: string; completionUrl: string | null }
}

const fill = (t: string, v: Record<string, string>) => t.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? '')

/** One letter, from the approved text, her record and the tenant's Settings. */
export function writeLetter(stage: Stage, f: LetterFill): LetterText {
  const l = f.learner
  const v: Record<string, string> = {
    firm: f.firm, postal: f.postal, stopUrl: f.stopUrl, track: f.track, trackUrl: f.trackUrl, firstLesson: f.firstLesson,
    recordLine: l ? NO_LESSON_YET_LINE : '',
    done: String(l?.done ?? 0), total: String(l?.total ?? 0), nextLesson: l?.nextLesson ?? '',
    homeUrl: l?.homeUrl ?? '',
    completionLine: l?.completionUrl ? fill(COMPLETION_PAGE_LINE, { completionUrl: l.completionUrl }) : '',
  }
  return { subject: fill(LETTERS[stage].subject, v), body: fill(LETTERS[stage].body + '\n' + FOOTER, v) }
}

/** A door's track label ("Kids/student", "IT — Upgrade") to a course track key, by its card's label. */
export function trackKeyForLabel(label: string, cards: readonly { track: string; label: string }[]): string | null {
  const norm = (s: string) => s.replace(/\s+/g, '').toLowerCase()
  return cards.find((c) => norm(c.label) === norm(label))?.track ?? null
}

/** The ledger's words. */
export const SEQ_LEDGER = {
  approved: 'LEARNER_PACK_APPROVED',
  sent: 'LEARNER_LETTER_SENT',
  failed: 'LEARNER_LETTER_FAILED',
} as const
