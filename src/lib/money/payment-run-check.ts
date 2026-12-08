import { isCheckAct } from '@/lib/identity/second-check-words'

/**
 * A payment run's approval: maker-checker and a fresh second check
 * (record 86: "each release of money asks for its own fresh check inside
 * Etyme"; WBS M6).
 *
 * The person who assembled a run never approves it (`mayApproveRun` in
 * lib/ap-delay). The person who approves it proves it is her, for this
 * run, minutes before, with a check spent once. The run keeps the check's
 * security-log id and the moment it was approved, and nothing leaves (the
 * file, "Mark it paid", a confirmation) on an approved run without both.
 *
 * Pure: the route reads the rows and passes the facts in.
 */

/** The one act a second check is made for to approve a payment run. The subject is the run's id. */
export const PAYMENT_RUN_ACT = 'payment_run.approve'

/** A check older than this when Approve is pressed is not fresh, though it was spent in time. */
export const RUN_CHECK_FRESH_MINUTES = 5

/**
 * Whether this deployment offers the check for a payment run. The act is
 * listed in lib/identity/second-check-words, which Platform keeps. Until it
 * is listed, a run is not approved at all: refused, never approved
 * without the check.
 */
export function runCheckOffered(): boolean {
  return isCheckAct(PAYMENT_RUN_ACT)
}

export const RUN_CHECK_SAYS = {
  notOffered:
    'Approving a payment run needs a fresh second check, and this deployment does not offer that check yet. Nothing is approved. Write to support@etyme.com.',
  needed: 'Check it is you first: a payment run is approved only after a fresh second check.',
  noCheck: 'There is no passed second check behind that. Check again, then approve.',
  notYours: 'That second check was not made by you. Check again, then approve.',
  elsewhere: 'That second check was made for something else. Check again for this run, then approve.',
  stale: `That second check is more than ${RUN_CHECK_FRESH_MINUTES} minutes old. Check again, then approve.`,
  notSpent: 'That second check was never spent on this run. Check again, then approve.',
  usedBefore: 'That second check already approved another payment run. One check approves one run; check again.',
  heldWithoutCheck:
    'This run was approved without a fresh second check, so nothing leaves on it. Cancel it and assemble it again; the approval will ask for the check.',
  /** A run a second person approved before the rule: it was approved correctly then, and what happens to it is not ruled. */
  approvedBeforeRule:
    'This run was approved by a second person before payment runs needed a fresh second check. Whether it may still be paid or confirmed is not ruled yet, so nothing leaves on it for now. Write to support@etyme.com before you cancel it, since its file may already be at the bank.',
} as const

export type Verdict = { ok: true } | { ok: false; says: string }

/** The passed check as the security log holds it, read again, never believed from the caller. */
export interface PassedCheck {
  id: string
  event: string
  actorPersonId: string | null
  targetKind: string | null
  targetId: string | null
  at: Date
}

/** The row that spent it (id `used_<passed id>`). */
export interface SpentRow {
  event: string
  targetKind: string | null
  targetId: string | null
}

/**
 * May this check approve this run? Pure. Every reason it may not is a
 * sentence naming the next step.
 */
export function checkApprovesRun(i: {
  runId: string
  approverId: string
  passed: PassedCheck | null
  spent: SpentRow | null
  /** The id of another run that already holds this check, or null. */
  heldByRunId: string | null
  now: Date
}): Verdict {
  const p = i.passed
  if (!p || p.event !== 'SECOND_CHECK_PASSED') return { ok: false, says: RUN_CHECK_SAYS.noCheck }
  if (p.actorPersonId !== i.approverId) return { ok: false, says: RUN_CHECK_SAYS.notYours }
  if (p.targetKind !== PAYMENT_RUN_ACT || p.targetId !== i.runId) return { ok: false, says: RUN_CHECK_SAYS.elsewhere }
  const age = i.now.getTime() - p.at.getTime()
  if (age > RUN_CHECK_FRESH_MINUTES * 60_000 || age < -60_000) return { ok: false, says: RUN_CHECK_SAYS.stale }
  const s = i.spent
  if (!s || s.event !== 'SECOND_CHECK_USED' || s.targetKind !== PAYMENT_RUN_ACT || s.targetId !== i.runId) {
    return { ok: false, says: RUN_CHECK_SAYS.notSpent }
  }
  if (i.heldByRunId !== null && i.heldByRunId !== i.runId) return { ok: false, says: RUN_CHECK_SAYS.usedBefore }
  return { ok: true }
}

/**
 * Was this approved run approved the way money may leave on it? Pure.
 * Approved by somebody, other than its maker, at a recorded moment, with
 * a second check on record. A run approved before the rule holds.
 */
export function releasedWithCheck(run: {
  status: string
  createdById: string | null
  approvedById: string | null
  approvedAt: Date | null
  secondCheckEventId: string | null
}): Verdict {
  if (run.status !== 'APPROVED') return { ok: true }
  const ok =
    !!run.approvedById &&
    !!run.approvedAt &&
    !!run.secondCheckEventId &&
    run.approvedById !== run.createdById
  if (ok) return { ok: true }
  // Approved by somebody other than its maker, with no approval moment or
  // check stamped: the old route wrote neither. Held, and said as what it is.
  const beforeRule = !!run.approvedById && run.approvedById !== run.createdById && !run.approvedAt && !run.secondCheckEventId
  return { ok: false, says: beforeRule ? RUN_CHECK_SAYS.approvedBeforeRule : RUN_CHECK_SAYS.heldWithoutCheck }
}
