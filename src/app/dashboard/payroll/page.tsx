'use client'

import { HelpTip } from '@/components/help-tip'
import { readJson } from '@/lib/read-response'
import { ratesSay } from '@/lib/money/pay-words'

import { useEffect, useState, useCallback, type MouseEvent } from 'react'
import { PAY_RELEASED } from './pay-stubs'
import { useSession } from '@/components/session-provider'
import { usePageSection } from '@/components/page-section'
import { refusalOf, refusedRead } from '@/lib/money/refused-read'
import { compact as formatRate, amount } from '@/lib/money-display'
import { ListSurface, type Column } from '@/components/list-surface'
import { FilterChips, LoadingState, PageHead, RefusedState, Stat } from '@/components/ui'
import { plainDate } from '@/lib/plain-date'
import { payFileHref, payFileSays } from '@/lib/money/payroll-rows'
import { payItemsFrom } from '@/lib/money/payroll-page-read'
import { hasPermission } from '@/lib/permissions'
import { EXEMPTION_CHOICES, exemptBody, exemptSavedSays, type ExemptChoice } from '@/lib/money/exempt-form'
import { formatMonth } from '@/lib/format-date'
import { payrollRunSays, postedInMoreThanOneCurrency } from '@/lib/money/payroll-run-says'
import { WindowRepair } from './window-repair'
import PayrollDrafts from './payroll-drafts'
import PayStubs from './pay-stubs'
import { BonusPay } from './bonus-pay'
import { offersBonus } from '@/lib/money/bonus-form'
import { OwnerGateLine } from '@/components/owner-gate-line'
import type { OwnerLine } from '@/lib/owner-gate'

/**
 * Payroll working surface — what the buy lines pay out.
 *
 * ── What a row here is ───────────────────────────────────────────────
 *
 * A **buy line** on an order, and payroll is how it is settled. The
 * founder, 2026-09-18: *"Buy contract will pay supplier or run payroll
 * for candidate."* Where a sub-vendor is below us the line is settled
 * against that firm's invoice, received and matched; where we employ the
 * person ourselves there is no order at all — nobody raises a
 * purchase order to their own employee — and payroll is the whole of it.
 *
 * This screen used to tell an empty-handed reader to *"create buy
 * contracts to set up payroll"*, which offers a line as a document of
 * its own and sends somebody to a form that does not exist. A buy line
 * is written beside the placement it funds, on the placement's own
 * document, and that is where the empty state points.
 *
 * CLAUDE.md design system:
 *   Working surfaces: "Tables, search, filters, bulk, density"
 *   "Tabular figures, tight rows"
 *   "User finds and acts fast"
 *
 * LEGACY_RULES.md §2.5 salary pipeline:
 *   pending → open → calculated → approved → processed → cleared
 *
 * PR-01: "As an Accountant, I want to run payroll for a period —
 *   see all salaries due, approve the run, generate the export file
 *   so that I process payments in one batch instead of per-contract."
 */

// ── Types ────────────────────────────────────────────

interface PayItem {
  sellContractId: string | null
  buyContractId: string
  person: { id: string; name: string; primaryEmail: string }
  contractType: string
  state: string
  payRate: number
  /** Each rate and its hours, where the rate changed inside the period. */
  rates?: Array<{ rateCents: number; hours: number }> | null
  payCurrency: string
  vendorCompany: { id: string; name: string } | null
  /** The client the work is for — never the employer, never the supplier. */
  client: { id: string; name: string } | null
  entity: { id: string; name: string } | null
  startDate: string
  endDate: string | null
  timesheets: Array<{
    id: string
    totalHours: number
    periodStart: string
    periodEnd: string
    clientCompany: { id: string; name: string } | null
    engagement: { id: string; title: string } | null
    /** Only for a seat that reads margin; the payroll desks do not. */
    billRate?: number
  }>
  /**
   * The agreed spread on this person's placement, from the one margin
   * service (lib/money/margin). Null where the seat does not read margin
   * or no sell line is behind the pay line.
   */
  agreed?: { pct: number | null; says: string; refusedBecause: string | null } | null
  totalApprovedHours: number
  grossPay: number
  /** Hours over the weekly line in the period, and the premium on them — inside grossPay. */
  overtimeHours?: number
  premiumCents?: number
  /** How the overtime was priced, or why it could not be, in a sentence. */
  overtime?: string | null
  /** Which weekly line the period was judged on, where that needs saying. */
  payLine?: string | null
  /** Where fewer hours were accepted than filed, which hours are paid. */
  accepted?: string | null
  /** Each week filed in the period and not accepted yet, left out of gross pay. */
  notAccepted?: string | null
  /**
   * Where earlier runs paid part of the period: "Paid already: $800.00 for
   * 40 hours. Still to pay: $1,100.00 for 40 hours." Gross pay is the
   * whole period; the pay file and cash flow carry only what is still to pay.
   */
  partPaid?: string | null
  /** The period this row pays, as the route cut it. */
  payPeriod?: { start: string; end: string; label: string } | null
  /**
   * Each week worked over the line and accepted at or under it, paid at
   * straight time — "38 of 45 hours accepted; paid at straight time
   * because the accepted week is not over 40."
   */
  straightTime?: string | null
  /**
   * Each week held off this pay because nobody has said whether the
   * person is exempt from overtime, in a sentence; the hours held; and
   * what is recorded (null where nothing is).
   */
  exemptHeld?: string | null
  /** True where recording the exempt answer releases a held week; never for a week held abroad. */
  exemptReleases?: boolean
  heldHours?: number
  /**
   * Each week held because it is after the pay window ended on a
   * placement extended past it, in a sentence with what a person does;
   * and its hours, which are inside `heldHours`.
   */
  windowHeld?: string | null
  windowHeldHours?: number
  /** What Repair the pay window posts, one per placement whose window is behind. */
  windowRepairs?: Array<{ sellContractId: string; buyContractId: string; personId: string }>
  exemptStatus?: 'EXEMPT' | 'NONEXEMPT' | null
  /** A week paid at straight time before "not exempt" was recorded, and the overtime still owed. */
  owedSinceRecorded?: string | null
  /** What earlier runs paid in the period; null where nothing was. */
  paidSoFar?: { hours: number; grossCents: number } | null
  payStatus: string
  /** The status in words: "Processed, week held" while a week is held, never "Processed" alone. */
  statusSays?: string
  nextPayDate: string | null
  nextCalcDate: string | null
  /** Pay dates before today still open. */
  payDatesOverdue?: { count: number; earliest: string | null }
}

/** One of the company's own pay periods, as the route lists them for the picker. */
interface PayPeriodChoice {
  start: string
  end: string
  calcOn: string
  payOn: string
  label: string
  /** "Dec 6 – Dec 19, 2026 · paid Thu, Dec 24, 2026" */
  words: string
}

interface PayPeriods {
  /** The first day of the period holding today. */
  current: string
  periods: PayPeriodChoice[]
  shown: PayPeriodChoice | null
}

