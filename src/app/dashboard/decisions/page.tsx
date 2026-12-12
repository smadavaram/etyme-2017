'use client'

import { useFirstPageSection } from '@/components/page-section'
import { useEffect, useState, useCallback } from 'react'
import { DecideOvertime, type PendingWeek } from '../timesheets/decide-overtime'
import Link from 'next/link'
import { KIT_ICONS, type KitIcon } from '@/components/ui/kit-icons'
import { amount } from '@/lib/money-display'
import { useSession } from '@/components/session-provider'
import { hasPermission } from '@/lib/permissions'
import { chipsFor, emptyBook, decisionsAddress, type TypeFilter } from './chips'
import { DecisionQueue } from './queue'
import { QUEUE_EYEBROW_HREFS } from '@/lib/decision-queue'
import { QueueTabs } from './queue-tabs'
import { PageHead, Stat, FilterChips, RefusedState, LoadingState, ErrorState, EmptyState } from '@/components/ui'

/**
 * Decisions — what needs a person right now.
 *
 * BUILD.md §3 — The machine:
 *   "GET /api/decisions — what needs a person right now"
 *
 * CLAUDE.md design system:
 *   Decision surfaces: "Prose, reasoning, confidence, calm. 3–10 items.
 *   Serif headlines, generous space. User decides well and leaves."
 *
 * This is the daily approval queue. An enterprise procurement leader
 * opens this first to see: timesheets to approve, expenses to review,
 * contracts ending soon, submissions waiting, overdue invoices.
 *
 * Everything here requires a human decision — not an informational notification.
 */

// ── Types ────────────────────────────────────────────

interface Decision {
  type: string
  title: string
  subtitle: string
  urgency: 'HIGH' | 'MEDIUM' | 'LOW'
  entityType: string
  entityId: string
  dueDate: string | null
  actionUrl: string
  amount: number | null
  /**
   * Below the top of a chain: what the client decided about the week's
   * overtime, as a fact — "Northbend Athletic decided 5 hours at time and
   * a half." The firm accepting is told, never asked (founder, 2026-10-19).
   */
  clientDecided?: string | null
  /**
   * An expense to accept: the most this firm may accept, in minor units,
   * and its currency. Accept sends no figure, so the route records exactly
   * this; a smaller figure is a decision made on the expenses page, with
   * its reason.
   */
  upToCents?: number
  currency?: string
  /** An Owner ask: the one route its Yes and No go through, POST { decision: 'yes' | 'no' }. */
  answerUrl?: string
  createdAt: string
}


// ── Helpers ──────────────────────────────────────────

function typeIcon(type: string): KitIcon {
  // r3 defect 14: brand-kit icons in muted ink, never text glyphs.
  const map: Record<string, KitIcon> = {
    TIMESHEET_APPROVAL: 'timesheet',
    REQUISITION_APPROVAL: 'requisition',
    EXPENSE_APPROVAL:   'expense',
    EXPENSE_ACCEPTANCE: 'expense',
    ROLLOFF_ACTION:     'warn',
    SUBMISSION_REVIEW:  'user',
    CONTRACT_PAPERING:  'edit',
    CONTRACT_START:     'contract',
    INVOICE_OVERDUE:    'invoice',
    INVOICE_RECEIPT_TO_PAY: 'payment',
    INVOICE_RECEIPT_HELD: 'payment',
    RATE_CONFIRMATION:  'swap',
    TWIN_QUESTION:      'chat',
    START_HELD:         'block',
    NO_AGREEMENT:       'contract',
    DECISION_ITEM:      'flag',
  }
  return map[type] ?? 'info'
}

