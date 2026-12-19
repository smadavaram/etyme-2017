import { NextRequest, NextResponse } from 'next/server'
import { mailedUrl } from '@/lib/app-url'
import { cronAuthorized } from '@/lib/cron-auth'
import { startRun, finishRun } from '@/lib/alerts'

/**
 * GET /api/cron/daily — every overnight job, in one run.
 *
 * Not an aesthetic choice. Vercel's Hobby plan allows two scheduled jobs
 * and this product has many more than two, so declaring them one by one
 * meant either paying before there was anything to pay for, or quietly
 * dropping most of them — and a job nobody declared is a job nobody
 * notices has stopped. The count is left out on purpose: it was written
 * as nine, and was fourteen for months before anybody reread the line.
 *
 * One entry in vercel.json, one fan-out here. It also survives the move
 * to Pro unchanged, and gives something the per-job schedules never did:
 * a single place that reports what ran, what it did, and what broke.
 *
 * ── Why one job failing does not stop the rest ───────────────────────
 *
 * These are independent. Cycle generation has nothing to do with expiring
 * an invitation, and letting a thrown error in the first skip the other
 * eight would turn one bug into a silent week. Each is caught, each is
 * reported, and the response says plainly which ones did not run.
 */

/**
 * In order of what hurts most if it is skipped.
 *
 * Money first: a billing cycle that does not generate is an invoice that
 * does not go out. Housekeeping last.
 */
const JOBS = [
  { path: 'auto-approve', does: 'chases the approver on timesheets nobody has answered; silence never approves' },
  { path: 'due-cycles', does: 'generates the billing and pay cycles that fell due' },
  { path: 'flow-statements', does: 'issues each firm and each client its monthly statement for every cycle that has ended and has none yet' },
  { path: 'etyme-dunning', does: 'sends one reminder on each Etyme invoice that fell due, and lists the firms whose new flow is paused fifteen days past due' },
  { path: 'end-contracts', does: 'ends the contracts whose last day has passed' },
  // After end-contracts, never before it: the I-9 floor is counted from
  // the day employment ended, so a contract ended tonight moves the date
  // this sweep measures against.
  { path: 'retention', does: 'answers the clocks on data requests, finishes the erasures that are due, and says when a breach deadline is close' },
  { path: 'email-intake', does: 'deletes the text of forwarded email once its card is decided, or after thirty days undecided' },
  { path: 'rolloff-scan', does: 'finds assignments ending soon' },
  { path: 'visa-watch', does: 'finds permits expiring inside a contract' },
  { path: 'agreement-terms', does: 'finds agreements running out, and rolls the ones that renew themselves' },
  { path: 'loose-ends', does: 'chases placements billed with no cost behind them' },
  { path: 'expire-invitations', does: 'closes invitations nobody answered' },
  { path: 'cold-openings', does: 'marks seats nobody has advertised in six weeks as cold' },
  // Before matching, so a stay that ran out tonight is off the bench
  // before anybody is matched against it.
  { path: 'bench-stays', does: 'ends the bench stays people chose that have run out, and reminds them before one does' },
  { path: 'proactive-match', does: 'looks for people worth putting forward' },
  { path: 'freshness-ping', does: 'asks the bench whether they are still looking' },
  // After end-contracts and the cycle jobs, so the time limit and the
  // invoice receipts it reads are tonight's.
  { path: 'twin', does: 'has the program manager\u2019s twin read each client program and record, tell or ask about what it finds' },
  // Before the agents, so a push that joined an approved pack tonight is there when the outreach agent walks its packs.
  { path: 'outreach-detect', does: 'looks at each firm with Outreach on for what is worth a letter, drafts it, and files it in an approved pack or as a card; sends nothing' },
  // After the jobs that write the records agents read.
  { path: 'agents', does: 'runs each agent a firm has switched on, within its daily cap' },
  { path: 'deliver-webhooks', does: 'retries webhooks that did not land' },
  { path: 'retry-mail', does: 'tries again the email notices that did not leave, and puts the ones it gives up on in front of the firm' },
  { path: 'watch', does: 'runs the saved watches' },
  { path: 'reap-demos', does: 'removes visitors\u2019 demo sandboxes nobody used for thirty days, and warns a week before' },
]

export async function GET(request: NextRequest) {
  if (!cronAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Written down before the first job, so a run that dies half way is a
  // row with no finish rather than no row. /ready reads this.
  const runId = await startRun('daily')

  // Each job is a real request to its own route, so a job keeps working
  // when somebody calls it by hand and nothing here needs to know how any
  // of them are built.
  // The one base address every mailed link is built from (lib/supplier-link).
  const base = mailedUrl()

  const ran: any[] = []
  const broke: any[] = []

  for (const job of JOBS) {
    const started = Date.now()
    try {
      const res = await fetch(`${base}/api/cron/${job.path}`, {
        headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
        cache: 'no-store',
      })

      const body = await res.json().catch(() => null)

      if (!res.ok) {
        broke.push({
          job: job.path,
          does: job.does,
          why: body?.error?.message ?? body?.error ?? `HTTP ${res.status}`,
          ms: Date.now() - started,
        })
        continue
      }

      ran.push({
        job: job.path,
        does: job.does,
        says: body?.data?.says ?? null,
        ms: Date.now() - started,
      })
    } catch (err: any) {
      broke.push({
        job: job.path,
        does: job.does,
        why: String(err?.message ?? err).slice(0, 200),
        ms: Date.now() - started,
      })
    }
  }

  // Leads with the failures, because the successes are the ordinary
  // case and nobody reads a list of green ticks.
  const says = broke.length
    ? `${broke.length} of ${JOBS.length} overnight jobs did not run: ${broke.map((b) => b.job).join(', ')}.`
    : `All ${JOBS.length} overnight jobs ran.`

  // The record, and the heartbeat to staff — on good days too, so the
  // channel is known to work before the day it matters.
  const told = await finishRun(runId, 'daily', { ran, broke, says })

  return NextResponse.json({
    data: {
      ran,
      broke,
      says,
      told: told.sent ? `Staff told at ${told.to.join(', ')}.` : told.reason,
    },
  })
}
