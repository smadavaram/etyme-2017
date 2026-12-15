/**
 * Pay additions, deductions and salary advances (Forge list #27 and #28).
 *
 * The owner's rules, written by Pax on 2026-12-14
 * (money-rules-27-28-pay-additions-advances-2026-12-14.md):
 *
 * #27 Additions and deductions
 * - Each one is its own labelled line on the pay record. It is never blended
 *   into the rate. A rate change goes through a new PO, never a pay line.
 * - A deduction is one of three kinds, and only these three:
 *   statutory: computed by the payroll rail, never typed by a person;
 *   court-ordered: the order is attached;
 *   worker-authorized: the worker's written authorization is on the record
 *   first, before the deduction is made.
 *
 * #28 Salary advance
 * - Only against wages already earned and not yet paid, and never more than
 *   the earned-to-date amount.
 * - Approved maker-checker: the person who asks is never the person who
 *   approves.
 * - Recovered automatically from the next pay runs, as a labelled line.
 * - Never written off silently when an engagement ends: what is left stays
 *   open until a named person decides it.
 *
 * Pure rules, no database. The pay record's columns for these lines wait in
 * the schema queue; these checks are what any writer must pass first.
 */

export type DeductionKind = 'STATUTORY' | 'COURT_ORDERED' | 'WORKER_AUTHORIZED'
export const DEDUCTION_KINDS: readonly DeductionKind[] = ['STATUTORY', 'COURT_ORDERED', 'WORKER_AUTHORIZED']

export const DEDUCTION_LABEL: Record<DeductionKind, string> = {
  STATUTORY: 'Required by law, worked out by the payroll provider',
  COURT_ORDERED: 'Ordered by a court',
  WORKER_AUTHORIZED: 'Agreed by the worker in writing',
}

