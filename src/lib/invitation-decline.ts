/**
 * Declining a job invitation with a short message (legacy parity B13).
 *
 * A supplier that says no may say why, in a sentence or two. The words
 * were taken before this and then lost: they went out in one notice and
 * were kept nowhere either side could read again, while the screen told
 * the supplier "The client sees this". These are the rules that make it
 * true: what a message may be, where it is kept, and how it is read back.
 *
 * Where it is kept: on the `INVITATION_DECLINED` line of the client's
 * activity log, in `payload.message`, beside the invitation, the job and
 * the supplier's ids. No new column: the log line has existed since the
 * answer route did and is already the record of the answer.
 *
 * Who reads it back: the client, on the job, beside the supplier's name;
 * and the supplier that wrote it, on its own card. Nobody else. A second
 * supplier invited to the same job never sees it; the two readers below
 * are narrowed by job and by supplier in the query itself.
 *
 * Pure. No database, no clock.
 */

/** The longest message taken, in characters. "Short" is this number. */
export const DECLINE_MESSAGE_MAX = 500

export const DECLINE_COPY = {
  label: 'A short message to the client',
  help: `Optional, up to ${DECLINE_MESSAGE_MAX} characters. The client reads it on the job, beside your firm’s name. Saying you have nobody at this rate is more useful to them, and to you next time, than silence.`,
  send: 'Send decline',
  tooLong: `Keep the message to ${DECLINE_MESSAGE_MAX} characters or fewer.`,
  notText: 'The message must be text.',
  /** What the log's `reason` says when no message came. */
  noReason: 'No reason given',
  none: 'No message.',
} as const

export type DeclineRead =
  | { ok: true; message: string | null }
  | { ok: false; error: string }

/**
 * Her words, tidied, or the sentence that says why they were refused.
 *
 * Nothing, null and blank are all "no message". Line breaks and runs of
 * spaces become one space, so the message reads as one paragraph on a
 * row. A message over the limit is refused, never cut: a cut sentence
 * reaches the client meaning something its writer did not say.
 */
export function readDeclineMessage(raw: unknown): DeclineRead {
  if (raw === undefined || raw === null) return { ok: true, message: null }
  if (typeof raw !== 'string') return { ok: false, error: DECLINE_COPY.notText }
  const tidy = raw
    .split('')
    .map((c) => (c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127 ? ' ' : c))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
  if (!tidy) return { ok: true, message: null }
  if (tidy.length > DECLINE_MESSAGE_MAX) return { ok: false, error: DECLINE_COPY.tooLong }
  return { ok: true, message: tidy }
}

/** How many characters are left as she types, counted as the reader counts. */
export function declineRoomLeft(typed: string): number {
  const r = readDeclineMessage(typed)
  const used = r.ok ? (r.message?.length ?? 0) : typed.replace(/\s+/g, ' ').trim().length
  return DECLINE_MESSAGE_MAX - used
}

export interface DeclinePayload {
  invitationId: string
  requirementId: string
  vendorId: string
  /** The supplier's own words, or null when none were given. */
  message: string | null
}

/** What the log line carries for one decline. */
export function declinePayload(invitationId: string, requirementId: string, vendorId: string, message: string | null): DeclinePayload {
  return { invitationId, requirementId, vendorId, message }
}

/** The log's `reason` for one decline: her words, or that none came. */
export function declineReason(message: string | null): string {
  return message ?? DECLINE_COPY.noReason
}

/** One decline as a screen is given it. */
export interface DeclineShown {
  /** Her words, or null when she gave none. */
  message: string | null
  /** The moment the answer was recorded, ISO. */
  at: string
}

export interface DeclineLogRow {
  reason: string | null
  payload: unknown
  at: Date
}

const asRecord = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}

/**
 * One log line read back. A line written since this rule carries
 * `payload.message`. An older line carries only `reason`, which held her
 * words or the stock phrase for none; the stock phrase is not a message.
 */
export function declineOf(row: DeclineLogRow): DeclineShown {
  const p = asRecord(row.payload)
  let message: string | null
  if ('message' in p) {
    message = typeof p.message === 'string' && p.message.trim() ? p.message.trim() : null
  } else {
    const old = (row.reason ?? '').trim()
    message = old && old !== DECLINE_COPY.noReason && old !== 'No reason was given.' ? old : null
  }
  return { message: message ? message.slice(0, DECLINE_MESSAGE_MAX) : null, at: row.at.toISOString() }
}

/**
 * The latest decline for each invitation, by invitation id. A line that
 * names no invitation is left out: it can be shown on no row.
 */
export function declinesByInvitation(rows: DeclineLogRow[]): Map<string, DeclineShown> {
  const out = new Map<string, DeclineShown>()
  const sorted = [...rows].sort((a, b) => a.at.getTime() - b.at.getTime())
  for (const row of sorted) {
    const id = asRecord(row.payload).invitationId
    if (typeof id === 'string' && id) out.set(id, declineOf(row))
  }
  return out
}

/** The line a row shows for a decline, given the day already formatted. */
export function declinedLine(who: 'CLIENT' | 'SUPPLIER', day: string): string {
  return who === 'SUPPLIER' ? `You declined on ${day}.` : `Declined on ${day}.`
}
