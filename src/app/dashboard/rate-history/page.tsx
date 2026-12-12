'use client'

import { HelpTip } from '@/components/help-tip'
import { readJson } from '@/lib/read-response'
import { useSession } from '@/components/session-provider'
import { usePageSection } from '@/components/page-section'
import { refusalOf, refusedRead } from '@/lib/money/refused-read'

import { useEffect, useState, useCallback, useMemo } from 'react'
import { amount as formatRate, rate as perHour, rateMovement } from '@/lib/money-display'
import { ListSurface, type Column } from '@/components/list-surface'
import { FilterChips, Lbl, LoadingState, PageHead, RefusedState, Stat } from '@/components/ui'
import { decimalsFor } from '@/lib/money'
import { decidedBy } from '@/lib/money/pay-words'
import { SaidField, SaidYes } from '../invoices/said-field'

/**
 * Rate History working surface.
 *
 * BUILD.md §6.9: "Rate changes must be versioned or the timesheet
 * valuation is unreliable."
 *
 * CLAUDE.md design system:
 *   Working surfaces: "Tables, search, filters, bulk, density"
 *   "Tabular figures, tight rows"
 *   Eyebrow: "Operate" (vendor view)
 */

// ── Types ──────────────────────────────────────────────────

interface RateHistoryRecord {
  id: string
  contractType: string
  contractId: string
  rate: number         // cents
  rateType: string
  fromDate: string
  toDate: string | null
  reason: string | null
  changedById: string
  changedByName: string
  previousRate: number | null  // cents
  approvalState: string        // PROPOSED · APPROVED · REJECTED
  approvedAt: string | null
  /** Who approved or rejected it; null while it waits. */
  approvedByName?: string | null
  createdAt: string
  personName: string
  contractLabel: string
}

type FilterTab = 'all' | 'increases' | 'decreases'

/** A line this seat may change a rate on, as the route says. */
interface ChangeableLine {
  contractType: 'SELL' | 'BUY'
  contractId: string
  label: string
  rateCents: number
  currency: string
}

// ── Helpers ────────────────────────────────────────────────


function matchesFilter(record: RateHistoryRecord, filter: FilterTab): boolean {
  if (filter === 'all') return true
  if (record.previousRate == null) return filter === 'increases' // initial rate treated as increase
  if (filter === 'increases') return record.rate > record.previousRate
  if (filter === 'decreases') return record.rate < record.previousRate
  return true
}

// ── Page ───────────────────────────────────────────────────

