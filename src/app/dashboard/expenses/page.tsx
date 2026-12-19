'use client'

import { useEffect, useState, useCallback } from 'react'
import { refusalOf, refusedRead } from '@/lib/money/refused-read'
import { units } from '@/lib/money-display'
import { useRouter, useSearchParams } from 'next/navigation'
import { ListSurface, type Column } from '@/components/list-surface'
import { ErrorState, FilterChips, LoadingState, PageHead, RefusedState, Stat } from '@/components/ui'
import { useSession } from '@/components/session-provider'
import { pageFraming } from '@/lib/page-framing'
import { sidebarPropsFrom } from '@/components/shell/sidebar-props'
import { WhereItStands } from './where-it-stands'
import { RecordPlacementModal } from '../contracts/record-placement-modal'
import { RECORDED_NOT_STARTED, mayRecordPlacementInline } from '@/lib/money/inline-placement'
import { formatDay } from '@/lib/format-date'
import { offersExpense, PICKER_PAGE_SIZE, PICKER_MAX_PAGES } from '@/lib/money/expense-on-draft'

/**
 * Expenses working surface — reimbursable and company expenses.
 *
 * CLAUDE.md design system:
 *   Working surfaces: "Tables, search, filters, bulk, density"
 *   "Tabular figures, tight rows"
 *   "User finds and acts fast"
 *
 * BUILD.md §6.3: "Client-billable expenses appear on invoices."
 *
 * LEGACY_RULES.md §4.4:
 *   Three bill types → two kinds: CLIENT_BILLABLE and COMPANY (internal).
 *   Lifecycle: DRAFT → SUBMITTED → APPROVED → INVOICED → PAID or → REJECTED
 *   Amount = sum(unitPrice × quantity) from line items.
 *
 * Categories: TRAVEL · EQUIPMENT · TRAINING · RELOCATION · MEALS · OTHER
 */

// ── Types ────────────────────────────────────────────

/**
 * Where an expense stands for the firm reading it, as the route read it
 * (`rowFor` in lib/money/expense-acceptance). The page draws it and
 * decides nothing.
 */
interface ChainView {
  state: 'OWN' | 'YOURS' | 'WAITING' | 'ACCEPTED' | 'SENT_BACK' | 'NOT_BILLABLE'
  /** "Approved by Tecwyn · accepted by Northbend Athletic $412.50 · waiting on you" */
  line: string | null
  /** What this firm may accept now, in cents; null where it may not. */
  upToCents: number | null
  notBillableSays: string | null
}

interface Expense {
  id: string
  person: { id: string; name: string }
  /** Whom the employer bills for it, or whom a payer is billed by. Never a firm further down. */
  client: { id: null; name: string; role: 'CLIENT' | 'SUPPLIER' } | null
  sellContractId: string
  category: string
  billable: boolean
  description: string
  periodStart: string
  periodEnd: string
  items: { description: string; quantity: number; unitPrice: number; expenseType?: string }[]
  /** Whole currency, the unit `Expense.total` is kept in. */
  total: number
  currency: string
  /** This firm raised it. */
  own: boolean
  chain: ChainView | null
  receiptUrl: string | null
  status: string
  submittedAt: string | null
  approvedAt: string | null
  rejectedReason: string | null
  createdAt: string
}

type StatusFilter = 'ALL' | 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'INVOICED' | 'PAID' | 'REJECTED'
type KindFilter = 'all' | 'billable' | 'internal'

// ── Status styling ───────────────────────────────────

function statusChipClass(status: string): string {
  const map: Record<string, string> = {
    DRAFT:    'chip--passive',
    SUBMITTED:'chip--attention',
    APPROVED: 'chip--verified',
    INVOICED: 'chip--action',
    PAID:     'chip--verified',
    REJECTED: 'chip--danger',
  }
  return map[status] ?? 'chip--passive'
}

function categoryLabel(cat: string): string {
  const map: Record<string, string> = {
    TRAVEL:     'Travel',
    EQUIPMENT:  'Equipment',
    TRAINING:   'Training',
    RELOCATION: 'Relocation',
    MEALS:      'Meals',
    OTHER:      'Other',
  }
  return map[cat] ?? cat
}