export type Verdict = { ok: true } | { ok: false; says: string }

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`
const isWholeCents = (n: number) => Number.isInteger(n) && n > 0
const hasWords = (s: string | null | undefined, min = 3) => (s ?? '').trim().length >= min

/** Words that mean the line is really a rate change, which goes through a new PO. */
const RATE_WORDS = /\b(rate|per hour|hourly|\/hr|raise)\b/i

// ── #27 Additions ─────────────────────────────────────────────────────

export interface PayAddition {
  label: string
  amountCents: number
}

/** An addition is a positive, labelled line of its own; never a rate change in disguise. */
export function checkAddition(a: PayAddition): Verdict {
  if (!hasWords(a.label)) return { ok: false, says: 'Give the addition a label, so the worker can see what it is for.' }
  if (!isWholeCents(a.amountCents)) return { ok: false, says: 'An addition is a whole number of cents, more than zero.' }
  if (RATE_WORDS.test(a.label)) {
    return { ok: false, says: 'A rate change is not a pay line. Raise a new PO with the new rate.' }
  }
  return { ok: true }
}

// ── #27 Deductions ────────────────────────────────────────────────────

export interface PayDeduction {
  kind: string
  label: string
  amountCents: number
  /** Where the amount came from: the payroll provider's figures, or a person typing it. */
  source: 'PAYROLL_RAIL' | 'TYPED'
  /** The court order, attached, for a court-ordered deduction. */
  courtOrderDocumentId?: string | null
  /** The worker's written authorization, for a worker-authorized deduction. */
  authorizationDocumentId?: string | null
  /** When the worker signed the authorization. */
  authorizedAt?: Date | null
  /** When the deduction is being made. */
  madeAt: Date
}

export function checkDeduction(d: PayDeduction): Verdict {
  if (!DEDUCTION_KINDS.includes(d.kind as DeductionKind)) {
    return {
      ok: false,
      says: 'A deduction is required by law, ordered by a court, or agreed by the worker in writing. Nothing else comes out of pay.',
    }
  }
  if (!hasWords(d.label)) return { ok: false, says: 'Give the deduction a label, so the worker can see what it is for.' }
  if (!isWholeCents(d.amountCents)) return { ok: false, says: 'A deduction is a whole number of cents, more than zero.' }
  if (RATE_WORDS.test(d.label)) {
    return { ok: false, says: 'A rate change is not a pay line. Raise a new PO with the new rate.' }
  }

  const kind = d.kind as DeductionKind
  if (kind === 'STATUTORY' && d.source !== 'PAYROLL_RAIL') {
    return { ok: false, says: 'A deduction required by law comes from the payroll provider\'s figures. Nobody types it.' }
  }
  if (kind !== 'STATUTORY' && d.source === 'PAYROLL_RAIL') {
    // The rail only computes statutory lines; anything else from it is mislabelled.
    return { ok: false, says: 'The payroll provider only works out deductions required by law. Mark this one as what it is.' }
  }
  if (kind === 'COURT_ORDERED' && !d.courtOrderDocumentId) {
    return { ok: false, says: 'Attach the court order before this deduction is made.' }
  }
  if (kind === 'WORKER_AUTHORIZED') {
    if (!d.authorizationDocumentId || !d.authorizedAt) {
      return { ok: false, says: 'Put the worker\'s written agreement on the record before this deduction is made.' }
    }
    if (d.authorizedAt.getTime() > d.madeAt.getTime()) {
      return { ok: false, says: 'The worker\'s written agreement has to come first. It is dated after this deduction.' }
    }
  }
  return { ok: true }
}

// ── #28 Salary advance ────────────────────────────────────────────────

export interface AdvanceRequest {
  amountCents: number
  /** Wages earned to date and not yet paid, in whole cents. */
  earnedUnpaidCents: number
  /** Advances already given and not yet recovered against the same earned wages. */
  outstandingAdvanceCents?: number
  /** The person who asked for it (the maker). */
  requestedBy: string
  /** The person who approves it (the checker). Empty until approved. */
  approvedBy?: string | null
}

/** The most that can be advanced now: earned and unpaid, less advances not yet recovered. */
export function advanceRoomCents(r: Pick<AdvanceRequest, 'earnedUnpaidCents' | 'outstandingAdvanceCents'>): number {
  return Math.max(0, r.earnedUnpaidCents - (r.outstandingAdvanceCents ?? 0))
}

/** Can this advance be asked for? (Approval is checked separately.) */
export function checkAdvanceRequest(r: AdvanceRequest): Verdict {
  if (!isWholeCents(r.amountCents)) return { ok: false, says: 'An advance is a whole number of cents, more than zero.' }
  const room = advanceRoomCents(r)
  if (room === 0) {
    return { ok: false, says: 'An advance is only against wages already earned and not yet paid. There are none to advance against.' }
  }
  if (r.amountCents > room) {
    return { ok: false, says: `An advance can be at most the wages earned and not yet paid: ${money(room)}.` }
  }
  return { ok: true }
}

/** Can this advance be paid? It must pass the request check and have a second person's approval. */
export function checkAdvanceApproval(r: AdvanceRequest): Verdict {
  const asked = checkAdvanceRequest(r)
  if (!asked.ok) return asked
  if (!r.approvedBy) return { ok: false, says: 'An advance needs a second person to approve it before it is paid.' }
  if (r.approvedBy === r.requestedBy) {
    return { ok: false, says: 'Nobody approves their own advance. Ask a second person.' }
  }
  return { ok: true }
}

export const ADVANCE_RECOVERY_LABEL = 'Advance repaid'

export interface RecoveryLine {
  runId: string
  label: string
  amountCents: number
}

/**
 * The recovery lines for an advance across the next pay runs, in order.
 * Each run gives back what it can, up to its own net pay, so no payslip goes
 * below zero. Whatever is not covered stays outstanding, never dropped.
 */
export function planAdvanceRecovery(
  advanceCents: number,
  nextRuns: readonly { runId: string; netPayCents: number }[],
): { lines: RecoveryLine[]; outstandingCents: number } {
  let left = Math.max(0, advanceCents)
  const lines: RecoveryLine[] = []
  for (const run of nextRuns) {
    if (left === 0) break
    const take = Math.min(left, Math.max(0, run.netPayCents))
    if (take === 0) continue
    lines.push({ runId: run.runId, label: ADVANCE_RECOVERY_LABEL, amountCents: take })
    left -= take
  }
  return { lines, outstandingCents: left }
}

export type AdvanceEndDecision = 'RECOVER_FROM_FINAL_PAY' | 'WORKER_REPAYS' | 'WRITE_OFF'

export interface AdvanceAtEnd {
  outstandingCents: number
  /** What a named person decided. Empty means nobody has decided yet. */
  decision?: AdvanceEndDecision | null
  decidedBy?: string | null
  reason?: string | null
  /** For a write-off: the second person who approves it. */
  approvedBy?: string | null
}

/**
 * When an engagement ends with an advance still outstanding.
 * It is never written off silently: it stays open until a named person
 * decides, and a write-off also needs a reason and a second person.
 */
export function checkAdvanceAtEnd(a: AdvanceAtEnd): { open: boolean; says: string } {
  if (a.outstandingCents <= 0) return { open: false, says: 'Nothing is left to recover.' }
  const left = money(a.outstandingCents)
  if (!a.decision || !a.decidedBy) {
    return { open: true, says: `${left} of an advance is still to be recovered. It stays open until someone decides what happens to it.` }
  }
  if (a.decision === 'WRITE_OFF') {
    if (!hasWords(a.reason, 10)) return { open: true, says: `Writing off ${left} needs a reason in a sentence.` }
    if (!a.approvedBy || a.approvedBy === a.decidedBy) {
      return { open: true, says: `Writing off ${left} needs a second person to approve it.` }
    }
    return { open: false, says: `${left} written off by ${a.decidedBy}, approved by ${a.approvedBy}.` }
  }
  return {
    open: false,
    says: a.decision === 'RECOVER_FROM_FINAL_PAY'
      ? `${left} comes out of the final pay, as a labelled line.`
      : `${left} is to be repaid by the worker.`,
  }
}