export default function RateHistoryPage() {
  const [records, setRecords] = useState<RateHistoryRecord[]>([])
  const [loading, setLoading] = useState(true)
  // The proposed rate being decided on its row, and what the decision unblocked.
  const [deciding, setDeciding] = useState<{ id: string; action: 'approve' | 'reject' } | null>(null)
  const [decided, setDecided] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** What the route said when it refused the read; null where it did not. */
  const [refusedSaid, setRefusedSaid] = useState<string | null>(null)
  const [filter, setFilter] = useState<FilterTab>('all')
  const [changeable, setChangeable] = useState<ChangeableLine[]>([])
  const { company, loading: sessionLoading } = useSession()
  // The section this page sits under on the reader's own menu — Grow,
  // not a typed "Operate" (sign-up walk, round four, #14). Nothing while
  // the reader's company is not known.
  const eyebrow = usePageSection('/dashboard/rate-history')

  const fetchHistory = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/rate-history')
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        // A refusal is not an empty history (sign-up walk, round four, #5).
        const refused = refusalOf(res.status, body)
        if (refused !== null) {
          setRefusedSaid(refused)
          setRecords([])
          return
        }
        throw new Error(body.error?.message ?? `HTTP ${res.status}`)
      }
      const body = await res.json()
      setRefusedSaid(null)
      setRecords(body.data?.rateHistory ?? [])
      setChangeable(body.data?.changeable ?? [])
    } catch (err: any) {
      setError(err.message)
      setRecords([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchHistory()
  }, [fetchHistory])

  // ── Derived data ──

  const filtered = useMemo(
    () => records.filter((r) => matchesFilter(r, filter)),
    [records, filter]
  )

  const stats = useMemo(() => {
    const total = records.length
    const increases = records.filter(
      (r) => r.previousRate != null && r.rate > r.previousRate
    ).length
    const decreases = records.filter(
      (r) => r.previousRate != null && r.rate < r.previousRate
    ).length

    // Average change % (only for records that have a previous rate and a non-zero delta)
    const changesWithPrev = records.filter(
      (r) => r.previousRate != null && r.previousRate > 0 && r.rate !== r.previousRate
    )
    const avgChangePct =
      changesWithPrev.length > 0
        ? changesWithPrev.reduce(
            (sum, r) => sum + Math.abs((r.rate - r.previousRate!) / r.previousRate!) * 100,
            0
          ) / changesWithPrev.length
        : 0

    return { total, increases, decreases, avgChangePct }
  }, [records])

  // ── Column definitions ──

  const columns: Column<RateHistoryRecord>[] = [
    {
      key: 'personName',
      label: 'Consultant',
      render: (row) => (
        <span className="font-medium text-etyme-ink">{row.personName}</span>
      ),
      sortValue: (row) => row.personName,
    },
    {
      key: 'contractLabel',
      label: 'Contract',
      render: (row) => (
        <span className="text-etyme-muted text-[12px]">{row.contractLabel}</span>
      ),
      sortValue: (row) => row.contractLabel,
      hideOnMobile: true,
    },
    {
      key: 'previousRate',
      label: 'Previous',
      align: 'right',
      render: (row) => (
        <span className="tabular-nums text-etyme-muted">
          {row.previousRate != null ? formatRate(row.previousRate) : '—'}
        </span>
      ),
      sortValue: (row) => row.previousRate ?? 0,
      hideOnMobile: true,
    },
    {
      key: 'rate',
      label: 'New Rate',
      align: 'right',
      render: (row) => (
        <span className="tabular-nums text-etyme-ink font-medium">
          {formatRate(row.rate)}
          <span className="text-etyme-faint font-normal">/hr</span>
        </span>
      ),
      sortValue: (row) => row.rate,
    },
    {
      key: 'change',
      label: 'Change',
      align: 'right',
      render: (row) => {
        const delta = rateMovement(row.rate, row.previousRate)
        if (delta.direction === 'neutral') {
          return <span className="tabular-nums text-etyme-faint">—</span>
        }
        const chipClass =
          delta.direction === 'up' ? 'chip--verified' : 'chip--attention'
        return (
          <span className={`chip ${chipClass} tabular-nums`}>
            {delta.dollars} ({delta.pct})
          </span>
        )
      },
      sortValue: (row) =>
        row.previousRate != null ? row.rate - row.previousRate : 0,
    },
    {
      key: 'changedByName',
      label: 'Proposed by',
      render: (row) => (
        <span className="text-etyme-muted text-[12px]">{row.changedByName}</span>
      ),
      sortValue: (row) => row.changedByName,
      hideOnMobile: true,
    },
    {
      key: 'approvedByName',
      label: 'Decided by',
      render: (row) => (
        <span className="text-etyme-muted text-[12px]">{decidedBy(row)}</span>
      ),
      sortValue: (row) => row.approvedByName ?? '',
      hideOnMobile: true,
    },
    {
      key: 'fromDate',
      label: 'Effective',
      render: (row) => (
        <span className="tabular-nums text-etyme-muted text-[12px]">
          {new Date(row.fromDate).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })}
        </span>
      ),
      sortValue: (row) => new Date(row.fromDate).getTime(),
    },
    {
      key: 'backPay',
      label: 'Back pay',
      render: (row) =>
        row.contractType === 'BUY' && row.approvalState === 'APPROVED' ? (
          <BackPayCell id={row.id} onPaid={fetchHistory} />
        ) : (
          <span className="text-etyme-faint">—</span>
        ),
      hideOnMobile: true,
    },
    {
      key: 'reason',
      label: 'Reason',
      render: (row) => (
        <span className="text-etyme-muted text-[12px] max-w-[200px] truncate block">
          {row.reason ?? '—'}
        </span>
      ),
      sortValue: (row) => row.reason ?? '',
      hideOnMobile: true,
    },
  ]

  // ── Filter tabs ──

  const filterTabs: { key: FilterTab; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: records.length },
    { key: 'increases', label: 'Increases', count: stats.increases },
    { key: 'decreases', label: 'Decreases', count: stats.decreases },
  ]

  // Amendments still waiting on somebody. These are the ones holding
  // invoices up, so they are surfaced above the history rather than buried
  // in it.
  const pending = records.filter(r => r.approvalState === 'PROPOSED')

  /**
   * Approve or reject a proposed rate, with the reason or the note typed
   * on the row (never a browser prompt; the screen walk, 2026-11-02).
   * Null on success, else the route's own sentence, said under the field.
   */
  async function decideAmendment(id: string, action: 'approve' | 'reject', reason: string): Promise<string | null> {
    const res = await fetch(`/api/rate-history/${id}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, reason }),
    })
    let j: any
    try {
      j = await readJson(res)
    } catch (e: any) {
      // The server's own words where it sent any, and a sentence
      // rather than a parser error where it sent nothing.
      return e.message
    }
    // Say what the decision just unblocked — an approval that quietly makes
    // three held invoices payable is worth stating — on the page.
    setDecided(j.data.message ?? null)
    await fetchHistory()
    return null
  }

  // Money pages wait (sign-up walk, round three, #17): until the session
  // says whose company this is, no figure and no refusal naming a desk.
  if (!company) {
    return sessionLoading ? <LoadingState /> : <RefusedState says="These are a company’s books, and you are not signed in at a company." />
  }
  // Refused: the sentence and nothing else — no tile, no zero, no table.
  const refused = refusedRead(refusedSaid, { what: 'Rate history', kind: company.kind, company: company.name })
  if (refused) {
    return <RefusedState says={refused} />
  }

  return (
    <div className="animate-fade-in">
      {/* Head */}
      <PageHead
        eyebrow={eyebrow}
        title="Rate History"
        subtitle={<>
          Track rate changes across all contracts over time. Every adjustment is
          versioned for audit and timesheet valuation.
        </>}
      />

      {/* Only desks the route would accept see this, and only the lines it
          would accept from them. The server says which. */}
      {changeable.length > 0 && <ChangeRate lines={changeable} onDone={fetchHistory} />}

      {/* Waiting on procurement.
          The invoice match refuses a rate variance and tells the clerk to
          amend the contract instead. That instruction is only honest if the
          amendment can actually be decided somewhere, so it is decided
          here — and until it is approved it does not bill. */}
      {pending.length > 0 && (
        <div className="border border-etyme-attention/30 bg-etyme-attention/5 rounded-lg mb-6">
          <div className="p-4 border-b border-etyme-rule">
            <div className="flex items-center gap-2"><Lbl>Waiting on procurement · {pending.length}</Lbl><HelpTip label="About proposed rates">A proposed rate does not bill. Until one of these is approved, invoices at the new rate keep failing the price check.</HelpTip></div>
            {decided && <p className="text-sm text-etyme-verified mt-1" role="status">{decided}</p>}
          </div>
          <div className="divide-y divide-etyme-rule">
            {pending.map((r, i) => (
              <div key={r.id} className="px-4 py-2 flex items-center gap-4" data-rate-proposal>
                <div className="flex-1 min-w-0">
                  <p className="text-etyme-ink">
                    {r.personName} — {r.previousRate ? formatRate(r.previousRate) : '—'}
                    {' → '}
                    <span className="font-medium">{perHour(r.rate)}</span>
                  </p>
                  <p className="text-xs text-etyme-muted">
                    from {r.fromDate.slice(0, 10)} · proposed by {r.changedByName}
                    {r.reason ? ` · ${r.reason}` : ''}
                  </p>
                </div>
                {deciding?.id !== r.id && (
                  <div className="flex gap-2 shrink-0">
                    <button onClick={() => setDeciding({ id: r.id, action: 'approve' })}
                      className={i === 0 ? 'px-3 py-1.5 bg-etyme-action text-white rounded text-xs font-medium hover:opacity-90' : 'px-3 py-1.5 border border-etyme-rule text-etyme-action-press rounded text-xs font-medium hover:text-etyme-ink'}>
                      {/* One filled action for the page; every other row's Approve is plain (decision 213). */}
                      Approve
                    </button>
                    <button onClick={() => setDeciding({ id: r.id, action: 'reject' })}
                      className="px-3 py-1.5 border border-etyme-rule text-etyme-muted rounded text-xs hover:text-etyme-ink">
                      Reject
                    </button>
                  </div>
                )}
                {deciding?.id === r.id && (
                  <div className="w-[320px] shrink-0">
                    <SaidField
                      id={`rate-${r.id}-${deciding.action}`}
                      label={deciding.action === 'reject' ? 'Why this rate change is rejected' : 'A note for the record, if there is one'}
                      placeholder={deciding.action === 'reject' ? 'The client has not agreed the new rate yet.' : 'Agreed with the client on the Oct 28 call.'}
                      submit={deciding.action === 'reject' ? 'Reject' : 'Approve'}
                      optional={deciding.action === 'approve'}
                      onSend={(reason) => decideAmendment(r.id, deciding.action, reason)}
                      onCancel={() => setDeciding(null)}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Stats row */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total changes" value={stats.total} sub="rate adjustments" />
        <Stat
          label="Avg change"
          value={stats.avgChangePct > 0 ? `${stats.avgChangePct.toFixed(1)}%` : '—'}
          sub="absolute avg"
        />
        <Stat label="Increases" value={stats.increases} sub="rate raises" tone="verified" />
        <Stat
          label="Decreases"
          value={stats.decreases}
          sub="rate reductions"
          tone={stats.decreases > 0 ? 'attention' : 'default'}
        />
      </div>

      {/* DataTable */}
      <ListSurface
        columns={columns}
        data={filtered}
        rowKey={(row) => row.id}
        loading={loading}
        error={error}
        searchPlaceholder="Search by consultant, contract, reason…"
        searchFilter={(row, q) =>
          row.personName.toLowerCase().includes(q) ||
          row.contractLabel.toLowerCase().includes(q) ||
          (row.reason?.toLowerCase().includes(q) ?? false) ||
          (row.changedByName?.toLowerCase().includes(q) ?? false)
        }
        emptyMessage={
          filter === 'all'
            ? 'No rate changes recorded yet.'
            : `No ${filter} found.`
        }
        emptyDetail="Rate changes are recorded when a contract rate is adjusted. Each change is versioned with an effective date and reason."
        exportName="rate-history"
        filters={
          <FilterChips<FilterTab>
            label="Which rate changes"
            options={filterTabs}
            value={filter}
            onChange={setFilter}
          />
        }
      />
    </div>
  )
}

// ── Change a rate ──────────────────────────────────────────────────────
//
// The line, the new rate, the day it takes effect and why. A change
// within five per cent clears on its own; anything larger waits above for
// a second desk, and the one who proposed it cannot approve it.

function ChangeRate({ lines, onDone }: { lines: ChangeableLine[]; onDone: () => Promise<void> }) {
  const [lineKey, setLineKey] = useState('')
  const [newRate, setNewRate] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null)

  const line = lines.find((l) => `${l.contractType}:${l.contractId}` === lineKey) ?? null

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!line) return
    const units = Number(newRate)
    if (!Number.isFinite(units) || units <= 0) {
      setSaid({ ok: false, text: 'Say the new rate per hour as a number, for example 70 or 70.50.' })
      return
    }
    setBusy(true)
    setSaid(null)
    try {
      const res = await fetch('/api/rate-history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contractType: line.contractType,
          contractId: line.contractId,
          rate: Math.round(units * 10 ** decimalsFor(line.currency)),
          fromDate,
          reason: reason.trim() || null,
        }),
      })
      await readJson(res)
      setSaid({
        ok: true,
        text: `Recorded. A change of more than five per cent waits for a second person to approve it; a smaller one applies from ${fromDate}.`,
      })
      setNewRate('')
      setReason('')
      await onDone()
    } catch (err: any) {
      setSaid({ ok: false, text: err.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="panel mb-6">
      <p className="stat-label">Change a rate</p>
      <p className="text-sm text-etyme-muted mt-1 mb-3">
        Every day before the date keeps the old rate. Every day from it is paid or billed at the new one.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-etyme-muted sm:col-span-2">
          Line
          <select
            required
            value={lineKey}
            onChange={(e) => setLineKey(e.target.value)}
            className="mt-1 w-full border border-etyme-rule rounded px-2 py-1.5 text-sm text-etyme-ink bg-etyme-raised"
          >
            <option value="">Choose a line…</option>
            {lines.map((l) => (
              <option key={`${l.contractType}:${l.contractId}`} value={`${l.contractType}:${l.contractId}`}>
                {l.label} — now {perHour(l.rateCents, l.currency)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-etyme-muted">
          New rate per hour{line ? ` (${line.currency})` : ''}
          <input
            required
            inputMode="decimal"
            value={newRate}
            onChange={(e) => setNewRate(e.target.value)}
            placeholder="70.00"
            className="mt-1 w-full border border-etyme-rule rounded px-2 py-1.5 text-sm tabular-nums text-etyme-ink bg-etyme-raised"
          />
        </label>
        <label className="text-xs text-etyme-muted">
          Effective from
          <input
            required
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="mt-1 w-full border border-etyme-rule rounded px-2 py-1.5 text-sm tabular-nums text-etyme-ink bg-etyme-raised"
          />
        </label>
        <label className="text-xs text-etyme-muted sm:col-span-2">
          Reason
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Six-month review"
            className="mt-1 w-full border border-etyme-rule rounded px-2 py-1.5 text-sm text-etyme-ink bg-etyme-raised"
          />
        </label>
      </div>
      <div className="flex items-center gap-3 mt-3">
        <button
          type="submit"
          disabled={busy || !line || !fromDate}
          className="px-3 py-1.5 bg-etyme-action text-white rounded text-xs font-medium hover:opacity-90 disabled:opacity-50"
        >
          {busy ? 'Recording…' : 'Record the change'}
        </button>
        {said && (
          <p className={`text-xs ${said.ok ? 'text-etyme-verified' : 'text-etyme-danger'}`}>{said.text}</p>
        )}
      </div>
    </form>
  )
}

// ── Back pay ───────────────────────────────────────────────

interface BackPayAnswer {
  applies: boolean
  totalCents: number | null
  currency?: string
  weeks: string[]
  payments: Array<{ periodStart: string; label: string; amountCents: number; sellContractId: string; personId: string; weeks: string[] }>
  says: string
  mayPay: boolean
}

/**
 * What an approved pay change owes on days already paid at the old rate.
 *
 * Proposed, never paid: a desk that runs payroll pays it as an off-cycle
 * payment, one per pay period, and the route pays only the figure it
 * works out itself.
 */
function BackPayCell({ id, onPaid }: { id: string; onPaid: () => void }) {
  const [answer, setAnswer] = useState<BackPayAnswer | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [paying, setPaying] = useState(false)
  const [asking, setAsking] = useState(false)

  const load = useCallback(async () => {
    try {
      const j = await readJson(await fetch(`/api/rate-history/${id}/back-pay`))
      setAnswer(j.data)
    } catch (e: any) {
      setFailed(e.message)
    }
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  /** Pays the back pay the route worked out; null on success, else the route's own sentence. */
  async function pay(): Promise<string | null> {
    if (!answer) return null
    setPaying(true)
    try {
      for (const p of answer.payments) {
        await readJson(
          await fetch('/api/payroll/off-cycle', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              rateHistoryId: id,
              sellContractId: p.sellContractId,
              personId: p.personId,
              amountCents: p.amountCents,
              reason: 'RATE_AMENDMENT_LATE',
              periodStart: p.periodStart,
              note: `Back pay for ${p.label}`,
            }),
          })
        )
      }
      await load()
      onPaid()
      return null
    } catch (e: any) {
      return e.message ?? 'The back pay was not paid.'
    } finally {
      setPaying(false)
    }
  }

  if (failed) return <span className="text-[12px] text-etyme-faint" title={failed}>Not available</span>
  if (!answer) return <span className="text-[12px] text-etyme-faint">…</span>
  if (!answer.applies || !answer.totalCents) {
    return (
      <span className="text-[12px] text-etyme-muted block max-w-[260px]" title={answer.says}>
        None
      </span>
    )
  }
  return (
    <span className="block max-w-[260px]">
      <span className="text-[12px] text-etyme-attention block" title={answer.says}>
        {formatRate(answer.totalCents, answer.currency)} proposed
      </span>
      <span className="text-[11px] text-etyme-muted block">{answer.says}</span>
      {answer.mayPay && !asking && (
        <button
          onClick={() => setAsking(true)}
          disabled={paying}
          className="mt-1 px-2 py-1 bg-etyme-action text-white rounded text-[11px] font-medium hover:opacity-90 disabled:opacity-50"
        >
          {paying ? 'Paying…' : 'Pay off cycle'}
        </button>
      )}
      {/* The yes asked on the page, never a browser confirm; a refusal is said under it. */}
      {answer.mayPay && asking && (
        <span className="mt-1 block">
          <SaidYes
            says={`Pay it now as ${answer.payments.length === 1 ? 'an off-cycle payment' : `${answer.payments.length} off-cycle payments`}?`}
            yes="Pay it"
            no="Not now"
            onYes={pay}
            onNo={() => setAsking(false)}
          />
        </span>
      )}
    </span>
  )
}