// ── Currency formatting ──────────────────────────────

/**
 * Whole currency, which is what `Expense.total` and an item's unit price
 * are kept in — never cents. The name said USD and the argument said
 * cents, and neither was true.
 */
function formatUSD(whole: number, currency = 'USD'): string {
  // The currency's own decimals: none for the dong or the yen (lib/money-display).
  return units(whole, currency)
}

// ── Date helpers ─────────────────────────────────────

function formatPeriod(start: string, end: string): string {
  const s = new Date(start)
  const e = new Date(end)
  const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }
  return `${s.toLocaleDateString('en-US', opts)} – ${e.toLocaleDateString('en-US', opts)}`
}

function timeAgo(dateStr: string): string {
  const now = new Date()
  const d = new Date(dateStr)
  const diffMs = now.getTime() - d.getTime()
  const mins = Math.floor(diffMs / 60000)
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return formatDay(d)
}

// ── Contract option for the consultant dropdown ─────

interface ContractOption {
  id: string
  personId: string
  personName: string
  clientName: string
}

// ── Line item shape ─────────────────────────────────

interface LineItem {
  description: string
  quantity: number
  unitPrice: string // dollars as typed; sent as dollars, the unit the route sums into the total
}

const CATEGORIES = ['TRAVEL', 'EQUIPMENT', 'TRAINING', 'RELOCATION', 'MEALS', 'OTHER'] as const

function emptyItem(): LineItem {
  return { description: '', quantity: 1, unitPrice: '' }
}

// ── Add Expense Modal ───────────────────────────────

function AddExpenseModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [contracts, setContracts] = useState<ContractOption[]>([])
  const [loadingContracts, setLoadingContracts] = useState(true)

  const [sellContractId, setSellContractId] = useState('')
  const [personId, setPersonId] = useState('')
  const [category, setCategory] = useState('')
  const [billable, setBillable] = useState(true)
  const [description, setDescription] = useState('')
  const [periodStart, setPeriodStart] = useState('')
  const [periodEnd, setPeriodEnd] = useState('')
  const [items, setItems] = useState<LineItem[]>([emptyItem()])
  const [receiptUrl, setReceiptUrl] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // "+ Add" beside Consultant opens Record a placement in place (D-007 row
  // 5). The line it records is a draft she has not said yes to, so it is
  // never chosen here: an expense rides on a placement that has started.
  const session = useSession()
  const [recording, setRecording] = useState(false)
  const [recorded, setRecorded] = useState<string | null>(null)

  // The firm's OWN live placements, and not whatever this seat can read.
  //
  // The same shape of bug as the Generate invoice picker, found while
  // fixing that one: `/api/contracts` honors a program office's seat and
  // answers with the client's book, while `POST /api/expenses` scopes
  // the contract to `caller.company` and refuses everything on it —
  // "Sell contract not found or does not belong to your company", said
  // about a row the screen had just offered. An expense is recorded
  // against a placement the firm itself holds, so the picker asks for
  // that book by name.
  useEffect(() => {
    async function load() {
      try {
        // Every page, live and recently ended (2026-12-15): the list caps a
        // page at 50, so asking for 100 silently dropped every placement
        // past the 50th, and an ended placement's last expense had no line.
        const today = new Date().toISOString().slice(0, 10)
        const raw: any[] = []
        for (const state of ['IN_PROGRESS', 'ENDED']) {
          for (let page = 1; page <= PICKER_MAX_PAGES; page++) {
            const res = await fetch(`/api/contracts?side=sell&state=${state}&limit=${PICKER_PAGE_SIZE}&page=${page}&books=own`)
            if (!res.ok) break
            const body = await res.json()
            const rows: any[] = body.data?.contracts ?? []
            raw.push(...rows.filter((c) => offersExpense({ state: c.state ?? state, endDate: c.endDate ?? null }, today)))
            if (page >= (body.data?.pagination?.totalPages ?? 1)) break
          }
        }
        setContracts(
          raw.map((c: any) => ({
            id: c.id,
            personId: c.person?.id ?? c.personId,
            personName: c.person?.name ?? 'Unknown',
            clientName: c.clientCompany?.name ?? c.clientName ?? 'Unknown',
          }))
        )
      } catch {
        // Non-fatal — the dropdown will just be empty
      } finally {
        setLoadingContracts(false)
      }
    }
    load()
  }, [])

  function handleContractChange(contractId: string) {
    setSellContractId(contractId)
    const match = contracts.find((c) => c.id === contractId)
    setPersonId(match?.personId ?? '')
  }

  function updateItem(index: number, field: keyof LineItem, value: string | number) {
    setItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    )
  }

  function removeItem(index: number) {
    setItems((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)))
  }

  function addItem() {
    setItems((prev) => [...prev, emptyItem()])
  }

  // Compute running total in dollars
  const runningTotal = items.reduce((sum, item) => {
    const price = parseFloat(item.unitPrice) || 0
    return sum + item.quantity * price
  }, 0)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)

    try {
      const payload = {
        sellContractId,
        personId,
        category,
        billable,
        description,
        periodStart: new Date(periodStart).toISOString(),
        periodEnd: new Date(periodEnd).toISOString(),
        items: items.map((item) => ({
          description: item.description,
          quantity: item.quantity,
          // Dollars, to the cent. The route sums quantity × unit price
          // straight into `Expense.total`, which is whole currency, so a
          // price sent in cents stored a $412.50 flight as $41,250.00.
          unitPrice: Math.round((parseFloat(item.unitPrice) || 0) * 100) / 100,
        })),
        receiptUrl: receiptUrl || undefined,
      }

      // The form picks from our own contracts (`books=own` above), so it
      // writes to our own book — the route would otherwise write to the
      // client's where we sit at a client's desk.
      const res = await fetch('/api/expenses?books=own', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        // Parsed inside the failure branch, so an empty body threw
        // from the error handler itself and the message below never
        // ran.
        const body = await res.json().catch(() => ({}) as any)
        setError(body.error?.message ?? 'Failed to create expense')
        return
      }

      onCreated()
      onClose()
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const inputClass =
    'w-full px-3 py-2 text-sm border border-etyme-rule rounded-lg focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action'
  const labelClass = 'block text-xs font-semibold text-etyme-muted mb-1'

  return (
    <>
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" onClick={onClose}>
      <div
        className="card w-full max-w-2xl mx-4 animate-slide-up max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold">Add expense</h2>
          <button onClick={onClose} className="text-etyme-muted hover:text-etyme-ink p-1">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <path d="M5 5l10 10M15 5l-10 10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {error && <div className="mb-4"><ErrorState says={error} /></div>}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Consultant (sell contract) */}
          <div>
            <div className="flex items-baseline justify-between">
              <label className={labelClass}>Consultant *</label>
              {/* The picker reads the firm's own book (books=own), so a placement recorded here is the firm's own. */}
              {mayRecordPlacementInline(session.permissions, false) && (
                <button type="button" onClick={() => { setRecorded(null); setRecording(true) }} className="text-[12px] font-semibold text-etyme-action hover:underline">
                  + Add
                </button>
              )}
            </div>
            <select aria-label="Consultant"
              required
              value={sellContractId}
              onChange={(e) => handleContractChange(e.target.value)}
              className={`${inputClass} bg-white`}
            >
              <option value="">
                {loadingContracts ? 'Loading contracts…' : 'Select consultant…'}
              </option>
              {contracts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.personName} — {c.clientName}
                </option>
              ))}
            </select>
            {recorded && <p className="text-[12px] text-etyme-muted mt-1">{recorded}</p>}
          </div>

          {/* Category + Billable */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Category *</label>
              <select aria-label="Category"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={`${inputClass} bg-white`}
              >
                <option value="">Select category…</option>
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat.charAt(0) + cat.slice(1).toLowerCase()}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end pb-1">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={billable}
                  onChange={(e) => setBillable(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-etyme-rule text-etyme-action focus:ring-etyme-action/20"
                />
                <span>
                  <span className="text-sm font-medium text-etyme-ink">Client-billable</span>
                  <span className="block text-[12px] text-etyme-faint">(appears on bills)</span>
                </span>
              </label>
            </div>
          </div>

          {/* Description */}
          <div>
            <label className={labelClass}>Description *</label>
            <input aria-label="Description"
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={inputClass}
              placeholder="Travel to client site for Q3 onboarding"
            />
          </div>

          {/* Period */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Start date *</label>
              <input aria-label="Start date"
                type="date"
                required
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>End date *</label>
              <input aria-label="End date"
                type="date"
                required
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          {/* Line items */}
          <div>
            <label className={labelClass}>Line items *</label>
            <div className="space-y-2">
              {items.map((item, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <input aria-label="Item description"
                    type="text"
                    required
                    value={item.description}
                    onChange={(e) => updateItem(idx, 'description', e.target.value)}
                    className={`${inputClass} flex-[3]`}
                    placeholder="Description"
                  />
                  <input aria-label="Quantity"
                    type="number"
                    required
                    min={1}
                    value={item.quantity}
                    onChange={(e) => updateItem(idx, 'quantity', parseInt(e.target.value) || 1)}
                    className={`${inputClass} flex-[1] tabular-nums`}
                    placeholder="Qty"
                  />
                  <input aria-label="Unit price"
                    type="number"
                    required
                    min={0}
                    step="0.01"
                    value={item.unitPrice}
                    onChange={(e) => updateItem(idx, 'unitPrice', e.target.value)}
                    className={`${inputClass} flex-[1.5] tabular-nums`}
                    placeholder="$ Price"
                  />
                  <span className="flex-[1] text-sm tabular-nums text-etyme-muted pt-2 text-right whitespace-nowrap">
                    {formatUSD(item.quantity * (parseFloat(item.unitPrice) || 0))}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeItem(idx)}
                    disabled={items.length <= 1}
                    className="text-etyme-faint hover:text-etyme-danger disabled:opacity-30 disabled:cursor-not-allowed pt-2"
                    title="Remove item"
                  >
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                      <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between mt-2">
              <button
                type="button"
                onClick={addItem}
                className="text-sm text-etyme-action hover:underline font-medium"
              >
                + Add item
              </button>
              <span className="text-sm font-semibold tabular-nums text-etyme-ink">
                Total: {formatUSD(runningTotal)}
              </span>
            </div>
          </div>

          {/* Receipt URL */}
          <div>
            <label className={labelClass}>Receipt URL</label>
            <input aria-label="Receipt URL"
              type="url"
              value={receiptUrl}
              onChange={(e) => setReceiptUrl(e.target.value)}
              className={inputClass}
              placeholder="https://…"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="btn-primary w-full disabled:opacity-50">
              {submitting ? 'Creating…' : 'Add expense'}
            </button>
          </div>
        </form>
      </div>
    </div>
    {/* A sibling, never a child: a click on its backdrop must not close Add expense underneath. */}
    {recording && (
      <RecordPlacementModal
        layer="z-[60]"
        onClose={() => setRecording(false)}
        onCreated={() => { setRecording(false); setRecorded(RECORDED_NOT_STARTED) }}
      />
    )}
    </>
  )
}

// ── Page ─────────────────────────────────────────────

export default function ExpensesPage() {
  const session = useSession()
  const { company, loading: sessionLoading } = session
  const isClient = company?.kind === 'CLIENT'
  const router = useRouter()
  const searchParams = useSearchParams()
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  /** What the route said when it refused the read; null where it did not. */
  const [refusedSaid, setRefusedSaid] = useState<string | null>(null)
  // True once the first read has answered — figures, refusal or error.
  // Until then every tile would be a confident zero over a book nobody
  // has read yet (sign-up walk, round seven, #2), so the page draws
  // "Loading…" and nothing else.
  const [readOnce, setReadOnce] = useState(false)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')
  const [kindFilter, setKindFilter] = useState<KindFilter>('all')
  // Null where the route would not add them up — more than one currency,
  // or more rows than it read — with its sentence in `totalsSay`.
  const [totals, setTotals] = useState<{ grand: number; billable: number; billableCount: number; internal: number; internalCount: number; currency?: string } | null>(null)
  const [totalsSay, setTotalsSay] = useState<string | null>(null)
  /** The expense a decision is being saved on. */
  const [deciding, setDeciding] = useState<string | null>(null)
  const [actionLoading, setActionLoading] = useState(false)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  const [showModal, setShowModal] = useState(false)
  // Whose expense book is on screen, as the route that returned the rows
  // said it. Declared above the framing that reads it — a `const` read
  // before its own declaration throws rather than reading stale.
  const [reading, setReading] = useState<
    { company: string | null; inASeat: boolean; says: string | null } | null
  >(null)
  // No framing until the company is known: a supplier's words guessed
  // for a client while the page loads are words about the wrong side.
  const framing = company ? pageFraming(company.kind, 'expenses', reading, sidebarPropsFrom(session)) : null

  // Open the add modal when navigated with ?new=1
  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setShowModal(true)
      router.replace('/dashboard/expenses', { scroll: false })
    }
  }, [searchParams, router])

  const fetchExpenses = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ limit: '100' })
      if (statusFilter !== 'ALL') params.set('status', statusFilter)
      if (kindFilter !== 'all') params.set('billable', kindFilter === 'billable' ? 'true' : 'false')

      const res = await fetch(`/api/expenses?${params}`)
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        // A refusal is not an empty book: the page draws the sentence
        // and no figure (sign-up walk, round four, #5).
        const refused = refusalOf(res.status, body)
        if (refused !== null) {
          setRefusedSaid(refused)
          setExpenses([])
          return
        }
        throw new Error(body.error?.message ?? `HTTP ${res.status}`)
      }

      const body = await res.json()
      setRefusedSaid(null)
      setExpenses(body.data?.expenses ?? [])
      setTotals(body.data?.totals ?? null)
      setTotalsSay(body.data?.totalsSay ?? null)
      setReading(body.data?.reading ?? null)
    } catch (err: any) {
      setError(err.message)
      setExpenses([])
    } finally {
      setLoading(false)
      setReadOnce(true)
    }
  }, [statusFilter, kindFilter])

  useEffect(() => {
    fetchExpenses()
  }, [fetchExpenses])

  // ── Batch actions ──────────────────────────────────

  async function handleBatchAction(action: string, ids?: string[]) {
    // Only this firm's own: an expense another firm raised is accepted
    // on its row, never approved here.
    const targetIds = ids ?? expenses.filter((e) => e.own).filter((e) => {
      if (action === 'submit') return e.status === 'DRAFT'
      if (action === 'approve') return e.status === 'SUBMITTED'
      return false
    }).map((e) => e.id)

    if (targetIds.length === 0) return

    setActionLoading(true)
    try {
      const res = await fetch('/api/expenses/actions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, expenseIds: targetIds }),
      })

      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error?.message ?? `Action failed`)
      }

      const body = await res.json()
      const processed = body.data?.processed ?? targetIds.length
      const errors = body.data?.errors ?? 0
      const label = action === 'submit' ? 'Submitted' : action === 'approve' ? 'Approved' : action.charAt(0).toUpperCase() + action.slice(1)
      const msg = errors > 0
        ? `${label} ${processed}, ${errors} failed`
        : `${label} ${processed} expense${processed !== 1 ? 's' : ''}`
      setToast({ message: msg, type: errors > 0 ? 'error' : 'success' })
      setTimeout(() => setToast(null), 3500)

      await fetchExpenses()
    } catch (err: any) {
      setToast({ message: err.message, type: 'error' })
      setTimeout(() => setToast(null), 4000)
    } finally {
      setActionLoading(false)
    }
  }

  // ── Accept, or send back, an expense this firm pays for ─────────────
  //
  // Through the one route that records a firm's decision on an expense
  // (`POST /api/expenses/:id/accept`); the page says the route's sentence
  // back and reads the list again, so the row shows what was recorded.
  async function decide(row: Expense, body: { decision: 'accept' } | { decision: 'send_back'; reason: string }): Promise<boolean> {
    setDeciding(row.id)
    try {
      const res = await fetch(`/api/expenses/${row.id}/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const out = await res.json().catch(() => ({}) as any)
      if (!res.ok) throw new Error(out.error?.message ?? 'The expense could not be decided.')
      setToast({ message: out.data?.message ?? (body.decision === 'accept' ? 'Expense accepted' : 'Expense sent back'), type: 'success' })
      setTimeout(() => setToast(null), 4000)
      await fetchExpenses()
      return true
    } catch (err: any) {
      setToast({ message: err.message, type: 'error' })
      setTimeout(() => setToast(null), 5000)
      return false
    } finally {
      setDeciding(null)
    }
  }

  // ── Stats ──────────────────────────────────────────
  const stats = {
    total: expenses.length,
    pending: expenses.filter((e) => e.own && e.status === 'SUBMITTED').length,
    toAccept: expenses.filter((e) => e.chain?.upToCents != null).length,
    approved: expenses.filter((e) => e.status === 'APPROVED').length,
    totalAmount: expenses.reduce((sum, e) => sum + e.total, 0),
  }

  // ── Filter by status ──────────────────────────────
  const filtered = statusFilter === 'ALL'
    ? expenses
    : expenses.filter((e) => e.status === statusFilter)

  // ── Column definitions ─────────────────────────────
  const columns: Column<Expense>[] = [
    {
      key: 'person',
      label: 'Consultant',
      render: (row) => (
        <div>
          <p className="font-medium text-etyme-ink">{row.person.name}</p>
          <p className="text-[12px] text-etyme-faint line-clamp-2 max-w-[260px]">{row.description}</p>
        </div>
      ),
      sortValue: (row) => row.person.name,
      width: 'min-w-[200px]',
    },
    {
      // Whom this firm bills for it, or whom it is billed by: its own
      // supplier, never a firm further down the chain.
      key: 'client',
      label: isClient ? 'Supplier' : 'Client or supplier',
      render: (row) => row.client ? (
        <span className="text-etyme-ink">
          {row.client.name}
          {!isClient && (
            <span className="block text-[12px] text-etyme-faint">{row.client.role === 'CLIENT' ? 'your client' : 'your supplier'}</span>
          )}
        </span>
      ) : <span className="text-etyme-faint">—</span>,
      sortValue: (row) => row.client?.name ?? '',
      hideOnMobile: true,
    },
    {
      key: 'category',
      label: 'Category',
      render: (row) => (
        <span className="text-[13px]">{categoryLabel(row.category)}</span>
      ),
      sortValue: (row) => row.category,
    },
    {
      key: 'kind',
      label: 'Kind',
      render: (row) => (
        // Billable under the agreement between each pair, as the route
        // read it — not the supplier's own flag.
        <span className={`chip ${row.billable ? 'chip--action' : 'chip--passive'}`}>
          {row.billable ? 'Billable' : row.own ? 'Internal' : 'Not billable'}
        </span>
      ),
      sortValue: (row) => row.billable ? 'Billable' : 'Internal',
      hideOnMobile: true,
    },
    {
      key: 'items',
      label: 'Items',
      render: (row) => (
        <span className="tabular-nums text-etyme-muted">
          {row.items.length} item{row.items.length !== 1 ? 's' : ''}
        </span>
      ),
      sortValue: (row) => row.items.length,
      align: 'right' as const,
      hideOnMobile: true,
    },
    {
      key: 'total',
      label: 'Amount',
      render: (row) => (
        <span className="tabular-nums font-medium">
          {formatUSD(row.total, row.currency)}
        </span>
      ),
      sortValue: (row) => row.total,
      align: 'right' as const,
    },
    {
      // The row's reading, not an action column: the card on a phone
      // carries it, and the Accept and Send back buttons with it.
      key: 'stands',
      label: 'Where it stands',
      render: (row) => (
        <WhereItStands
          view={row.chain}
          money={(cents) => formatUSD(cents / 100, row.currency)}
          busy={deciding === row.id}
          onDecide={(d) => decide(row, d)}
        />
      ),
      sortValue: (row) => (row.chain?.state === 'YOURS' ? '0' : row.chain?.state ?? row.status),
    },
    {
      key: 'period',
      label: 'Period',
      render: (row) => (
        <span className="text-etyme-muted text-[12px] tabular-nums">
          {formatPeriod(row.periodStart, row.periodEnd)}
        </span>
      ),
      sortValue: (row) => new Date(row.periodStart).getTime(),
      hideOnMobile: true,
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <span className={`chip ${statusChipClass(row.status)}`}>{row.status}</span>
      ),
      sortValue: (row) => row.status,
    },
    {
      key: 'createdAt',
      label: 'Created',
      render: (row) => (
        <span className="text-etyme-muted text-[12px] tabular-nums" title={new Date(row.createdAt).toLocaleString()}>
          {timeAgo(row.createdAt)}
        </span>
      ),
      sortValue: (row) => new Date(row.createdAt).getTime(),
      align: 'right' as const,
      hideOnMobile: true,
    },
  ]

  // ── Search filter ──────────────────────────────────
  const searchFilter = (row: Expense, q: string) =>
    row.person.name.toLowerCase().includes(q) ||
    (row.client?.name ?? '').toLowerCase().includes(q) ||
    (row.chain?.line ?? '').toLowerCase().includes(q) ||
    row.category.toLowerCase().includes(q) ||
    row.description.toLowerCase().includes(q) ||
    row.status.toLowerCase().includes(q) ||
    (row.billable ? 'billable' : row.own ? 'internal' : 'not billable').includes(q)

  // ── Status filter options ──────────────────────────
  // A client sees a supplier's expense only once the supplier has
  // approved it, so it is offered no draft or submitted filter that could
  // only ever read empty.
  const statusOptions: { key: StatusFilter; label: string; count?: number }[] = [
    { key: 'ALL', label: 'All' },
    ...(isClient ? [] : [
      { key: 'DRAFT' as const, label: 'Draft', count: expenses.filter((e) => e.status === 'DRAFT').length },
      { key: 'SUBMITTED' as const, label: 'Submitted', count: expenses.filter((e) => e.status === 'SUBMITTED').length },
    ]),
    { key: 'APPROVED', label: 'Approved', count: expenses.filter((e) => e.status === 'APPROVED').length },
    { key: 'INVOICED', label: 'Billed' },
    { key: 'PAID', label: 'Paid' },
    { key: 'REJECTED', label: 'Rejected' },
  ]

  // Money pages wait (sign-up walk, round three, #17): until the session
  // says whose company this is, no direction word, no tab, no figure.
  if (!company) {
    return sessionLoading ? <LoadingState /> : <RefusedState says="These are a company’s books, and you are not signed in at a company." />
  }
  // And until the first read has answered, no tile either: "$0 we owe"
  // for three seconds before $17,400 is a number nobody can stand behind.
  if (!readOnce) {
    return <LoadingState />
  }
  // Refused: the sentence and nothing else — no tile, no zero, no table.
  const refused = refusedRead(refusedSaid, { what: 'Expenses', kind: company.kind, company: company.name })
  if (refused) {
    return <RefusedState says={refused} />
  }
  return (
    <>
      {/* Head — prototype pattern: eyebrow + serif h1 + prose subtitle + kind toggle */}
      {/* Nothing until the session says whose page this is: a guessed
          supplier's words are words about the wrong side. */}
      {framing && (
        <PageHead
          eyebrow={framing.eyebrow}
          title={framing.title}
          subtitle={framing.subtitle}
          actions={<>
            {/* Kind toggle + New button */}
            <FilterChips<KindFilter>
              label="Which expenses"
              options={(['all', 'billable', 'internal'] as KindFilter[]).map((k) => ({
                key: k,
                // A client's "not billable" is a kind its agreement leaves
                // out, never its own internal cost.
                label: k === 'all' ? 'All' : k === 'billable' ? 'Billable' : isClient ? 'Not billable' : 'Internal',
              }))}
              value={kindFilter}
              onChange={setKindFilter}
            />
            {/* A client does not raise its suppliers' expenses, and a
                program office reading a client's book does not either —
                `POST /api/expenses` scopes the placement to the caller's
                own company and would refuse every row on the screen. The
                framing says so, and a control the route would refuse is
                a control that lies. */}
            {framing?.create && (
              <button onClick={() => setShowModal(true)} className="btn-primary">
                + {framing.create}
              </button>
            )}
          </>}
        />
      )}

      {/* Stats row — prototype Stat component pattern */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* No figure the route would not add up: one currency, every row read. */}
        <Stat label="Total expenses" value={totals ? formatUSD(totals.grand, totals.currency) : '—'} sub={totals ? `${stats.total} reports` : totalsSay ?? ''} />
        <Stat label="Billable" value={totals ? formatUSD(totals.billable, totals.currency) : '—'} sub={totals ? `${totals.billableCount} reports` : ''} />
        <Stat label={isClient ? 'Not billable' : 'Internal'} value={totals ? formatUSD(totals.internal, totals.currency) : '—'} sub={totals ? `${totals.internalCount} reports` : ''} />
        <Stat
          label="Waiting on you"
          value={stats.pending + stats.toAccept}
          tone={stats.pending + stats.toAccept > 0 ? 'attention' : 'default'}
          sub={isClient ? 'to accept' : `${stats.pending} to approve · ${stats.toAccept} to accept`}
        />
      </div>

      {/* Action bar */}
      {(stats.pending > 0 || expenses.some((e) => e.own && e.status === 'DRAFT')) && (
        <div className="flex flex-wrap gap-2 mb-4">
          {expenses.some((e) => e.own && e.status === 'DRAFT') && (
            <button
              onClick={() => handleBatchAction('submit')}
              disabled={actionLoading}
              className="btn-secondary text-[13px] disabled:opacity-50"
            >
              {actionLoading ? 'Processing…' : `Submit all drafts (${expenses.filter((e) => e.own && e.status === 'DRAFT').length})`}
            </button>
          )}
          {stats.pending > 0 && (
            <button
              onClick={() => handleBatchAction('approve')}
              disabled={actionLoading}
              className="btn-secondary text-[13px] disabled:opacity-50"
            >
              {actionLoading ? 'Processing…' : `Approve all submitted (${stats.pending})`}
            </button>
          )}
        </div>
      )}

      {/* Status filters — prototype filter-tab pattern */}
      <div className="mb-5">
        <FilterChips<StatusFilter>
          label="Expenses by status"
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
      <ListSurface<Expense>
        columns={columns}
        data={filtered}
        rowKey={(row) => row.id}
        loading={loading}
        error={error}
        searchFilter={searchFilter}
        searchPlaceholder="Search by consultant, client, category, or status…"
        emptyMessage={statusFilter !== 'ALL' ? `No ${statusFilter.toLowerCase()} expenses.` : 'No expenses yet.'}
        emptyDetail={isClient
          ? 'A supplier’s expense shows here once the supplier has approved it, for you to accept before it is billed.'
          : 'Your workers’ expenses, and your suppliers’ expenses on work you pay for once they have approved them.'}
        exportName={`expenses-${kindFilter}`}
        defaultPageSize={20}
      />

      {/* Footer count */}
      {!loading && filtered.length > 0 && (
        <p className="text-xs text-etyme-faint mt-3 tabular-nums">
          {filtered.length} expense{filtered.length !== 1 ? 's' : ''}
          {statusFilter !== 'ALL' && ` · ${statusFilter.toLowerCase()}`}
          {kindFilter !== 'all' && ` · ${kindFilter}`}
          {totals && ` · ${formatUSD(filtered.reduce((sum, e) => sum + e.total, 0), totals.currency)}`}
        </p>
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

      {/* Add Expense Modal */}
      {showModal && (
        <AddExpenseModal
          onClose={() => setShowModal(false)}
          onCreated={() => {
            setToast({ message: 'Expense created', type: 'success' })
            setTimeout(() => setToast(null), 3500)
            fetchExpenses()
          }}
        />
      )}
    </>
  )
}
