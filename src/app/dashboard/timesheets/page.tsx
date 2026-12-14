'use client'

import { listHead } from '../submissions/list-head'
import { useEffect, useState, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import type { Route } from 'next'
import { ListSurface, type Column } from '@/components/list-surface'
import { PageHead, Stat, FilterChips, RefusedState, LoadingState, FormMessage } from '@/components/ui'
import { useSession } from '@/components/session-provider'
import { pageFraming } from '@/lib/page-framing'
import { sidebarPropsFrom } from '@/components/shell/sidebar-props'
import { DecideOvertime, type PendingWeek } from './decide-overtime'
import { weekButton, anywayTitle, withReasonButton, fewerButton, rejectButton } from './act-words'
import { rateCell, valueCell, timesheetCsv, shownHours, weekValue, type AcceptedOnRow } from './cells'
import { AcceptFewer } from './accept-fewer'
import type { WeekAct } from '@/lib/notify/week-words'
import { statusWords } from './status-words'
import { listTotals, totalsRowOf, rateColumnLabel, approvedValueSays, paidValueSays } from './totals'
import { RATE_WITHHELD_CELL } from '@/app/api/timesheets/own-weeks'
import { TIMESHEETS_NOT_AT_A_COMPANY } from '@/app/api/people/not-at-a-company'
import { DEFAULT_DAYS_OFF, daysOffFromAnswer, isOffDay, expectedHours } from './days-off'
import { BillThisWeek } from '@/app/dashboard/invoices/bill-this-week'
import { inTile, TILE_LABEL, TILE_EMPTY, waitingSub, tileShowing, type Tile } from './tiles'
import { emptyDrawn, type EmptyWhy } from '@/app/api/timesheets/empty-why'
import { openWeekToEdit } from './open-week'

/**
 * Timesheets working surface — the Operate section.
 *
 * CLAUDE.md design system:
 *   Working surfaces: "Tables, search, filters, bulk, density"
 *   "Tabular figures, tight rows"
 *   "User finds and acts fast"
 *
 * Timesheets live on the sell side — tracking billable hours against
 * a SellContract. Status lifecycle: OPEN → SUBMITTED → APPROVED
 * or → REJECTED at any point.
 *
 * CLAUDE.md (hard things): "Cycle generation. Nineteen kinds, five
 * frequencies... Port the arithmetic, not the architecture, and
 * write the tests first." Timesheets reference cycle periods but
 * the cycle engine is built separately.
 *
 * Anomaly detection: the API flags > 12hr days and > 60hr weeks.
 * This page surfaces those flags visually.
 */

// ── Types ────────────────────────────────────────────

interface Timesheet {
  id: string
  person: { id: string; name: string }
  sellContract: {
    id: string
    clientCompany: { id: string; name: string }
    engagement: { id: string; title: string } | null
  }
  /**
   * Whose rate this row carries, and whether there is one.
   *
   * The server decides. A client is shown what it pays — walked up the
   * chain, never the leg its supplier buys on — and a consultant is
   * shown their own pay and never the bill rate taken out of it.
   * `cents` is null where the paper cannot say, and `says` is the
   * sentence that goes in the blank's place.
   */
  rate: {
    cents: number | null
    currency: string | null
    basis: 'BILL' | 'PAY'
    /** "Bill rate" where this reader bills it, "What you pay" where it pays it. */
    label: string
    /** This reader pays the rate rather than bills it. */
    buys?: boolean
    says: string | null
    /** On file and withheld from this reader: drawn as who reads it, never as $0 or "not recorded". */
    withheld?: boolean
  }
  periodStart: string
  periodEnd: string
  totalHours: number
  /**
   * Where the payer on this row's line accepted a number other than every
   * hour filed: the hours the row reads, the hours filed, and who accepted
   * them and why. The value is the server's, on those hours (walk 8).
   */
  accepted?: AcceptedOnRow | null
  status: string
  anomalyScore: number | null
  /** What is wrong with the week against its contract, or its filing anomaly; null when plain. Listed first. */
  flag: string | null
  /** False where the client already signed this flagged week with its reason, so this reader is not asked again. */
  flagAsksReason?: boolean
  anomalyReason: string | null
  approvedAt: string | null
  /**
   * "Approved by email: Marcus Oyelaran, Sep 2 — evidence attached", where
   * the client approved from a link or a firm attached its approval email.
   * Null where the client signed in Etyme. Never carries a rate.
   */
  approvedBy?: string | null
  /** The week's own page, where "Approve by email" is sent from. */
  href?: string
  /** Whether the server would let this seat sign this week. */
  mayApprove: boolean
  mayApproveWhyNot: string | null
  /** Approve (the firm that signs the work) or accept (a firm below it): the button's words. */
  act?: WeekAct
  /** Whether this seat may file or send these hours. */
  maySubmit: boolean
  /**
   * A week carries two signatures and stays SUBMITTED until both are in.
   * Without this the client that signed on Monday read SUBMITTED on
   * Tuesday, was offered the tick again and was told "Already approved."
   */
  signature?: {
    youSigned: boolean
    youSignedAt: string | null
    waitingOnYou: boolean
    waitingOn: string | null
    /** On the reader's own week: whether the top of the chain signed it. */
    signedAtTop?: boolean
    says: string | null
  }
  overtime?: OvertimeState | null
  /** The days inside the week — ISO date → hours — so it can be read before it is signed. */
  days?: Record<string, number>
  /** Of those, paid time off drawn from the bank. */
  leaveDays?: Record<string, number>
  /** The hours a week the role runs, where the job request says. */
  hoursPerWeek?: number | null
  /** Filed, and the client's approval is not on it yet (a firm below the client reads this). */
  waitsOnClient?: boolean
}

/**
 * What this sheet's overtime weeks are waiting for, and what they were
 * already told.
 *
 * A multiplier on a contract is an offer, not an outcome: a week over
 * the threshold is worth nothing extra until whoever signs it says so.
 * The list carries the question so a row can say it holds one, rather
 * than the reader finding out by pressing Approve and being refused.
 */
interface OvertimeState {
  afterHours: number | null
  multiplierBps: number
  /** Null where this reader is owed no rate for this row. */
  rateCents: number | null
  /**
   * What this sheet is worth at this reader's own rate. Never includes
   * an undecided hour, and null where there is no rate to price it at.
   */
  billableCents: number | null
  pendingHours: number
  bankedHours: number
  leaveHours: number
  weeks: PendingWeek[]
  decided: { weekOf: string; hours: number; says: string }[]
  says: string | null
  /**
   * Below the top of a chain: what the client decided about the overtime
   * when it signed, said as a fact — "Northbend Athletic decided 5 hours
   * at time and a half." The firm in the middle and the employer are told,
   * never asked (founder, 2026-10-19), so such a row never carries `weeks`.
   */
  clientDecided?: string | null
}

type StatusFilter = 'ALL' | 'OPEN' | 'SUBMITTED' | 'APPROVED' | 'REJECTED'

/** The tabs, and the only values `?status=` is allowed to name. */
const STATUS_FILTERS: StatusFilter[] = ['ALL', 'OPEN', 'SUBMITTED', 'APPROVED', 'REJECTED']

/**
 * What this week is worth to the person reading it, or nothing.
 *
 * Priced from what somebody decided about each week rather than from
 * the multiplier sitting on the contract, and left blank where the
 * server could not name a rate — a row valued at an unknown rate of
 * zero is a wrong number wearing a right one's clothes.
 */
function centsOf(t: Timesheet): number | null {
  // A rate withheld from this reader values nothing, whatever else the
  // row carries: the value is the rate times the hours, so it is the
  // rate's to withhold too. Priced by the server on the hours the payer
  // accepted, the cut off overtime first (`weekValue`, ./cells).
  return weekValue(t)
}

// ── Status chip class ───────────────────────────────

function statusChipClass(status: string): string {
  const map: Record<string, string> = {
    OPEN:      'chip--passive',
    SUBMITTED: 'chip--action',
    APPROVED:  'chip--verified',
    REJECTED:  'chip--danger',
  }
  return map[status] ?? 'chip--passive'
}

// ── Period formatting ────────────────────────────────

function formatPeriod(start: string, end: string): string {
  const s = new Date(start)
  const e = new Date(end)
  const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }

  // Same month → "Aug 1 – 15"
  if (s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear()) {
    return `${s.toLocaleDateString('en-US', opts)} – ${e.getDate()}`
  }
  // Different months → "Jul 28 – Aug 10"
  return `${s.toLocaleDateString('en-US', opts)} – ${e.toLocaleDateString('en-US', opts)}`
}

