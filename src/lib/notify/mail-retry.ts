/**
 * An email notice that did not leave is tried again, and is never dropped
 * quietly (owner ruling, 2026-12-13: "three attempts with backoff, minutes,
 * then half an hour, then a couple of hours, then stop and surface the
 * failure on the decision queue; never drop a mail silently").
 *
 * What is tried again: the email notice (the letter `notify` sends about a
 * record, template "notice"). Before this, a notice whose email failed was
 * marked FAILED on its row and nobody at the firm heard. Its words are on
 * the notice row already, so a later try reads them from there and no
 * letter body is kept anywhere new (record 110 holds: the mail ledger never
 * keeps a body).
 *
 * What is not tried again, on purpose: every other letter. Each of those
 * answers the person who sent it, on her screen, at once, and several carry
 * a one-time link that is withdrawn when the send fails (a sign-in link, a
 * candidate sent to a client, a week's approval link). A late copy of one
 * of those would deliver a dead link, or a second invitation beside the one
 * she already sent again by hand.
 *
 * The rule, in order:
 *
 *   1. The first send fails. The notice is held, and the first new try is
 *      due five minutes later.
 *   2. A try that fails waits longer: thirty minutes, then two hours.
 *   3. The third try that fails is the last. The notice is given up on and
 *      one card is opened on the firm's decision queue, owed by the Owner,
 *      naming who did not hear. One open card per person, however many of
 *      her notices failed.
 *   4. A notice with no firm, or a firm with nobody to owe the card, is
 *      reported to Etyme's staff instead. Nothing ends without a reader.
 *
 * The waits are the soonest a try may go. A try goes when the retry job
 * runs, or right after another email notice leaves (the sender is plainly
 * working then), whichever comes first.
 *
 * Pure: no database, no fetch, no environment. The rows are written in
 * lib/notify/mail-retry-queue.
 */

/** Minutes to wait before each new try, in order. Three tries, then the card. */
export const RETRY_WAITS_MINUTES = [5, 30, 120] as const

/** How many new tries a held notice gets after its first send failed. */
export const RETRY_TRIES = RETRY_WAITS_MINUTES.length

/** How long one pass holds a notice it is trying, so two passes never send the same one. */
export const RETRY_LEASE_MINUTES = 10

/** The most notices one pass of the retry job tries. */
export const RETRY_BATCH = 25

/** The most notices tried right after another notice leaves. */
export const RETRY_NUDGE = 2

export type RetryState = 'WAITING' | 'SENT' | 'GAVE_UP'

export const RETRY_STATES: readonly RetryState[] = ['WAITING', 'SENT', 'GAVE_UP']

const MINUTE = 60_000

/** Whether a notice's delivery is one to hold for another try: an email that was tried and did not leave. */
export function worthAnotherTry(channel: string, deliveryState: string): boolean {
  return channel === 'EMAIL' && deliveryState === 'FAILED'
}

/** When the first new try is due, counted from the send that failed. */
export function firstTryAt(failedAt: Date): Date {
  return new Date(failedAt.getTime() + RETRY_WAITS_MINUTES[0] * MINUTE)
}

/** Until when a pass holds the notice it is trying. */
export function leaseUntil(now: Date): Date {
  return new Date(now.getTime() + RETRY_LEASE_MINUTES * MINUTE)
}

/** Whether a held notice may be tried now. */
export function isDue(row: { state: string; nextAttemptAt: Date | null }, now: Date): boolean {
  return row.state === 'WAITING' && row.nextAttemptAt !== null && row.nextAttemptAt.getTime() <= now.getTime()
}

/** The note kept on the row: at most 300 characters, never empty text. */
export function keptNote(note: string | null | undefined): string | null {
  const s = (note ?? '').replace(/\s+/g, ' ').trim()
  if (!s) return null
  return s.length > 300 ? s.slice(0, 299) + '…' : s
}

export interface RetryStep {
  state: RetryState
  attempts: number
  nextAttemptAt: Date | null
  settledAt: Date | null
  lastNote: string | null
}

/**
 * What a held notice becomes after one new try.
 *
 * `attempts` counts the new tries made so far, not the first send. A try
 * that left settles the row. A try that failed waits for the next one, and
 * the third failure gives up.
 */