function typeLabel(type: string): string {
  const map: Record<string, string> = {
    TIMESHEET_APPROVAL: 'Timesheet',
    // The menu's own word for these is Requirements; "Requisitions" is a
    // retired name and __tests__/invariants/sidebar-nav fails on it.
    REQUISITION_APPROVAL: 'Job request',
    EXPENSE_APPROVAL:   'Expense',
    EXPENSE_ACCEPTANCE: 'Expense',
    ROLLOFF_ACTION:     'Rolloff',
    SUBMISSION_REVIEW:  'Submission',
    CONTRACT_PAPERING:  'To paper',
    CONTRACT_START:     'To start',
    INVOICE_OVERDUE:    'Bill',
    INVOICE_RECEIPT_TO_PAY: 'Invoice receipt',
    INVOICE_RECEIPT_HELD: 'Receipt held',
    RATE_CONFIRMATION:  'Rate',
    TWIN_QUESTION:      'Ask Etyme',
    START_HELD:         'Start held',
    NO_AGREEMENT:       'No agreement',
    OWNER_ASK:          'Owner ask',
    DECISION_ITEM:      'Decision',
  }
  return map[type] ?? type
}

function urgencyClass(urgency: string): string {
  switch (urgency) {
    case 'HIGH': return 'border-l-red-500 bg-red-50/30'
    case 'MEDIUM': return 'border-l-amber-500 bg-amber-50/20'
    case 'LOW': return 'border-l-etyme-action bg-etyme-action/[0.02]'
    default: return 'border-l-etyme-rule'
  }
}

function urgencyChipClass(urgency: string): string {
  switch (urgency) {
    case 'HIGH': return 'bg-etyme-danger/10 text-etyme-danger'
    case 'MEDIUM': return 'bg-etyme-attention/10 text-etyme-attention'
    case 'LOW': return 'bg-etyme-action/10 text-etyme-action'
    default: return 'chip--passive'
  }
}

function urgencyLabel(urgency: string): string {
  switch (urgency) {
    case 'HIGH': return 'Urgent'
    case 'MEDIUM': return 'Soon'
    case 'LOW': return 'Low'
    default: return urgency
  }
}

function timeAgo(dateStr: string): string {
  const now = new Date()
  const d = new Date(dateStr)
  const diffMs = now.getTime() - d.getTime()
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24))
  if (days < 0) return `in ${Math.abs(days)}d`
  if (days === 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 7) return `${days}d ago`
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

// ── Page ─────────────────────────────────────────────

