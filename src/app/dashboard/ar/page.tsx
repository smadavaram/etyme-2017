'use client'

import { readJson } from '@/lib/read-response'
import { AGE_BANDS, segmentStyle } from '@/lib/chart-colors'

import { useEffect, useMemo, useState } from 'react'
import { ListSurface, type Column } from '@/components/list-surface'
import { EmptyState, ErrorState, FilterChips, Lbl, LoadingState, PageHead, RefusedState, Stat } from '@/components/ui'
import { compact, amount } from '@/lib/money-display'
import { useSession } from '@/components/session-provider'
import { refusalOf, refusedRead } from '@/lib/money/refused-read'
import { usePageSection } from '@/components/page-section'
import { payDesk } from '@/lib/money/pay-desk'
import { WriteOffForm, writeOffBody } from './write-off'
import { IconAction } from '@/components/ui/icon-action'

/**
 * Accounts receivable.
 *
 * A working surface, not a decision surface. Nobody comes here to be
 * persuaded of anything — they come to find the four clients who have
 * gone quiet and get off the screen. So it is dense, tabular, sortable
 * and searchable, and the serif is used once at the top and nowhere in
 * a row.
 *
 * The order of the tabs is the order of the work. Customers first,
 * because a chase is a conversation with a company and not with an
 * invoice. Then the invoices themselves. Then the two queues that no
 * other screen in this product shows at all: short payments, which are
 * questions somebody has to answer, and cash we hold and cannot count.
 */

// ── Shapes, loosely — the route is the contract ──────────────────────

type Bucket = 'CURRENT' | 'D1_30' | 'D31_60' | 'D61_90' | 'D90_PLUS'

const BUCKET_LABEL: Record<Bucket, string> = {
  CURRENT: 'Not yet due',
  D1_30: '1–30',
  D31_60: '31–60',
  D61_90: '61–90',
  D90_PLUS: '90+',
}

// Current is the healthy part of the book; the four overdue bands are
// one hue darkening, so "worse" reads without the legend. 31–60 and
// 61–90 used to be the same clay — two bands nobody could tell apart.
const BUCKET_COLOUR: Record<Bucket, string> = {
  CURRENT: AGE_BANDS[0],
  D1_30: AGE_BANDS[1],
  D31_60: AGE_BANDS[2],
  D61_90: AGE_BANDS[3],
  D90_PLUS: AGE_BANDS[4],
}

const SETTLEMENT_CHIP: Record<string, { chip: string; word: string }> = {
  SETTLED: { chip: 'chip--verified', word: 'settled' },
  OUTSTANDING: { chip: 'chip--passive', word: 'unpaid' },
  PART_PAID: { chip: 'chip--action', word: 'part paid' },
  SHORT_PAID: { chip: 'chip--attention', word: 'short paid' },
  OVERPAID: { chip: 'chip--attention', word: 'overpaid' },
}

const CREDIT_CHIP: Record<string, { chip: string; word: string }> = {
  NO_LIMIT_SET: { chip: 'chip--passive', word: 'no limit set' },
  WITHIN: { chip: 'chip--verified', word: 'within limit' },
  APPROACHING: { chip: 'chip--attention', word: 'near limit' },
  BREACHED: { chip: 'chip--attention', word: 'over limit' },
}

type Tab =
  | 'customers' | 'invoices' | 'disputes' | 'unapplied' | 'reminders' | 'collections'

const TABS: { key: Tab; label: string }[] = [
  { key: 'customers', label: 'By customer' },
  { key: 'invoices', label: 'Bills' },
  { key: 'disputes', label: 'Arguments' },
  { key: 'unapplied', label: 'Cash we cannot place' },
  { key: 'reminders', label: 'What to send' },
  { key: 'collections', label: 'Past the ladder' },
]

