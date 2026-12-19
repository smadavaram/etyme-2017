/**
 * A timesheet nobody has answered: chased, never approved by silence.
 *
 * Sharath's ruling, Dec 17 2026: in staffing the approved timesheet is the
 * acceptance event, and the hiring manager named on the contract owns it.
 * Unlike a pod milestone there is no deemed acceptance: silence never
 * approves a timesheet. A week waiting past its window ages into an alert
 * and the approver is chased. The history below explains the old term,
 * which this file no longer applies: `decide` never returns an approval,
 * and the nightly job chases where it used to sign.
 *
 * ── Before Dec 17 2026: approving a timesheet because nobody said no ──
 *
 * A contractor works a week, submits, and the manager who has to approve
 * it is on holiday. Two weeks later the vendor still cannot invoice, the
 * contractor still cannot be paid, and nobody did anything wrong.
 *
 * So the agreement says how long the client has, and after that silence
 * counts as approval. Every VMS does this and it is the single term that
 * keeps cash moving through a contingent program.
 *
 * ── Three rules that make it safe ────────────────────────────────────
 *
 * **It is recorded as automatic, never as a person.** An auto-approved
 * sheet that names a manager is a forged signature. The ledger says
 * nobody looked, which is the truth, and which is what somebody needs
 * when the invoice is disputed four months later.
 *
 * **It never fires on a sheet with a question over it.** The anomaly
 * score exists to hold the odd ones — sixty hours in a week, a day
 * logged on a public holiday, hours after an assignment ended. Those
 * wait for a person however long it takes, because auto-approving the
 * one sheet that is actually wrong is how a client stops trusting all of
 * it.
 *
 * **It only ever approves the client's side.** The client agreed to the
 * window in their own agreement, so silence is consent to a term they
 * signed. The employer accepting is their own money leaving, and nobody
 * signed anything that says it may leave unattended.
 */

/** Where no agreement says otherwise. */
export const DEFAULT_WINDOW_DAYS = 5

/** Below this, a sheet is held for a person however long it takes. */
export const ANOMALY_HOLD_BELOW = 60

export interface Sheet {
  id: string
  personName: string
  submittedAt: Date
  totalHours: number
  /** Already approved by a person, or by a previous run. */
  clientApprovedAt: Date | null
  /** Confidence the hours are ordinary. Null means never assessed. */
  anomalyScore: number | null
  anomalyReason: string | null
  /**
   * What is wrong with the week against its contract — over the job's
   * hours, past the last day — as `weekFlag` says it, or null. A flagged
   * week is signed with a reason by a person on every door, so silence
   * never signs one.
   */
  flag?: string | null
  /** Days the client has, from the agreement. Null falls back to the default. */
  windowDays: number | null
  /** Whether the agreement turns this on at all. */
  autoApproves: boolean
  clientName: string
}

export type Verdict =
  /** Past its window and still unanswered: the approver is chased. Never approved. */
  | 'CHASE'
  /** Still inside the window. */
  | 'WAITING'
  /** Held on an anomaly, whatever the window says. */
  | 'HELD'
  /** The agreement does not allow it. */
  | 'NOT_ALLOWED'
  /** Somebody already approved it. */
  | 'ALREADY'

export interface Decision {
  sheetId: string
  verdict: Verdict
  /** Days since it was submitted. */
  waitedDays: number
  /** In words, for the ledger and for the person who asks why. */
  says: string
}

/**
 * Whether silence has run long enough to count.
 *
 * Deliberately pure and deliberately explicit about every path. This is
 * the function that moves money without a human, and every branch of it
 * should be readable by somebody who does not write code.
 */