// ── The export, as a file ───────────────────────────

/** Hands the CSV to the browser as a download. */
function downloadCsv(csv: string, name: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${name}.csv`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

// ── Create Timesheet Modal ──────────────────────────

/**
 * One of the reader's own rungs, as the server offers it to be filed on.
 *
 * Only the worker files, and only on the rung the door takes — the one
 * where their employer is (`rungsToFile`). The form used to list every
 * live sell contract the reader could read, so a staffing desk was
 * offered every consultant's contract and a worker in a chain was
 * offered the prime's rung above their own: one week, keyed twice.
 */
interface FilingWeek {
  periodStart: string
  periodEnd: string
  days: string[]
  label: string
  /** A week sent back to them, filed again over itself. */
  again: boolean
}

interface FilingRung {
  contractId: string
  site: string
  employer: string
  /** No two alike (filingLabels): role, then start date, never a rate. */
  label: string
  weeks: FilingWeek[]
}

function dayHead(iso: string): { dow: string; day: string; date: string } {
  const d = new Date(iso + 'T00:00:00Z')
  return {
    day: d.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }),
    dow: d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
    date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
  }
}

function CreateTimesheetModal({
  rungs,
  onClose,
  onCreated,
  editing,
}: {
  rungs: FilingRung[]
  onClose: () => void
  onCreated: (msg: string) => void
  /** An OPEN week opened to change: its rung, its week and its hours. */
  editing?: { contractId: string; periodStart: string; days: Record<string, number> } | null
}) {
  const [contractId, setContractId] = useState(editing?.contractId ?? (rungs.length === 1 ? rungs[0].contractId : ''))
  const rung = rungs.find((r) => r.contractId === contractId)
  const [weekKey, setWeekKey] = useState(editing?.periodStart ?? '')
  const week = rung?.weeks.find((w) => w.periodStart === weekKey) ?? rung?.weeks[0]
  const [hours, setHours] = useState<Record<string, number>>(() => {
    const out: Record<string, number> = {}
    for (const [d, h] of Object.entries(editing?.days ?? {})) out[d.slice(0, 10)] = Number(h)
    return out
  })
  // Which of those hours were paid time off taken out of the bank,
  // rather than worked. Per day, because the overtime threshold is a
  // weekly judgment and leave must never count toward it.
  const [leave, setLeave] = useState<Record<string, number>>({})
  const [showLeave, setShowLeave] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // The company's days off decide which days are expected and shaded.
  // Never what may be filed: hours on a day off are saved like any other.
  const [daysOff, setDaysOff] = useState<number[]>([...DEFAULT_DAYS_OFF])
  useEffect(() => {
    let live = true
    fetch('/api/settings/week')
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => { if (live) setDaysOff(daysOffFromAnswer(body)) })
      .catch(() => {})
    return () => { live = false }
  }, [])

  const weekDates = week?.days ?? []
  const totalHrs = weekDates.reduce((s, d) => s + (hours[d] ?? 0), 0)

  function setDayHours(date: string, val: string) {
    const num = parseFloat(val)
    if (val === '' || isNaN(num)) {
      const next = { ...hours }
      delete next[date]
      setHours(next)
    } else {
      setHours({ ...hours, [date]: Math.max(0, Math.min(24, num)) })
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!rung || !week) {
      setError('Choose the placement and the week.')
      return
    }
    if (totalHrs === 0) {
      setError(`There are no hours on ${week.label}. Enter the hours you worked, then save.`)
      return
    }

    setSubmitting(true)
    setError(null)

    const days: Record<string, number> = {}
    for (const d of weekDates) if ((hours[d] ?? 0) > 0) days[d] = hours[d]

    const leaveDays: Record<string, number> = {}
    for (const [date, h] of Object.entries(leave)) {
      if (h > 0 && (days[date] ?? 0) > 0) leaveDays[date] = Math.min(h, days[date])
    }

    try {
      const res = await fetch('/api/timesheets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sellContractId: rung.contractId,
          periodStart: week.periodStart,
          periodEnd: week.periodEnd,
          days,
          leaveDays,
        }),
      })

      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(body.error?.message ?? 'The week could not be saved.')
        return
      }
      onCreated(body.data?.message ?? `Saved ${totalHrs} hours.`)
      onClose()
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" onClick={onClose}>
      <div className="card w-full max-w-2xl mx-4 animate-slide-up" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold">File your hours</h2>
          <button onClick={onClose} className="text-etyme-muted hover:text-etyme-ink p-1">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <path d="M5 5l10 10M15 5l-10 10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {error && (
          <div className="mb-4">
            <FormMessage tone="error">{error}</FormMessage>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Placement — only the rungs the door takes */}
          <div>
            <label className="block text-xs font-semibold text-etyme-muted mb-1">Placement *</label>
            <select aria-label="Placement"
              required
              value={contractId}
              onChange={(e) => { setContractId(e.target.value); setWeekKey(''); setHours({}); setLeave({}) }}
              className="w-full px-3 py-2 text-sm border border-etyme-rule rounded-lg
                         focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action"
            >
              <option value="">Choose a placement…</option>
              {rungs.map((r) => (
                <option key={r.contractId} value={r.contractId}>{r.label}</option>
              ))}
            </select>
          </div>

          {/* Week — only the weeks still open, and any sent back */}
          {rung && (
            <div>
              <label className="block text-xs font-semibold text-etyme-muted mb-1">Week *</label>
              {rung.weeks.length === 0 ? (
                <p className="text-[12px] text-etyme-muted">
                  Every week on this placement is filed. The next one opens once its first day is over.
                </p>
              ) : (
                <select aria-label="Week"
                  value={week?.periodStart ?? ''}
                  onChange={(e) => { setWeekKey(e.target.value); setHours({}); setLeave({}) }}
                  className="w-full px-3 py-2 text-sm border border-etyme-rule rounded-lg
                             focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action"
                >
                  {rung.weeks.map((w) => (
                    <option key={w.periodStart} value={w.periodStart}>
                      {w.again ? `${w.label} — sent back to you, file it again` : w.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {/* Daily hours — the open days of that week, and no others */}
          {week && (
          <div>
            <label className="block text-xs font-semibold text-etyme-muted mb-2">Hours per day</label>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
              {weekDates.map((date) => {
                const head = dayHead(date)
                const isOff = isOffDay(date, daysOff)
                return (
                  <div key={date} className="text-center">
                    <div className={`text-[12px] font-semibold mb-1 ${isOff ? 'text-etyme-faint' : 'text-etyme-muted'}`}>
                      {head.dow}
                    </div>
                    <div className={`text-[12px] tabular-nums mb-1.5 ${isOff ? 'text-etyme-faint' : 'text-etyme-muted'}`}>
                      {head.date}
                    </div>
                    <input
                      type="number"
                      min="0"
                      max="24"
                      step="any"
                      aria-label={`Hours on ${head.day} ${head.date}`}
                      value={hours[date] ?? ''}
                      onChange={(e) => setDayHours(date, e.target.value)}
                      placeholder={String(expectedHours(date, daysOff))}
                      title={isOff ? 'A day off here. Hours worked on it are filed like any other day.' : undefined}
                      className={`w-full px-1 py-2 text-sm text-center tabular-nums border rounded-lg
                                  focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action
                                  ${isOff ? 'border-etyme-rule/50 bg-etyme-canvas/50' : 'border-etyme-rule'}`}
                    />
                  </div>
                )
              })}
            </div>

            {/* Paid time off inside those hours */}
            <div className="mt-3">
              {!showLeave ? (
                <button
                  type="button"
                  onClick={() => setShowLeave(true)}
                  className="text-[12px] text-etyme-action hover:underline"
                >
                  Some of these hours were paid time off
                </button>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-etyme-muted mb-2">
                    Of those, paid time off
                  </label>
                  <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                    {weekDates.map((date) => (
                      <div key={date} className="text-center">
                        <div className="text-[12px] text-etyme-faint mb-1">{dayHead(date).dow}</div>
                        <input aria-label={`Paid time off on ${dayHead(date).dow}`}
                          type="number"
                          min="0"
                          max={hours[date] ?? 0}
                          step="any"
                          value={leave[date] ?? ''}
                          onChange={(e) => {
                            const n = e.target.value === '' ? 0 : Number(e.target.value)
                            setLeave((prev) => ({ ...prev, [date]: n }))
                          }}
                          disabled={!(hours[date] > 0)}
                          placeholder="0"
                          className="w-full px-1 py-2 text-sm text-center tabular-nums border border-etyme-rule
                                     rounded-lg disabled:bg-etyme-canvas/50 disabled:text-etyme-faint
                                     focus:outline-none focus:ring-2 focus:ring-etyme-action/20"
                        />
                      </div>
                    ))}
                  </div>
                  <p className="text-[12px] text-etyme-faint mt-1.5">
                    Taken from the time-off bank and paid at the usual rate. Leave never counts
                    toward the weekly overtime hours.
                  </p>
                </div>
              )}
            </div>

            <div className="flex gap-2 mt-2">
              <button
                type="button"
                onClick={() => setHours({})}
                className="text-[12px] text-etyme-muted hover:underline"
              >
                Clear all
              </button>
            </div>
          </div>
          )}

          {/* Summary. Hours only: what the week is billed at is between two firms. */}
          <div className="flex items-center justify-between px-4 py-3 rounded-lg bg-etyme-canvas">
            <div>
              <span className="text-sm font-medium tabular-nums">{totalHrs.toFixed(1)}h</span>
              <span className="text-etyme-muted text-sm ml-1">total</span>
            </div>
          </div>

          <div className="flex gap-3">
            <button type="button" onClick={onClose} className="btn-secondary flex-1">
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !rung || !week || totalHrs === 0}
              className="btn-primary flex-1 disabled:opacity-50"
            >
              {submitting ? 'Saving…' : week?.again ? 'File it again' : 'Save the week'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── Page ─────────────────────────────────────────────

export default function TimesheetsPage() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const session = useSession()
  const { company, loading: sessionLoading } = session

  const [timesheets, setTimesheets] = useState<Timesheet[]>([])
  const [loading, setLoading] = useState(true)
  // Whether the first read has come back. Until it has, every tile would
  // read 0 and "$0" — a figure nobody can stand behind — so the row waits.
  const [readOnce, setReadOnce] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The door's own sentence when it refused this reader. A refused page
  // draws that sentence and nothing else — a tile reading 0 "all clear"
  // above "not part of your seat" is a zero nobody can stand behind
  // (sign-up walk, round four, problem 3).
  const [refused, setRefused] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')
  const [approving, setApproving] = useState(false)
  const [acting, setActing] = useState<string | null>(null)  // ID of the timesheet being acted on
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [editing, setEditing] = useState<{ contractId: string; periodStart: string; days: Record<string, number> } | null>(null)
  // Whether this reader files a week at all, as the server sees it. A
  // seated program office is on the buying side and never does, and the
  // session alone cannot tell — its company is an MSP.
  const [filing, setFiling] = useState<{ may: boolean; says: string | null; rungs?: FilingRung[] } | null>(null)
  // Whose weeks the server answered about. A program office in a seat is
  // reading the client's, and the page heads itself accordingly.
  const [atDesk, setAtDesk] = useState<{ companyName: string | null; says: string | null } | null>(null)
  // A seat that reads only its own weeks, and the line that says so.
  const [ownSays, setOwnSays] = useState<string | null>(null)

  // Null until the reader is known: a client must never read a supplier's
  // "approve them and bill them" while its session loads, so the kind is
  // passed only when there is one and `pageFraming` draws nothing until
  // then (round three #16).
  const framing = pageFraming(
    company?.kind ?? null,
    'timesheets',
    atDesk ? { seated: true, companyName: atDesk.companyName } : null,
    sidebarPropsFrom(session)
  )
  const [rejectTarget, setRejectTarget] = useState<string | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  // The week that went over the line, and the sentence that asks about it.
  const [deciding, setDeciding] = useState<{ row: Timesheet; weeks: PendingWeek[]; lead: string; note?: string | null; acceptedHours?: string | null; flag?: string | null } | null>(null)
  // The week a firm accepts fewer hours of, from its row or its opened panel.
  const [fewerFor, setFewerFor] = useState<Timesheet | null>(null)
  // A flagged week is signed with a reason or not at all — the rule the
  // approval route holds for every door. The tick on a flagged row opens
  // this rather than signing (`FLAG_NEEDS_REASON`).
  const [reasonFor, setReasonFor] = useState<{ row: Timesheet; says: string } | null>(null)
  const [reason, setReason] = useState('')
  // The week opened to read its days.
  const [opened, setOpened] = useState<Timesheet | null>(null)
  // How many weeks matched in all, so a tile can say when the list is cut.
  const [onServer, setOnServer] = useState(0)
  // Why the list is empty and the step that is missing, as the route read it.
  const [empty, setEmpty] = useState<EmptyWhy | null>(null)
  // How many weeks wait for the client's approval, said once.
  const [clientApproval, setClientApproval] = useState<{ count: number; says: string | null; link?: { label: string; href: string } | null } | null>(null)
  // The tile pressed: the list narrowed to exactly the weeks it counts.
  const [tile, setTile] = useState<Tile | null>(null)

  /**
   * One week, because somebody was sent here about one week.
   *
   * A link from another screen — money's missing-paperwork list, an
   * email, a queue row — knows exactly which week it means, and this
   * page used to throw that away and show all fifty. `?id=` narrows the
   * list to that row and says so in a line with a way back out; `?status=`
   * picks the tab. Both are read once, on arrival, and then the reader is
   * in charge: clearing the filter clears the URL with it, so a refresh
   * does not undo what they just did.
   */
  const [onlyId, setOnlyId] = useState<string | null>(null)

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setShowCreate(true)
      router.replace('/dashboard/timesheets')
      return
    }
    const id = searchParams.get('id')
    if (id) setOnlyId(id)
    const asked = (searchParams.get('status') ?? '').toUpperCase()
    if (STATUS_FILTERS.includes(asked as StatusFilter)) setStatusFilter(asked as StatusFilter)
  }, [searchParams, router])

  /** Stop narrowing, and take the parameter out of the URL with it. */
  const showEveryWeek = useCallback(() => {
    setOnlyId(null)
    router.replace('/dashboard/timesheets')
  }, [router])

  const fetchTimesheets = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ limit: '50' })
      if (statusFilter !== 'ALL') params.set('status', statusFilter)
      // A link that names one week asks the server for that week, so it
      // is there however far down the list it would have fallen.
      if (onlyId) params.set('id', onlyId)

      const res = await fetch(`/api/timesheets?${params}`)
      if (res.status === 403) {
        const body = await res.json().catch(() => ({}))
        setRefused(body.error?.message ?? 'Timesheets are not part of your seat. Ask your company\'s owner if you need them.')
        setTimesheets([])
        return
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error?.message ?? `HTTP ${res.status}`)
      }

      const body = await res.json()
      setTimesheets(body.data?.timesheets ?? [])
      setOnServer(body.data?.pagination?.total ?? (body.data?.timesheets ?? []).length)
      setFiling(body.data?.filing ?? null)
      setAtDesk(body.data?.desk?.seated ? body.data.desk : null)
      setOwnSays(body.data?.desk?.ownOnly ? body.data.desk.ownSays ?? null : null)
      setEmpty(body.data?.empty ?? null)
      setClientApproval(body.data?.clientApproval ?? null)
    } catch (err: any) {
      setError(err.message)
      setTimesheets([])
    } finally {
      setLoading(false)
      setReadOnce(true)
    }
  }, [statusFilter, onlyId])

  useEffect(() => {
    fetchTimesheets()
  }, [fetchTimesheets])

  // Sent here about one week — the dashboard's "Look" — so that week is
  // opened, days and all, rather than left for the reader to find.
  useEffect(() => {
    if (!onlyId) return
    const row = timesheets.find((t) => t.id === onlyId)
    if (row) setOpened(row)
  }, [onlyId, timesheets])

  // ── Stats ──────────────────────────────────────────
  // Every tile says what it adds up: how many weeks, since when, and
  // whether the list is cut (`./totals`).
  const totals = listTotals(
    // A week this reader signed counts, though in a chain it stays
    // SUBMITTED until the firm below accepts it (`totalsRowOf`).
    timesheets.map((t) => totalsRowOf(t)),
    { onServer, payBasis: (timesheets.find((t) => t.rate)?.rate.label ?? '') === 'Your rate' }
  )
  // Waiting on this reader — not "submitted", which counts the weeks
  // they have already signed and are waiting on the other firm for.
  // One rule for the count and for the list the tile opens (`./tiles`).
  const pendingApproval = timesheets.filter((t) => inTile('WAITING_ON_YOU', t)).length
  // What has been approved, valued at the rate this reader is billed —
  // which in a chain is the client's own contract and not its
  // supplier's. Rows nobody can price are left out of the number and
  // counted separately, because a total that quietly treats an unknown
  // rate as zero is a figure nobody can stand behind.
  // Whose rate the column and the export are headed with. The server
  // says it per row from the reader's own end of each line: a prime's
  // list holds weeks it bills beside weeks it buys from its sub-vendor,
  // so where the rows differ the column is "Rate" and each cell says
  // its own word (`rateColumnLabel`).
  const { label: rateLabel, perRow: ratePerRow } = rateColumnLabel(timesheets.map((t) => t.rate?.label ?? ''))
  // Whether this seat signs anything here at all. A consultant's session
  // opens this page; it does not get an Approve button on it.
  const canSignAny = timesheets.some((t) => t.mayApprove)

  // Hours over the weekly limit that nobody has answered for yet. Not a
  // failure and not an anomaly — a question waiting on a person.
  const toDecide = timesheets.filter((t) => inTile('OVERTIME', t)).length

  // ── Approve handler ────────────────────────────────
  async function handleBulkApprove(selectedIds: Set<string>) {
    const submittedIds = Array.from(selectedIds).filter(id => {
      const ts = timesheets.find(t => t.id === id)
      // Only what this seat may actually sign. Sending the rest would
      // collect a row of refusals the screen already knew about.
      return ts?.status === 'SUBMITTED' && ts.mayApprove && !ts.flag
    })
    // A flagged week needs its own reason, so a bulk press never signs
    // one; it says how many it left and why.
    const flaggedLeft = Array.from(selectedIds).filter((id) => {
      const ts = timesheets.find((t) => t.id === id)
      return ts?.status === 'SUBMITTED' && ts.mayApprove && !!ts.flag
    }).length

    if (submittedIds.length === 0) {
      setToast({
        message: flaggedLeft > 0
          ? `${flaggedLeft === 1 ? 'That week is' : 'Those weeks are'} flagged. Open ${flaggedLeft === 1 ? 'it' : 'each one'} on its own row and give the reason it is right.`
          : canSignAny
          ? 'No submitted timesheets selected — only submitted timesheets can be approved.'
          : 'These are not yours to approve. Whoever is billed for the work signs it.',
        type: 'error',
      })
      setTimeout(() => setToast(null), 4000)
      return
    }

    setApproving(true)
    let approved = 0
    let failed = 0
    // Weeks over the threshold are not failures. They are questions that
    // have to be answered one at a time, by a person, so a bulk press
    // approves what it can and says plainly what it left.
    let undecided = 0

    for (const id of submittedIds) {
      try {
        const res = await fetch(`/api/timesheets/${id}/approve`, { method: 'POST' })
        if (res.ok) {
          approved++
        } else {
          const body = await res.json().catch(() => ({}))
          if (body.error?.code === 'OVERTIME_UNDECIDED') undecided++
          else failed++
        }
      } catch {
        failed++
      }
    }

    setApproving(false)
    const parts = [`Approved ${approved} timesheet${approved !== 1 ? 's' : ''}`]
    if (undecided > 0) {
      parts.push(
        `${undecided} went over the weekly hours and ${undecided === 1 ? 'needs' : 'need'} ` +
          'somebody to say what happens to the overtime — open the row to decide'
      )
    }
    if (flaggedLeft > 0) {
      parts.push(`${flaggedLeft} flagged ${flaggedLeft === 1 ? 'week was' : 'weeks were'} left for you to sign one at a time, with a reason`)
    }
    if (failed > 0) parts.push(`${failed} could not be approved`)
    setToast({ message: `${parts.join('. ')}.`, type: failed > 0 ? 'error' : 'success' })
    setTimeout(() => setToast(null), 4000)

    // Refresh the list
    fetchTimesheets()
  }

  // ── Individual timesheet actions ──────────────────
  async function handleSubmitTimesheet(id: string) {
    setActing(id)
    try {
      const res = await fetch(`/api/timesheets/${id}/submit`, { method: 'POST' })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        setToast({ message: body.error?.message ?? 'Failed to submit', type: 'error' })
      } else {
        setToast({ message: 'Timesheet submitted for approval', type: 'success' })
        fetchTimesheets()
      }
    } catch {
      setToast({ message: 'Network error', type: 'error' })
    } finally {
      setActing(null)
      setTimeout(() => setToast(null), 4000)
    }
  }

  async function handleApproveTimesheet(id: string, note?: string) {
    const flagged = timesheets.find((t) => t.id === id)
    // A flagged week asks for the reason first — before anything is sent.
    // Never of a firm below the client: the client gave it when it signed.
    if (flagged?.flag && flagged.flagAsksReason !== false && !note) {
      setReasonFor({ row: flagged, says: flagged.flag })
      setReason('')
      return
    }
    setActing(id)
    try {
      const res = await fetch(`/api/timesheets/${id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(note ? { note } : {}),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        // The server holds the rule; where it knew of a flag this screen
        // did not, it asks for the reason the same way.
        if (body.error?.code === 'FLAG_NEEDS_REASON') {
          const row = timesheets.find((t) => t.id === id)
          if (row) {
            setReasonFor({ row, says: body.error.flag ?? body.error.message })
            setReason('')
            return
          }
        }
        // A week over the threshold is not an error — it is a question
        // nobody has been asked yet. So the refusal opens the question
        // rather than showing a red message and stopping.
        if (body.error?.code === 'OVERTIME_UNDECIDED') {
          const row = timesheets.find((t) => t.id === id)
          if (row) {
            setDeciding({
              row,
              weeks: (body.error.weeks ?? []) as PendingWeek[],
              lead: body.error.message as string,
              // The reason already given rides with the signature once
              // the overtime is answered.
              note: note ?? null,
            })
            return
          }
        }
        setToast({ message: body.error?.message ?? 'Failed to approve', type: 'error' })
      } else {
        const body = await res.json()
        // The approval stands even where the books did not take it; the
        // server says so in one sentence, and that sentence is shown.
        setToast({
          message: [body.data?.message ?? 'Timesheet approved', body.data?.postingSays].filter(Boolean).join('. '),
          type: 'success',
        })
        fetchTimesheets()
      }
    } catch {
      setToast({ message: 'Network error', type: 'error' })
    } finally {
      setActing(null)
      setTimeout(() => setToast(null), 4000)
    }
  }

  async function handleRejectTimesheet(id: string, reason: string) {
    setActing(id)
    try {
      const res = await fetch(`/api/timesheets/${id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        setToast({ message: body.error?.message ?? 'Failed to reject', type: 'error' })
      } else {
        setToast({ message: 'Timesheet rejected — returned to consultant', type: 'success' })
        setRejectTarget(null)
        setRejectReason('')
        fetchTimesheets()
      }
    } catch {
      setToast({ message: 'Network error', type: 'error' })
    } finally {
      setActing(null)
      setTimeout(() => setToast(null), 4000)
    }
  }

  // ── Filter ─────────────────────────────────────────
  const byStatus = statusFilter === 'ALL'
    ? timesheets
    : timesheets.filter((t) => t.status === statusFilter)
  // A link that named one week shows that week. Where the named week is
  // not on this reader's list at all — another company's, or a page
  // further back — the list is not silently emptied; it says so.
  const named = onlyId ? timesheets.find((t) => t.id === onlyId) ?? null : null
  // A pressed tile narrows to the weeks it counted, inside the tab.
  const byTile = tile ? byStatus.filter((t) => inTile(tile, t)) : byStatus
  const filtered = onlyId && named ? [named] : byTile
  // The weeks on this list that wait for the client's approval, each a
  // link to its own page, where the client's approval is attached.
  const waitingClient = timesheets.filter((t) => t.waitsOnClient && t.href)

  // ── Column definitions ─────────────────────────────
  const columns: Column<Timesheet>[] = [
    {
      key: 'person',
      label: 'Consultant',
      render: (row) => (
        <div>
          <p className="font-medium text-etyme-ink">{row.person.name}</p>
          {row.sellContract.engagement && (
            <p className="text-[12px] text-etyme-faint line-clamp-2 max-w-[260px]">
              {row.sellContract.engagement.title}
            </p>
          )}
        </div>
      ),
      sortValue: (row) => row.person.name,
      width: 'min-w-[180px]',
    },
    {
      key: 'client',
      label: 'Client',
      render: (row) => (
        <span className="text-etyme-ink">{row.sellContract.clientCompany.name}</span>
      ),
      sortValue: (row) => row.sellContract.clientCompany.name,
      hideOnMobile: true,
    },
    {
      key: 'period',
      label: 'Period',
      render: (row) =>
        row.href ? (
          // The week's own page: who approved it and how, its evidence,
          // and "Approve by email" for a week still waiting on the client.
          <Link
            href={row.href as Route}
            onClick={(e) => e.stopPropagation()}
            className="text-[12px] tabular-nums text-etyme-action hover:underline"
            title="Open this week"
          >
            {formatPeriod(row.periodStart, row.periodEnd)}
          </Link>
        ) : (
          <span className="text-[12px] tabular-nums">{formatPeriod(row.periodStart, row.periodEnd)}</span>
        ),
      sortValue: (row) => new Date(row.periodStart).getTime(),
    },
    {
      key: 'totalHours',
      label: 'Hours',
      render: (row) => (
        <span className="tabular-nums font-medium" title={row.accepted?.says ?? undefined}>
          {shownHours(row).toFixed(1)}
          {row.flag && (
            <span className="ml-1.5 text-etyme-attention" title={row.flag}>
              ⚠
            </span>
          )}
          {/* Accepted fewer than were filed: the hours the money is on, and the hours filed under them. */}
          {row.accepted && (
            <span className="block text-[12px] text-etyme-muted font-normal">
              of {row.accepted.filed.toFixed(1)} filed
            </span>
          )}
        </span>
      ),
      sortValue: (row) => shownHours(row),
      align: 'right' as const,
    },
    {
      key: 'billRate',
      label: rateLabel,
      render: (row) =>
        row.rate.cents == null ? (
          <span className="text-[12px] text-etyme-faint" title={row.rate.says ?? ''}>
            {row.rate.withheld ? RATE_WITHHELD_CELL : 'not recorded'}
          </span>
        ) : (
          <span className="tabular-nums text-etyme-muted">
            {rateCell(row.rate)}<span className="text-etyme-faint">/hr</span>
            {ratePerRow && <span className="block text-[12px] text-etyme-faint">{row.rate.label}</span>}
          </span>
        ),
      sortValue: (row) => row.rate.cents ?? -1,
      align: 'right' as const,
      hideOnMobile: true,
    },
    {
      key: 'value',
      label: 'Value',
      render: (row) => {
        // Priced from what somebody decided about each week, not from
        // the multiplier sitting on the contract — and with undecided
        // hours left out rather than valued at a number nobody chose.
        const cents = centsOf(row)
        const waiting = row.overtime?.pendingHours ?? 0
        if (cents == null) {
          return (
            <span className="text-[12px] text-etyme-faint" title={row.rate.says ?? ''}>
              {row.rate.withheld ? RATE_WITHHELD_CELL : '—'}
            </span>
          )
        }
        return (
          <span className="tabular-nums font-medium">
            {valueCell(cents, row.rate.currency)}
            {waiting > 0 && (
              <span className="block text-[12px] text-etyme-attention font-normal">
                + {waiting}h to decide
              </span>
            )}
          </span>
        )
      },
      sortValue: (row) => centsOf(row) ?? -1,
      align: 'right' as const,
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        // Wraps, so on a phone's card every button stays on the card (walk fdh, item 12).
        <div className="flex flex-wrap items-center gap-2">
          {/* A week this side has signed reads as signed, whatever the
              row's status says — the status waits on both firms. */}
          <span className={`chip ${statusWords(row).signed ? 'chip--verified' : statusChipClass(row.status)}`}>
            {statusWords(row).chip}
          </span>
          {statusWords(row).waiting && (
            <span className="text-[12px] text-etyme-muted" title={row.signature?.says ?? ''}>
              {statusWords(row).waiting}
            </span>
          )}
          {/* Who approved, where the client approved by email — said the
              same way on every screen, never "you signed". */}
          {row.approvedBy && (
            <span className="text-[12px] text-etyme-muted">{row.approvedBy}</span>
          )}
          {row.overtime?.clientDecided && (
            <span className="text-[12px] text-etyme-muted">{row.overtime.clientDecided}</span>
          )}
          {(row.overtime?.weeks?.length ?? 0) > 0 && (
            <button
              onClick={(e) => {
                e.stopPropagation()
                setDeciding({
                  row,
                  weeks: row.overtime!.weeks,
                  lead: row.overtime!.says ?? 'This week went over the hours on the contract.',
                  // A flagged week asks its reason in the dialog itself (walk tpd, 7d).
                  flag: row.flag,
                })
              }}
              className="chip chip--attention hover:underline whitespace-nowrap"
              title={row.overtime?.says ?? ''}
            >
              Overtime to decide
            </button>
          )}
          {row.status === 'OPEN' && row.maySubmit && (
            <button
              onClick={(e) => { e.stopPropagation(); handleSubmitTimesheet(row.id) }}
              disabled={acting === row.id}
              className="text-[12px] text-etyme-action hover:underline disabled:opacity-50 whitespace-nowrap"
            >
              {acting === row.id ? '…' : '→ Submit'}
            </button>
          )}
          {/* A button the server would refuse is not a button. The
              commonest case is the person whose week it is: their hours,
              somebody else's signature. */}
          {row.status === 'SUBMITTED' && !row.mayApprove && !row.signature?.youSigned && !row.signature?.waitingOn && row.mayApproveWhyNot && (
            <span className="text-[12px] text-etyme-faint">{row.mayApproveWhyNot}</span>
          )}
          {row.status === 'SUBMITTED' && row.mayApprove && (
            <>
              <button
                onClick={(e) => { e.stopPropagation(); handleApproveTimesheet(row.id) }}
                disabled={acting === row.id}
                aria-label={weekButton(row)}
                className="text-[12px] font-medium text-etyme-verified hover:underline disabled:opacity-50 whitespace-nowrap"
              >
                {/* The act in words, never a bare tick: a first-time person
                    had to guess at it beside "Accept fewer hours…" (found on
                    a screen, 2026-11-15). */}
                {acting === row.id ? '…' : weekButton(row)}
              </button>
              {/* Fewer hours than were filed, with the reason, through the same route (walk 8). */}
              <button
                onClick={(e) => { e.stopPropagation(); setFewerFor(row) }}
                disabled={acting === row.id}
                className="text-[12px] text-etyme-action hover:underline disabled:opacity-50 whitespace-nowrap"
              >
                {fewerButton(row.act)}
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); setRejectTarget(row.id) }}
                disabled={acting === row.id}
                className="text-[13px] text-etyme-danger hover:underline disabled:opacity-50 whitespace-nowrap"
              >
                {rejectButton()}
              </button>
            </>
          )}
        </div>
      ),
      sortValue: (row) => row.status,
    },
  ]

  // ── Search filter ──────────────────────────────────
  const searchFilter = (row: Timesheet, q: string) =>
    row.person.name.toLowerCase().includes(q) ||
    row.sellContract.clientCompany.name.toLowerCase().includes(q) ||
    (row.sellContract.engagement?.title ?? '').toLowerCase().includes(q) ||
    row.status.toLowerCase().includes(q)

  // ── Status filter options ──────────────────────────
  const statusOptions: { key: StatusFilter; label: string }[] = [
    { key: 'ALL', label: 'All' },
    { key: 'OPEN', label: 'Open' },
    { key: 'SUBMITTED', label: 'Submitted' },
    { key: 'APPROVED', label: 'Approved' },
    { key: 'REJECTED', label: 'Rejected' },
  ]

  if (refused) {
    return <RefusedState says={refused} />
  }

  // Somebody signed in with no company — a candidate on nobody's bench —
  // reads whose page this is and where her own work is, never "your
  // firm" or "your consultants" (round six, problem 11).
  if (!sessionLoading && !company) {
    return <RefusedState says={TIMESHEETS_NOT_AT_A_COMPANY} />
  }

  // Nothing framed until the list's own read has answered: a worker read
  // "Hours your people worked for your clients" for three seconds before
  // the route said his were his own (sign-up walk, round seven, problem 5).
  const head = listHead({ readOnce, ownSays, firmSays: framing.subtitle })
  if (head.state === 'LOADING') {
    return <LoadingState says="Loading…" />
  }

  return (
    <>
      {/* Head — prototype pattern: eyebrow + serif h1 + prose subtitle */}
      {/* A seat reading only its own weeks is told so, not handed a
          desk's "hours your people worked" (round six, problem 4). */}
      {/* Only the worker files a week, and only the server knows who
          is one — a firm's desk is told who files instead of being
          offered a form the door would refuse. */}
      <PageHead
        eyebrow={framing.eyebrow}
        title={framing.title}
        subtitle={[head.says, filing && !filing.may && filing.says ? filing.says : null].filter(Boolean).join(' ')}
        actions={<>
          {filing?.may && framing.create && (
            <button onClick={() => setShowCreate(true)} className="btn-primary">
              + {framing.create}
            </button>
          )}
        </>}
      />

      {/* Stats row — prototype Stat component pattern. Drawn once the
          reader and the first read are both known, never as zeros. */}
      {company?.kind && readOnce && !error && (
      <div className="grid grid-cols-2 gap-3 mb-6 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="Hours listed" value={totals.hours.toFixed(0)} sub={totals.hoursSays} />
        {/* A tile that counts weeks is a button: pressed, the list shows
            exactly those weeks, and pressed again, every week (./tiles). */}
        <TileButton tile="WAITING_ON_YOU" on={tile} set={setTile}>
          <Stat label={TILE_LABEL.WAITING_ON_YOU} value={pendingApproval} sub={waitingSub(pendingApproval, company?.kind === 'CLIENT' || atDesk ? 'approve' : 'accept')}
            tone={pendingApproval > 0 ? 'attention' : 'default'} />
        </TileButton>
        <TileButton tile="FLAGGED" on={tile} set={setTile}>
          <Stat label={TILE_LABEL.FLAGGED} value={totals.flagged} sub={totals.flaggedSays} tone={totals.flagged > 0 ? 'attention' : 'default'} />
        </TileButton>
        <TileButton tile="OVERTIME" on={tile} set={setTile}>
          <Stat label={TILE_LABEL.OVERTIME} value={toDecide} sub={toDecide > 0 ? 'weeks over the hours' : 'nothing waiting'}
            tone={toDecide > 0 ? 'attention' : 'default'} />
        </TileButton>
        <Stat
          label="Approved value"
          tone="verified"
          value={approvedValueSays(totals)}
          sub={totals.approvedSays}
        />
        {/* The weeks this reader pays for, labeled apart, never added in (walk 8). */}
        {totals.paidSays && (
          <Stat label="What you pay" value={paidValueSays(totals) ?? '—'} sub={totals.paidSays} />
        )}
      </div>
      )}

      {/* Filed weeks that wait for the client's approval: how many, and
          each week's own page, where its approval is attached. */}
      {readOnce && !error && clientApproval?.says && waitingClient.length > 0 && (
        // A chip with its count, not a notice above the table (decision 213); the detail opens under it.
        <details data-waiting-client="" className="mb-4 text-[13px] text-etyme-ink">
          <summary className="chip chip--attention cursor-pointer w-fit list-none">Waiting for the client · {waitingClient.length}</summary>
          <div className="mt-2 rounded-lg border border-etyme-rule bg-etyme-surface px-4 py-3">
          <p>{clientApproval.says}</p>
          {/* Contacts first, where nobody at a client off Etyme who approves
              hours is recorded: drawn only for a seat that adds a contact. */}
          {clientApproval.link && (
            <p className="mt-1">
              <Link href={clientApproval.link.href as Route} className="text-etyme-action hover:underline">
                {clientApproval.link.label}
              </Link>
            </p>
          )}
          <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
            {waitingClient.slice(0, 5).map((t) => (
              <li key={t.id}>
                <Link href={t.href as Route} className="text-etyme-action hover:underline">
                  {t.person.name}, {formatPeriod(t.periodStart, t.periodEnd)}
                </Link>
              </li>
            ))}
            {waitingClient.length > 5 && <li className="text-etyme-muted">and {waitingClient.length - 5} more on the list</li>}
          </ul>
          </div>
        </details>
      )}

      {/* A tile was pressed: say what the list is narrowed to, with the way back. */}
      {tile && !onlyId && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-etyme-rule bg-etyme-surface px-4 py-3">
          <p className="flex-1 text-[13px] text-etyme-ink">{tileShowing(tile, byTile.length)}</p>
          <button onClick={() => setTile(null)} className="text-[12px] text-etyme-action hover:underline">
            Show every week
          </button>
        </div>
      )}

      {/* Somebody was sent here about one week. */}
      {onlyId && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-etyme-rule bg-etyme-surface px-4 py-3">
          <p className="flex-1 text-[13px] text-etyme-ink">
            {named
              ? `Showing one week — ${named.person.name}, ${formatPeriod(named.periodStart, named.periodEnd)}.`
              : 'That week is not on this list. It may belong to another company, or it may have moved on already.'}
          </p>
          <button onClick={showEveryWeek} className="text-[12px] text-etyme-action hover:underline">
            Show every week
          </button>
        </div>
      )}

      {/* Data table */}
      <ListSurface<Timesheet>
        columns={columns}
        data={filtered}
        rowKey={(row) => row.id}
        loading={loading}
        error={error}
        searchFilter={searchFilter}
        searchPlaceholder="Search by consultant, client, or engagement…"
        filters={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <FilterChips<StatusFilter>
              label="Status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={statusOptions}
            />
            {/* The list's own export: every column Export selected writes,
                with the currency (walk 8). The shared table's export reads
                each drawn column's raw field and left them empty here. */}
            {filtered.length > 0 && (
              <button
                type="button"
                onClick={() => downloadCsv(timesheetCsv(filtered, rateLabel), 'timesheets')}
                title={`Download these ${filtered.length} weeks as a CSV file`}
                className="px-3 py-1.5 text-[12px] font-medium rounded-md border border-etyme-rule text-etyme-muted
                           hover:bg-etyme-canvas transition-colors"
              >
                Export CSV
              </button>
            )}
          </div>
        }
        emptyMessage={
          tile ? TILE_EMPTY[tile]
            : statusFilter !== 'ALL' ? `No ${statusFilter.toLowerCase()} timesheets.`
            // Why nothing is listed, as the route read it (fix list E1).
            : empty?.says ?? 'No timesheets yet.'
        }
        emptyDetail={
          tile || statusFilter !== 'ALL' ? undefined
            : empty ? emptyDrawn(empty).detail ?? undefined
            // A client reads its own sites, never the supplier's contract
            // word; a seated firm reads the client's book.
            : company?.kind === 'CLIENT' || atDesk
              ? 'Hours worked at your sites, waiting for your approval, will appear here.'
              : 'Timesheets will appear here once your consultants file their hours.'
        }
        // The one act that unblocks an empty list, for a seat that may do it.
        emptyAction={!tile && statusFilter === 'ALL' && empty ? emptyDrawn(empty).action ?? undefined : undefined}
        name="timesheets"
        selectable
        bulkActions={(selected) => (
          <>
            {canSignAny && (
            <button
              onClick={() => handleBulkApprove(selected)}
              disabled={approving}
              className="px-3 py-1.5 text-[12px] font-medium rounded-md
                         bg-etyme-verified text-white hover:bg-etyme-verified/90
                         transition-colors disabled:opacity-50"
            >
              {approving ? 'Approving…' : `Approve (${selected.size})`}
            </button>
            )}
            <button
              onClick={() => {
                const rows = filtered.filter((t) => selected.has(t.id))
                if (rows.length === 0) return
                // The one export, so both buttons write the same columns (./cells).
                downloadCsv(timesheetCsv(rows, rateLabel), `timesheets-export-${new Date().toISOString().slice(0, 10)}`)
              }}
              className="px-3 py-1.5 text-[12px] font-medium rounded-md
                               border border-etyme-rule text-etyme-muted
                               hover:bg-etyme-canvas transition-colors"
            >
              Export selected
            </button>
          </>
        )}
        // A week opens to its days, so nobody signs a total they cannot read.
        onRowClick={(row) => {
          const edit = openWeekToEdit(row, filing?.rungs ?? [])
          if (edit) {
            setEditing({ ...edit, days: (row.days ?? {}) as Record<string, number> })
            setShowCreate(true)
          } else {
            setOpened(row)
          }
        }}
        rowClassName={(row) =>
          row.flag
            ? 'bg-amber-50/30'
            : ''
        }
        defaultPageSize={20}
      />

      {/* Footer */}
      {!loading && filtered.length > 0 && (
        <p className="text-xs text-etyme-faint mt-3 tabular-nums">
          {filtered.length} timesheet{filtered.length !== 1 ? 's' : ''}
          {statusFilter !== 'ALL' && ` · ${statusFilter.toLowerCase()}`}
        </p>
      )}

      {/* Create timesheet modal */}
      {showCreate && (
        <CreateTimesheetModal
          rungs={filing?.rungs ?? []}
          editing={editing}
          onClose={() => { setShowCreate(false); setEditing(null) }}
          onCreated={(msg) => {
            setToast({ message: msg, type: 'success' })
            setTimeout(() => setToast(null), 4000)
            fetchTimesheets()
          }}
        />
      )}

      {/* What happens to a week that went over the line */}
      {deciding && (
        <DecideOvertime
          side="BILLED"
          timesheetId={deciding.row.id}
          personName={deciding.row.person.name}
          weeks={deciding.weeks}
          lead={deciding.lead}
          note={deciding.note ?? null}
          flag={deciding.flag ?? null}
          flagAsksReason={deciding.row.flagAsksReason !== false}
          acceptedHours={deciding.acceptedHours ?? null}
          terms={{
            afterHours: deciding.row.overtime?.afterHours,
            multiplierBps: deciding.row.overtime?.multiplierBps,
            rateCents: deciding.row.overtime?.rateCents ?? deciding.row.rate.cents,
          }}
          onClose={() => setDeciding(null)}
          onDecided={(message: string) => {
            setDeciding(null)
            setToast({ message, type: 'success' })
            setTimeout(() => setToast(null), 5000)
            fetchTimesheets()
          }}
        />
      )}

      {/* One week, opened: its days, then the same actions as its row */}
      {opened && (
        <WeekPanel
          row={opened}
          onClose={() => setOpened(null)}
          onSign={() => { const r = opened; setOpened(null); handleApproveTimesheet(r.id) }}
          onFewer={() => { const r = opened; setOpened(null); setFewerFor(r) }}
        />
      )}

      {/* Fewer hours than were filed, with the reason (walk 8) */}
      {fewerFor && (
        <AcceptFewer
          timesheetId={fewerFor.id}
          personName={fewerFor.person.name}
          filedHours={fewerFor.totalHours}
          act={fewerFor.act}
          onClose={() => setFewerFor(null)}
          onDone={(message) => {
            setFewerFor(null)
            setToast({ message, type: 'success' })
            setTimeout(() => setToast(null), 5000)
            fetchTimesheets()
          }}
          onOvertime={({ weeks, lead, note, acceptedHours }) => {
            const row = fewerFor
            setFewerFor(null)
            setDeciding({ row, weeks, lead, note, acceptedHours })
          }}
        />
      )}

      {/* A flagged week: the reason first, then the signature */}
      {reasonFor && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30"
          onClick={() => setReasonFor(null)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="flag-reason-title"
            className="card w-full max-w-md mx-4 animate-slide-up"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault()
              const r = reasonFor.row
              if (!reason.trim()) return
              setReasonFor(null)
              handleApproveTimesheet(r.id, reason.trim())
            }}
          >
            <h3 id="flag-reason-title" className="text-base font-semibold mb-1">
              {anywayTitle(reasonFor.row.act, reasonFor.row.person.name)}
            </h3>
            <p className="text-sm text-etyme-attention mb-3">{reasonFor.says}</p>
            <label className="block text-xs font-semibold text-etyme-muted mb-1" htmlFor="flag-reason">
              Why this week is right — it goes on your signature
            </label>
            <textarea
              id="flag-reason"
              autoFocus
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              className="w-full px-3 py-2 text-sm border border-etyme-rule rounded-lg mb-4
                         focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action
                         resize-none"
            />
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setReasonFor(null)} className="btn-secondary">
                Not now
              </button>
              <button
                type="submit"
                disabled={!reason.trim() || acting === reasonFor.row.id}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-etyme-attention text-white
                           hover:opacity-90 transition-colors disabled:opacity-50"
              >
                {withReasonButton(reasonFor.row.act)}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reject reason modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30"
          onClick={() => { setRejectTarget(null); setRejectReason('') }}
        >
          <div className="card w-full max-w-sm mx-4 animate-slide-up" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-semibold mb-2">Reject timesheet</h3>
            <p className="text-sm text-etyme-muted mb-4">
              This will return the timesheet to the consultant for correction.
            </p>
            <textarea aria-label="Reason for rejection"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Reason for rejection (required)…"
              rows={3}
              className="w-full px-3 py-2 text-sm border border-etyme-rule rounded-lg mb-4
                         focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action
                         resize-none"
            />
            <div className="flex justify-end gap-3">
              <button onClick={() => { setRejectTarget(null); setRejectReason('') }} className="btn-secondary">
                Cancel
              </button>
              <button
                onClick={() => handleRejectTimesheet(rejectTarget, rejectReason)}
                disabled={!rejectReason.trim() || acting === rejectTarget}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-etyme-danger text-white
                           hover:bg-etyme-danger/90 transition-colors disabled:opacity-50"
              >
                {acting === rejectTarget ? 'Rejecting…' : 'Reject'}
              </button>
            </div>
          </div>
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

// ── One week, opened ─────────────────────────────────

/**
 * The days inside a week, read before it is signed.
 *
 * A manager was asked to approve 44 hours with only the total in front of
 * him; the row did not open and "Look" on the dashboard led back to the
 * list. The days are the fact under the total, so they are what opens.
 */
/**
 * A tile that counts weeks, drawn as a button that narrows the list to
 * them. Pressed again, it shows every week.
 */
function TileButton({ tile, on, set, children }: { tile: Tile; on: Tile | null; set: (t: Tile | null) => void; children: React.ReactNode }) {
  const pressed = on === tile
  return (
    <button
      type="button"
      onClick={() => set(pressed ? null : tile)}
      aria-pressed={pressed}
      title={pressed ? 'Show every week' : `Show only these weeks`}
      className={`block h-full w-full text-left rounded-panel transition-shadow hover:shadow-lift ${pressed ? 'ring-2 ring-etyme-action' : ''}`}
    >
      {children}
    </button>
  )
}

function WeekPanel({ row, onClose, onSign, onFewer }: { row: Timesheet; onClose: () => void; onSign: () => void; onFewer: () => void }) {
  const days = Object.entries(row.days ?? {})
    .filter(([, h]) => Number(h) > 0)
    .sort(([a], [b]) => a.localeCompare(b))
  const leave = row.leaveDays ?? {}
  const mayStillSign = row.status === 'SUBMITTED' && row.mayApprove
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="week-title"
        className="card w-full max-w-md mx-4 animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-3">
          <div>
            <p className="eyebrow">{row.sellContract.engagement?.title ?? 'Week'}</p>
            <h3 id="week-title" className="text-base font-semibold">
              {row.person.name} — {formatPeriod(row.periodStart, row.periodEnd)}
            </h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-etyme-faint hover:text-etyme-ink text-xl leading-none">×</button>
        </div>

        {row.flag && <p className="text-sm text-etyme-attention mb-3">{row.flag}</p>}
        {row.accepted && <p className="text-sm text-etyme-muted mb-3">{row.accepted.says}</p>}

        {days.length === 0 ? (
          <p className="text-sm text-etyme-muted">No days are recorded on this week, only its total of {row.totalHours} hours.</p>
        ) : (
          <div className="overflow-scroll-x"><table className="w-full text-sm tabular-nums">
            <tbody>
              {days.map(([date, hours]) => {
                const head = dayHead(date)
                const off = Number(leave[date] ?? 0)
                return (
                  <tr key={date} className="border-b border-etyme-rule last:border-b-0">
                    <td className="py-1.5 text-etyme-muted w-12">{head.dow}</td>
                    <td className="py-1.5 text-etyme-ink">{head.date}</td>
                    <td className="py-1.5 text-right text-etyme-ink">{Number(hours).toFixed(1)}h</td>
                    <td className="py-1.5 pl-3 text-right text-[12px] text-etyme-faint w-28">
                      {off > 0 ? `${off}h time off` : ''}
                    </td>
                  </tr>
                )
              })}
              <tr>
                <td className="pt-2 font-medium text-etyme-ink" colSpan={2}>Total</td>
                <td className="pt-2 text-right font-medium text-etyme-ink">{row.totalHours.toFixed(1)}h</td>
                <td className="pt-2 pl-3 text-right text-[12px] text-etyme-faint">
                  {row.hoursPerWeek ? `job runs ${row.hoursPerWeek}h a week` : ''}
                </td>
              </tr>
            </tbody>
          </table></div>
        )}

        {(row.overtime?.pendingHours ?? 0) > 0 && (
          <p className="mt-3 text-[12px] text-etyme-attention">{row.overtime?.says}</p>
        )}
        {row.overtime?.clientDecided && (
          <p className="mt-3 text-[12px] text-etyme-muted">{row.overtime.clientDecided}</p>
        )}
        {row.signature?.says && <p className="mt-3 text-[12px] text-etyme-muted">{row.signature.says}</p>}
        {row.approvedBy && !row.signature?.says?.startsWith(row.approvedBy) && (
          <p className="mt-3 text-[12px] text-etyme-muted">{row.approvedBy}</p>
        )}

        {/* An approved week's bill: "Bill this week" for the seat that
            bills, then the bill's state. Draws nothing where the route
            would refuse the reader. */}
        {row.status === 'APPROVED' && <BillThisWeek timesheetId={row.id} />}

        <div className="flex justify-end items-center gap-3 mt-5">
          {row.href && (
            // The week's own page decides who may send "Approve by email"
            // from it: the worker, or a supplier's timesheet desk.
            <Link href={row.href as Route} className="mr-auto text-[12px] text-etyme-action hover:underline">
              Open the week
            </Link>
          )}
          <button type="button" onClick={onClose} className="btn-secondary">Close</button>
          {mayStillSign && (
            <button type="button" onClick={onFewer} className="btn-secondary">
              {fewerButton(row.act)}
            </button>
          )}
          {mayStillSign && (
            <button
              type="button"
              onClick={onSign}
              className={`px-4 py-2 text-sm font-medium rounded-lg text-white hover:opacity-90 ${row.flag ? 'bg-etyme-attention' : 'bg-etyme-verified'}`}
            >
              {weekButton(row)}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
