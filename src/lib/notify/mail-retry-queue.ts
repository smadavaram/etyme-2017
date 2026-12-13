/**
 * The rows behind the mail retry rule (lib/notify/mail-retry has the rule
 * and the owner's ruling it keeps).
 *
 *   holdForRetry   a notice whose email just failed is held for another try
 *   retryDueMail   one pass: every held notice that is due is tried once
 *   nudgeRetries   a small pass, run right after another notice leaves
 *
 * A try sends the notice again from its own row (`deliverAgain` in
 * lib/notify), through the one mail door, so every try is a row on the mail
 * ledger and the notice's own delivery state turns SENT when one leaves.
 *
 * Nothing here throws to its caller, and nothing ends quietly: a notice
 * given up on becomes a card on its firm's decision queue, and where no
 * card can be opened Etyme's staff are told.
 */
import { prisma } from '@/lib/db'
import { reportError } from '@/lib/alerts'
import {
  RETRY_BATCH, RETRY_NUDGE, GAVE_UP_PREFIX, GAVE_UP_HELD_AS,
  firstTryAt, leaseUntil, afterTry, keptNote, gaveUpCard, gaveUpLink, emptyPass, type RetryPass,
} from './mail-retry'

/** What one new try came to: the notice's delivery state after it, and the note on its row. */
export interface TryOutcome { state: string; note: string | null }

export interface RetryDeps {
  /** Sends one notice again and says what came of it; null where the notice is gone. `deliverAgain` when not given. */
  again?: (notificationId: string) => Promise<TryOutcome | null>
}

async function deliverAgainFromNotify(notificationId: string): Promise<TryOutcome | null> {
  // Loaded on first use: lib/notify holds failed notices through this file.
  const { deliverAgain } = await import('@/lib/notify')
  return deliverAgain(notificationId)
}

function alreadyHeld(err: unknown): boolean {
  return Boolean(err) && typeof err === 'object' && (err as { code?: unknown }).code === 'P2002'
}

/**
 * Hold a notice whose email just failed, so it is tried again. One row per
 * notice: a notice already held, or already settled, is left as it is.
 * Never throws. Where the row cannot be written, staff are told, because
 * that notice would otherwise be the silent drop this rule ends.
 */
export async function holdForRetry(notificationId: string, note: string | null | undefined, now: Date = new Date()): Promise<'HELD' | 'ALREADY' | 'LOST'> {
  try {
    await prisma.mailRetry.create({
      data: { notificationId, state: 'WAITING', attempts: 0, nextAttemptAt: firstTryAt(now), lastNote: keptNote(note) },
      select: { id: true },
    })
    return 'HELD'
  } catch (err) {
    if (alreadyHeld(err)) return 'ALREADY'
    void reportError('mail retries: a failed email notice could not be held for another try', err).catch(() => {})
    return 'LOST'
  }
}

export type Surfaced = 'OPENED' | 'ALREADY_OPEN' | 'NO_FIRM' | 'NO_OWNER' | 'REFUSED' | 'GONE'

/**
 * A notice given up on, put where somebody reads it: one card on the
 * firm's decision queue, owed by the Owner, about the person who did not
 * hear. A second notice to the same person while that card is open opens
 * nothing new. Never throws.
 */