export function afterTry(row: { attempts: number }, left: boolean, note: string | null | undefined, now: Date): RetryStep {
  const attempts = Math.max(0, Math.floor(row.attempts)) + 1
  if (left) return { state: 'SENT', attempts, nextAttemptAt: null, settledAt: now, lastNote: null }
  if (attempts >= RETRY_TRIES) return { state: 'GAVE_UP', attempts, nextAttemptAt: null, settledAt: now, lastNote: keptNote(note) }
  return {
    state: 'WAITING',
    attempts,
    nextAttemptAt: new Date(now.getTime() + RETRY_WAITS_MINUTES[attempts] * MINUTE),
    settledAt: null,
    lastNote: keptNote(note),
  }
}

/** "5 minutes", "30 minutes", "2 hours". */
export function waitWords(minutes: number): string {
  if (minutes < 60) return minutes === 1 ? '1 minute' : `${minutes} minutes`
  const hours = minutes / 60
  if (Number.isInteger(hours)) return hours === 1 ? '1 hour' : `${hours} hours`
  return `${minutes} minutes`
}

/** "5 minutes, 30 minutes and 2 hours". */
export function waitsInWords(waits: readonly number[] = RETRY_WAITS_MINUTES): string {
  const words = waits.map(waitWords)
  if (words.length <= 1) return words.join('')
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`
}

// ── The card ─────────────────────────────────────────────────────────

/** How every give-up card's question starts, so an open one is found again. */
export const GAVE_UP_PREFIX = 'An email did not arrive:'

/** The queue named on the record action that opens the card. */
export const GAVE_UP_HELD_AS = 'the mail retry rule'

/** The record a give-up card is about: the person who did not hear. One open card per person. */
export function gaveUpLink(personId: string): { recordType: 'Person'; recordId: string } {
  return { recordType: 'Person', recordId: personId }
}

/** A notice's title as a card quotes it: one line, at most 120 characters. */
export function quotedTitle(title: string | null | undefined): string {
  const s = (title ?? '').replace(/\s+/g, ' ').trim()
  if (!s) return 'a notice'
  return `“${s.length > 120 ? s.slice(0, 119) + '…' : s}”`
}

/**
 * The card for the firm's Owner. It ends "Read why." so the queue offers
 * Done and nothing else: there is nothing here to approve.
 *
 * It never carries the address, the provider's name, its status or its
 * words: a company's own people read what to do, not why the provider said
 * no (lib/notify/mail-failure).
 */
export function gaveUpCard(a: { personName: string | null | undefined; title: string | null | undefined }): { question: string; proof: string } {
  const who = (a.personName ?? '').replace(/\s+/g, ' ').trim() || 'Somebody on your list'
  return {
    question: `${GAVE_UP_PREFIX} ${who} was not reached. Read why.`,
    proof:
      `Etyme emailed ${who} the notice ${quotedTitle(a.title)} and it did not leave. ` +
      `Etyme tried again after ${waitsInWords()}, and every try failed, so it has stopped trying. ` +
      `The notice is still waiting in their Etyme inbox. ` +
      `Tell them another way, and check the email address on their record.`,
  }
}

// ── The pass, in words ───────────────────────────────────────────────

export interface RetryPass {
  /** Held notices that were due when the pass looked. */
  due: number
  /** Of those, the ones this pass tried (another pass may hold the rest). */
  tried: number
  /** Tries that left. */
  left: number
  /** Tries that failed and wait for the next one. */
  waiting: number
  /** Tries that failed for the last time. */
  gaveUp: number
  /** Cards opened on a firm's decision queue. */
  cards: number
  /** Give-ups that could not go on a queue and were reported to staff instead, each in a sentence. */
  reported: string[]
}

export function emptyPass(): RetryPass {
  return { due: 0, tried: 0, left: 0, waiting: 0, gaveUp: 0, cards: 0, reported: [] }
}

/** One sentence on what a pass did. */
export function passSays(p: RetryPass): string {
  if (p.tried === 0) return p.due === 0 ? 'No email is waiting for another try.' : 'Every email that was due is being tried by another pass.'
  const parts = [`${p.tried} tried`, `${p.left} left`, `${p.waiting} to try again`, `${p.gaveUp} given up on`]
  const cards = p.gaveUp > 0 ? ` ${p.cards} ${p.cards === 1 ? 'card' : 'cards'} opened, ${p.reported.length} reported to staff.` : ''
  return `${parts.join(', ')}.${cards}`
}
