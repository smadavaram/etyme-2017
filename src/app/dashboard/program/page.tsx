'use client'

import { HelpTip } from '@/components/help-tip'
import { readJson } from '@/lib/read-response'
import { hasPermission } from '@/lib/permissions'
import { reasonAsked, answersFor, unanswered, type ReasonAsked } from '@/lib/award/reason-asked'
import { Field, Textarea } from '@/components/ui/form'
import { approvalAmountSays, type Approved } from './approval-words'
import { DecideOvertime, type PendingWeek } from '../timesheets/decide-overtime'

import { useEffect, useState } from 'react'
import { compact } from '@/lib/money-display'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import type { Route } from 'next'
import { ListSurface, type Column } from '@/components/list-surface'
import { Stat, RefusedState, LoadingState, ErrorState } from '@/components/ui'
import { AskForSeat } from '@/components/settings/ask-for-seat'
import { useSession } from '@/components/session-provider'
import { asksForSeat } from './own-refusal'
import { RefusedWithWayForward } from './refused-way'
import { deskCounts, deskHeadline, onSiteSub, emptyQueueSays, doneAt, type Named } from './needs-you'
import { formatDay } from '@/lib/format-date'
import { ExtendForm } from './extend-form'
import { ByRegion } from './by-region'
import { SoldWork } from './sold-work'
import { StartIdentity } from './start-identity'
import { jobListWord, stageWordFor } from '../requirements/words'

/**
 * Client Program Overview
 *
 * BRD §17.1 — the enterprise/demand perspective.
 * What a hiring manager at Talvern Medical sees: their contractors,
 * pending approvals, vendor performance, and upcoming endings.
 *
 * This is the demand-side demo centerpiece — the contingent
 * staffing layer for enterprise.
 */

// ── Types ──────────────────────────────────────────────────

interface ProgramData {
  client: { id: string; name: string }
  /** Whether this seat may raise a job request here — the route's own permission. */
  mayRaise?: boolean
  /** True where the reader is in a seat this client granted another company. */
  seated?: boolean
  /** Where the reader's seat reaches a region or a plant, not the whole program. */
  reach?: { kind: 'REGION' | 'SITE'; label: string } | null
  /**
   * Under a seat, what in this program needs somebody — the page's queue
   * in place of the reader's own firm's, which is never shown here.
   */
  programQueue?: Decision[] | null
  summary: {
    activeContractors: number
    /** Everybody the Contractors tab lists, in people: on site plus not started. */
    contractors?: number
    /** Signed and not started yet. */
    notStarted?: number
    vendors: number
    /** Minor units of `monthlySpendCurrency`, at 160 hours a month; null where the program bills in several currencies. */
    monthlySpend: number | null
    monthlySpendCurrency?: string | null
    monthlySpendByCurrency?: { currency: string; minor: number }[]
    /** The one line under that figure, saying what it rests on. From `lib/program-spend`. */
    monthlySpendSays?: string
    /** Per currency: billed by bills sent, and signed not billed yet. */
    billed?: { currency: string; billedMinor: number; billedOverSignedMinor: number; notBilledMinor: number | null; notBilledHours: number; unpricedWeeks: number }[]
    pendingApprovals: number
    openRoles: number
    endingSoon: number
  }
  contractors: {
    contractId: string
    person: { id: string; name: string; headline?: string }
    vendor: { id: string | null; name: string }
    engagement: { id: string; title: string } | null
    role: string | null
    billRate: number | null
    state: string
    startDate: string | null
    endDate: string | null
    daysRemaining: number | null
    pendingTimesheets: number
  }[]
  vendors: {
    id: string | null
    name: string
    headcount: number
    avgRate: number
    totalMonthlySpend: number // cents
    standing: string
    /** Whether an agreement with this firm is on file at all. */
    agreement?: boolean
  }[]
  /** Same role, two suppliers, two prices — at the rung this client pays. */
  rateSpread: {
    roles: {
      role: string
      currency: string
      lowMinor: number
      highMinor: number
      gapMinor: number
      lowSupplier: string
      highSupplier: string
      suppliers: number
      caveat: string | null
    }[]
    oneSupplierOnly: string[]
    refused: { role: string; why: string }[]
    basis: string
  }
  approvalQueue: {
    id: string
    kind: 'timesheet' | 'expense'
    person: string
    vendor: string
    detail: string
    amount: number | null
    /** An expense's currency (lib/expense-currency); null on a week. */
    currency?: string | null
    submittedAt: string | null
    daysWaiting: number
  }[]
  openRoles: {
    id: string
    title: string
    status: string
    approvalState?: string | null
    archivedAt?: string | null
    openDays: number
    submissions: number
    shortlisted: number
  }[]
  startingSoon: {
    contractId: string
    person: { id: string; name: string }
    /** `via` is what follows the word "through"; `name` is the cell. */
    vendor: { id: string | null; name: string; via?: string }
    startDate: string
    daysUntil: number
    /** `short` is the sentence said once, where papers alone hold the start. */
    paperwork: { outcome: 'PASS' | 'WARN' | 'BLOCK'; says: string; fix: string | null; short?: string | null }
    /** The one word every screen reads for this placement (`placementStatus`). */
    placement?: { status: string; word: string }
    /** "Is the person who started the person you interviewed?", where answered. */
    identity?: { confirmed: boolean; byId: string | null; at: string | null } | null
  }[]
  /** Every start paperwork will refuse, not only the five shown — what the headline counts. */
  heldStarts?: ProgramData['startingSoon']
  today: { id: string; what: string; who: string; at: string }[]
  endingSoon: {
    contractId: string
    person: { id: string; name: string }
    vendor: { id: string | null; name: string }
    endDate: string | null
    daysRemaining: number | null
    billRate: number | null
  }[]
}


// ── Page ───────────────────────────────────────────────────

type Tab = 'overview' | 'contractors' | 'approvals' | 'vendors' | 'roles'

/** One thing that needs a person, from /api/decisions. */
interface Decision {
  type: string
  title: string
  subtitle: string
  urgency: 'HIGH' | 'MEDIUM' | 'LOW' | string
  entityType: string
  entityId: string
  actionUrl: string
  amount: number | null
  createdAt: string
  /** A sentence when the week does not fit the contract; approve anyway needs a reason. */
  flag?: string | null
  /** What the headline calls this row: "Ingrid Sørensen's start". */
  named?: Named | null
  /** An Owner ask: the one route its Yes and No go through, POST { decision: 'yes' | 'no' }. */
  answerUrl?: string
}

interface TenureRow {
  personId: string
  name: string
  // The firms the client pays, folded: one label per firm it may name,
  // `says` comma-joined for a single line, and how many below it may not.
  // This used to be `vendors: {id,name}[]`; /api/tenure stopped sending
  // that in 7fae9d30 and this page went on reading it, so the tenure
  // panel crashed for any client with somebody near the cap — which is
  // two of the three seeded programs, and the page the demo door lands
  // on. The fetch runs through readJson to `any`, so tsc could not see
  // it and no test read this panel.
  firms: { parts: string[]; says: string; withheld: number }
  cumulativeMonths: number
  status: 'OK' | 'WARNING' | 'BREAK_REQUIRED' | 'IN_BREAK' | 'ELIGIBLE' | string
  eligibleDate: string | null
}

interface Tenure {
  summary: { totalTracked: number; ok: number; warning: number; breakRequired: number; inBreak: number; eligible: number }
  people: TenureRow[]
}

const KIND_WORD: Record<string, string> = {
  TIMESHEET_APPROVAL: 'Hours',
  // A requisition routed to this desk. One word, in the reader's own
  // vocabulary — never the type.
  REQUISITION_APPROVAL: 'Job request',
  EXPENSE_APPROVAL: 'Expense',
  EXPENSE_ACCEPTANCE: 'Expense',
  ROLLOFF_ACTION: 'Ending',
  SUBMISSION_REVIEW: 'Candidate',
  SUPPLIER_REVIEW: 'Supplier',
  CONTRACT_PAPERING: 'To paper',
  CONTRACT_START: 'To start',
  INVOICE_OVERDUE: 'Bill',
  RATE_CONFIRMATION: 'Rate',
  BILL_DISPUTED: 'Bill',
  INVOICE_RECEIPT_TO_PAY: 'Invoice receipt',
  INVOICE_RECEIPT_HELD: 'Receipt held',
  TWIN_QUESTION: 'Ask Etyme',
  START_HELD: 'Start held',
  NO_AGREEMENT: 'No agreement',
  OWNER_ASK: 'Owner ask',
}