export default function ArPage() {
  const { company, roleName, loading: sessionLoading } = useSession()
  // The section of the reader's own menu, read off the identity the
  // sidebar is drawn from; null while unknown, and then nothing is drawn.
  const section = usePageSection('/dashboard/ar')
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [denied, setDenied] = useState<string | null>(null)
  const [currency, setCurrency] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('customers')

  useEffect(() => {
    fetch('/api/ar')
      .then(async (r) => {
        const b = await r.json()
        if (r.status === 403) {
          setDenied(refusalOf(r.status, b))
          return
        }
        if (!r.ok) throw new Error(b.error?.message ?? `HTTP ${r.status}`)
        setData(b.data)
        setCurrency(b.data.currencies[0]?.currency ?? null)
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  const book = useMemo(
    () => data?.currencies?.find((c: any) => c.currency === currency) ?? null,
    [data, currency]
  )

  // Money pages wait (sign-up walk, round three, #17): until the session
  // says whose company this is, no direction word, no tab, no figure.
  if (!company) {
    return sessionLoading ? <LoadingState /> : <RefusedState says="These are a company’s books, and you are not signed in at a company." />
  }
  // Refused: the sentence and nothing else — no tile, no zero, no tab
  // (sign-up walk, round four, #5).
  const refused = refusedRead(denied, { what: 'Accounts receivable', kind: company.kind, company: company.name })
  if (refused) {
    return <RefusedState says={refused} />
  }
  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-6">
      {/* The section of the reader's own menu, and none until the session
          says whose menu it is. "Operate" was written in, a supplier's
          word on every reader's page. */}
      <PageHead
        eyebrow={section}
        title="Accounts receivable (AR)"
        actions={roleName === 'Owner' ? <IconAction icon="settings" label="Who pays each client’s fee" href="/dashboard/ar/client-fee" /> : undefined}
        subtitle={<>
          Aged from the day each bill fell due, so a client on sixty-day terms is
          not shown as late on day forty-five. A part payment is chased for the
          balance. A short payment is a question for a person, not arrears.
        </>}
      />


      {/* ── Loading ────────────────────────────────────────────────── */}
      {loading && !denied && <LoadingState says="Reading what has been billed…" />}

      {/* ── Error ──────────────────────────────────────────────────── */}
      {error && (
        <ErrorState says={<>
          {error}
          <span className="mt-2 block text-etyme-muted">
            Nothing is shown rather than something approximate — a wrong receivable is
            worse than none.
          </span>
        </>} />
      )}

      {/* ── Empty ──────────────────────────────────────────────────── */}
      {!loading && !error && !denied && data?.source === 'NONE' && (
        <EmptyState says={data.note} />
      )}

      {/* ── To send: raised or drafted and never sent, so owed by nobody
          yet. Never aged and never chased; listed apart (2026-11-02). ── */}
      {!loading && !error && !denied && (data?.toSend?.length ?? 0) > 0 && (
        <div className="panel">
          <Lbl>To send</Lbl>
          <p className="mt-1 text-[12px] text-etyme-muted">
            Nobody owes a bill until it is sent, so these are not aged or chased. Send each from its page.
          </p>
          <ul className="mt-2 divide-y divide-etyme-rule">
            {data.toSend.map((t: { id: string; number: string; word: string; customerName: string; currency: string; totalMinor: number }) => (
              <li key={t.id} className="flex items-baseline justify-between gap-3 py-1.5">
                <span className="text-[13px] text-etyme-ink">
                  <a href={`/dashboard/invoices/${t.id}`} className="text-etyme-action hover:underline">Bill {t.number}</a>
                  <span className="text-etyme-muted"> · {t.customerName} · {t.word}</span>
                </span>
                <span className="text-[13px] tabular-nums text-etyme-ink shrink-0">{amount(t.totalMinor, t.currency)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ── Partial — what could not be counted ────────────────────── */}
      {!loading && data?.gaps?.length > 0 && data.source !== 'NONE' && (
        <div className="panel" style={{ borderColor: 'var(--color-attention)' }}>
          <Lbl>What this screen cannot yet see</Lbl>
          <ul className="mt-2 space-y-1">
            {data.gaps.map((g: string, i: number) => (
              <li key={i} className="text-[13px] text-etyme-muted">
                — {g}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ── Currency ───────────────────────────────────────────────── */}
      {data?.currencies?.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="stat-label">Books</span>
          {data.currencies.map((c: any) => (
            <button
              key={c.currency}
              onClick={() => setCurrency(c.currency)}
              className={`chip ${c.currency === currency ? 'chip--action' : 'chip--passive'}`}
            >
              {c.currency} · {compact(c.outstandingMinor, c.currency)}
            </button>
          ))}
          <span className="text-[11px] text-etyme-faint">
            Never added together — one book per currency.
          </span>
        </div>
      )}

      {book && (
        <>
          <StatRow book={book} />
          <AgeingBar book={book} />

          <FilterChips<Tab>
            label="Accounts receivable views"
            options={TABS.map((t) => ({ key: t.key, label: t.label, count: countFor(t.key, book) }))}
            value={tab}
            onChange={setTab}
          />

          {tab === 'customers' && <Customers book={book} />}
          {tab === 'invoices' && <Invoices book={book} />}
          {tab === 'disputes' && <Disputes book={book} />}
          {tab === 'unapplied' && <Unapplied book={book} />}
          {tab === 'reminders' && <Reminders book={book} />}
          {tab === 'collections' && <Collections />}
        </>
      )}
    </div>
  )
}

function countFor(tab: Tab, book: any): number {
  switch (tab) {
    case 'customers': return book.customers.length
    case 'invoices': return book.invoices.length
    case 'disputes': return book.disputes.length
    case 'unapplied':
      return book.unapplied.length + book.unreconciled.length + (book.orphanReceipts?.length ?? 0)
    case 'reminders': return book.dunning.send.length
    // Loaded on its own, so the count is not known until the tab opens.
    case 'collections': return 0
  }
}

// ── The five numbers ─────────────────────────────────────────────────

function StatRow({ book }: { book: any }) {
  const ccy = book.currency
  const ninety = book.buckets.D90_PLUS.minor

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      <Stat label="Owed to us" value={compact(book.outstandingMinor, ccy)} />
      <Stat
        label="Past due"
        value={compact(book.overdueMinor, ccy)}
        tone={book.overdueMinor > 0 ? 'attention' : 'default'}
      />
      <Stat
        label="Over 90 days"
        value={compact(ninety, ccy)}
        tone={ninety > 0 ? 'attention' : 'default'}
        sub={`${book.buckets.D90_PLUS.count} bill${book.buckets.D90_PLUS.count === 1 ? '' : 's'}`}
      />
      <Stat label="Days to get paid" value={book.dso.days == null ? null : book.dso.days} sub={book.dso.says} />
      {book.unappliedMinor > 0 && (
        <Stat label="Cash we cannot place" value={compact(book.unappliedMinor, ccy)} tone="attention" />
      )}
    </div>
  )
}

function AgeingBar({ book }: { book: any }) {
  const total = book.outstandingMinor
  if (total <= 0) return null
  const order: Bucket[] = ['CURRENT', 'D1_30', 'D31_60', 'D61_90', 'D90_PLUS']

  return (
    <div>
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-etyme-canvas">
        {(() => {
          const shown = order.filter((b) => book.buckets[b].minor / total > 0)
          return shown.map((b, i) => (
            <div
              key={b}
              title={`${BUCKET_LABEL[b]} — ${amount(book.buckets[b].minor, book.currency)}`}
              style={segmentStyle(book.buckets[b].minor / total, BUCKET_COLOUR[b], i === shown.length - 1)}
            />
          ))
        })()}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1">
        {order.map((b) => (
          <span key={b} className="flex items-baseline gap-1.5 text-[11px] text-etyme-muted">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ background: BUCKET_COLOUR[b] }}
            />
            {BUCKET_LABEL[b]}
            <span className="tabular-nums text-etyme-ink">
              {compact(book.buckets[b].minor, book.currency)}
            </span>
          </span>
        ))}
      </div>
    </div>
  )
}

// ── By customer ──────────────────────────────────────────────────────

function Customers({ book }: { book: any }) {
  const ccy = book.currency

  const columns: Column<any>[] = [
    {
      key: 'customerName',
      label: 'Customer',
      render: (r) => (
        <div>
          <span className="font-medium text-etyme-ink">{r.customerName}</span>
          <p className="mt-0.5 max-w-[46ch] text-[11px] text-etyme-faint">{r.says}</p>
        </div>
      ),
    },
    {
      key: 'outstandingMinor',
      label: 'Owed',
      align: 'right',
      sortValue: (r) => r.outstandingMinor,
      render: (r) => (
        <span className="tabular-nums">{compact(r.outstandingMinor, ccy)}</span>
      ),
    },
    {
      key: 'overdueMinor',
      label: 'Past due',
      align: 'right',
      sortValue: (r) => r.overdueMinor,
      render: (r) => (
        <span
          className="tabular-nums"
          style={{ color: r.overdueMinor > 0 ? 'var(--color-attention)' : undefined }}
        >
          {compact(r.overdueMinor, ccy)}
        </span>
      ),
    },
    {
      key: 'oldestDaysOverdue',
      label: 'Oldest',
      align: 'right',
      sortValue: (r) => r.oldestDaysOverdue ?? -1,
      render: (r) => (
        <span className="tabular-nums">
          {r.oldestDaysOverdue == null ? '—' : `${r.oldestDaysOverdue}d`}
        </span>
      ),
    },
    {
      key: 'concentration',
      label: 'Shape',
      render: (r) =>
        r.concentration === 'NOTHING_OVERDUE' ? (
          <span className="text-etyme-faint">—</span>
        ) : (
          <span
            className={`chip ${r.concentration === 'ONE_BIG_INVOICE' ? 'chip--attention' : 'chip--passive'}`}
          >
            {r.concentration === 'ONE_BIG_INVOICE'
              ? `one bill · ${Math.round((r.largestShareBps ?? 0) / 100)}%`
              : r.concentration === 'SPREAD_THIN'
                ? `${r.overdueCount} small`
                : `${r.overdueCount} mixed`}
          </span>
        ),
    },
    {
      key: 'exposure',
      label: 'Exposed',
      align: 'right',
      sortValue: (r) => r.exposure.minor,
      hideOnMobile: true,
      render: (r) => (
        <div>
          <span className="tabular-nums">{compact(r.exposure.minor, ccy)}</span>
          {!r.exposure.complete && (
            <span className="ml-1 text-[11px] text-etyme-faint">at least</span>
          )}
          <p className="mt-0.5 text-[11px] text-etyme-faint">
            {r.running} running · {compact(r.exposure.parts[2]?.minor ?? 0, ccy)} committed
          </p>
        </div>
      ),
    },
    {
      key: 'lastChased',
      label: 'Last chased',
      hideOnMobile: true,
      sortValue: (r) => (r.lastChased ? new Date(r.lastChased.sentAt).getTime() : 0),
      render: (r) =>
        r.lastChased ? (
          <div>
            <span className="text-[13px] text-etyme-ink">
              {STEP_WORD[r.lastChased.step] ?? r.lastChased.step}
            </span>
            <p className="mt-0.5 text-[11px] tabular-nums text-etyme-faint">
              {new Date(r.lastChased.sentAt).toISOString().slice(0, 10)}
            </p>
          </div>
        ) : (
          <span className="text-[11px] text-etyme-faint">never</span>
        ),
    },
    {
      key: 'credit',
      label: 'Limit',
      hideOnMobile: true,
      sortValue: (r) => r.credit.outcome,
      render: (r) => {
        const c = CREDIT_CHIP[r.credit.outcome] ?? CREDIT_CHIP.NO_LIMIT_SET
        return (
          <div>
            <span className={`chip ${c.chip}`}>{c.word}</span>
            {r.credit.limitMinor != null && (
              <p className="mt-0.5 text-[11px] tabular-nums text-etyme-faint">
                {compact(r.credit.limitMinor, ccy)}
                {r.credit.usedBps != null && ` · ${Math.round(r.credit.usedBps / 100)}% used`}
              </p>
            )}
            {r.credit.stale && (
              <p className="mt-0.5 text-[11px] text-etyme-attention">out of date</p>
            )}
          </div>
        )
      },
    },
  ]

  return (
    <div className="space-y-3">
      <h2 className="text-[15px] font-semibold text-etyme-ink">
        {book.customers.length} {book.customers.length === 1 ? 'customer' : 'customers'} by exposure
        <span className="ml-2 text-[12px] font-normal text-etyme-muted">unpaid + unbilled + committed</span>
      </h2>
      <ListSurface
        columns={columns}
        data={book.customers}
        rowKey={(r) => r.customerId}
        searchPlaceholder="Search customers…"
        searchFilter={(r, q) => r.customerName.toLowerCase().includes(q)}
        emptyMessage="Nobody owes us anything."
        exportName="money-owed-by-customer"
        defaultPageSize={20}
      />
    </div>
  )
}

// ── Invoices ─────────────────────────────────────────────────────────

function Invoices({ book }: { book: any }) {
  const ccy = book.currency

  const columns: Column<any>[] = [
    {
      key: 'number',
      label: 'Bill #',
      render: (r) => (
        <div>
          <span className="font-medium text-etyme-ink">{r.number}</span>
          {r.billedVia && (
            <p className="mt-0.5 text-[11px] text-etyme-faint">billed via {r.billedVia}</p>
          )}
        </div>
      ),
    },
    { key: 'customerName', label: 'Customer' },
    {
      key: 'dueAt',
      label: 'Due',
      sortValue: (r) => new Date(r.dueAt).getTime(),
      render: (r) => (
        <span className="tabular-nums text-etyme-muted">
          {new Date(r.dueAt).toISOString().slice(0, 10)}
        </span>
      ),
    },
    {
      key: 'daysOverdue',
      label: 'Age',
      align: 'right',
      sortValue: (r) => r.daysOverdue,
      render: (r) => (
        <span
          className="tabular-nums"
          style={{
            color:
              r.daysOverdue > 60
                ? 'var(--color-attention)'
                : r.daysOverdue > 0
                  ? 'var(--color-ink)'
                  : 'var(--color-faint)',
          }}
        >
          {r.daysOverdue > 0 ? `${r.daysOverdue}d` : BUCKET_LABEL.CURRENT}
        </span>
      ),
    },
    {
      key: 'totalMinor',
      label: 'Billed',
      align: 'right',
      sortValue: (r) => r.totalMinor,
      render: (r) => <span className="tabular-nums">{compact(r.totalMinor, ccy)}</span>,
    },
    {
      key: 'paidMinor',
      label: 'Received',
      align: 'right',
      sortValue: (r) => r.paidMinor,
      render: (r) => (
        <span className="tabular-nums text-etyme-muted">{compact(r.paidMinor, ccy)}</span>
      ),
    },
    {
      key: 'outstandingMinor',
      label: 'Still owed',
      align: 'right',
      sortValue: (r) => r.outstandingMinor,
      render: (r) => (
        <span
          className="tabular-nums"
          style={{ color: r.daysOverdue > 0 && r.outstandingMinor > 0 ? 'var(--color-attention)' : undefined }}
        >
          {compact(r.outstandingMinor, ccy)}
        </span>
      ),
    },
    {
      key: 'settlement',
      label: 'Standing',
      render: (r) => {
        const s = SETTLEMENT_CHIP[r.settlement] ?? SETTLEMENT_CHIP.OUTSTANDING
        return (
          <span className="flex flex-wrap items-center gap-1">
            <span className={`chip ${s.chip}`}>{s.word}</span>
            {r.receiptsDisagree && (
              <span className="chip chip--attention">receipts differ</span>
            )}
          </span>
        )
      },
    },
  ]

  return (
    <ListSurface
      columns={columns}
      data={book.invoices}
      rowKey={(r) => r.id}
      searchPlaceholder="Search bill number or customer…"
      searchFilter={(r, q) =>
        r.number.toLowerCase().includes(q) || r.customerName.toLowerCase().includes(q)
      }
      emptyMessage="No bills on the book."
      exportName="money-owed-by-invoice"
      defaultPageSize={50}
    />
  )
}

// ── Arguments: short payments and credit notes, in one list ──────────
//
// They are the same argument at two stages. A short payment is a client
// deciding not to pay part of an invoice; a credit note is us agreeing
// with them. A screen showing only one of the two lets somebody chase a
// client for money an account manager has already agreed to credit.

const CREDIT_REASON_WORD: Record<string, string> = {
  RATE_WRONG: 'wrong rate',
  HOURS_DISPUTED: 'hours not accepted',
  WORK_REJECTED: 'work rejected',
  DUPLICATE_BILLING: 'billed twice',
  GOODWILL: 'goodwill',
  CONTRACT_TERMS: 'a contract term',
  OTHER_SAY_WHY: 'something else',
}

function CreditNotes() {
  const [data, setData] = useState<any>(null)
  const [failed, setFailed] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/ar/credit-notes')
      .then(async (r) => {
        const b = await readJson(r)
        setData(b.data)
      })
      .catch((e) => setFailed(e.message))
  }, [])

  if (failed) {
    return (
      <div className="panel" style={{ borderColor: 'var(--color-attention)' }}>
        <p className="text-[13px] text-etyme-attention">{failed}</p>
      </div>
    )
  }
  if (!data) return null

  const credits: any[] = (data.rows ?? []).filter((r: any) => r.kind === 'CREDIT_NOTE')

  return (
    <div className="space-y-3">
      <div className="panel">
        <Lbl>What we have credited, and why</Lbl>
        <p className="mt-2 max-w-[70ch] text-[13px] text-etyme-ink">{data.says}</p>
        {data.byReason?.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 border-t border-etyme-rule pt-3">
            {data.byReason.map((r: any) => (
              <span key={r.code} className="text-[11px] text-etyme-muted">
                <span
                  className={`chip ${r.aboutHowWeBill ? 'chip--attention' : 'chip--passive'}`}
                >
                  {CREDIT_REASON_WORD[r.code] ?? r.code}
                </span>{' '}
                <span className="tabular-nums text-etyme-ink">{r.count}</span>
              </span>
            ))}
          </div>
        )}
        <p className="mt-2 text-[11px] text-etyme-faint">
          The clay ones say something about how we bill rather than about a client. A
          quarter of them is a contract-amendment process that is not working.
        </p>
      </div>

      {credits.map((c: any) => (
        <article key={`${c.invoiceId}-${c.reasonCode}-${c.amountMinor}`} className="panel">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <p className="text-[15px] font-semibold text-etyme-ink">
              {c.customerName} · {c.invoiceNumber}
            </p>
            <div className="flex items-center gap-2">
              <span className="chip chip--passive">
                {CREDIT_REASON_WORD[c.reasonCode] ?? c.reasonCode}
              </span>
              <span className="chip chip--attention tabular-nums">
                {compact(c.amountMinor, c.currency)} credited
              </span>
            </div>
          </div>
          <p className="mt-2 text-[13px] text-etyme-ink">{c.says}</p>
          <p className="mt-2 text-[11px] text-etyme-faint tabular-nums">{c.ageDays}d ago</p>
        </article>
      ))}
    </div>
  )
}

function Disputes({ book }: { book: any }) {
  if (book.disputes.length === 0) {
    return (
      <div className="space-y-4">
        <EmptyState says={<>
            Nobody has paid part of a bill and stopped. When somebody does, it appears
            here rather than in the reminder queue — a shortfall is a question about the
            bill, and a reminder answers a question nobody asked.
        </>} />
        <CreditNotes />
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-[13px] text-etyme-muted">
        Each of these was paid, deliberately, short. That is a query about something on
        the bill — a rate, an expense line, an hour somebody did not approve — and it
        is answered by a person. None of them are chased automatically.
      </p>
      <CreditNotes />
      {book.disputes.map((d: any) => (
        <article key={d.id} className="panel">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <p className="text-[15px] font-semibold text-etyme-ink">
              {d.customerName} · {d.number}
            </p>
            <span className="chip chip--attention tabular-nums">
              {compact(d.outstandingMinor, book.currency)} in question
            </span>
          </div>
          <p className="mt-2 text-[13px] text-etyme-ink">{d.says}</p>
          <div className="mt-3 flex flex-wrap gap-4 border-t border-etyme-rule pt-3 text-[11px] text-etyme-faint">
            <span className="tabular-nums">
              billed {amount(d.totalMinor, book.currency)}
            </span>
            <span className="tabular-nums">
              received {amount(d.paidMinor, book.currency)}
            </span>
            <span className="tabular-nums">{d.daysOverdue}d past due</span>
          </div>
        </article>
      ))}
    </div>
  )
}

// ── Cash we cannot place ─────────────────────────────────────────────

/**
 * A receipt nobody has placed, and the act of placing it.
 *
 * The three things on the row are the three things a person actually
 * matches by hand: who sent it, how much, and when it landed. Everything
 * else is decoration on a job that is done by recognizing a name.
 */
function OrphanReceipts({ book }: { book: any }) {
  const receipts: any[] = book.orphanReceipts ?? []
  // Placing a receipt records a payment, and the route refuses anybody
  // whose desk does not record one. The receipts stay on the page for
  // every reader; the act is offered only to the desk that does it.
  const session = useSession()
  const desk = payDesk({
    permissions: session.loading ? null : session.permissions,
    companyKind: session.company?.kind ?? null,
    companyName: session.company?.name ?? null,
    side: 'RECEIVABLE',
  })
  const [openId, setOpenId] = useState<string | null>(null)
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)

  if (receipts.length === 0) return null

  const invoicesById = new Map<string, any>(book.invoices.map((i: any) => [i.number, i]))

  async function place(paymentId: string) {
    const invoice = invoicesById.get(invoiceNumber.trim())
    if (!invoice) {
      setFailed(
        `No open bill numbered "${invoiceNumber.trim()}" in this book. A receipt is ` +
          `placed against a bill, not against a customer.`
      )
      return
    }
    setBusy(true)
    setFailed(null)
    try {
      const res = await fetch('/api/ar/payments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentId, invoiceId: invoice.id }),
      })
      const b = await readJson(res)
      setSaid(b.data.note)
      setOpenId(null)
      setInvoiceNumber('')
    } catch (e: any) {
      setFailed(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      <p className="max-w-[70ch] text-[13px] text-etyme-muted">
        {book.orphanSays ??
          'Money that arrived and was never keyed against a bill. It is not netted ' +
            'against what you are owed — until somebody says these are the same money, they ' +
            'are two separate facts.'}
      </p>

      {!desk.mayPay && desk.says && (
        <div className="panel">
          <p className="text-[13px] text-etyme-ink">{desk.says}</p>
        </div>
      )}

      {said && (
        <div className="panel" style={{ borderColor: 'var(--color-verified)' }}>
          <p className="text-[13px] text-etyme-ink">{said}</p>
          <p className="mt-1 text-[11px] text-etyme-faint">Reload to see the queue without it.</p>
        </div>
      )}
      {failed && (
        <div className="panel" style={{ borderColor: 'var(--color-attention)' }}>
          <p className="text-[13px] text-etyme-attention">{failed}</p>
        </div>
      )}

      {receipts.map((r) => (
        <article key={r.id} className="panel">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <p className="text-[15px] font-semibold text-etyme-ink">
              {r.payerName ?? 'Nobody said who sent it'}
            </p>
            <span className="chip chip--attention tabular-nums">
              {compact(r.amountMinor, book.currency)}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-4 text-[11px] text-etyme-faint">
            <span className="tabular-nums">
              landed {new Date(r.receivedAt).toISOString().slice(0, 10)}
            </span>
            {r.reference && <span>ref {r.reference}</span>}
            {desk.mayPay && (
            <button
              className="ml-auto text-[11px] underline"
              style={{ color: 'var(--color-action)' }}
              onClick={() => setOpenId(openId === r.id ? null : r.id)}
            >
              {openId === r.id ? 'Cancel' : 'Place it'}
            </button>
            )}
          </div>

          {desk.mayPay && openId === r.id && (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-etyme-rule pt-3">
              <input
                className="rounded border border-etyme-rule bg-etyme-surface px-2 py-1 text-[13px]"
                placeholder="Bill number"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
              />
              <button className="btn-primary" disabled={busy} onClick={() => place(r.id)}>
                {busy ? 'Placing…' : 'Place against this bill'}
              </button>
              <span className="text-[11px] text-etyme-faint">
                A receipt bigger than the balance is refused rather than absorbed — the
                excess would exist nowhere.
              </span>
            </div>
          )}
        </article>
      ))}
    </div>
  )
}

function Unapplied({ book }: { book: any }) {
  const nothing =
    book.unapplied.length === 0 &&
    book.unreconciled.length === 0 &&
    (book.orphanReceipts?.length ?? 0) === 0

  if (nothing) {
    return (
      <div className="panel">
        <p className="text-[13px] text-etyme-muted">
          Every receipt matches something owed. When one does not — money arrives beyond
          a bill total, or the receipts and the bill header disagree — it appears
          here. It is money we hold and cannot count, and most systems never show it.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <OrphanReceipts book={book} />

      {book.unapplied.length > 0 && (
        <div className="space-y-3">
          <p className="text-[13px] text-etyme-muted">
            More arrived than was asked for. Until somebody says what the excess was for,
            it cannot be counted as revenue and cannot be set against anything.
          </p>
          {book.unapplied.map((u: any) => (
            <article key={u.id} className="panel">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <p className="text-[15px] font-semibold text-etyme-ink">
                  {u.customerName} · {u.number}
                </p>
                <span className="chip chip--attention tabular-nums">
                  {compact(u.unappliedMinor, book.currency)} unplaced
                </span>
              </div>
              <p className="mt-2 text-[13px] text-etyme-ink">{u.says}</p>
              {u.lastPaymentAt && (
                <p className="mt-2 text-[11px] text-etyme-faint">
                  last receipt {new Date(u.lastPaymentAt).toISOString().slice(0, 10)}
                </p>
              )}
            </article>
          ))}
        </div>
      )}

      {book.unreconciled.length > 0 && (
        <div className="space-y-3">
          <p className="text-[13px] text-etyme-muted">
            The receipts and the bill header disagree. One of the two is wrong and
            neither should be trusted until somebody looks.
          </p>
          {book.unreconciled.map((u: any) => (
            <article key={u.id} className="panel">
              <p className="text-[15px] font-semibold text-etyme-ink">
                {u.customerName} · {u.number}
              </p>
              <div className="mt-2 flex flex-wrap gap-4 text-[13px] text-etyme-muted">
                <span className="tabular-nums">
                  header says {amount(u.paidMinor, book.currency)}
                </span>
                <span className="tabular-nums">
                  receipts add to {amount(u.receiptsMinor, book.currency)}
                </span>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}

// ── The ladder ───────────────────────────────────────────────────────

const STEP_WORD: Record<string, string> = {
  COURTESY: 'courtesy note',
  FIRST: 'first reminder',
  SECOND: 'second reminder',
  FINAL: 'final notice',
  ESCALATED: 'hand to a person',
}

function Reminders({ book }: { book: any }) {
  const { send, silent } = book.dunning
  const quiet = silent.filter((s: any) =>
    ['IN_DISPUTE', 'WITH_A_PERSON', 'NOT_WORTH_A_LETTER'].includes(s.reason)
  )

  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)

  async function raise(clientCompanyId?: string) {
    setSending(true)
    setFailed(null)
    try {
      const res = await fetch('/api/ar/dunning', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(clientCompanyId ? { clientCompanyId } : {}),
      })
      const body = await readJson(res)
      setResult(body.data.note)
    } catch (e: any) {
      setFailed(e.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="space-y-4">
      <p className="max-w-[70ch] text-[13px] text-etyme-muted">
        Four letters and then a person. One message per customer listing every bill,
        never one message per bill — eight emails on the same morning is not eight
        times the pressure, it is one filter rule. Past sixty days nothing automated
        goes out at all.
      </p>

      {send.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn-primary" disabled={sending} onClick={() => raise()}>
            {sending ? 'Recording…' : `Send all ${send.length}`}
          </button>
          <span className="text-[11px] text-etyme-faint">
            Each letter is recorded, so the same rung will not go out again while an
            bill it named is still open.
          </span>
        </div>
      )}

      {result && (
        <div className="panel" style={{ borderColor: 'var(--color-verified)' }}>
          <p className="text-[13px] text-etyme-ink">{result}</p>
          <p className="mt-1 text-[11px] text-etyme-faint">
            Reload to see the ladder with these suppressed.
          </p>
        </div>
      )}

      {failed && (
        <div className="panel" style={{ borderColor: 'var(--color-attention)' }}>
          <p className="text-[13px] text-etyme-attention">{failed}</p>
        </div>
      )}

      {send.length === 0 && (
        <EmptyState says={<>
            Nothing is due to be said today. Where a rung has already gone for this run of
            arrears it stays quiet until the next one falls due — repeating it is how a
            client learns to filter us.
        </>} />
      )}

      {send.map((a: any) => (
        <article
          key={a.customerId}
          className="panel"
          style={!a.automated ? { borderColor: 'var(--color-attention)' } : undefined}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <p className="text-[15px] font-semibold text-etyme-ink">{a.customerName}</p>
            <div className="flex items-center gap-2">
              <span className={`chip ${a.automated ? 'chip--action' : 'chip--attention'}`}>
                {STEP_WORD[a.step] ?? a.step}
              </span>
              <span className="chip chip--passive tabular-nums">
                {compact(a.amountMinor, a.currency)}
              </span>
            </div>
          </div>

          <p className="mt-2 text-[13px] text-etyme-ink">{a.says}</p>
          <p className="mt-1 text-[13px] text-etyme-muted">{a.why}</p>

          <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-etyme-rule pt-3 text-[11px] text-etyme-faint">
            <span>{a.subject}</span>
            <span className="tabular-nums">
              {a.invoiceNumbers.slice(0, 6).join(', ')}
              {a.invoiceNumbers.length > 6 ? ` +${a.invoiceNumbers.length - 6} more` : ''}
            </span>
            <span className="tabular-nums">oldest {a.maxDaysOverdue}d</span>
            {a.automated && (
              <button
                className="ml-auto text-[11px] underline"
                style={{ color: 'var(--color-action)' }}
                disabled={sending}
                onClick={() => raise(a.customerId)}
              >
                Send this one
              </button>
            )}
          </div>
        </article>
      ))}

      {quiet.length > 0 && (
        <div className="panel">
          <Lbl>Deliberately said nothing to</Lbl>
          <ul className="mt-2 space-y-2">
            {quiet.map((s: any) => (
              <li key={s.customerId} className="text-[13px]">
                <span className="text-etyme-ink">{s.customerName}</span>{' '}
                <span className="text-etyme-muted">— {s.says}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

// ── Past the ladder ──────────────────────────────────────────────────
//
// The dunning ladder above stops after four letters and hands to a
// person. In most systems that is where the trail ends: the debt reaches
// the end of an automated process, nobody takes it, and it ages quietly.
//
// This tab is that state made visible. Every case has a stage, a next
// move in the imperative, and — where the arithmetic says so — a
// recommendation to stop working, which is a recommendation and never an
// action. There are people on site.

const STAGE_CHIP: Record<string, { chip: string; word: string }> = {
  IN_LADDER: { chip: 'chip--passive', word: 'still in the ladder' },
  UNOWNED: { chip: 'chip--attention', word: 'nobody owns it' },
  OWNED: { chip: 'chip--action', word: 'owned' },
  PROMISED: { chip: 'chip--verified', word: 'promised' },
  PROMISE_BROKEN: { chip: 'chip--attention', word: 'promise broken' },
  STOP_WORK_ADVISED: { chip: 'chip--attention', word: 'stop-work advised' },
  PLACED: { chip: 'chip--passive', word: 'placed' },
  WRITTEN_OFF: { chip: 'chip--passive', word: 'written off' },
}

function Collections() {
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  // The case whose write-off form is open, by customer.
  const [writingOff, setWritingOff] = useState<string | null>(null)
  const [said, setSaid] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/ar/collections')
      .then(async (r) => {
        const b = await readJson(r)
        setData(b.data)
      })
      .catch((e) => setFailed(e.message))
      .finally(() => setLoading(false))
  }, [])

  async function act(c: any, step: string, extra: Record<string, unknown> = {}) {
    setFailed(null)
    const refused = await recordStep(c, step, extra)
    if (refused) setFailed(refused)
  }

  /** Records a step; null on success, else the route's own sentence, for whoever drew the form. */
  async function recordStep(c: any, step: string, extra: Record<string, unknown> = {}): Promise<string | null> {
    setBusy(`${c.customerId}:${step}`)
    try {
      const res = await fetch('/api/ar/collections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          step,
          clientCompanyId: c.customerId,
          invoiceIds: c.invoices.map((i: any) => i.id),
          ...extra,
        }),
      })
      const b = await readJson(res)
      setSaid(b.data.note)
      return null
    } catch (e: any) {
      return e.message
    } finally {
      setBusy(null)
    }
  }

  if (loading) {
    return (
      <LoadingState says="Reading what is past the ladder…" />
    )
  }

  const cases: any[] = data?.cases ?? []

  return (
    <div className="space-y-4">
      <p className="max-w-[70ch] text-[13px] text-etyme-muted">{data?.note}</p>

      {data?.gaps?.length > 0 && (
        <div className="panel" style={{ borderColor: 'var(--color-attention)' }}>
          <Lbl>What this cannot do yet</Lbl>
          <ul className="mt-2 space-y-1">
            {data.gaps.map((g: string, i: number) => (
              <li key={i} className="text-[13px] text-etyme-muted">— {g}</li>
            ))}
          </ul>
        </div>
      )}

      {said && (
        <div className="panel" style={{ borderColor: 'var(--color-verified)' }}>
          <p className="text-[13px] text-etyme-ink">{said}</p>
        </div>
      )}
      {failed && (
        <div className="panel" style={{ borderColor: 'var(--color-attention)' }}>
          <p className="text-[13px] text-etyme-attention">{failed}</p>
        </div>
      )}

      {cases.length === 0 && (
        <EmptyState says={<>
            Nothing has run out of ladder. Every overdue account still has an automated
            rung left, which is where a debt should be.
        </>} />
      )}

      {cases.map((c) => {
        const chip = STAGE_CHIP[c.verdict.stage] ?? STAGE_CHIP.IN_LADDER
        return (
          <article
            key={`${c.customerId}-${c.currency}`}
            className="panel"
            style={
              c.verdict.recommendStopWork ? { borderColor: 'var(--color-attention)' } : undefined
            }
          >
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <p className="text-[15px] font-semibold text-etyme-ink">{c.customerName}</p>
              <div className="flex items-center gap-2">
                <span className={`chip ${chip.chip}`}>{chip.word}</span>
                <span className="chip chip--passive tabular-nums">
                  {compact(c.overdueMinor, c.currency)} overdue
                </span>
              </div>
            </div>

            <p className="mt-2 text-[15px] text-etyme-ink">{c.verdict.action}</p>
            <p className="mt-1 max-w-[74ch] text-[13px] text-etyme-muted">{c.verdict.says}</p>

            <div className="mt-3 flex flex-wrap gap-4 border-t border-etyme-rule pt-3 text-[11px] text-etyme-faint">
              <span className="tabular-nums">oldest {c.oldestDaysOverdue}d</span>
              <span className="tabular-nums">
                {compact(c.exposureMinor, c.currency)} at stake in all
              </span>
              {c.disputedMinor > 0 && (
                <span className="tabular-nums">
                  {compact(c.disputedMinor, c.currency)} in dispute
                </span>
              )}
              <span>{c.ownerName ? `owned by ${c.ownerName}` : 'no owner'}</span>
            </div>

            <p className="mt-2 text-[11px] text-etyme-faint">{c.factorable.says}</p>

            <div className="mt-3 flex flex-wrap items-center gap-3">
              {!c.ownerName && (
                <button
                  className="btn-primary"
                  disabled={busy != null}
                  onClick={() => act(c, 'OWNER_ASSIGNED')}
                >
                  Take this on
                </button>
              )}
              {c.verdict.recommendStopWork && (
                <button
                  className="text-[13px] underline"
                  style={{ color: 'var(--color-attention)' }}
                  disabled={busy != null}
                  onClick={() => act(c, 'STOP_WORK_ADVISED')}
                >
                  Record the stop-work recommendation
                </button>
              )}
              {c.factorable.ok && (
                <button
                  className="text-[13px] underline"
                  style={{ color: 'var(--color-action)' }}
                  disabled={busy != null}
                  onClick={() => act(c, 'FACTORED')}
                >
                  Record it as sold to a factor
                </button>
              )}
              {writingOff !== c.customerId && (
                <button
                  className="text-[13px] underline text-etyme-muted"
                  disabled={busy != null}
                  onClick={() => setWritingOff(c.customerId)}
                >
                  Write it off
                </button>
              )}
            </div>
            {/* The reason picked from the route's own list and the sentence
                typed on the page, never in a browser prompt (the screen
                walk, 2026-11-02); a refusal is said under the field. */}
            {writingOff === c.customerId && (
              <WriteOffForm
                customerName={c.customerName}
                reasons={(data?.writeOffReasons ?? []) as { code: string; label: string }[]}
                onSend={(reason, note) => recordStep(c, 'WRITTEN_OFF', writeOffBody({ reason, note, amountCents: c.overdueMinor }))}
                onCancel={() => setWritingOff(null)}
              />
            )}
          </article>
        )
      })}
    </div>
  )
}