export async function surfaceGaveUp(notificationId: string, now: Date = new Date()): Promise<{ result: Surfaced; says: string | null; companyId?: string | null; personId?: string | null }> {
  try {
    const notice = await prisma.notification.findUnique({
      where: { id: notificationId },
      select: { personId: true, companyId: true, title: true },
    })
    if (!notice) return { result: 'GONE', says: null }
    const person = await prisma.person.findUnique({ where: { id: notice.personId }, select: { name: true } })
    if (!notice.companyId) {
      return { result: 'NO_FIRM', personId: notice.personId, says: 'An email notice raised under no firm did not leave after every try. It is in the person’s inbox only.' }
    }
    const companyId = notice.companyId
    const link = gaveUpLink(notice.personId)
    const open = await prisma.decisionItem.count({
      where: { companyId, state: 'OPEN', question: { startsWith: GAVE_UP_PREFIX }, proofLinks: { array_contains: [link] } },
    })
    if (open > 0) return { result: 'ALREADY_OPEN', says: null }
    // Loaded here so lib/notify does not pull the decision queue in with it.
    const [{ openDecision, firmToday }, { ownerForRoles }] = await Promise.all([
      import('@/lib/decision-items'),
      import('@/lib/money/agent-owners'),
    ])
    const owner = await ownerForRoles(companyId, [], now)
    if (!owner) {
      return { result: 'NO_OWNER', companyId, personId: notice.personId, says: 'An email notice did not leave after every try, and nobody at its firm holds a working seat to be told.' }
    }
    const day = await firmToday(companyId, now)
    const card = gaveUpCard({ personName: person?.name ?? null, title: notice.title })
    try {
      await openDecision({
        companyId, personId: owner, heldAs: GAVE_UP_HELD_AS, ownerPersonId: owner, openedOn: day,
        question: card.question, proof: card.proof, proofLinks: [link],
      }, day)
      return { result: 'OPENED', says: null }
    } catch (err) {
      const why = err instanceof Error ? err.message : String(err)
      return { result: 'REFUSED', companyId, personId: notice.personId, says: `An email notice did not leave after every try, and its card could not be opened: ${why.slice(0, 200)}` }
    }
  } catch (err) {
    const why = err instanceof Error ? err.message : String(err)
    return { result: 'REFUSED', says: `An email notice did not leave after every try, and its card could not be opened: ${why.slice(0, 200)}` }
  }
}

/**
 * One pass over the held notices that are due, oldest first, at most
 * `limit`. Each is claimed before it is tried, so two passes running
 * together never send the same notice twice: the claim moves its due time
 * forward, and a pass that dies mid-send leaves the notice to come due
 * again when the claim runs out.
 */
export async function retryDueMail(now: Date = new Date(), limit: number = RETRY_BATCH, deps: RetryDeps = {}): Promise<RetryPass> {
  const pass = emptyPass()
  const again = deps.again ?? deliverAgainFromNotify
  const due = await prisma.mailRetry.findMany({
    where: { state: 'WAITING', nextAttemptAt: { lte: now } },
    orderBy: [{ nextAttemptAt: 'asc' }, { id: 'asc' }],
    take: Math.max(1, Math.floor(limit)),
    select: { id: true, notificationId: true, attempts: true, nextAttemptAt: true },
  })
  pass.due = due.length

  for (const row of due) {
    const claimed = await prisma.mailRetry.updateMany({
      where: { id: row.id, state: 'WAITING', nextAttemptAt: row.nextAttemptAt },
      data: { nextAttemptAt: leaseUntil(now) },
    })
    if (claimed.count !== 1) continue

    let outcome: TryOutcome | null
    try {
      outcome = await again(row.notificationId)
    } catch (err) {
      outcome = { state: 'FAILED', note: err instanceof Error ? err.message : 'Sending failed' }
    }
    // The notice is gone, and its held row went with it.
    if (!outcome) continue
    pass.tried++

    const step = afterTry(row, outcome.state === 'SENT', outcome.note, now)
    await prisma.mailRetry.updateMany({
      where: { id: row.id },
      data: { state: step.state, attempts: step.attempts, nextAttemptAt: step.nextAttemptAt, settledAt: step.settledAt, lastNote: step.lastNote },
    })
    if (step.state === 'SENT') pass.left++
    else if (step.state === 'WAITING') pass.waiting++
    else {
      pass.gaveUp++
      const surfaced = await surfaceGaveUp(row.notificationId, now)
      if (surfaced.result === 'OPENED') pass.cards++
      else if (surfaced.says) {
        pass.reported.push(surfaced.says)
        await reportError('mail retries: an email notice was given up on and no card could be opened', new Error(surfaced.says), {
          companyId: surfaced.companyId ?? null, personId: surfaced.personId ?? null,
        }).catch(() => {})
      }
    }
  }
  return pass
}

/**
 * A small pass, for the moment another notice has just left: the sender is
 * plainly working, so what is due need not wait for the retry job. Never
 * throws, and a failure here loses nothing: the job is the backstop.
 */
export async function nudgeRetries(now: Date = new Date()): Promise<void> {
  try {
    await retryDueMail(now, RETRY_NUDGE)
  } catch {
    // The held rows are untouched; the retry job tries them.
  }
}