/** Rows that say what is wrong and what to do, drawn in the attention color. */
const HELD = new Set(['START_HELD', 'NO_AGREEMENT', 'INVOICE_RECEIPT_HELD'])

function ago(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days`
}

/**
 * The all-clear sentence under "Tenure to watch".
 *
 * It used to say all five of them were on site and inside the cap,
 * beside a headline that said four were here. Both numbers were right and the
 * sentence was wrong: tenure is counted for everybody who has ever held
 * a contract here, because the whole point of it is that a person who
 * left and came back through a different supplier is the same person.
 * One of Cavanaugh's five had left, served a break and was clear to
 * return — not on site, and not "inside the cap" either.
 *
 * So the sentence says what tenure actually counts, and names the two
 * groups separately rather than adding them up into a number that
 * describes neither.
 */
function capSentence(s: { totalTracked: number; ok: number; eligible: number }): string {
  if (s.eligible === 0) {
    return `All ${s.totalTracked} ${s.totalTracked === 1 ? 'person' : 'people'} who have worked here ${
      s.totalTracked === 1 ? 'is' : 'are'
    } inside the cap, counted across every supplier.`
  }
  return (
    `Nobody is near the cap. Of the ${s.totalTracked} people who have worked here, ` +
    `${s.ok} ${s.ok === 1 ? 'is' : 'are'} inside it and ${s.eligible} ` +
    `${s.eligible === 1 ? 'has' : 'have'} served a break and ${s.eligible === 1 ? 'is' : 'are'} clear to return.`
  )
}

/** The person a queue row is about. The title is "Approve timesheet — Omar Haddad". */
function whoIn(title: string): string {
  return title.replace(/^(Approve|Review) (timesheet|expense) — /, '')
}

const TENURE_WORD: Record<string, string> = {
  BREAK_REQUIRED: 'Over the cap',
  WARNING: 'Near the cap',
  IN_BREAK: 'In a break',
  ELIGIBLE: 'Clear to return',
  OK: 'Inside the cap',
}

/**
 * The client's desk.
 *
 * The page used to open with a vendor's number — hours to the first
 * submission worth reading — and a wall of six stats, with what the
 * client actually had to do buried in a tab. The founder's reading of
 * it: "the client dashboard needs to be a lot better." The prototype
 * (prototypes/client-console.tsx) opens with one sentence, the things
 * that need you, and the picture underneath. So does this.
 */
/**
 * Today, or Today read by region (founder, 2026-10-27, the region map):
 * one page, two tabs, picked by the address the menu's tab opens.
 */
export default function ProgramPage() {
  const params = useSearchParams()
  if (params.get('view') === 'regions') return <ByRegion />
  return <ProgramToday />
}

function ProgramToday() {
  // The reader's kind, for the one refusal that is answered on this page (an MSP with no seat).
  const sessionKind = useSession().company?.kind ?? null
  // Roll off is offered only to a seat the roll-off route lets end a
  // placement, the same permission it asks for; the program manager was
  // offered it and refused with nothing on screen (the screen walk, 2026-11-02).
  const mayRollOff = hasPermission(useSession().permissions, 'assignments.terminate')
  const [data, setData] = useState<ProgramData | null>(null)
  const [decisions, setDecisions] = useState<Decision[] | null>(null)
  const [tenure, setTenure] = useState<Tenure | null>(null)
  // Why tenure could not be read — the door's own sentence. Without it a
  // refused read left "Reading…" under Tenure to watch for ever (sign-up
  // walk, round four, problem 3).
  const [tenureSays, setTenureSays] = useState<string | null>(null)
  // Why the queue could not be read. A refused queue is not an empty one,
  // so it never reads "Nothing needs you today."
  const [queueSays, setQueueSays] = useState<string | null>(null)
  // The program read refused this reader: the sentence and nothing else.
  const [refused, setRefused] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('overview')
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  // The week that went over the line, and the sentence that asks about it.
  const [deciding, setDeciding] = useState<
    { timesheetId: string; personName: string; weeks: PendingWeek[]; lead: string; note: string | null } | null
  >(null)

  async function loadData() {
    try {
      const res = await fetch('/api/program')
      if (res.status === 403) {
        const said = await res.json().catch(() => ({}))
        setRefused(said.error?.message ?? 'The program dashboard is not part of your role. Ask your company\'s owner if you need it.')
        return
      }
      const body = await readJson(res)
      setData(body.data)
      // A seat on a region reads its region on By region; the queue and
      // the tenure ledger read every region and refuse it, so they are
      // not asked for here.
      if (body.data?.reach?.kind === 'REGION') return
      // A seat in another company's program reads that program and
      // nothing else (founder, 2026-10-19). The decision queue answers for
      // the reader's own firm, so under a seat it is not read here at all:
      // the route sends what in this program needs somebody instead, and
      // the reader's own work stays on its own Today and in Ask Etyme.
      if (body.data?.seated) {
        setDecisions(body.data.programQueue ?? [])
        setQueueSays(null)
      } else {
        // The queue is its own read. A page whose queue cannot load still
        // shows the picture, and says so in one line rather than taking
        // the page down.
        fetch('/api/decisions').then(readJson).then((b) => {
          setDecisions(b?.data?.decisions ?? [])
          setQueueSays(null)
        }).catch((err: any) => {
          setDecisions([])
          setQueueSays(err?.message ?? 'Your queue could not be read.')
        })
      }
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
    fetch('/api/tenure').then(readJson).then((b) => {
      setTenure(b?.data ?? null)
      setTenureSays(null)
    }).catch((err: any) => {
      setTenure(null)
      setTenureSays(err?.message ?? 'Tenure could not be read.')
    })
  }

  useEffect(() => {
    loadData()
  }, [])

  function say(message: string, type: 'success' | 'error' = 'success') {
    setToast({ message, type })
    setTimeout(() => setToast(null), type === 'success' ? 3000 : 4500)
  }

  /**
   * Approve from the row, for the two kinds a client signs here. Answers
   * whether it went: a week the route asks a reason for is a question
   * (`reasonAsked`), handed back so the row can draw the box under its own
   * sentence, and the week stays on the list until it is signed.
   */
  async function approve(d: Decision, note?: string, answers?: Record<string, unknown>, inline = false): Promise<Approved> {
    setBusy(d.entityId)
    try {
      if (d.type === 'TIMESHEET_APPROVAL') {
        // A flagged week is approved anyway with the reason written on
        // the signature — WARN, capture a reason, proceed. Never silently.
        const res = await fetch(`/api/timesheets/${d.entityId}/approve`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...(note ? { note } : {}), ...(answers ?? {}) }) })
        if (!res.ok) {
          const failed = await res.json().catch(() => ({}))
          // A reason the route asks for: the Approvals row draws its box
          // under the sentence; the Today queue says the sentence beside
          // its own "Approve anyway" box, as before.
          const question = reasonAsked(failed.error)
          if (question && inline) return { ok: false, asked: question }
          // Hours over the weekly line are not a refusal to explain away
          // — they are a decision nobody has made, and it is worth money.
          // The reason box beside this row asks a different question, and
          // typing into it left the week unsignable from every desk in
          // the product with nothing said. So the question opens here.
          if (failed.error?.code === 'OVERTIME_UNDECIDED') {
            setDeciding({
              timesheetId: d.entityId,
              personName: whoIn(d.title),
              weeks: (failed.error.weeks ?? []) as PendingWeek[],
              lead: failed.error.message as string,
              // Whatever they typed into "Approve anyway" rides with the
              // signature once the overtime question is answered.
              note: note ?? null,
            })
            return { ok: false }
          }
          throw new Error(failed.error?.message ?? 'That week could not be approved.')
        }
      } else {
        await readJson(await fetch('/api/expenses/actions', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'approve', expenseIds: [d.entityId] }),
        }))
      }
      say(`Approved — ${whoIn(d.title)}`)
      setDecisions((cur) => (cur ?? []).filter((x) => x.entityId !== d.entityId))
      // The same week sits on the Approvals tab; both queues move together.
      setData((cur) => cur && cur.approvalQueue.some((a) => a.id === d.entityId)
        ? { ...cur, approvalQueue: cur.approvalQueue.filter((a) => a.id !== d.entityId), summary: { ...cur.summary, pendingApprovals: Math.max(0, cur.summary.pendingApprovals - 1) } }
        : cur)
      return { ok: true }
    } catch (err: any) {
      say(err.message, 'error')
      return { ok: false }
    } finally {
      setBusy(null)
    }
  }

  /**
   * Yes or No on an Owner ask, through the one route the row carries
   * (POST /api/settings/owners/:id), the same one Ask Etyme's card
   * presses. The toast is the route's own sentence.
   */
  async function answerOwnerAsk(d: Decision, decision: 'yes' | 'no') {
    if (!d.answerUrl) return
    setBusy(d.entityId)
    try {
      const res = await fetch(d.answerUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision }) })
      const out = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(out.error?.message ?? 'Your answer was not recorded. Try again.')
      say(out.data?.message ?? (decision === 'yes' ? 'Answered yes.' : 'Answered no. Nothing changed.'))
      setDecisions((cur) => (cur ?? []).filter((x) => !(x.type === 'OWNER_ASK' && x.entityId === d.entityId)))
    } catch (err: any) {
      say(err.message, 'error')
    } finally {
      setBusy(null)
    }
  }

  /**
   * Approve from the Approvals tab. The row leaves the list only once the
   * week or claim is signed: a refusal or a question keeps it there (the
   * screen walk found a refused week dropped off the list until a reload).
   */
  async function handleApproveItem(item: ProgramData['approvalQueue'][number], answers?: Record<string, unknown>): Promise<Approved> {
    return approve({
      type: item.kind === 'timesheet' ? 'TIMESHEET_APPROVAL' : 'EXPENSE_APPROVAL',
      title: item.person, subtitle: item.detail, urgency: 'MEDIUM', entityType: item.kind.toUpperCase(),
      entityId: item.id, actionUrl: '', amount: item.amount, createdAt: item.submittedAt ?? new Date().toISOString(),
    }, undefined, answers, true)
  }

  // Extend asks for the new last day and why, and says the route's own
  // refusal under the box (`./extend-form`); this hears only the yes.
  function handleExtend(message: string) {
    say(message)
    loadData()
  }

  async function handleRolloff(contractId: string) {
    try {
      const body = await readJson(await fetch(`/api/contracts/${contractId}/rolloff`, { method: 'POST' }))
      say(body.data.message)
      loadData()
    } catch (err: any) {
      say(err.message, 'error')
    }
  }

  if (loading) {
    return <LoadingState says="Opening your dashboard…" />
  }

  // An MSP no client has seated yet asks for a seat inside the refusal:
  // the sentence and its one way forward, nothing else.
  if (refused) {
    return <RefusedWithWayForward wayForward={asksForSeat(sessionKind, refused) ? <AskForSeat /> : null}><RefusedState says={refused} /></RefusedWithWayForward>
  }

  if (error || !data) {
    return (
      <ErrorState
        says={<>This dashboard could not be read.{error ? <> {error}</> : null}</>}
        action={{ label: 'Try again', onClick: () => { setError(null); setLoading(true); loadData() } }}
      />
    )
  }

  // A regional manager's Today is their region.
  if (data.reach?.kind === 'REGION') return <ByRegion />

  const s = data.summary
  const queue = decisions ?? []
  const urgent = queue.filter((d) => d.urgency === 'HIGH').length
  // The headline is the queue's total — the same figure the Ask Etyme
  // mark and the greeting read from GET /api/decisions. A start paperwork
  // will refuse and a supplier with people on site and no agreement are
  // rows of that queue now, not a second sum added here.
  const counts = deskCounts({ decisions: queue })
  // One sentence with the names in it, built from the same rows the count
  // is (`deskHeadline`): "Two things need you: Ingrid Sørensen's start,
  // and Tellisford's missing agreement."
  const said = deskHeadline(queue)
  const watch = tenure ? tenure.summary.warning + tenure.summary.breakRequired : null

  const TABS: { key: Tab; label: string; count?: number }[] = [
    { key: 'overview', label: 'Today' },
    { key: 'approvals', label: 'Approvals', count: s.pendingApprovals || undefined },
    // People, the same count the headline adds up to: on site plus not
    // started yet.
    { key: 'contractors', label: 'Contractors', count: (s.contractors ?? data.contractors.length) || undefined },
    { key: 'vendors', label: 'Suppliers', count: s.vendors || undefined },
    // The program desk is always a client's book — the client's own, or a
    // program office in its seat — so the tab carries the client's word
    // for its jobs, the same one its menu uses (lib/page-framing).
    { key: 'roles', label: jobListWord('CLIENT').plural, count: s.openRoles || undefined },
  ]

  return (
    <>
      {/* ── The sentence ─────────────────────────── */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between mb-6">
        <div className="max-w-2xl">
          <p className="eyebrow">Workforce · {data.client.name}{data.reach ? ` · ${data.reach.label}` : ''}</p>
          <h1 className="mt-1 font-serif text-3xl md:text-4xl leading-tight tracking-[-0.02em]" style={{ textWrap: 'balance' }}>
            {decisions === null ? 'Reading what needs you…' : queueSays ? 'Your queue could not be read.' : said.says}
          </h1>
          {/* Four stat chips, not a paragraph (decision 213). */}
          <div className="mt-3 flex flex-wrap gap-2" data-testid="today-chips">
            <span className="chip chip--passive">{plural(s.activeContractors, 'contractor')} on site</span>
            <span className="chip chip--passive">{plural(s.vendors, 'supplier')}</span>
            {(s.notStarted ?? 0) > 0 && <span className="chip chip--passive">{s.notStarted} not started</span>}
            <span className="chip chip--passive">{spendThisMonth(s)}</span>
            {s.endingSoon > 0 && <span className="chip chip--attention">{plural(s.endingSoon, 'contract')} ending in 60 days</span>}
            {watch != null && watch > 0 && <span className="chip chip--attention">{plural(watch, 'person', 'people')} near the time limit</span>}
            {urgent > 0 && <span className="chip chip--attention">{urgent} waiting over 5 days</span>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* The paper behind the program. An order carries a ceiling, a
              contract carries a rate, an agreement carries permission —
              three different questions, so three different places. */}
          <Link href={{ pathname: '/dashboard/program/agreements' }} className="text-xs px-3 py-1.5 border border-etyme-rule rounded text-etyme-muted hover:text-etyme-ink hover:border-etyme-muted transition-colors">
            Agreements
          </Link>
          <Link href={{ pathname: '/dashboard/program/milestones' }} className="text-xs px-3 py-1.5 border border-etyme-rule rounded text-etyme-muted hover:text-etyme-ink hover:border-etyme-muted transition-colors">
            Milestones
          </Link>
          <Link href={{ pathname: '/dashboard/program/team' }} className="text-xs px-3 py-1.5 border border-etyme-rule rounded text-etyme-muted hover:text-etyme-ink hover:border-etyme-muted transition-colors">
            Program team
          </Link>
        </div>
      </div>

      {/* ── Tab bar ────────────────────────────── */}
      <div className="flex flex-wrap gap-1 mb-6 border-b border-etyme-rule">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-2.5 text-[13px] -mb-px flex items-center gap-2 transition-colors border-b-2 ${
              tab === t.key ? 'text-etyme-ink font-semibold border-etyme-ink' : 'text-etyme-muted border-transparent hover:text-etyme-ink'
            }`}
          >
            {t.label}
            {t.count !== undefined && (
              <span className={`text-[12px] font-semibold px-1.5 py-0.5 rounded-full tabular-nums ${tab === t.key ? 'bg-etyme-ink text-white' : 'bg-etyme-canvas text-etyme-muted'}`}>
                {t.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <Today
          data={data}
          onApprovals={() => setTab('approvals')}
          queue={queue}
          queueLoaded={decisions !== null}
          queueSays={queueSays}
          tenure={tenure}
          tenureSays={tenureSays}
          busy={busy}
          onApprove={approve}
          onAnswer={answerOwnerAsk}
          onExtend={handleExtend}
          onRolloff={handleRolloff}
          mayRollOff={mayRollOff}
        />
      )}
      {tab === 'approvals' && <ApprovalsTab items={data.approvalQueue} onApprove={handleApproveItem} />}
      {tab === 'contractors' && <ContractorsTab contractors={data.contractors} />}
      {tab === 'vendors' && <VendorsTab vendors={data.vendors} spread={data.rateSpread} />}
      {tab === 'roles' && <RolesTab roles={data.openRoles} />}

      {/* What happens to a week that went over the line */}
      {deciding && (
        <DecideOvertime
          side="BILLED"
          timesheetId={deciding.timesheetId}
          personName={deciding.personName}
          weeks={deciding.weeks}
          lead={deciding.lead}
          note={deciding.note}
          onClose={() => setDeciding(null)}
          onDecided={(message: string) => {
            const signed = deciding.timesheetId
            setDeciding(null)
            say(message)
            setDecisions((cur) => (cur ?? []).filter((x) => x.entityId !== signed))
            setData((cur) => cur && cur.approvalQueue.some((a) => a.id === signed)
              ? { ...cur, approvalQueue: cur.approvalQueue.filter((a) => a.id !== signed), summary: { ...cur.summary, pendingApprovals: Math.max(0, cur.summary.pendingApprovals - 1) } }
              : cur)
          }}
        />
      )}

      {toast && (
        <div className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-lg shadow-lg text-sm font-medium animate-slide-up ${toast.type === 'success' ? 'bg-etyme-verified text-white' : 'bg-etyme-attention text-white'}`}>
          {toast.message}
        </div>
      )}
    </>
  )
}

/**
 * "$135,200 this month", or, for a program billed in several currencies,
 * where each is: never a sum across currencies.
 */
function spendThisMonth(s: ProgramData['summary']): string {
  const several = (s.monthlySpendByCurrency?.length ?? 0) > 1
  if (s.monthlySpend != null) {
    return `${compact(s.monthlySpend, s.monthlySpendCurrency ?? undefined)} this month${several ? `, from ${s.monthlySpendByCurrency!.length} currencies at the rates under This month` : ''}`
  }
  const n = s.monthlySpendByCurrency?.length ?? 0
  return `A month’s spend is in ${n} currencies, each under By region`
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
}

// ── Today ─────────────────────────────────────────────────

/**
 * What needs you, then the picture.
 *
 * The queue is every kind of decision across every supplier in one
 * list — hours to sign, an expense to review, a bill that did not
 * match, a contract ending — because the alternative is four inboxes.
 * Hours and expenses are approved from the row; a week that does not
 * fit its contract says so and is approved anyway with a reason;
 * everything else opens where the decision is made. Under the queue,
 * what was done today, so a clear desk is not an empty page.
 */
function Today({ data, queue, queueLoaded, queueSays, tenure, tenureSays, busy, onApprove, onAnswer, onExtend, onRolloff, mayRollOff, onApprovals }: {
  data: ProgramData
  onApprovals: () => void
  queue: Decision[]
  queueLoaded: boolean
  /** Why the queue was not read, when the read refused or failed. */
  queueSays: string | null
  tenure: Tenure | null
  /** Why tenure was not read, when the read refused or failed. */
  tenureSays: string | null
  busy: string | null
  onApprove: (d: Decision, note?: string) => void
  /** Yes or No on an Owner ask, through the route the row carries. */
  onAnswer: (d: Decision, decision: 'yes' | 'no') => void
  /** Said once an extension is made, with the route's own sentence. */
  onExtend: (message: string) => void
  onRolloff: (contractId: string) => void
  /** The seat may end a placement: the roll-off route's own permission. */
  mayRollOff: boolean
}) {
  // The start's one question is for whoever is hiring, the permission its route asks for.
  const canHire = hasPermission(useSession().permissions, 'requirements.write')
  const s = data.summary
  const [extending, setExtending] = useState<string | null>(null)
  const [reasonFor, setReasonFor] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const watchList = (tenure?.people ?? [])
    .filter((p) => p.status === 'BREAK_REQUIRED' || p.status === 'WARNING' || p.status === 'IN_BREAK')
    .slice(0, 5)
  const watch = tenure ? tenure.summary.warning + tenure.summary.breakRequired : null
  const nothingYet = queueLoaded && !queueSays && queue.length === 0 && s.activeContractors === 0
    && data.openRoles.length === 0 && data.startingSoon.length === 0 && data.approvalQueue.length === 0

  if (nothingYet) {
    return (
      <section className="bg-etyme-surface border border-etyme-rule rounded-lg p-6 max-w-2xl">
        <h2 className="font-serif text-xl text-etyme-ink">Nothing here yet.</h2>
        <HelpTip label="What comes here">
          {data.mayRaise
            ? 'Raise a job request and, within plan, it publishes itself to the suppliers Procurement cleared.'
            : 'When somebody here raises a job request, within plan it publishes itself to the suppliers Procurement cleared.'}
          {' '}Their submissions, interviews, awards, papers, hours and invoices come back here, for every contractor on site.
        </HelpTip>
        <div className="mt-4 flex flex-wrap gap-2">
          {data.mayRaise && (
            <Link href={{ pathname: '/dashboard/requisitions' }} className="px-3 py-1.5 bg-etyme-action text-white rounded text-xs font-medium hover:opacity-90">Raise a job request</Link>
          )}
          <Link href={{ pathname: '/dashboard/suppliers' }} className="px-3 py-1.5 border border-etyme-rule rounded text-xs text-etyme-ink hover:bg-etyme-canvas">Invite your suppliers</Link>
          <Link href={{ pathname: '/dashboard/import' }} className="px-3 py-1.5 border border-etyme-rule rounded text-xs text-etyme-ink hover:bg-etyme-canvas">Import who is already on site</Link>
        </div>
      </section>
    )
  }

  return (
    <div className="space-y-8">
      {/* ── Yours today ── */}
      <section>
        {/* One book. Under a seat the rows are this program's own
            (`programQueue`), never the reader's firm's, so no clause is
            needed to say whose they are. */}
        <div className="flex items-baseline justify-between gap-3 mb-3">
          <h2 className="font-serif text-lg text-etyme-ink">Yours today</h2>
          {/* The decisions page is the reader's own firm's queue, so a seat
              in another company's program is not sent there from here. */}
          {queue.length > 0 && !data.seated && <Link href={{ pathname: '/dashboard/decisions' }} className="inline-flex min-h-[24px] items-center text-xs text-etyme-action hover:underline">All decisions</Link>}
        </div>
        <div className="bg-etyme-surface border border-etyme-rule rounded-lg divide-y divide-etyme-rule">
          {!queueLoaded && <LoadingState compact says="Reading…" />}
          {queueLoaded && queueSays && <p className="p-4 text-sm text-etyme-muted">{queueSays}</p>}
          {queueLoaded && !queueSays && queue.length === 0 && (
            <p className="p-4 text-sm text-etyme-muted">
              {/* Never "nothing" under a headline that counted something
                  (`emptyQueueSays`): it says where those things are. */}
              {emptyQueueSays({
                counts: deskCounts({ decisions: queue }),
                approvalsWithOthers: data.approvalQueue.length,
                doneToday: data.today.length,
              })}
              {data.approvalQueue.length > 0 && (
                <>
                  {' — '}
                  <button type="button" onClick={onApprovals} className="text-etyme-action hover:underline">see Approvals</button>.
                </>
              )}
            </p>
          )}
          {queue.slice(0, 8).map((d) => {
            const inline = d.type === 'TIMESHEET_APPROVAL' || d.type === 'EXPENSE_APPROVAL'
            const who = whoIn(d.title)
            const asking = reasonFor === d.entityId
            return (
              <div key={`${d.type}-${d.entityId}`} className={`p-4 ${d.flag || HELD.has(d.type) ? 'bg-etyme-attention/[0.04]' : ''}`}>
                <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
                  <span className="w-[72px] shrink-0 text-[12px] uppercase tracking-[0.12em] text-etyme-faint font-medium pt-1">{KIND_WORD[d.type] ?? d.entityType.toLowerCase()}</span>
                  <div className="flex-1 min-w-[220px]">
                    <p className="text-sm text-etyme-ink">{who}</p>
                    <p className={`text-xs mt-0.5 ${HELD.has(d.type) ? 'text-etyme-attention' : 'text-etyme-muted'}`}>{d.subtitle}</p>
                    {d.flag && <p className="text-xs text-etyme-attention mt-1.5"><span className="font-mono mr-1.5">!</span>{d.flag}</p>}
                  </div>
                  <span className="text-xs text-etyme-faint tabular-nums pt-1">{ago(d.createdAt)}</span>
                  <div className="flex gap-2 shrink-0">
                    {inline && !d.flag && (
                      <button onClick={() => onApprove(d)} disabled={busy === d.entityId}
                        className="px-3 py-1.5 bg-etyme-action text-white rounded text-xs font-medium hover:opacity-90 disabled:opacity-50">
                        {busy === d.entityId ? 'Approving…' : 'Approve'}
                      </button>
                    )}
                    {inline && d.flag && !asking && (
                      <button onClick={() => { setReasonFor(d.entityId); setReason('') }} disabled={busy === d.entityId}
                        className="px-3 py-1.5 bg-etyme-attention text-white rounded text-xs font-medium hover:opacity-90 disabled:opacity-50">
                        Approve anyway
                      </button>
                    )}
                    {d.type === 'OWNER_ASK' && d.answerUrl && (
                      <>
                        <button onClick={() => onAnswer(d, 'yes')} disabled={busy === d.entityId}
                          className="px-3 py-1.5 bg-etyme-action text-white rounded text-xs font-medium hover:opacity-90 disabled:opacity-50">
                          {busy === d.entityId ? 'Recording…' : 'Yes'}
                        </button>
                        <button onClick={() => onAnswer(d, 'no')} disabled={busy === d.entityId}
                          className="px-3 py-1.5 border border-etyme-rule rounded text-xs text-etyme-ink hover:bg-etyme-canvas disabled:opacity-50">
                          No
                        </button>
                      </>
                    )}
                    {/* The row's own address, query and all — "Look" on a
                        week opens that week (`?id=`), not the list. */}
                    <Link href={(d.actionUrl || '/dashboard/decisions') as any} className="px-3 py-1.5 border border-etyme-rule rounded text-xs text-etyme-ink hover:bg-etyme-canvas">
                      {inline ? 'Look' : 'Open'}
                    </Link>
                  </div>
                </div>
                {asking && (
                  <form
                    className="mt-3 md:ml-[88px] flex flex-wrap items-center gap-2"
                    onSubmit={(e) => { e.preventDefault(); if (reason.trim()) { onApprove(d, reason.trim()); setReasonFor(null) } }}
                  >
                    <input
                      autoFocus
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      aria-label="Why this week is right anyway"
                      placeholder="Why this week is right anyway — it goes on the signature"
                      className="flex-1 min-w-[240px] px-3 py-1.5 text-xs border border-etyme-rule rounded bg-white text-etyme-ink"
                    />
                    <button type="submit" disabled={!reason.trim() || busy === d.entityId} className="px-3 py-1.5 bg-etyme-attention text-white rounded text-xs font-medium disabled:opacity-50">
                      {busy === d.entityId ? 'Approving…' : 'Approve with this reason'}
                    </button>
                    <button type="button" onClick={() => setReasonFor(null)} className="px-2 py-1.5 text-xs text-etyme-muted hover:underline">Not now</button>
                  </form>
                )}
              </div>
            )
          })}
          {queue.length > 8 && (data.seated ? (
            <p className="p-3 text-center text-xs text-etyme-muted">and {queue.length - 8} more</p>
          ) : (
            <Link href={{ pathname: '/dashboard/decisions' }} className="block p-3 text-center text-xs text-etyme-action hover:underline">
              and {queue.length - 8} more
            </Link>
          ))}
        </div>

        {/* ── Done today ── */}
        {data.today.length > 0 && (
          <div className="mt-4">
            <p className="text-[12px] uppercase tracking-[0.15em] text-etyme-faint font-medium mb-2">Done today</p>
            <div className="bg-etyme-surface border border-etyme-rule rounded-lg divide-y divide-etyme-rule">
              {data.today.slice(0, 6).map((t) => (
                <div key={t.id} className="px-4 py-2.5 flex items-center gap-3 text-sm">
                  <span className="text-etyme-verified font-mono text-xs">✓</span>
                  <span className="flex-1 text-etyme-muted">{t.what} — <span className="text-etyme-ink">{t.who}</span></span>
                  <span className="text-xs text-etyme-faint tabular-nums">{doneAt(t.at, clock)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* ── The picture ── */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* Opens the same six, not everybody ever put forward. */}
        {/* The tile counts people working today; the Contractors tab counts
            them plus anybody signed who has not started. Each says which,
            so 6 here beside 7 on the tab is two answers, not one wrong one. */}
        <Stat label="On site" value={s.activeContractors} sub={onSiteSub(s.notStarted ?? 0)} href="/dashboard/people?filter=ON_SITE" />
        <Stat label="Suppliers" value={s.vendors} sub="with people here" href="/dashboard/suppliers" />
        {/* The spend behind the number is the budget page: every cost
            center, what is committed and what is left. */}
        {/* The one figure here that is an estimate says so in its own
            line: 160 hours a month at current rates, not signed time, and
            any seat with no rate named (`spendLine`). The paragraph that
            sat under the six figures was this one fact said at length. */}
        <Stat
          label="This month"
          value={s.monthlySpend != null ? compact(s.monthlySpend, s.monthlySpendCurrency ?? undefined) : `in ${s.monthlySpendByCurrency?.length ?? 0} currencies`}
          sub={s.monthlySpend != null
            ? s.monthlySpendSays ?? 'estimate from current rates, 160 hours a month, not signed time'
            : (s.monthlySpendByCurrency ?? []).map((x) => compact(x.minor, x.currency)).join(' · ')}
          href="/dashboard/program/budget"
        />
        {/* Billed beside the month's estimate, never in place of it: bills
            sent on the lines this client pays, and the signed time not billed. */}
        {(s.billed?.length ?? 0) > 0 && (
          <Stat
            label="Billed"
            value={s.billed!.map((b) => compact(b.billedMinor, b.currency)).join(' · ')}
            sub={s.billed!.map((b) =>
              (b.notBilledMinor == null ? `${b.currency}: signed, not billed yet has no total while ${b.unpricedWeeks} ${b.unpricedWeeks === 1 ? 'week has' : 'weeks have'} no amount` : `${compact(b.notBilledMinor, b.currency)} signed, not billed yet`) +
              (b.billedOverSignedMinor > 0 ? `, ${compact(b.billedOverSignedMinor, b.currency)} billed past signed hours` : '')).join(' · ')}
            href="/dashboard/program/budget"
          />
        )}
        <Stat label="Ending soon" value={s.endingSoon} sub="within 60 days" tone={s.endingSoon > 0 ? 'attention' : undefined} href="/dashboard/rolloff" />
        {/* A refused tenure read draws no tile: a dash over "reading"
            is a spinner that never ends. */}
        {!tenureSays && <Stat label="Tenure" value={watch ?? '—'} sub={watch == null ? 'reading' : watch === 0 ? 'everybody inside the cap' : 'at or near the cap'} tone={watch ? 'attention' : undefined} href="/dashboard/tenure" />}
        {/* What is open, and nothing promised about how fast it fills —
            a public or product sentence promises no speed (CLAUDE.md). */}
        <Stat label={jobListWord('CLIENT').plural} value={s.openRoles} sub="published or drafted" href="/dashboard/requisitions" />
      </div>


      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="lg:col-span-3 space-y-8">
          {/* ── Starting soon — the paperwork, read early ── */}
          {data.startingSoon.length > 0 && (
            <section>
              <h2 className="font-serif text-lg text-etyme-ink mb-3">Starting soon</h2>
              <div className="bg-etyme-surface border border-etyme-rule rounded-lg divide-y divide-etyme-rule">
                {data.startingSoon.map((c) => (
                  <div key={c.contractId} className="p-4 flex flex-wrap items-start gap-3">
                    <div className="flex-1 min-w-[200px]">
                      <p className="text-sm text-etyme-ink">
                        {c.person.name} <span className="text-etyme-muted">through {c.vendor.via ?? c.vendor.name}</span>
                        {c.placement && <span className="chip ml-2">{c.placement.word}</span>}
                      </p>
                      <p className={`text-xs mt-1 ${c.paperwork.outcome === 'BLOCK' ? 'text-etyme-attention' : c.paperwork.outcome === 'WARN' ? 'text-etyme-muted' : 'text-etyme-verified'}`}>
                        {c.paperwork.outcome === 'PASS'
                          ? 'Paperwork complete. Nothing stops the start.'
                          : c.paperwork.short ?? c.paperwork.says}
                        {c.paperwork.outcome !== 'PASS' && !c.paperwork.short && c.paperwork.fix && <span className="text-etyme-muted"> {c.paperwork.fix}</span>}
                      </p>
                      {/* On the day, or after: the one question only whoever met both can answer. */}
                      {c.daysUntil <= 0 && canHire && (
                        <StartIdentity
                          contractId={c.contractId}
                          answered={c.identity ? { confirmed: c.identity.confirmed, by: null, at: c.identity.at ?? '' } : null}
                        />
                      )}
                    </div>
                    <div className="text-right">
                      <p className={`text-sm tabular-nums ${c.daysUntil <= 7 && c.paperwork.outcome === 'BLOCK' ? 'text-etyme-attention' : 'text-etyme-ink'}`}>
                        {c.daysUntil > 0 ? `in ${plural(c.daysUntil, 'day')}` : c.daysUntil === 0 ? 'today' : `${plural(-c.daysUntil, 'day')} ago`}
                      </p>
                      <p className="text-xs text-etyme-faint">{shortDate(c.startDate)}</p>
                    </div>
                    <Link href={{ pathname: `/dashboard/placements/${c.contractId}` }} className="px-3 py-1.5 border border-etyme-rule rounded text-xs text-etyme-ink hover:bg-etyme-canvas">Open</Link>
                  </div>
                ))}
              </div>
            </section>
          )}

          <SoldWork />

          {/* ── Tenure to watch — the wedge ── */}
          <section>
            <h2 className="font-serif text-lg text-etyme-ink mb-3">Tenure to watch</h2>
            <div className="bg-etyme-surface border border-etyme-rule rounded-lg divide-y divide-etyme-rule">
              {tenure === null && tenureSays && <p className="p-4 text-sm text-etyme-muted">{tenureSays}</p>}
              {tenure === null && !tenureSays && <LoadingState compact says="Reading…" />}
              {tenure !== null && watchList.length === 0 && (
                <p className="p-4 text-sm text-etyme-muted">
                  {tenure.summary.totalTracked === 0
                    ? 'Nobody has worked here yet, so nobody to count.'
                    : capSentence(tenure.summary)}
                </p>
              )}
              {watchList.map((p) => (
                <div key={p.personId} className="p-4 flex flex-wrap items-center gap-3">
                  <div className="flex-1 min-w-[200px]">
                    <p className="text-sm text-etyme-ink">{p.name}</p>
                    <p className="text-xs text-etyme-muted">
                      {/* `says` is the whole of it: firmsOnARow already folds the
                          firms this client may not name into the one it pays,
                          as "Computer Systems Inc (and one firm below them)".
                          Appending the count here printed that clause twice. */}
                      {plural(p.cumulativeMonths, 'month')} here through {p.firms.says}
                      {p.status === 'IN_BREAK' && p.eligibleDate && ` · can come back ${shortDate(p.eligibleDate)}`}
                    </p>
                  </div>
                  <span className={`inline-block px-2 py-0.5 rounded text-[12px] font-medium ${p.status === 'BREAK_REQUIRED' ? 'bg-etyme-attention/10 text-etyme-attention' : 'bg-etyme-rule/50 text-etyme-muted'}`}>
                    {TENURE_WORD[p.status] ?? p.status}
                  </span>
                </div>
              ))}
              {tenure !== null && tenure.summary.totalTracked > 0 && (
                <Link href={{ pathname: '/dashboard/tenure' }} className="block p-3 text-center text-xs text-etyme-action hover:underline">
                  Everybody's tenure, across every supplier
                </Link>
              )}
            </div>
          </section>

          {/* ── Ending soon ── */}
          {data.endingSoon.length > 0 && (
            <section>
              <h2 className="font-serif text-lg text-etyme-ink mb-3">Ending within 60 days</h2>
              <div className="bg-etyme-surface border border-etyme-rule rounded-lg divide-y divide-etyme-rule">
                {data.endingSoon.map((c) => (
                  <div key={c.contractId} className="p-4 flex flex-wrap items-center gap-3">
                    <div className="flex-1 min-w-[200px]">
                      <p className="text-sm text-etyme-ink">{c.person.name}</p>
                      <p className="text-xs text-etyme-muted">{c.vendor.name}{c.endDate && ` · last day ${shortDate(c.endDate)}`}</p>
                    </div>
                    <p className={`text-sm tabular-nums ${c.daysRemaining != null && c.daysRemaining <= 14 ? 'text-etyme-attention' : 'text-etyme-muted'}`}>
                      {c.daysRemaining != null ? `${c.daysRemaining} days` : '—'}
                    </p>
                    <div className="flex gap-2">
                      <button onClick={() => setExtending(extending === c.contractId ? null : c.contractId)} className="text-xs px-3 py-1.5 border border-etyme-rule rounded text-etyme-ink hover:bg-etyme-canvas">Extend</button>
                      {/* A plain button like Extend: ending a contract on its date is
                          an ordinary choice, not an alarm. */}
                      {mayRollOff && <button onClick={() => onRolloff(c.contractId)} className="text-xs px-3 py-1.5 border border-etyme-rule rounded text-etyme-ink hover:bg-etyme-canvas">Roll off</button>}
                    </div>
                    {extending === c.contractId && (
                      <ExtendForm
                        contractId={c.contractId}
                        personName={c.person.name}
                        currentEnd={c.endDate ?? null}
                        onDone={(message) => { setExtending(null); onExtend(message) }}
                        onCancel={() => setExtending(null)}
                      />
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        <div className="lg:col-span-2 space-y-8">
          {/* ── Suppliers ── */}
          <section>
            <h2 className="font-serif text-lg text-etyme-ink mb-3">Suppliers</h2>
            <div className="bg-etyme-surface border border-etyme-rule rounded-lg p-4 space-y-3">
              {data.vendors.length === 0 && <p className="text-sm text-etyme-muted">No supplier has anybody here yet.</p>}
              {data.vendors.map((v, i) => {
                const pct = s.activeContractors > 0 ? Math.round((v.headcount / s.activeContractors) * 100) : 0
                return (
                  <div key={v.id ?? `below-${i}`}>
                    <div className="flex items-baseline justify-between gap-2 mb-1">
                      <span className="text-sm text-etyme-ink">
                        {v.name}
                        <span className={`ml-2 text-[12px] uppercase tracking-[0.1em] whitespace-nowrap ${v.standing === 'Preferred' ? 'text-etyme-verified' : v.standing === 'On probation' ? 'text-etyme-attention' : 'text-etyme-faint'}`}>{v.standing === 'Approved by agreement' ? 'Approved' : v.standing}</span>
                      </span>
                      <span className="text-xs tabular-nums text-etyme-muted">{plural(v.headcount, 'person', 'people')} · {compact(v.totalMonthlySpend)}/mo</span>
                    </div>
                    <div className="w-full h-1.5 bg-etyme-canvas rounded-full">
                      <div className="h-1.5 bg-etyme-action rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                    {/* A purchase order and nothing behind it. "Not
                        rated" said this in the dropdown's words and not
                        in anybody else's. */}
                    {v.agreement === false && (
                      <p className="mt-1 text-[12px] text-etyme-attention">
                        {v.headcount === 1 ? '1 person is' : `${v.headcount} people are`} on site with no agreement on file. Get one signed.
                      </p>
                    )}
                  </div>
                )
              })}
              <Link href={{ pathname: '/dashboard/suppliers' }} className="flex min-h-[24px] items-center pt-1 text-xs text-etyme-action hover:underline">Every supplier, and their standing</Link>
            </div>
          </section>

          {/* ── Requirements ── */}
          <section>
            <h2 className="font-serif text-lg text-etyme-ink mb-3">{jobListWord('CLIENT').plural} <span className="text-xs text-etyme-faint tabular-nums font-sans">{s.openRoles}</span></h2>
            <div className="bg-etyme-surface border border-etyme-rule rounded-lg divide-y divide-etyme-rule">
              {data.openRoles.length === 0 && <p className="p-4 text-sm text-etyme-muted">{data.mayRaise ? 'Nothing open. Raise a job request and it publishes itself within plan.' : 'Nothing open.'}</p>}
              {data.openRoles.slice(0, 6).map((r) => {
                const quiet = r.status === 'OPEN' && r.submissions === 0 && r.openDays >= 5
                return (
                  <Link key={r.id} href={{ pathname: `/dashboard/requisitions/${r.id}` }} className="block p-3 hover:bg-etyme-canvas/50">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-sm text-etyme-ink truncate">{r.title}</p>
                      {/* The Job requests page's own word for the stage (`stageWordFor`),
                          so a request awaiting approval never reads "Draft" here. */}
                      <span className="text-[12px] text-etyme-muted shrink-0">{stageWordFor({ status: r.status, approvalState: r.approvalState ?? '', archivedAt: r.archivedAt ?? null })}{r.status === 'OPEN' && r.openDays > 0 ? ` ${plural(r.openDays, 'day')}` : ''}</span>
                    </div>
                    <p className={`text-xs mt-0.5 ${quiet ? 'text-etyme-attention' : 'text-etyme-muted'}`}>
                      {r.submissions === 0
                        ? (quiet ? `Nobody has submitted in ${plural(r.openDays, 'day')}. Widen the release or ask the suppliers.` : r.status === 'OPEN' ? 'Nobody submitted yet' : r.approvalState === 'PENDING_APPROVAL' ? 'With the approvers, not published yet' : 'Not published yet')
                        : `${plural(r.submissions, 'candidate')}${r.shortlisted > 0 ? ` · ${r.shortlisted} shortlisted` : ''}`}
                    </p>
                  </Link>
                )
              })}
              {data.openRoles.length > 6 && (
                <Link href={{ pathname: '/dashboard/requisitions' }} className="block p-3 text-center text-xs text-etyme-action hover:underline">and {data.openRoles.length - 6} more</Link>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

/** "Sep 3" from an ISO string, through the one date formatter. */
function shortDate(iso: string): string {
  return formatDay(iso, { year: false })
}

/** "9:12 AM" from an ISO string. */
function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

// ── Approvals tab ─────────────────────────────────────────

function ApprovalsTab({ items, onApprove }: { items: ProgramData['approvalQueue']; onApprove?: (item: ProgramData['approvalQueue'][number], answers?: Record<string, unknown>) => Promise<Approved> }) {
  const router = useRouter()
  // The route's own question about a row, and what was typed under it.
  const [asked, setAsked] = useState<Record<string, ReasonAsked>>({})
  const [typed, setTyped] = useState<Record<string, string>>({})
  async function press(item: ProgramData['approvalQueue'][number]) {
    const q = asked[item.id]
    const got = await onApprove?.(item, q ? answersFor({ [q.field]: q }, { [q.field]: typed[item.id] ?? '' }) : undefined)
    if (got && !got.ok && got.asked) setAsked((a) => ({ ...a, [item.id]: got.asked! }))
  }

  if (items.length === 0) {
    return (
      <div className="card text-center py-12">
        <p className="text-lg font-serif text-etyme-ink mb-1">Queue clear</p>
        <p className="text-sm text-etyme-muted">No pending approvals across any vendor.</p>
      </div>
    )
  }

  return (
    <div>
      {/* The explainer sits behind the "?" (decision 213), not above the queue. */}
      <div className="mb-6 flex items-center gap-2">
        <h2 className="text-lg font-serif font-semibold">
          {items.length} thing{items.length !== 1 ? 's need' : ' needs'} you.
        </h2>
        <HelpTip label="About this queue">
          Timesheets, expenses, and signatures across every vendor in one queue
          instead of four inboxes.
        </HelpTip>
      </div>
      <div className="space-y-2">
        {items.map(item => (
          <div
            key={item.id}
            className={`card flex flex-wrap items-start gap-x-5 gap-y-3 ${
              item.daysWaiting >= 3 ? 'border-amber-200' : ''
            }`}
          >
            <div className="w-[80px] shrink-0 pt-0.5">
              <span className={`
                text-[12px] font-semibold uppercase tracking-wider px-2 py-1 rounded border
                ${item.kind === 'timesheet'
                  ? 'bg-etyme-action/5 text-etyme-action border-etyme-action/20'
                  : 'bg-etyme-attention/5 text-etyme-attention border-etyme-attention/20'
                }
              `}>
                {item.kind}
              </span>
            </div>
            <div className="flex-1 min-w-[200px]">
              <p className="text-sm font-medium text-etyme-ink">{item.person}</p>
              <p className="text-xs text-etyme-muted mt-0.5">
                {item.detail}
                {approvalAmountSays(item)}
              </p>
              <p className="text-[12px] text-etyme-faint mt-0.5">{item.vendor}</p>
            </div>
            <div className="text-xs text-etyme-muted tabular-nums pt-1">
              {item.daysWaiting > 0 ? `${item.daysWaiting}d waiting` : 'today'}
            </div>
            <div className="flex gap-2 shrink-0">
              <button
                onClick={() => press(item)}
                disabled={!!asked[item.id] && unanswered({ [asked[item.id].field]: asked[item.id] }, { [asked[item.id].field]: typed[item.id] ?? '' })}
                className="text-xs px-3.5 py-2 bg-etyme-verified text-white rounded
                                 hover:bg-etyme-verified/90 transition-colors disabled:opacity-50"
              >
                {asked[item.id] ? 'Approve with this reason' : 'Approve'}
              </button>
              <button
                onClick={() => router.push(`/dashboard/conversations?new=1` as Route)}
                className="text-xs px-3 py-2 border border-etyme-rule rounded text-etyme-muted
                                 hover:text-etyme-ink transition-colors"
              >
                Query
              </button>
            </div>
            {/* The route's own question, word for word, with the box for
                the answer; the answer goes on the signature. */}
            {asked[item.id] && (
              <div className="basis-full px-4 py-3 rounded-lg bg-etyme-attention-wash border border-etyme-attention-line" role="alert">
                <Field label={asked[item.id].says}>
                  <Textarea
                    rows={2}
                    placeholder="Your reason. Your name and this go on the signature."
                    value={typed[item.id] ?? ''}
                    onChange={(e) => setTyped((t) => ({ ...t, [item.id]: e.target.value }))}
                  />
                </Field>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Contractors tab ───────────────────────────────────────

type Contractor = ProgramData['contractors'][number]

const CONTRACTOR_COLUMNS: Column<Contractor>[] = [
  {
    key: 'person',
    label: 'Contractor',
    render: (row) => (
      <div>
        <div className="font-medium text-etyme-ink">{row.person.name}</div>
        {row.person.headline && (
          <div className="text-[12px] text-etyme-muted mt-0.5">{row.person.headline}</div>
        )}
      </div>
    ),
    sortValue: (row) => row.person.name,
  },
  {
    key: 'vendor',
    label: 'Vendor',
    render: (row) => <span className="text-etyme-muted">{row.vendor.name}</span>,
    sortValue: (row) => row.vendor.name,
  },
  {
    key: 'role',
    label: 'Job / Engagement',
    render: (row) => (
      <span className="text-etyme-muted">{row.engagement?.title ?? row.role ?? '—'}</span>
    ),
    sortValue: (row) => row.engagement?.title ?? row.role ?? '',
    hideOnMobile: true,
  },
  {
    key: 'billRate',
    label: 'Rate',
    align: 'right',
    render: (row) => (
      <span className="tabular-nums">
        {row.billRate != null ? `${compact(row.billRate)}/hr` : '—'}
      </span>
    ),
    sortValue: (row) => row.billRate ?? 0,
  },
  {
    key: 'daysRemaining',
    label: 'Days left',
    align: 'right',
    render: (row) => (
      <span className={`tabular-nums font-medium ${
        row.daysRemaining != null && row.daysRemaining <= 14 ? 'text-red-600' :
        row.daysRemaining != null && row.daysRemaining <= 30 ? 'text-etyme-attention' :
        'text-etyme-muted'
      }`}>
        {row.daysRemaining ?? '—'}
      </span>
    ),
    sortValue: (row) => row.daysRemaining ?? 9999,
  },
  {
    key: 'state',
    label: 'Status',
    render: (row) => (
      <span className={`chip ${
        row.state === 'IN_PROGRESS' ? 'chip--verified' :
        row.state === 'DRAFT' ? 'chip--passive' :
        'chip--action'
      }`}>
        {row.state === 'IN_PROGRESS' ? 'Active' : row.state}
      </span>
    ),
    sortValue: (row) => row.state,
  },
  {
    key: 'timesheets',
    label: 'Timesheets',
    align: 'right',
    render: (row) => row.pendingTimesheets > 0 ? (
      <span className="chip chip--attention">{row.pendingTimesheets} pending</span>
    ) : (
      <span className="text-xs text-etyme-muted">current</span>
    ),
    sortValue: (row) => row.pendingTimesheets,
    hideOnMobile: true,
  },
]

function ContractorsTab({ contractors }: { contractors: ProgramData['contractors'] }) {
  // The same two numbers the headline uses, counted the same way. "5
  // active contractors" over a dashboard reading "ON SITE 4" was one
  // list counting a contract that starts next week as somebody working
  // today (`lib/chain-top`: on site means IN_PROGRESS).
  const onSite = contractors.filter((c) => c.state === 'IN_PROGRESS').length
  const toStart = contractors.length - onSite
  return (
    <div>
      <h2 className="text-lg font-serif font-semibold mb-4">
        {onSite} on site{toStart > 0 ? `, ${toStart} yet to start` : ''}
      </h2>
      <ListSurface
        columns={CONTRACTOR_COLUMNS}
        data={contractors}
        rowKey={(row) => row.contractId}
        searchPlaceholder="Search by name, vendor, job…"
        searchFilter={(row, q) =>
          row.person.name.toLowerCase().includes(q) ||
          row.vendor.name.toLowerCase().includes(q) ||
          (row.engagement?.title?.toLowerCase().includes(q) ?? false) ||
          (row.role?.toLowerCase().includes(q) ?? false)
        }
        emptyMessage="No active contractors."
        exportName={`contractors-program`}
        rowClassName={(row) =>
          row.daysRemaining != null && row.daysRemaining <= 30 ? '!bg-amber-50/30' : ''
        }
      />
    </div>
  )
}


// ── Same role, two suppliers, two prices ──────────────────────────────
//
// A list and not a chart, deliberately. Eight roles each filled by two
// suppliers is eight bars of length one, and the honest form of that is
// the list (CLAUDE.md, 2026-09-13: "where nothing varies, the list is
// the honest form and no bar is drawn"). What the reader wants is the
// two numbers and the two names, which a row says and a bar does not.

function RateSpread({ spread }: { spread: ProgramData['rateSpread'] | undefined }) {
  const [open, setOpen] = useState(false)
  if (!spread) return null

  const { roles, oneSupplierOnly, refused } = spread
  const nothingToSay = roles.length === 0 && oneSupplierOnly.length === 0 && refused.length === 0
  if (nothingToSay) return null

  return (
    <div className="card mb-6">
      <h3 className="text-sm font-serif font-semibold text-etyme-ink mb-0.5">
        Same job, two suppliers
      </h3>
      <p className="text-xs text-etyme-muted mb-4">{spread.basis}</p>

      {roles.length === 0 ? (
        <p className="text-sm text-etyme-muted">
          Every job on site today is filled by one supplier, so there is no second price to compare.
        </p>
      ) : (
        <div className="divide-y divide-etyme-rule">
          {roles.map((r) => (
            <div key={r.role} className="py-3 first:pt-0">
              <div className="flex items-baseline justify-between gap-4">
                <p className="text-sm font-medium text-etyme-ink">{r.role}</p>
                <p className="text-sm tabular-nums font-semibold text-etyme-attention">
                  {compact(r.gapMinor)}/hr apart
                </p>
              </div>
              <p className="text-xs text-etyme-muted mt-1 tabular-nums">
                {r.lowSupplier} at {compact(r.lowMinor)}/hr · {r.highSupplier} at{' '}
                {compact(r.highMinor)}/hr · {r.suppliers} suppliers
              </p>
              {r.caveat && <p className="text-xs text-etyme-attention mt-1">{r.caveat}</p>}
            </div>
          ))}
        </div>
      )}

      {(oneSupplierOnly.length > 0 || refused.length > 0) && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="mt-3 text-xs text-etyme-action hover:underline"
        >
          {open ? 'Hide' : `What is not compared (${oneSupplierOnly.length + refused.length})`}
        </button>
      )}

      {open && (
        <div className="mt-3 space-y-1">
          {oneSupplierOnly.map((line) => (
            <p key={line} className="text-xs text-etyme-muted">
              {line}
            </p>
          ))}
          {refused.map((r) => (
            <p key={r.role} className="text-xs text-etyme-muted">
              {r.why}
            </p>
          ))}
        </div>
      )}
    </div>
  )
}

// ── Vendors tab ───────────────────────────────────────────

function VendorsTab({
  vendors,
  spread,
}: {
  vendors: ProgramData['vendors']
  spread: ProgramData['rateSpread'] | undefined
}) {
  const totalHeadcount = vendors.reduce((s, v) => s + v.headcount, 0)

  return (
    <div>
      <RateSpread spread={spread} />
      <h2 className="text-lg font-serif font-semibold mb-1">
        {vendors.length} active vendor{vendors.length !== 1 ? 's' : ''}
      </h2>
      <p className="text-sm text-etyme-muted mb-6">
        Who is placing contractors here, how many, and at what rates.
      </p>

      <div className="space-y-4">
        {vendors.map((v, i) => {
          const pct = totalHeadcount > 0
            ? Math.round((v.headcount / totalHeadcount) * 100)
            : 0

          return (
            <div key={v.id ?? `below-${i}`} className="card">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="text-sm font-semibold text-etyme-ink">{v.name}</h3>
                  <p className="text-xs text-etyme-muted mt-0.5">
                    {v.headcount} contractor{v.headcount !== 1 ? 's' : ''} · {pct}% of program
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-lg font-semibold tabular-nums font-serif">
                    {compact(v.totalMonthlySpend)}
                  </p>
                  <p className="text-[12px] text-etyme-muted">monthly spend</p>
                </div>
              </div>

              {/* Share bar */}
              <div className="w-full h-2.5 bg-etyme-canvas rounded-full mb-3">
                <div
                  className="h-2.5 bg-etyme-action rounded-full transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <p className="text-[12px] uppercase tracking-wider text-etyme-muted mb-0.5">
                    Avg rate
                  </p>
                  <p className="text-sm tabular-nums font-medium">
                    {compact(v.avgRate)}/hr
                  </p>
                </div>
                <div>
                  <p className="text-[12px] uppercase tracking-wider text-etyme-muted mb-0.5">
                    Headcount
                  </p>
                  <p className="text-sm tabular-nums font-medium">{v.headcount}</p>
                </div>
                <div>
                  <p className="text-[12px] uppercase tracking-wider text-etyme-muted mb-0.5">
                    Share
                  </p>
                  <p className="text-sm tabular-nums font-medium">{pct}%</p>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Open roles tab ────────────────────────────────────────

function RolesTab({ roles }: { roles: ProgramData['openRoles'] }) {
  const router = useRouter()

  if (roles.length === 0) {
    return (
      <div className="card text-center py-12">
        <p className="text-sm text-etyme-muted">No open jobs.</p>
      </div>
    )
  }

  return (
    <div>
      <h2 className="text-lg font-serif font-semibold mb-1">
        {roles.length} open job{roles.length !== 1 ? 's' : ''}
      </h2>
      <p className="text-sm text-etyme-muted mb-6">
        Job requests sent to your suppliers.
      </p>

      <div className="space-y-3">
        {roles.map(r => (
          <div key={r.id} className="card flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-etyme-ink">{r.title}</h3>
              <p className="text-xs text-etyme-muted mt-1">
                {r.submissions} submission{r.submissions !== 1 ? 's' : ''}
                {r.shortlisted > 0 && ` · ${r.shortlisted} shortlisted`}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className={`pill text-[12px] ${
                r.status === 'OPEN' ? 'bg-emerald-50 text-etyme-verified' : 'bg-etyme-canvas text-etyme-muted'
              }`}>
                {r.status}
              </span>
              <button
                onClick={() => router.push(`/dashboard/submissions?requirementId=${r.id}`)}
                className="text-xs px-3 py-1.5 border border-etyme-rule rounded text-etyme-muted
                                 hover:text-etyme-ink transition-colors"
              >
                View candidates
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
