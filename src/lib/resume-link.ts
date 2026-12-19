/**
 * A résumé leaves Etyme only as a private link (decision 215, release 2):
 * it expires, it can be taken back, and every open is recorded.
 *
 * The firm a submission went to opens her résumé at `/api/resumes/:id/file`,
 * signed in, while the submission's link is live: seven days from the send
 * (`resumeLinkUntil`), until she or the firm that sent her takes it back
 * (`resumeLinkRevokedAt`). The firm that sent her may send it again for
 * another seven days, unless she was the one who took it back. Every open
 * and every refusal writes an AccessLog row (`RESUME_READ`). The file is
 * never mailed or attached.
 */

import { formatDay } from '@/lib/format-date'

export const RESUME_LINK_DAYS = 7

export interface ResumeLink {
  submittedAt: Date
  resumeLinkUntil: Date | null
  resumeLinkRevokedAt: Date | null
}

/** When the link runs out. A send from before the rule: seven days from it. Pure. */
export function resumeLinkEnds(s: Pick<ResumeLink, 'submittedAt' | 'resumeLinkUntil'>): Date {
  return s.resumeLinkUntil ?? new Date(s.submittedAt.getTime() + RESUME_LINK_DAYS * 86_400_000)
}

/** A new link's end, from now. Pure. */
export function resumeLinkUntilFrom(now: Date): Date {
  return new Date(now.getTime() + RESUME_LINK_DAYS * 86_400_000)
}

/** Whether the firm it was sent to may open it now. Pure. */
export function resumeLinkLive(s: ResumeLink, now: Date): boolean {
  if (s.resumeLinkRevokedAt) return false
  return now.getTime() < resumeLinkEnds(s).getTime()
}

/** What the firm it was sent to reads once the link is closed. Pure. */
export function resumeLinkClosedSays(s: ResumeLink, sender: string): string {
  if (s.resumeLinkRevokedAt) {
    return `The link to this résumé was taken back on ${formatDay(s.resumeLinkRevokedAt)}. Ask ${sender} to send it again.`
  }
  return `The link to this résumé ran out on ${formatDay(resumeLinkEnds(s))}. Ask ${sender} to send it again.`
}

export type LinkMove = 'REVOKE' | 'RENEW'

/**
 * Who may move the link. Her: take it back. The firm that sent her: take
 * it back, or send it again, unless she took it back herself. Pure.
 */
export function mayMoveLink(o: {
  move: LinkMove
  isHer: boolean
  isSender: boolean
  revokedByHer: boolean
}): { ok: true } | { ok: false; code: string; says: string } {
  if (!o.isHer && !o.isSender) return { ok: false, code: 'NOT_FOUND', says: 'No such submission.' }
  if (o.move === 'REVOKE') return { ok: true }
  if (!o.isSender) return { ok: false, code: 'FORBIDDEN', says: 'Only the firm that sent you can send the link again.' }
  if (o.revokedByHer) {
    return { ok: false, code: 'SHE_TOOK_IT_BACK', says: 'They took this link back themselves. Ask them before it is sent again.' }
  }
  return { ok: true }
}

/**
 * What the firm it was sent to reads once the submission chain it came on
 * has ended: the reveal lasts for the life of that chain, then closes (the
 * owner's ruling for the six-piece build). Pure.
 */
export function chainEndedSays(sender: string): string {
  return `This submission has ended, so the link to the résumé closed with it. Ask ${sender} if you want to see it again.`
}

export interface LinkView {
  /** OPEN: the firm it went to opens it now. TAKEN_BACK and RAN_OUT: it does not. */
  state: 'OPEN' | 'TAKEN_BACK' | 'RAN_OUT'
  says: string
  /** Draw "Take back". */
  mayTakeBack: boolean
  /** Draw "Send again": the firm that sent her only, never after she took it back. */
  maySendAgain: boolean
}

/**
 * How a sent résumé link reads to her, or to the firm that sent her, and
 * which buttons it draws. The same rules the route moves by (`mayMoveLink`):
 * she may take it back; the sender may take it back or send it again,
 * unless she took it back herself. Pure.
 */
export function resumeLinkView(
  s: ResumeLink & { resumeLinkRevokedById: string | null; personId: string },
  now: Date,
  reader: 'HER' | 'SENDER',
  names: { to: string; sender: string },
  senderMayMove = true,
): LinkView {
  const byHer = !!s.resumeLinkRevokedAt && s.resumeLinkRevokedById === s.personId
  if (s.resumeLinkRevokedAt) {
    const who = byHer ? (reader === 'HER' ? 'You' : 'They') : reader === 'HER' ? names.sender : 'Your firm'
    return {
      state: 'TAKEN_BACK',
      says: `${who} took the résumé link back on ${formatDay(s.resumeLinkRevokedAt)}. ${names.to} cannot open it.`,
      mayTakeBack: false,
      maySendAgain: reader === 'SENDER' && senderMayMove && !byHer,
    }
  }
  if (!resumeLinkLive(s, now)) {
    return {
      state: 'RAN_OUT',
      says: `The résumé link ran out on ${formatDay(resumeLinkEnds(s))}. ${names.to} cannot open it.`,
      mayTakeBack: false,
      maySendAgain: reader === 'SENDER' && senderMayMove,
    }
  }
  return {
    state: 'OPEN',
    says: `${names.to} can open ${reader === 'HER' ? 'your' : 'the'} résumé until ${formatDay(resumeLinkEnds(s))}.`,
    mayTakeBack: reader === 'HER' || senderMayMove,
    maySendAgain: false,
  }
}