/** The twin's and the workflow's cards, unchanged, in their own section under the queue. */
function NeedsAttention() {
  const section = useFirstPageSection(QUEUE_EYEBROW_HREFS)
  const session = useSession()
  const [decisions, setDecisions] = useState<Decision[]>([])
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // Whether the first read has come back; until then no count is drawn,
  // because "Pending 0" before the read is a guess (round four, problem 21).
  const [readOnce, setReadOnce] = useState(false)
  // The door's own sentence when it refused this reader, drawn alone
  // (round four, problem 3).
  const [refused, setRefused] = useState<string | null>(null)
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  const [acting, setActing] = useState<string | null>(null)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  // The week that went over the line, and the sentence that asks about it.
  // The supplier answers on its own leg: what it pays for those hours is
  // its agreement with the person, not the client's with it.
  const [deciding, setDeciding] = useState<
    { timesheetId: string; personName: string; weeks: PendingWeek[]; lead: string } | null
  >(null)
  // An expense being sent back, and the reason being typed for it.
  const [sendingBack, setSendingBack] = useState<{ expenseId: string; title: string } | null>(null)
  const [sendBackReason, setSendBackReason] = useState('')

  const fetchDecisions = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      // A reader seated in a client's program reads that program's queue,
      // the program page's own rows, and never its own firm's book
      // (`seatedProgramQueue` in the route). A reader with no seat is
      // answered with its own queue, as before.
      const res = await fetch(decisionsAddress(window.location.search))
      if (res.status === 403) {
        const body = await res.json().catch(() => ({}))
        setRefused(body.error?.message ?? 'Decisions are not part of your seat. Ask your company\'s owner if you need them.')
        setDecisions([])
        return
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error?.message ?? `HTTP ${res.status}`)
      }
      const body = await res.json()
      setDecisions(body.data?.decisions ?? [])
      setCounts(body.data?.counts ?? {})
    } catch (err: any) {
      setError(err.message)
      setDecisions([])
    } finally {
      setLoading(false)
      setReadOnce(true)
    }
  }, [])

  useEffect(() => {
    fetchDecisions()
  }, [fetchDecisions])

  // ── Inline actions ────────────────────────────────

  function showToast(message: string, type: 'success' | 'error' = 'success') {
    setToast({ message, type })
    // A refusal is a sentence somebody has to read and act on, and three
    // seconds is not long enough to read one. Good news can go quietly.
    setTimeout(() => setToast(null), type === 'success' ? 3000 : 6000)
  }

  async function handleApproveTimesheet(entityId: string, e: React.MouseEvent, title: string) {
    e.preventDefault()
    e.stopPropagation()
    setActing(entityId)
    try {
      const res = await fetch(`/api/timesheets/${entityId}/approve`, { method: 'POST' })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        // Over the weekly line is a question, not a failure. Shown as a
        // red toast it read as "something went wrong" and left the week
        // unsignable; asked, it takes ten seconds and decides the money.
        if (body.error?.code === 'OVERTIME_UNDECIDED') {
          setDeciding({
            timesheetId: entityId,
            personName: title.replace(/^(Approve|Review) (timesheet|expense) — /, ''),
            weeks: (body.error.weeks ?? []) as PendingWeek[],
            lead: body.error.message as string,
          })
          return
        }
        throw new Error(body.error?.message ?? 'Approval failed')
      }
      // The server's own sentence: below the top of a chain it carries
      // what the client decided about the overtime.
      const done = await res.json().catch(() => ({}))
      showToast(done.data?.message ?? 'Timesheet approved')
      // Remove from local list immediately
      setDecisions(prev => prev.filter(d => !(d.entityType === 'TIMESHEET' && d.entityId === entityId)))
    } catch (err: any) {
      showToast(err.message, 'error')
    } finally {
      setActing(null)
    }
  }

  async function handleApproveExpense(entityId: string, e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    setActing(entityId)
    try {
      const res = await fetch('/api/expenses/actions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'approve', expenseIds: [entityId] }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error?.message ?? 'Approval failed')
      }
      showToast('Expense approved')
      setDecisions(prev => prev.filter(d => !(d.entityType === 'EXPENSE' && d.entityId === entityId)))
    } catch (err: any) {
      showToast(err.message, 'error')
    } finally {
      setActing(null)
    }
  }

  // ── An expense this firm pays for: accept it, or send it back ──────
  //
  // Through the one route that records a firm's decision on an expense
  // (`POST /api/expenses/:id/accept`, money's), the way the timesheet card
  // signs through the timesheet's own route. The queue writes nothing.
  async function decideExpense(entityId: string, body: { decision: 'accept' } | { decision: 'send_back'; reason: string }) {
    setActing(entityId)
    try {
      const res = await fetch(`/api/expenses/${entityId}/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const out = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(out.error?.message ?? 'The expense could not be decided.')
      // The route's own sentence: who accepted how much, or why it went back.
      showToast(out.data?.message ?? (body.decision === 'accept' ? 'Expense accepted' : 'Expense sent back'))
      setDecisions(prev => prev.filter(d => !(d.type === 'EXPENSE_ACCEPTANCE' && d.entityId === entityId)))
      return true
    } catch (err: any) {
      showToast(err.message, 'error')
      return false
    } finally {
      setActing(null)
    }
  }

  function handleAcceptExpense(entityId: string, e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    void decideExpense(entityId, { decision: 'accept' })
  }

  function handleSendBackExpense(entityId: string, title: string, e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    setSendBackReason('')
    setSendingBack({ expenseId: entityId, title })
  }

  // ── An Owner ask: Yes or No through its own route ──────
  //
  // The row carries the one route the answer goes through
  // (POST /api/settings/owners/:id), the same one Ask Etyme's card
  // presses; the toast is the route's own sentence.
  async function answerOwnerAsk(d: Decision, decision: 'yes' | 'no', e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    if (!d.answerUrl) return
    setActing(d.entityId)
    try {
      const res = await fetch(d.answerUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      })
      const out = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(out.error?.message ?? 'Your answer was not recorded. Try again.')
      showToast(out.data?.message ?? (decision === 'yes' ? 'Answered yes.' : 'Answered no. Nothing changed.'))
      setDecisions(prev => prev.filter(x => !(x.type === 'OWNER_ASK' && x.entityId === d.entityId)))
    } catch (err: any) {
      showToast(err.message, 'error')
    } finally {
      setActing(null)
    }
  }

  // ── Filtered list ─────────────────────────────────
  const filtered = typeFilter === 'all'
    ? decisions
    : decisions.filter((d) => d.type === typeFilter)

  // ── Counts ────────────────────────────────────────
  const highCount = decisions.filter((d) => d.urgency === 'HIGH').length
  const medCount = decisions.filter((d) => d.urgency === 'MEDIUM').length
  const totalAmount = decisions
    .filter((d) => d.amount != null)
    .reduce((sum, d) => sum + (d.amount ?? 0), 0)

  // ── Filter options ────────────────────────────────
  // Only the chips whose page is on the reader's own menu, plus any with
  // something under them (sign-up walk, round three, item 13). None at
  // all until the session is known, rather than a guessed set.
  const filterOptions = session.loading
    ? []
    : chipsFor(
        {
          kind: session.company?.kind ?? null,
          isConsultant: session.contextType === 'CONSULTANT',
          worker: session.isWorker,
          permissions: session.permissions,
          seatedAtClient: session.seat?.clientName ?? null,
          plugins: session.company?.pluginsOn ?? [],
        },
        counts,
        decisions.length,
      )
  const empty = emptyBook(session.company?.kind ?? null, hasPermission(session.permissions, 'assignments.write'))

  if (refused) {
    return <RefusedState says={refused} />
  }

  return (
    <>
      {/* Head — decision surface */}
      <PageHead
        eyebrow={section}
        title="Needs attention"
        subtitle="Items that need your attention right now — approvals, reviews, and actions across all working surfaces."
        actions={
          <button onClick={fetchDecisions} className="btn-secondary text-[13px]">
            Refresh
          </button>
        }
      />

      {/* Stats row — only once the read is back and answered. */}
      {readOnce && !error && (
      <div className="grid grid-cols-2 gap-3 mb-6 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Pending" value={decisions.length} sub="decisions" />
        <Stat label="Urgent" value={highCount} tone={highCount > 0 ? 'attention' : 'default'} sub="need immediate action" />
        <Stat label="Soon" value={medCount} sub="this week" />
        {totalAmount > 0 && (
          // Through the one formatter: a hand-rolled one printed "$3,622.4".
          <Stat label="Value" value={amount(Math.round(totalAmount * 100))} sub="at stake" />
        )}
      </div>
      )}

      {/* Type filters */}
      <div className="mb-5">
        <FilterChips<TypeFilter>
          label="What kind"
          value={typeFilter}
          onChange={setTypeFilter}
          options={filterOptions.map((opt) => ({ key: opt.key, label: opt.label, count: opt.count > 0 ? opt.count : undefined }))}
        />
      </div>

      {/* Error */}
      {error && (
        <div className="mb-4">
          <ErrorState says={error} action={{ label: 'Try again', onClick: fetchDecisions }} />
        </div>
      )}

      {/* Loading */}
      {loading && <LoadingState says="Opening what needs you…" />}

      {/* Empty state */}
      {!loading && filtered.length === 0 && (
        decisions.length === 0
          ? <EmptyState
              says={empty.lead}
              detail={empty.says}
              action={empty.href && empty.action ? { label: empty.action, href: empty.href } : undefined}
            />
          : <EmptyState
              says="No items in this category."
              detail="Try a different filter to see other pending items."
              action={{ label: 'Show all', onClick: () => setTypeFilter('all') }}
            />
      )}

      {/* Decision list */}
      {!loading && filtered.length > 0 && (
        <div className="space-y-2">
          {filtered.map((d, i) => (
            <Link
              key={`${d.entityType}-${d.entityId}-${i}`}
              href={d.actionUrl as any}
              className={`block px-4 py-4 rounded-lg border-l-4 transition-colors hover:shadow-sm ${urgencyClass(d.urgency)}`}
            >
              <div className="flex items-start gap-3">
                {/* Icon */}
                <svg aria-hidden="true" viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={1.6}
                  strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0 text-etyme-muted"
                  dangerouslySetInnerHTML={{ __html: KIT_ICONS[typeIcon(d.type)] }} />

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <p className="text-[13px] font-medium text-etyme-ink truncate">
                      {d.title}
                    </p>
                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-semibold ${urgencyChipClass(d.urgency)}`}>
                      {urgencyLabel(d.urgency)}
                    </span>
                    <span className="chip chip--passive text-[9px]">{typeLabel(d.type)}</span>
                  </div>

                  <p className="text-[12px] text-etyme-muted">{d.subtitle}</p>
                  {d.clientDecided && (
                    <p className="text-[12px] text-etyme-muted mt-0.5">{d.clientDecided}</p>
                  )}
                </div>

                {/* Inline actions */}
                <div className="flex items-center gap-2 shrink-0">
                  {d.type === 'TIMESHEET_APPROVAL' && (
                    <button
                      onClick={(e) => handleApproveTimesheet(d.entityId, e, d.title)}
                      disabled={acting === d.entityId}
                      className="px-3 py-1.5 text-[11px] font-medium rounded-md
                                 bg-etyme-verified text-white hover:bg-etyme-verified/90
                                 transition-colors disabled:opacity-50"
                    >
                      {acting === d.entityId ? '…' : 'Approve'}
                    </button>
                  )}
                  {d.type === 'EXPENSE_APPROVAL' && (
                    <button
                      onClick={(e) => handleApproveExpense(d.entityId, e)}
                      disabled={acting === d.entityId}
                      className="px-3 py-1.5 text-[11px] font-medium rounded-md
                                 bg-etyme-verified text-white hover:bg-etyme-verified/90
                                 transition-colors disabled:opacity-50"
                    >
                      {acting === d.entityId ? '…' : 'Approve'}
                    </button>
                  )}
                  {d.type === 'EXPENSE_ACCEPTANCE' && (
                    <>
                      <button
                        onClick={(e) => handleAcceptExpense(d.entityId, e)}
                        disabled={acting === d.entityId}
                        className="px-3 py-1.5 text-[11px] font-medium rounded-md
                                   bg-etyme-verified text-white hover:bg-etyme-verified/90
                                   transition-colors disabled:opacity-50"
                      >
                        {acting === d.entityId ? '…' : 'Accept'}
                      </button>
                      <button
                        onClick={(e) => handleSendBackExpense(d.entityId, d.title, e)}
                        disabled={acting === d.entityId}
                        className="px-3 py-1.5 text-[11px] font-medium rounded-md border border-etyme-rule
                                   text-etyme-ink hover:bg-etyme-canvas transition-colors disabled:opacity-50"
                      >
                        Send back
                      </button>
                    </>
                  )}
                  {d.type === 'OWNER_ASK' && d.answerUrl && (
                    <>
                      <button
                        onClick={(e) => answerOwnerAsk(d, 'yes', e)}
                        disabled={acting === d.entityId}
                        className="px-3 py-1.5 text-[11px] font-medium rounded-md
                                   bg-etyme-verified text-white hover:bg-etyme-verified/90
                                   transition-colors disabled:opacity-50"
                      >
                        {acting === d.entityId ? '…' : 'Yes'}
                      </button>
                      <button
                        onClick={(e) => answerOwnerAsk(d, 'no', e)}
                        disabled={acting === d.entityId}
                        className="px-3 py-1.5 text-[11px] font-medium rounded-md border border-etyme-rule
                                   text-etyme-ink hover:bg-etyme-canvas transition-colors disabled:opacity-50"
                      >
                        No
                      </button>
                    </>
                  )}
                </div>

                {/* Amount + time */}
                <div className="text-right shrink-0">
                  {d.amount != null && (
                    <p className="text-[13px] font-medium text-etyme-ink tabular-nums">
                      {amount(Math.round(d.amount * 100))}
                    </p>
                  )}
                  <p className="text-[10px] text-etyme-faint tabular-nums mt-0.5">
                    {d.dueDate ? `Due ${timeAgo(d.dueDate)}` : timeAgo(d.createdAt)}
                  </p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Footer */}
      {!loading && filtered.length > 0 && (
        <p className="text-xs text-etyme-faint mt-4 tabular-nums">
          {filtered.length} decision{filtered.length !== 1 ? 's' : ''}
          {typeFilter !== 'all' && ` · ${typeLabel(typeFilter).toLowerCase()}`}
        </p>
      )}

      {/* What happens to a week that went over the line */}
      {deciding && (
        <DecideOvertime
          side="PAYS"
          timesheetId={deciding.timesheetId}
          personName={deciding.personName}
          weeks={deciding.weeks}
          lead={deciding.lead}
          onClose={() => setDeciding(null)}
          onDecided={(message: string) => {
            const signed = deciding.timesheetId
            setDeciding(null)
            showToast(message)
            setDecisions((prev) => prev.filter((d) => !(d.entityType === 'TIMESHEET' && d.entityId === signed)))
          }}
        />
      )}

      {/* Sending an expense back: a reason, because somebody already spent the money */}
      {sendingBack && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-etyme-ink/30 p-4" role="dialog" aria-modal="true">
          <form
            className="w-full max-w-md rounded-lg bg-etyme-surface p-5 shadow-lg"
            onSubmit={async (e) => {
              e.preventDefault()
              const reason = sendBackReason.trim()
              if (!reason) return
              const done = await decideExpense(sendingBack.expenseId, { decision: 'send_back', reason })
              if (done) setSendingBack(null)
            }}
          >
            <p className="text-[13px] font-medium text-etyme-ink">
              Send back {sendingBack.title.replace(/^Accept expense — /, '')}’s expense
            </p>
            <p className="text-[12px] text-etyme-muted mt-1">
              Say why. The firm that sent it and the person who spent the money both read this.
            </p>
            <textarea
              autoFocus
              value={sendBackReason}
              onChange={(e) => setSendBackReason(e.target.value)}
              rows={3}
              className="mt-3 w-full rounded-md border border-etyme-rule bg-etyme-raised p-2 text-[13px] text-etyme-ink"
              placeholder="For example: no receipt attached for the hotel night."
            />
            <div className="mt-3 flex justify-end gap-2">
              <button type="button" onClick={() => setSendingBack(null)}
                className="px-3 py-1.5 text-[12px] rounded-md border border-etyme-rule text-etyme-ink hover:bg-etyme-canvas">
                Cancel
              </button>
              <button type="submit" disabled={!sendBackReason.trim() || acting === sendingBack.expenseId}
                className="px-3 py-1.5 text-[12px] font-medium rounded-md bg-etyme-attention text-white hover:opacity-90 disabled:opacity-50">
                {acting === sendingBack.expenseId ? '…' : 'Send back'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Toast notification */}
      {toast && (
        <div className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-lg shadow-lg text-sm font-medium
                         ${toast.type === 'success'
                           ? 'bg-etyme-verified text-white'
                           : 'bg-etyme-danger text-white'
                         } animate-slide-up`}>
          {toast.message}
        </div>
      )}
    </>
  )
}

/**
 * The decision queue (record 107, A2): its two tabs, the firm's own
 * decisions oldest first, then the cards above, as they were.
 *
 * A seat the queue's door refuses (a place on the firm's bench) reads the
 * door's sentence once and nothing else: no heading, no tabs, no chips,
 * and no second refusal from the cards under it (the walk of 2026-11-22).
 * So the heading waits for the queue's first answer.
 */
export default function DecisionsPage() {
  const section = useFirstPageSection(QUEUE_EYEBROW_HREFS)
  const [door, setDoor] = useState<'ASKING' | 'OPEN' | { refused: string }>('ASKING')
  const answered = useCallback((refused: string | null) => setDoor(refused ? { refused } : 'OPEN'), [])
  if (typeof door === 'object') return <RefusedState says={door.refused} />
  return (
    <>
      {door === 'OPEN' && (
        <>
          <PageHead eyebrow={section} title="Decisions" subtitle="What the firm owes a decision on, oldest first. Open one to approve it, send it back or reject it." />
          <QueueTabs current="decisions" />
        </>
      )}
      <DecisionQueue onAnswered={answered} />
      {door === 'OPEN' && <NeedsAttention />}
    </>
  )
}