export function decide(s: Sheet, now: Date): Decision {
  const waitedDays = Math.floor((now.getTime() - s.submittedAt.getTime()) / 86_400_000)
  const window = s.windowDays ?? DEFAULT_WINDOW_DAYS

  const base = { sheetId: s.id, waitedDays }

  if (s.clientApprovedAt) {
    return { ...base, verdict: 'ALREADY', says: 'Already approved.' }
  }

  // A flagged week waits for a person, whatever the window says. The
  // approval route refuses to sign one without a reason, and a nightly
  // job has none to give.
  if (s.flag) {
    return {
      ...base,
      verdict: 'HELD',
      says:
        `Held for a person: ${s.flag} A week that does not fit its contract is signed with a reason, ` +
        `so it is never approved automatically.`,
    }
  }

  // Checked before the window, because an odd sheet should never be
  // approved by the passage of time no matter how much time passes.
  if (s.anomalyScore != null && s.anomalyScore < ANOMALY_HOLD_BELOW) {
    return {
      ...base,
      verdict: 'HELD',
      says:
        `Held for a person: ${s.anomalyReason ?? 'these hours look unusual'}. ` +
        `Automatic approval does not apply to a sheet with a question over it.`,
    }
  }

  if (waitedDays < window) {
    const left = window - waitedDays
    return {
      ...base,
      verdict: 'WAITING',
      says: `${s.clientName} has ${left} more day${left === 1 ? '' : 's'} to approve this.`,
    }
  }

  return {
    ...base,
    verdict: 'CHASE',
    says:
      `${s.personName} sent ${s.totalHours} hours ${waitedDays} days ago and ${s.clientName} has not answered. ` +
      `Silence never approves a timesheet, so the approver is being chased.`,
  }
}

/** The ruling, said once, for screens and tests. */
export const SILENCE_NEVER_APPROVES = 'Silence never approves a timesheet. A week waiting past its window is chased.'

/**
 * When a week started waiting for its signature, on a desk's queue.
 *
 * The day it was sent: `submittedAt`, which the send step writes and a
 * re-send moves. The queues used to count from the last day of the
 * week's period, so a week sent three weeks late arrived already "21d
 * waiting" and marked urgent on the day the client first saw it.
 *
 * A row with no send time — imported, or sent before 2026-09-29 when the
 * send step first wrote one — waits from the last day of its period. A
 * week cannot be sent before its days have happened, so that is the
 * earliest it could have been sent: the longest the wait could be, never
 * a shorter one. A queue may err toward urgent.
 *
 * The nightly job does not use this. It moves money without a person, so
 * it errs the other way and starts the clock at the run for a sheet with
 * no send time (`cron/auto-approve`): nothing is approved by silence on a
 * date somebody inferred.
 */
export function waitingSince(week: { submittedAt: Date | null; periodEnd: Date }): Date {
  return week.submittedAt ?? week.periodEnd
}

/** Whole days a week has waited for its signature, as of `now`. */
export function daysWaiting(week: { submittedAt: Date | null; periodEnd: Date }, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - waitingSince(week).getTime()) / 86_400_000))
}

/**
 * What to write down when it fires.
 *
 * `byId` is deliberately null. An auto-approved sheet that names a
 * manager is a forged signature, and the whole value of the record is
 * that somebody can tell the two apart four months later when the
 * invoice is disputed.
 */
export function signature(at: Date): {
  clientApprovedAt: Date
  clientApprovedById: null
  autoApproved: true
} {
  return { clientApprovedAt: at, clientApprovedById: null, autoApproved: true }
}

export interface RunSummary {
  chased: number
  waiting: number
  held: number
  notAllowed: number
  says: string
}

/**
 * The line the overnight job reports.
 *
 * Leads with what was held, because approving forty sheets is the
 * ordinary case and the two that need a person are the news.
 */
export function summarize(decisions: Decision[]): RunSummary {
  const n = (v: Verdict) => decisions.filter((d) => d.verdict === v).length
  const chased = n('CHASE')
  const waiting = n('WAITING')
  const held = n('HELD')
  const notAllowed = n('NOT_ALLOWED')

  if (decisions.length === 0) {
    return { chased, waiting, held, notAllowed, says: 'No timesheets waiting on a client.' }
  }

  const bits: string[] = []
  if (held) bits.push(`${held} held for a person`)
  if (chased) bits.push(`${chased} past their window, approver chased`)
  if (waiting) bits.push(`${waiting} still inside the window`)
  if (notAllowed) bits.push(`${notAllowed} waiting on a client who has not agreed to this`)

  return { chased, waiting, held, notAllowed, says: bits.join(', ') + '.' }
}

/**
 * How a client would say the term in their own agreement.
 *
 * Written out because a number in a settings field means nothing, and
 * somebody has to be able to check it says what they signed.
 */
export function termSentence(windowDays: number | null, _autoApproves?: boolean): string {
  const d = windowDays ?? DEFAULT_WINDOW_DAYS
  return (
    `Timesheets wait for the approver named on the contract. Nothing is ever approved automatically: ` +
    `a week not answered within ${d} working day${d === 1 ? '' : 's'} is chased.`
  )
}