interface PayrollSummary {
  totalContracts: number
  /** The one currency every line is in; null where there are two. */
  currency?: string | null
  /** The gross, each currency on its own. */
  grossSays?: string
  /** A sum only where there is one currency. */
  totalGrossPay: number | null
  totalHours: number
  byContractType: Record<string, { count: number; grossPay: number | null; grossSays?: string | null; hours: number }>
  byStatus: Record<string, number>
  /** Every week held off this pay, for any reason, and whose. */
  weeksHeld?: number
  peopleHeld?: number
}

type StatusFilter = 'ALL' | 'PENDING' | 'CALCULATED' | 'PROCESSED' | 'HELD' | 'NO_HOURS'

// ── Status styling ───────────────────────────────────

function statusChipClass(status: string): string {
  const map: Record<string, string> = {
    PENDING:     'chip--attention',
    CALCULATED:  'chip--action',
    PROCESSED:   'chip--verified',
    HELD:        'chip--attention',
    NO_HOURS:    'chip--passive',
  }
  return map[status] ?? 'chip--passive'
}

function contractTypeLabel(type: string): string {
  const map: Record<string, string> = {
    W2:        'W-2',
    C2C:       'C2C',
    IND_1099:  '1099',
    C2H_W2:    'C2H',
    CDD:       'CDD',
    FIXED_TERM: 'Fixed',
  }
  return map[type] ?? type
}

function contractTypeChipClass(type: string): string {
  const map: Record<string, string> = {
    W2:       'chip--action',
    C2C:      'chip--attention',
    IND_1099: 'chip--passive',
  }
  return map[type] ?? 'chip--passive'
}

function stateLabel(state: string): string {
  const map: Record<string, string> = {
    IN_PROGRESS: 'Active',
    BENCH_PAID:  'Bench',
    INTERNAL:    'Internal',
    TRAINING:    'Training',
  }
  return map[state] ?? state
}

// ── Format helpers ───────────────────────────────────

/**
 * A cycle date as the day it is. Cycle dates are midnight UTC, and
 * `toLocaleDateString()` in a US browser showed each one a day early.
 */
function utcDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}

/** The clients on a pay row, as the Client column shows them. */
function clientsOf(row: PayItem): string {
  const clients = [...new Set(row.timesheets.map((ts) => ts.clientCompany?.name).filter(Boolean))]
  return clients.length > 0 ? clients.join(', ') : (row.client?.name ?? '')
}

/** An amount in its own currency and its own decimals, through the one formatter. */
function formatCents(cents: number, currency?: string | null): string {
  return amount(cents, currency || 'USD')
}


// ── Page ─────────────────────────────────────────────

/**
 * The carried balance on a contract — costs that could not come out of
 * one period and wait for the next. Loaded on demand: most rows carry
 * nothing, and fetching every contract's ledger to render dashes would
 * be the expensive way to show nothing.
 */
function CarryCell({ sellContractId }: { sellContractId: string | null }) {
  const [state, setState] = useState<'idle' | 'loading' | 'done'>('idle')
  const [says, setSays] = useState<string | null>(null)
  const [cents, setCents] = useState<number | null>(null)
  const [currency, setCurrency] = useState<string | null>(null)

  if (!sellContractId) return <span className="text-etyme-faint">—</span>

  async function look() {
    setState('loading')
    try {
      const res = await fetch(`/api/payroll/off-cycle?sellContractId=${sellContractId}`)
      const body = await readJson(res)
      setCents(body.data?.carriedCents ?? body.data?.outstandingCents ?? 0)
      setSays(body.data?.says ?? null)
      setCurrency(body.data?.currency ?? null)
      setState('done')
    } catch (e: any) {
      setSays(e.message)
      setState('done')
    }
  }

  if (state === 'idle')
    return (
      <button onClick={look} className="text-[12px]" style={{ color: 'var(--color-action)' }}>
        Look
      </button>
    )
  if (state === 'loading') return <span className="text-[12px] text-etyme-faint">…</span>
  return (
    <span
      title={says ?? undefined}
      className="tabular-nums text-[12px]"
      style={{ color: (cents ?? 0) > 0 ? 'var(--color-attention)' : 'var(--color-muted)' }}
    >
      {cents == null ? '—' : cents === 0 ? 'none' : formatCents(cents, currency)}
    </span>
  )
}

export default function PayrollPage() {
  const [payItems, setPayItems] = useState<PayItem[]>([])
  // The spread column's name from the route, and null where this seat
  // does not read margin — then there is no column at all.
  const [spreadLabel, setSpreadLabel] = useState<string | null>(null)
  // Workers paid on an invoice receipt, not by payroll: one plain line each.
  const [paidElsewhere, setPaidElsewhere] = useState<Array<{ buyContractId: string; person: { id: string; name: string }; says: string }>>([])
  const [summary, setSummary] = useState<PayrollSummary | null>(null)
  // The pay period the company set, in the route's one sentence.
  const [periodSays, setPeriodSays] = useState<string | null>(null)
  /** The way to the first-Sunday box, where the route said this seat may open it. */
  const [firstDayLink, setFirstDayLink] = useState<{ href: string; label: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  /** What the last Calculate or Process did, in the route's own figures. */
  const [runSaid, setRunSaid] = useState<string | null>(null)
  // The route's sentence after a pay window is repaired. Kept here, above the
  // table, because the held row it came from stops being held on the reload.
  const [repairedSaid, setRepairedSaid] = useState<string | null>(null)
  /** What the route said when it refused the read; null where it did not. */
  const [refusedSaid, setRefusedSaid] = useState<string | null>(null)
  const { company, loading: sessionLoading, permissions } = useSession()
  // Recording whether somebody is exempt is the payroll run's own
  // permission, as its route asks; a seat without it reads the sentence only.
  const mayRecordExempt = hasPermission(permissions, 'payroll.run')
  // Repairing a pay window is too, as POST /api/payroll/window-repair asks.
  const mayRepairWindow = hasPermission(permissions, 'payroll.run')
  // And a bonus, as POST /api/payroll/off-cycle asks.
  const mayRunPay = hasPermission(permissions, 'payroll.run')
  // The section this page sits under on the reader's own menu, and
  // nothing while that is not known yet — never a word typed by hand.
  const eyebrow = usePageSection('/dashboard/payroll')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')
  // The period shown is in the address (?period=), so a reload after the pay
  // file is made opens the same period (walk-payroll-file, 2026-12-10).
  const [selectedPeriod, setPeriodState] = useState<string>('')
  useEffect(() => { const asked = new URLSearchParams(window.location.search).get('period'); if (asked) setPeriodState(asked) }, [])
  const setSelectedPeriod = useCallback((next: string) => {
    setPeriodState(next)
    const q = new URLSearchParams(window.location.search)
    if (next) q.set('period', next); else q.delete('period')
    window.history.replaceState(null, '', `${window.location.pathname}${q.toString() ? `?${q}` : ''}`)
  }, [])
  const [companyId, setCompanyId] = useState<string | null>(null)
  const [processing, setProcessing] = useState(false)
  // The company's own pay periods, where it pays every week or every
  // other week and its Owner set the first day; null where it lists pay
  // by calendar month.
  const [payPeriods, setPayPeriods] = useState<PayPeriods | null>(null)
  // Whether this view may run pay: on a company with its own periods,
  // only one of them, and only where it holds something to pay.
  const [runsHere, setRunsHere] = useState(true)
  const [nothingToPay, setNothingToPay] = useState<string | null>(null)
  const [payFileNote, setPayFileNote] = useState<string | null>(null)
  // What the pay file just downloaded is, in the route's words (x-pay-file-changed).
  const [payFileSaid, setPayFileSaid] = useState<string | null>(null)
  const downloadPayFile = async (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault()
    setPayFileSaid(null)
    try {
      const res = await fetch(e.currentTarget.href)
      if (!res.ok) {
        const body = await res.json().catch(() => null)
        setPayFileSaid(body?.error?.message ?? body?.says ?? 'The pay file could not be made. Reload the page and try again.')
        return
      }
      const fileName = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? 'pay-file.csv'
      const url = URL.createObjectURL(await res.blob())
      const a = document.createElement('a')
      a.href = url
      a.download = fileName
      a.click()
      URL.revokeObjectURL(url)
      setPayFileSaid(payFileSays({ fileName, changed: res.headers.get('x-pay-file-changed'), stubsKept: res.headers.get('x-pay-stubs-kept') }))
    } catch {
      setPayFileSaid('The pay file could not be made. Reload the page and try again.')
    }
  }
  // Why the pay file is not offered yet: the period is not worked out.
  const [payFileWaits, setPayFileWaits] = useState<string | null>(null)
  // Who has a week held off this pay, above the table, before the run.
  const [heldSays, setHeldSays] = useState<string | null>(null)
  // Where the company's holiday calendar is empty, one sentence saying so.
  const [noHolidays, setNoHolidays] = useState<string | null>(null)
  // While the first period has not begun: which periods are listed, and
  // from which day the first one starts, with a way to open it.
  const [firstPeriodSays, setFirstPeriodSays] = useState<string | null>(null)
  const [firstPeriodStart, setFirstPeriodStart] = useState<string | null>(null)
  // Where the company still waits for a verified Owner: the gate's own
  // sentence and its link, said in Process's place.
  const [payWaits, setPayWaits] = useState<OwnerLine | null>(null)
  // The current period is chosen once for the reader; after that the
  // picker is theirs.
  const [periodChosen, setPeriodChosen] = useState(false)

  // Resolve the user's company from /api/me
  useEffect(() => {
    fetch('/api/me')
      .then((r) => r.json())
      .then((body) => {
        const cid = body.data?.activeContext?.company?.id ?? body.data?.contexts?.[0]?.company?.id
        if (cid) setCompanyId(cid)
      })
      .catch(() => {})
  }, [])

  const fetchPayroll = useCallback(async () => {
    if (!companyId) return
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ companyId })
      if (selectedPeriod) params.set('period', selectedPeriod)
      if (statusFilter !== 'ALL') params.set('status', statusFilter)

      const res = await fetch(`/api/payroll?${params}`)
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        // A refusal is not an empty run: the page draws the sentence
        // and no figure (sign-up walk, round four, #5).
        const refused = refusalOf(res.status, body)
        if (refused !== null) {
          setRefusedSaid(refused)
          setPayItems([])
          setSummary(null)
          return
        }
        throw new Error(body.error?.message ?? `HTTP ${res.status}`)
      }

      const body = await res.json()
      setRefusedSaid(null)
      setPayItems(payItemsFrom<PayItem>(body))
      setSpreadLabel(body.data?.spreadLabel ?? null)
      setPaidElsewhere(body.data?.paidElsewhere ?? [])
      setSummary(body.data?.summary ?? null)
      setPeriodSays(body.data?.periodSays ?? null)
      setFirstDayLink(body.data?.firstDayLink ?? null)
      const periods: PayPeriods | null = body.data?.payPeriods ?? null
      setPayPeriods(periods)
      setRunsHere(body.data?.runsHere !== false)
      setNothingToPay(body.data?.nothingToPay ?? null)
      setPayFileNote(body.data?.payFileNote ?? null)
      setPayFileWaits(body.data?.payFileWaits ?? null)
      setHeldSays(body.data?.heldSays ?? null)
      setNoHolidays(body.data?.noHolidays ?? null)
      setFirstPeriodSays(body.data?.firstPeriodSays ?? null)
      setFirstPeriodStart(body.data?.firstPeriod?.start ?? null)
      setPayWaits(body.data?.payWaits ?? null)
      if (!periodChosen) {
        setPeriodChosen(true)
        // A company that pays by its own periods opens on the current one.
        // A period named in the address is kept; else the current one.
        const asked = new URLSearchParams(window.location.search).get('period')
        if (periods && !selectedPeriod && !asked) setSelectedPeriod(periods.current)
      }
    } catch (err: any) {
      setError(err.message)
      setPayItems([])
      setSummary(null)
    } finally {
      setLoading(false)
    }
    // `periodChosen` is read once, on the first answer, and never refetches.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, statusFilter, selectedPeriod])

  useEffect(() => {
    fetchPayroll()
  }, [fetchPayroll])

  // ── Run payroll action ────────────────────────────
  async function handleRunPayroll(action: 'calculate' | 'approve' | 'process') {
    const eligible = payItems.filter((p) => {
      if (action === 'calculate') return p.payStatus === 'PENDING'
      if (action === 'approve') return p.payStatus === 'CALCULATED'
      return p.payStatus === 'CALCULATED' // process
    })

    if (eligible.length === 0) return

    setRunSaid(null)
    setProcessing(true)
    try {
      const res = await fetch('/api/payroll/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          buyContractIds: eligible.map((p) => p.buyContractId),
          // One of the company's own periods goes as its first and last
          // day; a calendar month as the month.
          period: payPeriods?.shown && payPeriods.shown.start === selectedPeriod
            ? { start: payPeriods.shown.start, end: payPeriods.shown.end }
            : selectedPeriod || undefined,
          action,
        }),
      })

      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(body.error?.message ?? `HTTP ${res.status}`)
      }
      setRunSaid(payrollRunSays(action, body.data ?? {}))
      // Releasing the pay is what issues the stubs, so the Pay stubs section reads again.
      if (action === 'process') window.dispatchEvent(new Event(PAY_RELEASED))

      // Refresh
      fetchPayroll()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setProcessing(false)
    }
  }

  // ── Period options ────────────────────────────────
  const periodOptions = (() => {
    const months: string[] = []
    const now = new Date()
    for (let i = -2; i <= 1; i++) {
      // Built in UTC: a local midnight read back in UTC was the month
      // before anywhere east of Greenwich.
      const d = new Date(Date.UTC(now.getFullYear(), now.getMonth() + i, 1))
      months.push(
        d.toISOString().slice(0, 7)
      )
    }
    return months
  })()

  function periodLabel(key: string): string {
    // One of the company's own periods, by its first day.
    const own = payPeriods?.periods.find((p) => p.start === key) ?? (payPeriods?.shown?.start === key ? payPeriods.shown : null)
    if (own) return own.label
    return formatMonth(`${key}-01`)
  }

  // ── Stats ─────────────────────────────────────────
  const stats = {
    totalGross: summary?.totalGrossPay ?? 0,
    currency: summary?.currency ?? null,
    grossSays: summary?.grossSays ?? formatCents(summary?.totalGrossPay ?? 0, summary?.currency),
    totalHours: summary?.totalHours ?? 0,
    w2Count: summary?.byContractType?.W2?.count ?? 0,
    w2Gross: summary?.byContractType?.W2?.grossPay ?? 0,
    w2Says: summary?.byContractType?.W2?.grossSays ?? null,
    pending: summary?.byStatus?.PENDING ?? 0,
    calculated: summary?.byStatus?.CALCULATED ?? 0,
    processed: summary?.byStatus?.PROCESSED ?? 0,
    held: summary?.byStatus?.HELD ?? 0,
    weeksHeld: summary?.weeksHeld ?? 0,
  }

  // ── Filtered items ────────────────────────────────
  const filtered = statusFilter === 'ALL'
    ? payItems
    : payItems.filter((p) => p.payStatus === statusFilter)

  // ── Column definitions ────────────────────────────
  const columns: Column<PayItem>[] = [
    {
      key: 'person',
      label: 'Consultant',
      render: (row) => (
        <div>
          <p className="font-medium text-etyme-ink">{row.person.name}</p>
          <p className="text-[11px] text-etyme-faint">
            {stateLabel(row.state)}
            {row.entity ? ` · ${row.entity.name}` : ''}
          </p>
        </div>
      ),
      sortValue: (row) => row.person.name,
      exportValue: (row) => row.person.name,
      width: 'min-w-[180px]',
    },
    {
      key: 'contractType',
      label: 'Type',
      render: (row) => (
        <span className={`chip ${contractTypeChipClass(row.contractType)}`}>
          {contractTypeLabel(row.contractType)}
        </span>
      ),
      sortValue: (row) => row.contractType,
      exportValue: (row) => contractTypeLabel(row.contractType),
    },
    {
      key: 'client',
      label: 'Client',
      render: (row) => {
        const clients = [...new Set(
          row.timesheets
            .map((ts) => ts.clientCompany?.name)
            .filter(Boolean)
        )]
        return (
          <span className="text-etyme-ink">
            {clients.length > 0 ? clients.join(', ') : (row.client ? row.client.name : '—')}
          </span>
        )
      },
      sortValue: (row) => {
        const names = row.timesheets.map((ts) => ts.clientCompany?.name).filter(Boolean)
        return names[0] ?? row.client?.name ?? ''
      },
      exportValue: (row) => clientsOf(row),
      hideOnMobile: true,
    },
    {
      key: 'payRate',
      label: 'Pay rate',
      render: (row) => (
        <span className="tabular-nums">
          {formatRate(row.payRate)}<span className="text-etyme-faint">/hr</span>
          {/* A period paid at two rates says both, the way the payroll
              file splits it — never one rate over the whole period. */}
          {ratesSay(row.rates, row.payCurrency) && (
            <span className="block text-[11px] text-etyme-muted">{ratesSay(row.rates, row.payCurrency)}</span>
          )}
        </span>
      ),
      sortValue: (row) => row.payRate,
      exportValue: (row) => `${formatCents(row.payRate, row.payCurrency)}/hr`,
      align: 'right' as const,
    },
    {
      key: 'hours',
      label: 'Hours',
      render: (row) => (
        <span className={`tabular-nums ${row.totalApprovedHours > 0 ? 'text-etyme-ink' : 'text-etyme-faint'}`}>
          {row.totalApprovedHours > 0 ? row.totalApprovedHours.toFixed(1) : '—'}
          {/* The hours accepted, not the hours filed — and why they differ. */}
          {row.accepted && (
            <span className="block text-[11px] text-etyme-muted" title={row.accepted}>
              Accepted hours, not the hours filed
            </span>
          )}
          {/* A week accepted at or under the line, said plainly: it is
              paid at straight time, and why. */}
          {row.straightTime && (
            <span className="block max-w-[260px] text-left text-[11px] text-etyme-muted ml-auto">
              {row.straightTime}
            </span>
          )}
        </span>
      ),
      sortValue: (row) => row.totalApprovedHours,
      exportValue: (row) => row.totalApprovedHours,
      align: 'right' as const,
    },
    {
      key: 'grossPay',
      label: 'Gross pay',
      render: (row) => (
        <span className={`tabular-nums font-medium ${
          row.grossPay > 0 ? 'text-etyme-ink' : 'text-etyme-faint'
        }`}>
          {row.grossPay > 0 ? formatCents(row.grossPay, row.payCurrency) : '—'}
          {row.overtime && (
            <span
              className={`block text-[11px] font-normal ${
                (row.premiumCents ?? 0) > 0 ? 'text-etyme-muted' : 'text-etyme-attention'
              }`}
              title={row.overtime}
            >
              {(row.premiumCents ?? 0) > 0
                ? `Includes ${formatCents(row.premiumCents ?? 0, row.payCurrency)} overtime premium on ${row.overtimeHours} hours`
                : 'Overtime premium not priced'}
            </span>
          )}
          {/* Overtime still owed on a week paid at straight time before
              "not exempt" was recorded: said first, never paid silently. */}
          {row.owedSinceRecorded && (
            <span className="block max-w-[260px] text-left text-[11px] font-normal text-etyme-attention ml-auto">
              {row.owedSinceRecorded}
            </span>
          )}
          {/* Part of the period paid already: what, and what is left. */}
          {row.partPaid && (
            <span className="block max-w-[260px] text-left text-[11px] font-normal text-etyme-attention ml-auto">
              {row.partPaid}
            </span>
          )}
          {/* The law's forty where no contract drew a line, or why it
              does not reach this worker — the sentence is the product. */}
          {row.payLine && (
            <span className="block text-[11px] font-normal text-etyme-muted" title={row.payLine}>
              {row.payLine}
            </span>
          )}
        </span>
      ),
      sortValue: (row) => row.grossPay,
      exportValue: (row) => formatCents(row.grossPay, row.payCurrency),
      align: 'right' as const,
    },
    {
      // What earlier runs paid on these days. On the table export too, so
      // a file made from this table never reads paid hours as owed.
      key: 'paidAlready',
      label: 'Paid already',
      render: (row) => (
        <span className="tabular-nums text-[12px] text-etyme-muted">
          {row.paidSoFar && row.paidSoFar.grossCents > 0
            ? `${formatCents(row.paidSoFar.grossCents, row.payCurrency)} for ${row.paidSoFar.hours} hours`
            : '—'}
        </span>
      ),
      sortValue: (row) => row.paidSoFar?.grossCents ?? 0,
      exportValue: (row) => (row.paidSoFar && row.paidSoFar.grossCents > 0 ? formatCents(row.paidSoFar.grossCents, row.payCurrency) : null),
      align: 'right' as const,
      hideOnMobile: true,
    },
    {
      key: 'carry',
      label: 'Carry',
      render: (row) => <CarryCell sellContractId={row.sellContractId} />,
      // Read on demand, one contract at a time, so the file carries none.
      exportValue: () => null,
      align: 'right' as const,
    },
    ...(spreadLabel ? [{
      key: 'agreed',
      // "Agreed spread", from the same service Profitability reads, so the
      // two screens cannot disagree. Never the bare word margin: what the
      // hours earned, after burden, is on Profitability.
      label: spreadLabel,
      render: (row: PayItem) => {
        const pct = row.agreed?.pct ?? null
        if (pct == null) {
          return (
            <span className="text-[12px] text-etyme-faint" title={row.agreed?.refusedBecause ?? 'No sell line behind this pay line.'}>
              —
            </span>
          )
        }
        return (
          <span
            title={row.agreed?.says}
            className={`tabular-nums text-[12px] ${
              pct >= 30 ? 'text-etyme-verified' :
              pct >= 15 ? 'text-etyme-ink' :
              'text-etyme-attention'
            }`}
          >
            {pct.toFixed(1)}%
          </span>
        )
      },
      sortValue: (row: PayItem) => row.agreed?.pct ?? -1,
      exportValue: (row: PayItem) => (row.agreed?.pct == null ? null : `${row.agreed.pct.toFixed(1)}%`),
      align: 'right' as const,
      hideOnMobile: true,
    }] : []),
    {
      key: 'payStatus',
      label: 'Status',
      render: (row) => (
        <span className="inline-flex items-start gap-2">
          <span className={`chip ${statusChipClass(row.payStatus)}`}>
            {row.statusSays ?? row.payStatus.replace('_', ' ')}
          </span>
          {/* A one-off bonus, on an employee's own line only, by a seat that runs payroll (T6).
              An act beside the row's status, never a column: the table export carries data only. */}
          {mayRunPay && offersBonus(row) && (
            <BonusPay
              row={{ sellContractId: row.sellContractId!, personId: row.person.id, personName: row.person.name, currency: row.payCurrency, periodStart: row.payPeriod?.start ?? new Date().toISOString().slice(0, 10) }}
              onPaid={() => { void fetchPayroll(); window.dispatchEvent(new Event(PAY_RELEASED)) }}
            />
          )}
        </span>
      ),
      sortValue: (row) => row.payStatus,
      exportValue: (row) => row.statusSays ?? row.payStatus.replace('_', ' '),
    },
    {
      key: 'nextPay',
      label: 'Next pay',
      render: (row) => (
        <span className="text-[12px] tabular-nums">
          {row.nextPayDate ? (
            <span className="text-etyme-muted">{utcDay(row.nextPayDate)}</span>
          ) : (
            <span className="text-etyme-faint">—</span>
          )}
          {(row.payDatesOverdue?.count ?? 0) > 0 && row.payDatesOverdue!.earliest && (
            <span className="block text-[11px] text-etyme-attention">
              {row.payDatesOverdue!.count} overdue, from {utcDay(row.payDatesOverdue!.earliest)}
            </span>
          )}
        </span>
      ),
      sortValue: (row) => row.nextPayDate ? new Date(row.nextPayDate).getTime() : 0,
      exportValue: (row) => (row.nextPayDate ? utcDay(row.nextPayDate) : null),
      align: 'right' as const,
      hideOnMobile: true,
    },
  ]

  // ── Search filter ─────────────────────────────────
  const searchFilter = (row: PayItem, q: string) =>
    row.person.name.toLowerCase().includes(q) ||
    row.contractType.toLowerCase().includes(q) ||
    row.payStatus.toLowerCase().includes(q) ||
    row.timesheets.some((ts) =>
      ts.clientCompany?.name.toLowerCase().includes(q) ||
      ts.engagement?.title.toLowerCase().includes(q)
    )

  // ── Status filter options ─────────────────────────
  const statusOptions: { key: StatusFilter; label: string; count?: number }[] = [
    { key: 'ALL', label: 'All' },
    { key: 'PENDING', label: 'Pending', count: stats.pending },
    { key: 'CALCULATED', label: 'Calculated', count: stats.calculated },
    { key: 'PROCESSED', label: 'Processed', count: stats.processed },
    { key: 'HELD', label: 'Processed, week held', count: stats.held },
    { key: 'NO_HOURS', label: 'No hours' },
  ]

  // Money pages wait (sign-up walk, round three, #17): until the session
  // says whose company this is, no figure and no refusal naming a desk.
  if (!company) {
    return sessionLoading ? <LoadingState /> : <RefusedState says="These are a company’s books, and you are not signed in at a company." />
  }
  // Refused: the sentence and nothing else — no tile, no zero, no table.
  const refused = refusedRead(refusedSaid, { what: 'Payroll', kind: company.kind, company: company.name })
  if (refused) {
    return <RefusedState says={refused} />
  }

  return (
    <>
      {/* Head — prototype pattern: eyebrow + serif h1 + prose subtitle + period selector */}
      <PageHead
        eyebrow={eyebrow}
        title="Payroll"
        subtitle="Pay your W-2 people for hours their client approved. Calculate, approve and pay everybody who worked in the period, including people whose contracts have ended."
        actions={<>
          {/* Period selector + run action */}
          <select
            aria-label="Pay period"
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value)}
            className="w-full max-w-full min-w-0 truncate px-3 py-2 text-[13px] border border-etyme-rule rounded-lg bg-white
                       text-etyme-ink focus:outline-none focus:ring-2 focus:ring-etyme-action/20 sm:w-auto"
          >
            {/* The company's own periods first, the current one at the top;
                the calendar month stays as a second choice. */}
            {payPeriods && (
              <optgroup label="Pay periods">
                {payPeriods.periods.map((p) => (
                  <option key={p.start} value={p.start}>
                    {p.words}{p.start === payPeriods.current ? ' (current)' : ''}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="Calendar month">
              <option value="">All periods</option>
              {periodOptions.map((ym) => (
                <option key={ym} value={ym}>{periodLabel(ym)}</option>
              ))}
            </optgroup>
          </select>

          {/* The pay file for the period shown, a pay period or a month:
              the rows on this page, with what was paid already taken off.
              Names, hours, rates and gross pay in dollars. */}
          {/* Pay never goes out before it is worked out: on a period not
              worked out, the route's sentence stands in the button's place. */}
          {!nothingToPay && payFileWaits && (
            <span className="max-w-[36ch] text-[12px] text-etyme-attention">{payFileWaits}</span>
          )}
          {!nothingToPay && !payFileWaits && (
            <a href={payFileHref(selectedPeriod)} className="btn-secondary" download onClick={downloadPayFile}>
              Download pay file
            </a>
          )}

          {runsHere && stats.pending > 0 && (
            <button
              onClick={() => handleRunPayroll('calculate')}
              disabled={processing}
              className="btn-primary disabled:opacity-50"
            >
              {processing ? 'Running…' : `Calculate (${stats.pending})`}
            </button>
          )}
          {/* Process pays people, so it is drawn only where the run route
              will take it: a company waiting for a verified Owner reads the
              gate's sentence below, with its link, instead. */}
          {runsHere && stats.calculated > 0 && !payWaits && (
            <button
              onClick={() => handleRunPayroll('process')}
              disabled={processing}
              // One filled button: while Calculate is drawn beside it, it is the next step (UI defect R5, 2026-12-13).
              className={`${runsHere && stats.pending > 0 ? 'btn-secondary' : 'btn-primary'} disabled:opacity-50`}
            >
              {processing ? 'Running…' : `Process (${stats.calculated})`}
            </button>
          )}
        </>}
      />

      {payWaits && (
        <div className="panel mb-2">
          <OwnerGateLine line={payWaits} />
        </div>
      )}
      {periodSays && (
        <p className="mb-2 flex flex-wrap items-center gap-2 text-[12.5px] text-etyme-muted">
          Pay periods <HelpTip label="About pay periods">{periodSays}</HelpTip>
          {/* The act that ends the calendar month, for a seat that may do it
              (Area E, 2026-11-14); any other seat's sentence names who to ask. */}
          {firstDayLink && (
            <>
              {' '}
              <a href={firstDayLink.href} className="text-etyme-action hover:underline">{firstDayLink.label}</a>
            </>
          )}
        </p>
      )}
      {/* Beside the company's pay periods and their pay days: an empty
          holiday calendar moves no pay day off a public holiday. */}
      {payPeriods && noHolidays && <p className="mb-2 text-[12.5px] text-etyme-attention">{noHolidays}</p>}
      {payPeriods && firstPeriodSays && (
        <p className="mb-2 flex flex-wrap items-center gap-2 text-[12.5px] text-etyme-muted">
          First period <HelpTip label="About the first period">{firstPeriodSays}</HelpTip>
          {firstPeriodStart && selectedPeriod !== firstPeriodStart && (
            <> <button type="button" onClick={() => setSelectedPeriod(firstPeriodStart)} className="text-etyme-action hover:underline">Open the first period</button></>
          )}
        </p>
      )}
      {/* Etyme moves no money and holds no W-4, bank account or tax number:
          the payroll provider does. Said once, beside the pay file. */}
      {payFileNote && !nothingToPay && (
        <p className="mb-2 flex items-center gap-2 text-[12.5px] text-etyme-muted">Pay file <HelpTip label="About the pay file">{payFileNote}</HelpTip></p>
      )}
      {nothingToPay && <p className="mb-2 text-[12.5px] text-etyme-ink">{nothingToPay}</p>}
      {/* A held week is found before the run, not after it: who has one,
          and that the answer is recorded on the row. */}
      {heldSays && <p className="mb-2 text-[12.5px] text-etyme-attention">{heldSays}</p>}
      {repairedSaid && (
        <p role="status" className="mb-2 flex items-start justify-between gap-4 text-[12.5px] text-etyme-verified">
          <span>{repairedSaid}</span>
          <button type="button" className="text-[12px] text-etyme-muted hover:text-etyme-ink" onClick={() => setRepairedSaid(null)}>Close</button>
        </p>
      )}
      {runSaid && <p role="status" className="mb-2 text-[12.5px] text-etyme-verified">{runSaid}</p>}
      {payFileSaid && <p role="status" className="mb-2 text-[12.5px] text-etyme-verified">{payFileSaid}</p>}
      <PayrollDrafts />
      <PayStubs />

      {/* Stats row — prototype Stat component pattern */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Gross payroll" value={stats.grossSays} sub={`${stats.totalHours.toFixed(0)} hours`} />
        <Stat
          label="W-2 employees"
          value={stats.w2Count}
          sub={stats.w2Says ?? formatCents(0, stats.currency)}
        />
        <Stat label="Paid by invoice receipt" value={paidElsewhere.length} sub="not on payroll" />
        <Stat
          label="Pending"
          value={stats.pending}
          tone={stats.pending > 0 || stats.weeksHeld > 0 ? 'attention' : 'verified'}
          /* Never "all clear" while a week is held off this pay. */
          sub={stats.weeksHeld > 0
            ? `${stats.pending > 0 ? 'awaiting calculation; ' : ''}${stats.weeksHeld} ${stats.weeksHeld === 1 ? 'week' : 'weeks'} held`
            : stats.pending > 0 ? 'awaiting calculation' : 'all clear'}
        />
      </div>

      {/* Contract type breakdown bar */}
      {summary && stats.currency && stats.totalGross > 0 && (
        <div className="panel mb-6">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-semibold text-etyme-muted uppercase tracking-wider">
              Payroll by contract type
            </p>
            <p className="text-xs text-etyme-faint tabular-nums">
              {formatCents(stats.totalGross, stats.currency)} total
            </p>
          </div>
          <div className="flex h-3 rounded-full overflow-hidden bg-etyme-canvas">
            {Object.entries(summary.byContractType)
              .filter(([, v]) => (v.grossPay ?? 0) > 0)
              .map(([type, v]) => {
                const pct = ((v.grossPay ?? 0) / stats.totalGross) * 100
                const colors: Record<string, string> = {
                  W2: 'bg-etyme-action',
                  C2C: 'bg-etyme-attention',
                  IND_1099: 'bg-etyme-faint',
                }
                return (
                  <div
                    key={type}
                    className={`${colors[type] ?? 'bg-etyme-muted'} transition-all`}
                    style={{ width: `${pct}%` }}
                    title={`${contractTypeLabel(type)}: ${formatCents(v.grossPay ?? 0, stats.currency)} (${pct.toFixed(0)}%)`}
                  />
                )
              })}
          </div>
          <div className="flex gap-4 mt-2">
            {Object.entries(summary.byContractType)
              .filter(([, v]) => v.count > 0)
              .map(([type, v]) => (
                <div key={type} className="flex items-center gap-1.5 text-[11px] text-etyme-muted">
                  <div className={`w-2 h-2 rounded-full ${
                    type === 'W2' ? 'bg-etyme-action' :
                    type === 'C2C' ? 'bg-etyme-attention' : 'bg-etyme-faint'
                  }`} />
                  <span>{contractTypeLabel(type)}</span>
                  <span className="tabular-nums text-etyme-faint">
                    {v.count} · {v.grossSays ?? formatCents(v.grossPay ?? 0, stats.currency)}
                  </span>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Status filters — prototype filter-tab pattern */}
      <div className="mb-5">
        <FilterChips<StatusFilter>
          label="Pay items by status"
          options={statusOptions.map((opt) => ({
            key: opt.key,
            label: opt.label,
            count: opt.count !== undefined && opt.count > 0 ? opt.count : undefined,
          }))}
          value={statusFilter}
          onChange={setStatusFilter}
        />
      </div>

      {/* Data table */}
      <ListSurface<PayItem>
        columns={columns}
        data={filtered}
        rowKey={(row) => row.buyContractId}
        loading={loading}
        error={error}
        searchFilter={searchFilter}
        searchPlaceholder="Search by consultant, contract type, client, or status…"
        emptyMessage={
          statusFilter !== 'ALL'
            ? `No ${statusFilter.toLowerCase().replace('_', ' ')} pay items.`
            : 'Nobody is on payroll this period.'
        }
        emptyDetail={
          statusFilter !== 'ALL'
            ? 'Try "All" to see every pay item.'
            : 'A pay line is written beside the placement it funds — record one on Contracts, ' +
              'or award a submission, and whoever it pays appears here.'
        }
        exportName={`payroll${selectedPeriod ? `-${selectedPeriod}` : ''}`}
        defaultPageSize={20}
      />

      {/* A week held off this pay is said under the table, one line a person,
          never inside a cell: a long sentence there breaks the columns. */}
      {!loading && filtered.some((r) => r.exemptHeld || r.windowHeld || r.notAccepted) && (
        <ul className="mt-3 space-y-2" aria-label="Weeks held off this pay">
          {filtered.map((row) => (row.exemptHeld || row.windowHeld || row.notAccepted) && (
            <li key={`held-${row.buyContractId}`} className="max-w-[70ch] text-[12.5px] text-etyme-attention">
              <span className="font-medium text-etyme-ink">{row.person.name}</span>
              {/* A week held because nobody has said whether the person is
                  exempt: not in this pay, said, with the answer on the row. */}
              {row.exemptHeld && (
                <span className="block">
                  {row.exemptHeld}
                  {/* Offered only where the answer releases a week: a week worked
                      in a country with no overtime rule stays held whatever it
                      is, and its sentence says so. */}
                  {mayRecordExempt && row.exemptReleases && <ExemptAnswer row={row} onSaved={fetchPayroll} />}
                </span>
              )}
              {/* A week after the pay window ended on a placement extended past
                  it: not in this pay and not dropped, said with what to do. */}
              {row.windowHeld && (
                <span className="block">
                  {row.windowHeld}
                  {/* The act the sentence names, for a seat that runs payroll;
                      any other seat's sentence names who here may. */}
                  {mayRepairWindow && (row.windowRepairs ?? []).map((t) => (
                    <WindowRepair key={t.sellContractId} target={t} onSaved={(says) => { setRepairedSaid(says); fetchPayroll() }} />
                  ))}
                </span>
              )}
              {/* A week filed and not accepted yet: not in this pay, said. */}
              {row.notAccepted && <span className="block">{row.notAccepted}</span>}
            </li>
          ))}
        </ul>
      )}

      {/* Paid on an invoice receipt, never by payroll as well */}
      {!loading && paidElsewhere.length > 0 && (
        <ul className="mt-3 space-y-1">
          {paidElsewhere.map((p) => (
            <li key={`${p.buyContractId}-${p.person.id}`} className="text-[13px] text-etyme-muted">
              {p.says.replace(' — see Invoice receipts.', ' — see ')}
              <a className="text-etyme-action underline" href="/dashboard/ap">Invoice receipts</a>.
            </li>
          ))}
        </ul>
      )}

      {/* Footer count */}
      {!loading && filtered.length > 0 && (
        <p className="text-xs text-etyme-faint mt-3 tabular-nums">
          {filtered.length} pay item{filtered.length !== 1 ? 's' : ''}
          {statusFilter !== 'ALL' && ` · ${statusFilter.toLowerCase().replace('_', ' ')}`}
          {selectedPeriod && ` · ${periodLabel(selectedPeriod)}`}
          {(summary?.totalContracts ?? 0) > 0 && ` · ${stats.grossSays} gross`}
        </p>
      )}

      <BenchReserves />
      <Statutory />
    </>
  )
}

// ── What the firm holds for people ───────────────────────────────────
//
// `bench-policy.ts` has known how to compute a hold-back since it was
// written and nothing ever wrote one, so a firm could run a
// reserve-funded bench for a year with no record of what it owed
// anybody. The balance here is the sum of the movements — never a stored
// total, because a stored total and the postings behind it disagree the
// first time a run is retried, and the number somebody argues with is the
// consultant's.

function BenchReserves() {
  const eyebrow = usePageSection('/dashboard/payroll')
  const [data, setData] = useState<any>(null)
  const [failed, setFailed] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/payroll/reserve')
      .then(async (r) => {
        const b = await readJson(r)
        setData(b.data)
      })
      .catch((e) => setFailed(e.message))
  }, [])

  if (failed || !data) return null
  const pots: any[] = data.pots ?? []

  return (
    <section className="mt-8">
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h2 className="headline-serif text-[22px] leading-tight">Bench reserves</h2>
      <p className="mt-2 max-w-[64ch] text-[13px] text-etyme-muted">{data.note}</p>

      {pots.length === 0 && (
        <div className="panel mt-4">
          <p className="flex items-center gap-2 text-[13px] text-etyme-muted">Nothing held back. <HelpTip label="About reserves">A reserve fills only under the policy that funds the bench from each share.</HelpTip></p>
        </div>
      )}

      {pots.length > 0 && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-baseline gap-8 border-b border-etyme-rule pb-3">
            <div>
              <p className="stat-label">Held for people</p>
              <p className="stat-value tabular-nums">{data.heldSays ?? formatCents(data.totalHeldCents ?? 0, data.heldCurrency)}</p>
              <p className="mt-0.5 text-[11px] text-etyme-faint">
                Their money on our balance sheet, not ours.
              </p>
            </div>
          </div>

          {data.overdrawn?.length > 0 && (
            <div className="panel" style={{ borderColor: 'var(--color-attention)' }}>
              <p className="stat-label">Overdrawn</p>
              <ul className="mt-2 space-y-1">
                {data.overdrawn.map((o: any) => (
                  <li key={o.personName} className="text-[13px] text-etyme-muted">
                    {o.personName} — {formatCents(o.balanceCents, o.currency)}. More has come out than
                    ever went in, which is somebody&rsquo;s real money and is shown rather
                    than floored at zero.
                  </li>
                ))}
              </ul>
            </div>
          )}

          {pots.map((p: any) => (
            <article key={p.personId} className="panel">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <p className="text-[15px] font-semibold text-etyme-ink">{p.personName}</p>
                <span className="chip chip--passive tabular-nums">
                  {formatCents(p.balanceCents, p.currency)}
                </span>
              </div>
              <p className="mt-2 text-[13px] text-etyme-ink">{p.says}</p>
              <p className="mt-2 text-[11px] text-etyme-faint tabular-nums">
                {p.movements} movement{p.movements === 1 ? '' : 's'}
              </p>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

// ── Prepared for the bureau ──────────────────────────────────────────
//
// Etyme never files anything. What it has and the bureau does not is what
// was actually earned and by whom — from postings rather than a rate
// card, because those differ every time a timesheet is reversed or a rate
// amendment lands late. The notice is on the screen and in the file.

function Statutory() {
  const eyebrow = usePageSection('/dashboard/payroll')
  const year = new Date().getUTCFullYear()
  const [data, setData] = useState<any>(null)
  const [failed, setFailed] = useState<string | null>(null)

  useEffect(() => {
    fetch(`/api/payroll/statutory?year=${year}`)
      .then(async (r) => {
        const b = await readJson(r)
        setData(b.data)
      })
      .catch((e) => setFailed(e.message))
  }, [year])

  if (failed || !data) return null

  const summaries: any[] = data.pack?.summaries ?? []

  return (
    <section className="mt-10">
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h2 className="headline-serif text-[22px] leading-tight">
        Prepared for your bureau — {data.year}
      </h2>
      <p className="mt-2 max-w-[68ch] text-[13px] text-etyme-muted">{data.notice}</p>

      <div className="mt-4 flex flex-wrap items-baseline gap-8 border-b border-etyme-rule pb-3">
        <div>
          <p className="stat-label">W-2s to issue</p>
          <p className="stat-value tabular-nums">{data.pack.w2Count}</p>
        </div>
        <div>
          <p className="stat-label">1099-NECs to issue</p>
          <p className="stat-value tabular-nums">{data.pack.necCount}</p>
        </div>
        <div>
          <p className="stat-label">Reportable</p>
          <p className="stat-value tabular-nums">
            {data.pack.currency
              ? formatCents(data.pack.totalReportableCents, data.pack.currency)
              : '—'}
          </p>
          {!data.pack.currency && postedInMoreThanOneCurrency(summaries) && (
            <p className="mt-0.5 max-w-[30ch] text-[11px] text-etyme-faint">
              More than one currency in the year, so there is no single total to give.
            </p>
          )}
        </div>
        <div>
          <p className="stat-label">Deposits</p>
          <p className="stat-value tabular-nums">
            {data.deposits.schedule === 'MONTHLY' ? 'Monthly' : 'Semiweekly'}
          </p>
        </div>
        <a className="btn-primary" href={data.csvUrl}>
          Download the file for your bureau
        </a>
      </div>

      <p className="mt-3 max-w-[70ch] text-[13px] text-etyme-ink">{data.pack.says}</p>
      <p className="mt-1 max-w-[70ch] text-[13px] text-etyme-ink">{data.pack.yearPaidSays}</p>
      {data.pack.unpaidSays && (
        <p className="mt-1 max-w-[70ch] text-[11px] text-etyme-muted">{data.pack.unpaidSays}</p>
      )}
      {(data.pack.wagesShort ?? []).map((w: any) => (
        <p key={w.personId} className="mt-1 max-w-[70ch] text-[11px] text-etyme-attention">{w.says}</p>
      ))}
      {data.pack.undatedSays && (
        <p className="mt-1 max-w-[70ch] text-[11px] text-etyme-attention">{data.pack.undatedSays}</p>
      )}
      {data.pack.receiptsWaitingSays && (
        <p className="mt-1 max-w-[70ch] text-[11px] text-etyme-muted">{data.pack.receiptsWaitingSays}</p>
      )}
      {data.pack.receiptsUndatedSays && (
        <p className="mt-1 max-w-[70ch] text-[11px] text-etyme-attention">{data.pack.receiptsUndatedSays}</p>
      )}
      <p className="mt-2 max-w-[70ch] text-[11px] text-etyme-faint">{data.taxIdNote}</p>
      <p className="mt-2 max-w-[70ch] text-[11px] text-etyme-faint">{data.deposits.proxySays}</p>

      {summaries.length > 0 && (
        <div className="mt-4 space-y-2">
          {summaries.slice(0, 25).map((s: any) => (
            <article key={s.personId} className="panel">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <p className="text-[15px] font-semibold text-etyme-ink">{s.personName}</p>
                <div className="flex items-center gap-2">
                  <span
                    className={`chip ${s.form === 'NONE' ? 'chip--passive' : 'chip--action'}`}
                  >
                    {s.form === 'NONE' ? 'no form' : s.form.replace('_', '-')}
                  </span>
                  <span className="chip chip--passive tabular-nums">
                    {s.grossCents == null ? '—' : formatCents(s.grossCents, s.currency)}
                  </span>
                </div>
              </div>
              <p className="mt-2 max-w-[74ch] text-[13px] text-etyme-muted">{s.says}</p>
            </article>
          ))}
        </div>
      )}

      {data.deposits.deadlines?.length > 0 && (
        <div className="panel mt-4">
          <p className="stat-label">Deposit deadlines</p>
          <p className="mt-1 max-w-[70ch] text-[11px] text-etyme-faint">{data.deposits.payDaysSay}</p>
          <ul className="mt-2 space-y-1">
            {data.deposits.deadlines.map((d: any) => (
              <li key={`${String(d.payDay)}-${d.paid}`} className="text-[11px] text-etyme-muted tabular-nums">
                {d.paid === false ? 'due to be paid' : 'paid'} {plainDate(String(d.payDay))} → deposit by {plainDate(String(d.dueOn))}
                {d.shifted && ' (moved off a non-business day)'}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

/**
 * The answer that releases a held week: is this person exempt from
 * overtime? Posts to POST /api/contracts/[id]/exempt, the one door that
 * records it (lib/money/exempt-form). "Not exempt" is one press.
 * "Exempt" names the exemption and takes a note, which the route needs
 * where the pay cannot meet the exemption's salary test.
 */
function ExemptAnswer({ row, onSaved }: { row: PayItem; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  const [basis, setBasis] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [said, setSaid] = useState<string | null>(null)
  const [refused, setRefused] = useState<string | null>(null)

  async function save(choice: ExemptChoice) {
    setSaving(true)
    setRefused(null)
    try {
      const res = await fetch(`/api/contracts/${row.buyContractId}/exempt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(exemptBody(row.person.id, choice, { basis, note })),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        setRefused(body.error?.message ?? 'That was not recorded. Try again.')
        return
      }
      setSaid(exemptSavedSays(row.person.name, choice))
      onSaved()
    } finally {
      setSaving(false)
    }
  }

  if (said) return <span className="mt-1 block text-etyme-verified">{said}</span>
  return (
    <span className="mt-1 block">
      <span className="flex flex-wrap gap-2">
        <button type="button" className="btn-secondary !px-2 !py-1 !text-[11.5px]" disabled={saving} onClick={() => save('NONEXEMPT')}>
          Not exempt
        </button>
        <button type="button" className="btn-secondary !px-2 !py-1 !text-[11.5px]" disabled={saving} onClick={() => setOpen((o) => !o)}>
          Exempt…
        </button>
      </span>
      {open && (
        <span className="mt-2 block space-y-1 text-etyme-ink">
          <label className="block">
            <span className="block text-[11px] text-etyme-muted">Which exemption</span>
            <select aria-label="Which exemption" className="input !py-1 !text-[12px]" value={basis} onChange={(e) => setBasis(e.target.value)}>
              <option value="">Pick one</option>
              {EXEMPTION_CHOICES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="block text-[11px] text-etyme-muted">Why, in a sentence</span>
            <textarea aria-label="Why, in a sentence" className="input !py-1 !text-[12px]" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <button type="button" className="btn-primary !px-2 !py-1 !text-[11.5px]" disabled={saving || !basis} onClick={() => save('EXEMPT')}>
            Record as exempt
          </button>
          {!basis && <span className="block text-[11px] text-etyme-muted">Pick an exemption to record it.</span>}
        </span>
      )}
      {refused && <span className="mt-1 block text-etyme-danger">{refused}</span>}
    </span>
  )
}
