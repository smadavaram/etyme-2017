'use client'

import { HelpTip, gapBadge } from '@/components/help-tip'
import { stillToPay } from '@/lib/money/paid-beyond-total'
import { OwnerGateLine } from '@/components/owner-gate-line'
import { readJson } from '@/lib/read-response'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ListSurface, type Column } from '@/components/list-surface'
import { EmptyState, ErrorState, FilterChips, Lbl, LoadingState, PageHead, RefusedState, Stat } from '@/components/ui'
import { compact, amount } from '@/lib/money-display'
import { CHECK_NAME, CHECK_PHRASE, type MatchCode } from '@/lib/three-way-match'
import { booksFrom, booksHref, otherBooks, switchLabel, BOOKS_PARAM, type Books } from '@/lib/money/books-view'
import { receiptsLink, AP_PAGE } from '@/lib/money/ap-words'
import { pageFraming } from '@/lib/page-framing'
import { sidebarPropsFrom } from '@/components/shell/sidebar-props'
import { usePageSection } from '@/components/page-section'
import { useSession } from '@/components/session-provider'
import { refusalOf, refusedRead } from '@/lib/money/refused-read'
import { runDesk, type RunDeskVerdict } from '@/lib/money/pay-desk'
import { Receipts } from './receipts'
import { DownloadRunFile, DownloadReceiptLines, ReceiptLineStates, AnswerFromYourSystem, ConfirmRunPaid, MarkRunPaid, RunConfirmSummary } from './payment-run-file'
import type { ConfirmSummary } from '@/lib/money/run-confirm'
import { formatDay } from '@/lib/format-date'
import { useSecondCheck, askedFor } from '@/components/step-up/second-check-dialog'

/**
 * Accounts payable.
 *
 * ── Why this screen is not "accounts payable" ────────────────────────
 *
 * An AP screen is a list of bills to pay, and every accounting package
 * already has one. This is the other question, and nothing has it: a
 * client pays us at day 75 against sixty-day terms, we pay our sub at
 * day 30 from receipt of the bill, and the difference is forty-five days
 * of our own cash funding somebody else's work. Nobody invoices us for
 * that and no report shows it, because every party in a chain can see
 * its own hop and nothing else.
 *
 * So the screen leads with the comparison rather than the list. Days to
 * be paid beside days to pay, and then the chains underneath.
 *
 * ── A decision surface at the top, a working surface below ───────────
 *
 * The float figures are a decision surface: three numbers, prose, and a
 * sentence saying which way the money runs. Somebody reads it, decides
 * whether to renegotiate terms, and leaves.
 *
 * The hops are a working surface: dense, sortable, searchable, one row
 * per obligation. Somebody finds the supplier they were arguing about
 * and gets off the screen.
 */

type Tab = 'chains' | 'receipts' | 'hops' | 'clause' | 'exceptions' | 'runs'

const TABS: { key: Tab; label: string }[] = [
  { key: 'chains', label: 'Accounts payable' },
  { key: 'receipts', label: 'Invoice receipts' },
  { key: 'hops', label: 'Every hop' },
  { key: 'clause', label: 'Pay when paid' },
  { key: 'exceptions', label: 'Invoice receipts that did not match' },
  { key: 'runs', label: 'Payment runs' },
]

const STATE_CHIP: Record<string, { chip: string; word: string }> = {
  SETTLED: { chip: 'chip--verified', word: 'settled' },
  OUTSTANDING: { chip: 'chip--passive', word: 'open' },
  UNKNOWABLE: { chip: 'chip--attention', word: 'no dates' },
}

export default function ApPage() {
  const router = useRouter()
  const session = useSession()
  const { company } = session
  // The section of the reader's own menu, read off the identity the
  // sidebar is drawn from; null while unknown, and then nothing is drawn.
  const section = usePageSection('/dashboard/ap')
  const searchParams = useSearchParams()
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [denied, setDenied] = useState<string | null>(null)
  const [currency, setCurrency] = useState<string | null>(null)
  // The chosen view is in the address too, so a reload after a Save opens
  // the same view and the saved record is still in sight (walk-invoice-receipt,
  // 2026-12-10).
  const viewParam = searchParams.get('view')
  const [chosen, setTabState] = useState<Tab | null>(TABS.some((t) => t.key === viewParam) ? (viewParam as Tab) : null)
  const setTab = useCallback((next: Tab) => {
    setTabState(next)
    const q = new URLSearchParams(window.location.search)
    q.set('view', next)
    window.history.replaceState(null, '', `${window.location.pathname}?${q.toString()}`)
  }, [])
  // A receipt opened from the exception queue, shown in Invoice receipts.
  const [focus, setFocus] = useState<string | null>(null)
  const openReceipt = useCallback((id: string) => { setFocus(id); setTab('receipts') }, [setTab])
  // A program office running somebody else's program opens on that
  // program's payables. This is the way back to its own — and it is in
  // the URL, not in React state, so a
  // refresh keeps the choice and a link says what it opens.
  const books = booksFrom(searchParams.get(BOOKS_PARAM))
  const ownBooks = books === 'own'
  const readInstead = useCallback(
    (next: Books) => router.replace(booksHref('/dashboard/ap', next) as any, { scroll: false }),
    [router]
  )

  useEffect(() => {
    setLoading(true)
    fetch(booksHref('/api/ap', books))
      .then(async (r) => {
        const b = await r.json()
        if (r.status === 403) {
          setDenied(refusalOf(r.status, b))
          return
        }
        if (!r.ok) throw new Error(b.error?.message ?? `HTTP ${r.status}`)
        setData(b.data)
        setCurrency(b.data.currencies?.[0]?.currency ?? null)
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [books])

  const book = useMemo(
    () => data?.currencies?.find((c: any) => c.currency === currency) ?? null,
    [data, currency]
  )
  // Without a book, the views that read one are not offered; the invoice
  // receipts list is already drawn above, so it is not offered twice.
  const shownTabs = book ? TABS : TABS.filter((t) => t.key === 'exceptions' || t.key === 'runs')
  // Nothing chosen: a role that may not see the chains opens on its invoice
  // receipts, never on a view that only says it is withheld, so a receipt
  // just recorded is in sight after a reload (walk-invoice-receipt, 2026-12-10).
  const tab: Tab = chosen ?? (data && data.bothSides === false ? 'receipts' : 'chains')
  const shownTab: Tab = shownTabs.some((t) => t.key === tab) ? tab : shownTabs[0].key

  // Money pages wait (sign-up walk, round three, #17): until the session
  // says whose company this is, no direction word, no tab, no figure.
  if (!company) {
    return session.loading ? <LoadingState /> : <RefusedState says="These are a company’s books, and you are not signed in at a company." />
  }
  // The heading is the reader's own menu link: a supplier's Invoice
  // receipts, a client's Invoice receipts link over its Accounts payable
  // tab, never a typed "Accounts payable" over a supplier's page (walk 5,
  // A4). The framing reads the seat, so a program office in a client's
  // program reads the client's words.
  const framing = pageFraming(company.kind, 'ap', data?.reading, sidebarPropsFrom(session))
  // Refused: the sentence and nothing else — no tile, no zero, no tab
  // (sign-up walk, round four, #5).
  const refused = refusedRead(denied, { what: framing.title, kind: company.kind, company: company.name })
  if (refused) {
    return <RefusedState says={refused} />
  }
  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-6">
      {/* The section of the reader's own menu: a client files AP under
          Money, and read "Operate" here over a page it reached from Money.
          No eyebrow until the session says whose menu it is, and none
          where the menu does not list the page — never a typed "Money". */}
      <PageHead
        eyebrow={framing.eyebrow || section}
        title={framing.title}
        subtitle={framing.subtitle}
      />

      <SeatBanner
        reading={data?.reading}
        books={books}
        onSwitch={readInstead}
      />

      {/* A company still waiting for a verified Owner pays nobody: said here,
          with its link, before anybody presses Pay on a receipt below. */}
      {data?.payWaits && (
        <div className="panel">
          <OwnerGateLine line={data.payWaits} />
        </div>
      )}


      {loading && !denied && <LoadingState says="Laying the hops end to end…" />}

      {error && (
        <ErrorState says={<>
          {error}
          <span className="mt-2 block text-etyme-muted">
            Nothing is shown rather than something approximate. A wrong figure is worse
            than none, because nobody audits a number that looks reasonable.
          </span>
        </>} />
      )}

      {!loading && !error && !denied && data?.source === 'SUPPLIER_INVOICES' && (
        <SupplierInvoices
          owed={data.supplierInvoices}
          note={data.note}
          link={linkAway(receiptsLink({ companyKind: company?.kind, seatedAtClient: !!data.reading?.inASeat }))}
        />
      )}

      {!loading && !error && !denied && !book && data && (data.source === 'SUPPLIER_INVOICES' || data.source === 'NONE') && (
        <div className="space-y-2">
          <h2 className="font-serif text-[18px] text-etyme-ink">Invoice receipts typed in</h2>
          <Receipts books={books} focus={focus} />
        </div>
      )}

      {/* Nothing recorded at all: the list above already says, for this
          kind of firm, where a receipt comes from (lib/money/receipts-empty).
          These two older lines spoke of sub-vendors and signed hours, untrue
          for a firm that buys from nobody (the founder's walk, 2026-11-15),
          so they are printed only where that list is not drawn. */}
      {!loading && !error && !denied && data?.source === 'NONE' && book && (
        <div className="panel flex items-center gap-2">
          <p className="text-[13px] text-etyme-ink">No invoice receipts yet.</p>
          <HelpTip label="Where invoice receipts come from">
            {data.supplierInvoices?.says ?? data.note} {data.supplierInvoices?.says ? data.note : null}
          </HelpTip>
        </div>
      )}

      {/* One badge; the gaps behind the "?" (decision 213). */}
      {!loading && data?.gaps?.length > 0 && data.source !== 'NONE' && (
        <div className="flex items-center gap-2">
          <span className="chip chip--attention">{gapBadge(data.gaps.length)}</span>
          <HelpTip label="What this screen cannot see">
            {data.gaps.map((g: string, i: number) => <span key={i} className="block">— {g}</span>)}
          </HelpTip>
        </div>
      )}

      {data?.currencies?.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="stat-label">Books</span>
          {data.currencies.map((c: any) => (
            <button
              key={c.currency}
              onClick={() => setCurrency(c.currency)}
              className={`chip ${c.currency === currency ? 'chip--action' : 'chip--passive'}`}
            >
              {c.currency} · {compact(c.payableMinor, c.currency)}
            </button>
          ))}
          <span className="text-[12px] text-etyme-faint">
            Never added together — one book per currency.
          </span>
        </div>
      )}

      {/* The views are drawn without waiting for a book (hire-to-pay walk,
          D5): a client with nothing in its payables book still reaches its
          exceptions and payment runs. The views that read a book wait. */}
      {!loading && !error && !denied && data && (
        <>
          {book && <Mirror book={book} buyerOnly={company?.kind === 'CLIENT'} />}

          {/* Bills sent through Etyme are listed beside typed-in receipts, never
              only when none are typed (hire-to-pay walk, 2026-12-10, step 11).
              The figure stays the Mirror's: the stats here are not drawn twice. */}
          {data.source === 'BILLS_AND_INVOICES' && data.supplierInvoices?.rows?.length > 0 && (
            <div className="space-y-2">
              <h2 className="font-serif text-[18px] text-etyme-ink">Bills sent to you through Etyme</h2>
              <SupplierInvoices owed={{ ...data.supplierInvoices, books: [] }} note="" link={null} />
            </div>
          )}

          <FilterChips<Tab>
            label="Accounts payable views"
            options={shownTabs.map((t) => ({
              key: t.key,
              label: t.label,
              count: t.key === 'chains'
                ? (data.chains?.length ?? 0)
                : t.key === 'clause'
                  ? (data.payWhenPaid?.length ?? 0)
                  : t.key === 'exceptions' || t.key === 'runs' || t.key === 'receipts'
                    ? undefined
                    : (data.hops?.filter((h: any) => h.currency === book?.currency).length ?? 0),
            }))}
            value={shownTab}
            onChange={setTab}
          />

          {shownTab === 'chains' && book && <Chains data={data} book={book} />}
          {shownTab === 'hops' && book && <Hops data={data} book={book} />}
          {shownTab === 'clause' && book && <Clause data={data} book={book} />}
          {shownTab === 'receipts' && <Receipts books={books} focus={focus} />}
          {shownTab === 'exceptions' && <Exceptions books={books} onOpen={openReceipt} />}
          {shownTab === 'runs' && (
            <PaymentRuns
              currency={book?.currency ?? currency ?? 'USD'}
              onOpenReceipts={() => setTab('receipts')}
              // A run is drawn from the reader's own firm's book under the
              // reader's own role — the route has no seat — so a program
              // office reading a client's payables is offered no run, and
              // everybody else is offered one only where their desk pays.
              desk={runDesk({
                permissions: session.loading ? null : session.permissions,
                companyKind: company?.kind ?? null,
                inASeat: data?.reading?.inASeat ? { clientName: data.reading.company } : null,
              })}
            />
          )}
        </>
      )}
    </div>
  )
}

/**
 * What a client owes, when nothing it owes is a `VendorBill`.
 *
 * This page said "No supplier bills have been recorded" to a client
 * with six unpaid supplier invoices one nav entry away. A supplier
 * issues its invoice and the client receives it, so the document lives
 * as an `Invoice` raised by the supplier — the row the supplier reads
 * as its receivable — and a client whose suppliers are all on the
 * platform never has a `VendorBill` at all.
 *
 * So the rows are here, the sentence says what they are, and every one
 * opens where it can be matched and paid. Days-to-pay and chain float
 * are not claimed: they are measured from bills keyed in against a
 * supplier contract, and there are none.
 */
/**
 * A link to where invoice receipts are paid, or none where that place is
 * this page: a supplier's Invoice receipts link opens the AP page itself.
 */
function linkAway(link: { href: string; says: string }): { href: string; says: string } | null {
  return link.href === AP_PAGE ? null : link
}

function SupplierInvoices({ owed, note, link }: { owed: any; note: string; link: { href: string; says: string } | null }) {
  const rows = owed?.rows ?? []

  const columns: Column<any>[] = [
    {
      key: 'number',
      label: 'Invoice receipt #',
      render: (r) => (
        <a href={`/dashboard/invoices/${r.id}`} className="font-mono text-[12px] text-etyme-action">
          {r.number}
        </a>
      ),
      sortValue: (r) => r.number,
    },
    {
      key: 'supplier',
      label: 'Supplier',
      render: (r) => (
        <span className={r.supplierName ? 'text-etyme-ink' : 'text-etyme-faint'}>
          {r.supplierName ?? 'Not yet attributed'}
        </span>
      ),
      sortValue: (r) => r.supplierName ?? '',
    },
    {
      key: 'outstanding',
      label: 'Outstanding',
      align: 'right' as const,
      render: (r) => (
        r.outstandingMinor < 0
          ? <span className="chip chip--danger" title={stillToPay(r.totalMinor, r.paidMinor, r.currency).says ?? undefined}>{stillToPay(r.totalMinor, r.paidMinor, r.currency).figure}</span>
          : <span className="tabular-nums">{amount(r.outstandingMinor, r.currency)}</span>
      ),
      sortValue: (r) => r.outstandingMinor,
    },
    {
      key: 'dueAt',
      label: 'Due',
      align: 'right' as const,
      render: (r) => (
        <span className="tabular-nums text-[12px]">
          {/* In UTC through the one formatter, so Payables and Bills say one due day. */}
          {formatDay(r.dueAt, { year: false })}
        </span>
      ),
      sortValue: (r) => new Date(r.dueAt).getTime(),
    },
    {
      key: 'status',
      label: 'Status',
      render: (r) => (
        // The word comes with the row from the tile's own test of open
        // (lib/money/supplier-invoices), so a line that reads owed is one
        // the "We owe" tile counted, and one it did not count reads closed.
        <span data-line-open={r.open ? '' : undefined} className={`chip ${r.open ? 'chip--attention' : 'chip--passive'}`}>
          {r.stateWord}
        </span>
      ),
      sortValue: (r) => `${r.open ? 0 : 1}${r.stateWord}`,
    },
  ]

  return (
    <section className="space-y-4">
      <div className="panel">
        {/* The note on why no days-to-pay figure shows sits behind the "?",
            not as a paragraph above the table (decision 213). */}
        <div className="flex items-start gap-2">
          <p className="text-[13px] text-etyme-ink">{owed?.says}</p>
          {note && <HelpTip label="About this list">{note}</HelpTip>}
        </div>
        {link && (
          <a href={link.href} className="mt-3 inline-block text-[13px] text-etyme-action">
            {link.says} →
          </a>
        )}
      </div>

      {owed?.books?.length > 0 && (
        <div className="flex flex-wrap items-end gap-3">
          {owed.books.map((b: any) => (
            <Stat
              key={b.currency}
              label={`We owe · ${b.currency}`}
              value={compact(b.owedMinor, b.currency)}
              sub={<>{b.openCount} invoice receipt{b.openCount === 1 ? '' : 's'} · {compact(b.overdueMinor, b.currency)} past due</>}
            />
          ))}
          {owed.books.length > 1 && (
            <span className="text-[12px] text-etyme-faint">
              Never added together — one book per currency.
            </span>
          )}
        </div>
      )}

      <ListSurface<any>
        columns={columns}
        data={rows}
        rowKey={(r) => r.id}
        searchFilter={(r, q) =>
          r.number.toLowerCase().includes(q) || (r.supplierName ?? '').toLowerCase().includes(q)
        }
        searchPlaceholder="Search by invoice receipt number or supplier…"
        emptyMessage="Nothing to pay."
        exportName="supplier-invoices"
        defaultPageSize={20}
      />
    </section>
  )
}

// ── The comparison that makes the numbers mean something ─────────────

function Mirror({ book, buyerOnly = false }: { book: any; buyerOnly?: boolean }) {
  const ccy = book.currency
  const m = book.mirror
  // Null where the reader may not put cost beside revenue. Not zero —
  // zero would be a claim about the receivable book. A client only buys:
  // its page never reads "Owed to us" (decision 213, client's words only).
  const bothSides = m != null && !buyerOnly

  return (
    <section className="space-y-4 border-b border-etyme-rule pb-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {bothSides && (
          <Stat
            label="Days to get paid"
            value={book.dso?.days ?? null}
            sub={<HelpTip label="How days to get paid is counted">{book.dso?.says ?? 'Nothing on the receivable side to count back through.'}</HelpTip>}
          />
        )}
        <Stat label="Days to pay" value={book.dpo.days ?? null} sub={book.dpo.days == null ? book.dpo.says : <HelpTip label="How days to pay is counted">{book.dpo.says} Days to pay counts back through real months, so growth does not move it. The simple ratio reads {book.dpo.naiveDays ?? '—'} days.</HelpTip>} />
        <Stat
          label="We owe"
          value={compact(book.payableMinor, ccy)}
          sub={<>{book.billCount} invoice receipt{book.billCount === 1 ? '' : 's'} · {compact(book.overdueMinor, ccy)} past due</>}
        />
        {bothSides && (
          <Stat
            label="Owed to us"
            value={book.receivableMinor == null ? null : compact(book.receivableMinor, ccy)}
          />
        )}
      </div>

      {bothSides && (
        <p
          className="max-w-[72ch] text-[13px]"
          style={{
            color:
              m.direction === 'FINANCING' ? 'var(--color-attention)' : 'var(--color-ink)',
          }}
        >
          {m.says}
        </p>
      )}

    </section>
  )
}

// ── Chains ───────────────────────────────────────────────────────────

function Chains({ data }: { data: any; book: any }) {
  const chains = data.chains ?? []

  if (chains.length === 0 && data.bothSides === false) {
    return (
      <div className="panel">
        <p className="flex items-center gap-2 text-[13px] text-etyme-muted">Chains are not shown to your role. <HelpTip label="About chains">A chain shows a placement's margin. What the firm owes, and when, is above.</HelpTip></p>
      </div>
    )
  }

  if (chains.length === 0) {
    return (
      <div className="panel">
        <p className="flex items-center gap-2 text-[13px] text-etyme-muted">No chains yet. <HelpTip label="About chains">No invoice receipt here traces to a client bill. A chain needs a buy contract linked to a sell contract.</HelpTip></p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <HelpTip label="About chains">
        One chain per invoice receipt traced to the client bill that funds it, with the days between paying out and being paid.
      </HelpTip>

      {chains.map((c: any) => (
        <article key={c.billId} className="panel space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <p className="text-[15px] font-semibold text-etyme-ink">
              {c.clientName} → {data.us} → {c.vendorName}
            </p>
            <div className="flex items-center gap-2">
              <span className="chip chip--passive tabular-nums">{c.invoiceNumber}</span>
              <span className="chip chip--passive tabular-nums">{c.billNumber}</span>
            </div>
          </div>

          <p className="text-[13px] text-etyme-ink">{c.float.says}</p>

          {c.float.parties?.length > 0 && (
            <ol className="space-y-1.5 border-t border-etyme-rule pt-3">
              {c.float.parties.map((p: any) => (
                <li key={p.partyName} className="flex flex-wrap items-baseline gap-3 text-[13px]">
                  <span className="min-w-[10rem] font-medium text-etyme-ink">{p.partyName}</span>
                  <span
                    className="tabular-nums"
                    style={{
                      color:
                        p.direction === 'FINANCING'
                          ? 'var(--color-attention)'
                          : 'var(--color-muted)',
                    }}
                  >
                    {p.daysFinanced == null
                      ? '—'
                      : p.daysFinanced > 0
                        ? `funds ${p.daysFinanced}d`
                        : p.daysFinanced < 0
                          ? `held ${-p.daysFinanced}d`
                          : 'flat'}
                  </span>
                  <span className="text-etyme-muted">{p.says}</span>
                </li>
              ))}
            </ol>
          )}

          {c.float.gaps?.length > 0 && (
            <ul className="space-y-1 border-t border-etyme-rule pt-3">
              {c.float.gaps.map((g: string, i: number) => (
                <li key={i} className="text-[12px] text-etyme-muted">— {g}</li>
              ))}
            </ul>
          )}

          <div className="border-t border-etyme-rule pt-3 space-y-1">
            {c.pairingInferred && (
              <p className="text-[12px] text-etyme-attention">{c.pairingSays}</p>
            )}
            <p className="text-[12px] text-etyme-faint">{c.beyond.says}</p>
          </div>
        </article>
      ))}
    </div>
  )
}

// ── Every hop ────────────────────────────────────────────────────────

function Hops({ data, book }: { data: any; book: any }) {
  const rows = (data.hops ?? []).filter((h: any) => h.currency === book.currency)

  const columns: Column<any>[] = [
    {
      key: 'side',
      label: 'Way',
      render: (r) => (
        <span className={`chip ${r.side === 'IN' ? 'chip--verified' : 'chip--passive'}`}>
          {r.side === 'IN' ? 'in' : 'out'}
        </span>
      ),
      sortValue: (r) => r.side,
    },
    {
      key: 'who',
      label: 'From → to',
      render: (r) => (
        <span className="text-etyme-ink">
          {r.payerName} → {r.payeeName}
        </span>
      ),
      sortValue: (r) => r.payerName,
    },
    {
      key: 'amountMinor',
      label: 'Amount',
      align: 'right',
      sortValue: (r) => r.amountMinor,
      render: (r) => <span className="tabular-nums">{compact(r.amountMinor, r.currency)}</span>,
    },
    {
      key: 'agreedDays',
      label: 'Agreed',
      align: 'right',
      hideOnMobile: true,
      sortValue: (r) => r.agreedDays ?? -1,
      render: (r) => (
        <span className="tabular-nums text-etyme-muted">
          {r.agreedDays == null ? '—' : `${r.agreedDays}d`}
        </span>
      ),
    },
    {
      key: 'actualDays',
      label: 'Actual',
      align: 'right',
      sortValue: (r) => r.actualDays ?? r.elapsedDays ?? -1,
      render: (r) => (
        <span className="tabular-nums">
          {r.actualDays != null
            ? `${r.actualDays}d`
            : r.elapsedDays != null
              ? `${r.elapsedDays}d so far`
              : '—'}
        </span>
      ),
    },
    {
      key: 'lateDays',
      label: 'Late',
      align: 'right',
      sortValue: (r) => r.lateDays ?? r.overdueDays ?? 0,
      render: (r) => {
        const late = r.lateDays ?? r.overdueDays ?? null
        return (
          <span
            className="tabular-nums"
            style={{ color: late != null && late > 0 ? 'var(--color-attention)' : undefined }}
          >
            {late == null ? '—' : late > 0 ? `${late}d` : late < 0 ? `${-late}d early` : 'on time'}
          </span>
        )
      },
    },
    {
      key: 'state',
      label: 'State',
      hideOnMobile: true,
      sortValue: (r) => r.state,
      render: (r) => {
        const c = STATE_CHIP[r.state] ?? STATE_CHIP.UNKNOWABLE
        return <span className={`chip ${c.chip}`}>{c.word}</span>
      },
    },
  ]

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-8">
        {book.in && (
          <p className="max-w-[36ch] text-[13px] text-etyme-muted">
            <span className="stat-label block">Money in</span>
            {book.in.says}
          </p>
        )}
        <p className="max-w-[36ch] text-[13px] text-etyme-muted">
          <span className="stat-label block">Money out</span>
          {book.out.says}
        </p>
      </div>
      <ListSurface
        columns={columns}
        data={rows}
        rowKey={(r) => r.id}
        searchPlaceholder="Search parties…"
        searchFilter={(r, q) =>
          r.payerName.toLowerCase().includes(q) || r.payeeName.toLowerCase().includes(q)
        }
        emptyMessage="No hops in this currency."
        exportName="payment-hops"
        defaultPageSize={25}
      />
    </div>
  )
}

// ── Pay when paid ────────────────────────────────────────────────────

function Clause({ data }: { data: any; book: any }) {
  const flags = data.payWhenPaid ?? []

  if (flags.length === 0) {
    return (
      <div className="panel">
        <p className="flex items-center gap-2 text-[13px] text-etyme-muted">No pay-when-paid terms. <HelpTip label="About pay-when-paid">No obligation here waits on somebody else paying first, so no wait passes down the chain.</HelpTip></p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <HelpTip label="About pay-when-paid">Pay-when-paid is ordinary between companies. Against a worker it is generally unenforceable, so those are listed apart.</HelpTip>
      {flags.map((f: any) => (
        <article
          key={f.hopId}
          className="panel"
          style={
            f.severity === 'WARN' ? { borderColor: 'var(--color-attention)' } : undefined
          }
        >
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <p className="text-[14px] font-medium text-etyme-ink">
              {f.payerName} → {f.payeeName}
            </p>
            <div className="flex items-center gap-2">
              <span className={`chip ${f.severity === 'WARN' ? 'chip--attention' : 'chip--passive'}`}>
                {f.enforceability === 'AGAINST_A_PERSON' ? 'against a person' : 'between companies'}
              </span>
              <span className="chip chip--passive tabular-nums">
                {amount(f.amountMinor, f.currency)}
              </span>
            </div>
          </div>
          <p className="mt-2 text-[13px] text-etyme-muted">{f.says}</p>
        </article>
      ))}
    </div>
  )
}

// ── Bills that did not match ─────────────────────────────────────────
//
// The three-way match had forty-two tests and was never called from bill
// intake, so a sub-vendor could bill hours nobody accepted against a
// purchase order with no room left and it went straight in. It runs now,
// on the way in and again here.
//
// Every open bill is re-matched against what is true NOW rather than
// against a verdict stored on Tuesday — a purchase order gets topped up,
// a timesheet is accepted late, and a stored verdict is a claim about
// facts that have since changed.

/**
 * A chip says what is wrong in words, and the line under it says which
 * check found it. Both come from the engine (`CHECK_PHRASE` and
 * `CHECK_NAME` in lib/three-way-match) rather than from a second list
 * kept here, which is how the invoice screen came to print
 * `CONTRACT_PERIOD` as a heading.
 */
const word = (code: string) => CHECK_PHRASE[code as MatchCode] ?? code
const title = (c: { code: string; name?: string }) =>
  c.name ?? CHECK_NAME[c.code as MatchCode] ?? c.code

function Exceptions({ books, onOpen }: { books: Books; onOpen: (id: string) => void }) {
  const [data, setData] = useState<any>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch(booksHref('/api/ap/bills', books))
      .then(async (r) => {
        const b = await readJson(r)
        setData(b.data)
      })
      .catch((e) => setFailed(e.message))
      .finally(() => setLoading(false))
  }, [books])

  if (loading) {
    return <LoadingState says="Re-checking every open invoice receipt…" />
  }
  if (failed) {
    return <ErrorState says={failed} />
  }

  const rows: any[] = data?.exceptions ?? []

  return (
    <div className="space-y-3">
      <p className="max-w-[70ch] text-[13px] text-etyme-muted">{data?.note}</p>
      <p className="max-w-[70ch] text-[13px] text-etyme-ink">
        Etyme does not send money. Download an approved run for your payment system, then bring back its confirmation.
      </p>

      {rows.length === 0 && (
        <EmptyState
          says={`All ${data?.open ?? 0} open invoice receipts match the purchase order and the hours somebody here accepted for pay.`}
          detail={<>
            That is the client&rsquo;s approval and ours being two different numbers, and both
            agreeing with the supplier&rsquo;s invoice.
          </>}
        />
      )}

      {rows.map((e) => (
        <article
          key={e.id}
          className="panel"
          style={
            e.hardFailures.length > 0 ? { borderColor: 'var(--color-attention)' } : undefined
          }
        >
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <p className="text-[15px] font-semibold text-etyme-ink">
              {e.counterparty} · {e.reference}
            </p>
            <div className="flex items-center gap-2">
              {e.hardFailures.map((c: string) => (
                <span key={c} className="chip chip--attention">
                  {word(c)}
                </span>
              ))}
              {e.waivableFailures.map((c: string) => (
                <span key={c} className="chip chip--passive">
                  {word(c)}
                </span>
              ))}
              <span className="chip chip--passive tabular-nums">
                {compact(e.amountCents, e.currency)}
              </span>
            </div>
          </div>

          <p className="mt-2 text-[13px] text-etyme-ink">{e.says}</p>

          <ul className="mt-3 space-y-1 border-t border-etyme-rule pt-3">
            {e.checks
              .filter((c: any) => c.outcome !== 'PASS')
              .map((c: any) => (
                <li key={c.code} className="text-[12px] text-etyme-muted">
                  <span className="text-etyme-ink">{title(c)}</span> — {c.reason}
                </li>
              ))}
          </ul>

          <div className="mt-2 flex flex-wrap items-baseline justify-between gap-3">
            <p className="text-[12px] text-etyme-faint tabular-nums">
              arrived {e.ageDays}d ago
              {e.poAfter && ` · ${compact(e.poAfter.remainingCents, e.currency)} left on the PO after it`}
            </p>
            <button type="button" className="text-[13px] text-etyme-action underline" onClick={() => onOpen(e.id)}>
              Open it to waive, cancel or pay
            </button>
          </div>
        </article>
      ))}
    </div>
  )
}

// ── Payment runs ─────────────────────────────────────────────────────
//
// How money actually leaves: one currency, one day, one file to the bank,
// one remittance advice per supplier. Everything else on this screen
// measures `paidAt` and until now nothing set it except a clerk typing a
// date one bill at a time.

/** The assemble panel's sentence is about assembling: it never reads as a verdict on a run already approved beside it. */
function assembleSays(proposed: any, payOn: string): string {
  if (proposed.lines.length > 0) return proposed.says
  const left = proposed.excluded?.length ?? 0
  return (
    `Nothing more to put in a new run on ${formatDay(payOn)}.` +
    (left > 0 ? ` ${left} invoice receipt${left === 1 ? '' : 's'} looked at and left out, each with a reason.` : '')
  )
}

function PaymentRuns({ currency, desk, onOpenReceipts }: { currency: string; desk: RunDeskVerdict; onOpenReceipts: () => void }) {
  const [data, setData] = useState<any>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [said, setSaid] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const check = useSecondCheck()
  const [payOn, setPayOn] = useState(() => new Date().toISOString().slice(0, 10))
  // What was said about one run, on that run's row: the route's sentence
  // after Approve, Mark it paid or Cancel, and what a confirmation did.
  // Kept here rather than in the row's form, so it survives the run
  // turning paid (which takes the form away) until the page is left.
  const [rowSaid, setRowSaid] = useState<Record<string, { says: string; failed?: boolean }>>({})
  const [confirmed, setConfirmed] = useState<Record<string, ConfirmSummary>>({})

  const load = useCallback(async () => {
    setFailed(null)
    try {
      const r = await fetch(
        `/api/ap/payment-runs?currency=${encodeURIComponent(currency)}&scheduledFor=${payOn}`
      )
      const b = await readJson(r)
      setData(b.data)
    } catch (e: any) {
      setFailed(e.message)
    }
  }, [currency, payOn])

  useEffect(() => {
    // In a client's seat the route would answer with the office's own
    // runs under the client's banner, so nothing is read at all.
    if (desk.readsRuns) void load()
  }, [load, desk.readsRuns])

  async function assemble() {
    setBusy(true)
    setFailed(null)
    try {
      const r = await fetch('/api/ap/payment-runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currency, scheduledFor: payOn }),
      })
      const b = await readJson(r)
      setSaid(b.data.note)
      await load()
    } catch (e: any) {
      setFailed(e.message)
    } finally {
      setBusy(false)
    }
  }

  async function move(id: string, action: 'approve' | 'cancel') {
    setBusy(true)
    setFailed(null)
    try {
      const send = (proof?: string) => fetch('/api/ap/payment-runs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action, ...(proof ? { proof } : {}) }),
      })
      let r = await send()
      // Approving asks for a fresh second check for this run; the route says which.
      if (action === 'approve' && r.status === 403) {
        const asked = askedFor(await r.clone().json().catch(() => null))
        if (asked) {
          const proof = await check.ask(asked.act, asked.subjectId)
          if (!proof) return
          r = await send(proof)
        }
      }
      const b = await readJson(r)
      setRowSaid((m) => ({ ...m, [id]: { says: b.data.note } }))
      await load()
    } catch (e: any) {
      setRowSaid((m) => ({ ...m, [id]: { says: e.message, failed: true } }))
    } finally {
      setBusy(false)
    }
  }

  const proposed = data?.proposed
  const advice: any[] = data?.advice ?? []
  const runs: any[] = data?.runs ?? []

  if (!desk.readsRuns) {
    return (
      <div className="panel">
        <p className="text-[13px] text-etyme-ink">{desk.says}</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {check.dialog}
      <p className="max-w-[70ch] text-[13px] text-etyme-muted">{data?.note}</p>

      {/* Who runs payments, where this desk does not. What would go and
          what went stay on the page below; the buttons the route would
          refuse are not drawn. */}
      {!desk.mayRun && desk.says && (
        <div className="panel">
          <p className="text-[13px] text-etyme-ink">{desk.says}</p>
        </div>
      )}

      {desk.mayRun && (
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="payment-run-paying-on" className="stat-label">Paying on</label>
        <input
          id="payment-run-paying-on"
          type="date"
          className="rounded border border-etyme-rule bg-etyme-surface px-2 py-1 text-[13px]"
          value={payOn}
          onChange={(e) => setPayOn(e.target.value)}
        />
        <button
          className="btn-primary"
          disabled={busy || !proposed || proposed.lines.length === 0}
          onClick={assemble}
        >
          {busy ? 'Working…' : 'Assemble a draft run'}
        </button>
        <span className="text-[12px] text-etyme-faint">
          It releases nothing. Somebody other than you has to approve it.
        </span>
      </div>
      )}

      {data?.runCheck && !data.runCheck.offered && data.runCheck.says && runs.some((r) => r.status === 'DRAFT') && (
        <p className="text-[13px] text-etyme-ink" data-run-check-not-offered>{data.runCheck.says}</p>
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

      {proposed && (
        <div className="panel">
          <Lbl>What would go</Lbl>
          <p className="mt-2 text-[15px] text-etyme-ink">{assembleSays(proposed, payOn)}</p>
          <div className="mt-3 flex flex-wrap items-baseline gap-8 border-t border-etyme-rule pt-3">
            <div>
              <p className="stat-label">Total</p>
              <p className="stat-value tabular-nums">
                {compact(proposed.totalCents, proposed.currency)}
              </p>
            </div>
            <div>
              <p className="stat-label">Suppliers</p>
              <p className="stat-value tabular-nums">{proposed.vendors}</p>
            </div>
            <div>
              <p className="stat-label">Invoice receipts</p>
              <p className="stat-value tabular-nums">{proposed.lines.length}</p>
            </div>
          </div>
        </div>
      )}

      {proposed?.excluded?.length > 0 && (
        <div className="panel">
          <Lbl>Looked at and left out</Lbl>
          <ul className="mt-2 space-y-2">
            {proposed.excluded.map((e: any) => (
              <li key={e.billId} className="text-[13px]">
                <span className="text-etyme-ink">
                  {e.vendorName} · {e.number}
                </span>{' '}
                <span className="text-etyme-muted">— {e.says}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[12px] text-etyme-faint">
            An invoice receipt that silently misses a run is a supplier who calls. &ldquo;Not picked up&rdquo; is no answer.
          </p>
        </div>
      )}

      {advice.length > 0 && (
        <div className="panel">
          <Lbl>Remittance advice, scheduled</Lbl>
          {advice.map((a: any) => (
            <pre
              key={a.vendorCompanyId}
              className="mt-3 overflow-x-auto whitespace-pre-wrap border-t border-etyme-rule pt-3 text-[12px] text-etyme-muted"
              style={{ fontFamily: 'IBM Plex Mono, monospace' }}
            >
              {a.text}
            </pre>
          ))}
        </div>
      )}

      {runs.length > 0 && (
        <div className="space-y-3">
          <Lbl>Runs</Lbl>
          {runs.map((r: any) => (
            <article key={r.id} className="panel">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <p className="text-[15px] font-semibold text-etyme-ink">
                  {r.currency} {compact(r.totalCents, r.currency)} · {r._count.items} invoice receipt
                  {r._count.items === 1 ? '' : 's'}
                </p>
                <span
                  className={`chip ${
                    r.status === 'PAID'
                      ? 'chip--verified'
                      : r.status === 'APPROVED'
                        ? 'chip--action'
                        : r.status === 'CANCELLED'
                          ? 'chip--passive'
                          : 'chip--attention'
                  }`}
                >
                  {r.status.toLowerCase()}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-4 text-[12px] text-etyme-faint">
                {r.status !== 'PAID' && (
                  <span className="tabular-nums">scheduled for {formatDay(r.scheduledFor)}</span>
                )}
                {r.createdBy && <span>assembled by {r.createdBy.name}</span>}
                {r.approvedBy && <span>approved by {r.approvedBy.name}</span>}
                {r.status === 'APPROVED' && r.checked && <span className="chip chip--verified" title="Approved after a fresh second check">checked</span>}
                {r.held && <span className="chip chip--attention" title={r.held}>held: no second check</span>}
                {r.paidAt && (
                  <span className="tabular-nums">
                    paid on {formatDay(r.paidAt)}
                  </span>
                )}
              </div>
              {r.status === 'PAID' && r.confirmed && (
                <p className="mt-2 text-[13px] text-etyme-ink">{r.confirmed}</p>
              )}
              {/* A paid run's advice says the day its confirmation paid it. */}
              {r.status === 'PAID' && (r.advice ?? []).length > 0 && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-[13px]" style={{ color: 'var(--color-action)' }}>Remittance advice</summary>
                  {r.advice.map((a: any) => (
                    <pre
                      key={a.vendorCompanyId}
                      className="mt-2 overflow-x-auto whitespace-pre-wrap border-t border-etyme-rule pt-2 text-[12px] text-etyme-muted"
                      style={{ fontFamily: 'IBM Plex Mono, monospace' }}
                    >
                      {a.text}
                    </pre>
                  ))}
                </details>
              )}
              {/* Approve it is drawn only where the route would take it; the
                  person who assembled the draft reads who approves instead. */}
              {desk.mayRun && r.status === 'DRAFT' && r.approve && !r.approve.may && r.approve.says && (
                <p className="mt-2 text-[13px] text-etyme-ink">{r.approve.says}</p>
              )}
              {rowSaid[r.id] && (
                <p
                  className={`mt-2 text-[13px] ${rowSaid[r.id].failed ? 'text-etyme-attention' : 'text-etyme-ink'}`}
                >
                  {rowSaid[r.id].says}
                </p>
              )}
              {confirmed[r.id] && (
                <div className="mt-3 border-t border-etyme-rule pt-3">
                  <RunConfirmSummary summary={confirmed[r.id]} />
                </div>
              )}
              {desk.mayRun && r.status !== 'PAID' && r.status !== 'CANCELLED' && (
                <div className="mt-3 flex flex-wrap gap-3 border-t border-etyme-rule pt-3">
                  {r.status === 'DRAFT' && r.approve?.may && (
                    <button
                      className="text-[13px] underline"
                      style={{ color: 'var(--color-action)' }}
                      disabled={busy}
                      onClick={() => move(r.id, 'approve')}
                    >
                      Approve it
                    </button>
                  )}
                  {r.status === 'APPROVED' && !r.held && <DownloadRunFile runId={r.id} disabled={busy} />}
                  {r.status === 'APPROVED' && !r.held && <DownloadReceiptLines runId={r.id} disabled={busy} onOpenReceipts={onOpenReceipts} />}
                  {r.status === 'APPROVED' && !r.held && <ReceiptLineStates runId={r.id} />}
                  {r.status === 'APPROVED' && !data?.payWaits && !r.held && <AnswerFromYourSystem runId={r.id} onDone={() => void load()} />}
                  {/* No Mark it paid or confirmation where the company still waits
                      for a verified Owner: the page's own line says why, with its link. */}
                  {r.status === 'APPROVED' && !r.held && !data?.payWaits && (
                    <ConfirmRunPaid
                      runId={r.id}
                      onDone={(summary) => {
                        setConfirmed((m) => ({ ...m, [r.id]: summary }))
                        void load()
                      }}
                    />
                  )}
                  {r.status === 'APPROVED' && !r.held && !data?.payWaits && (
                    <MarkRunPaid
                      runId={r.id}
                      disabled={busy}
                      onDone={(summary) => {
                        setConfirmed((m) => ({ ...m, [r.id]: summary }))
                        void load()
                      }}
                    />
                  )}
                  <button
                    className="text-[13px] underline text-etyme-muted"
                    disabled={busy}
                    onClick={() => move(r.id, 'cancel')}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Whose book is on the screen.
 *
 * A program office in a client's seat is reading somebody else's money.
 * Saying so is not decoration: the figures here are the ones a person
 * acts on, and a payables total that silently belongs to another firm is
 * the plausible wrong number this codebase exists to refuse.
 */
function SeatBanner({
  reading,
  books,
  onSwitch,
}: {
  reading?: { company: string; inASeat: boolean; says: string | null } | null
  books: Books
  onSwitch: (next: Books) => void
}) {
  if (!reading) return null
  if (!reading.inASeat && books !== 'own') return null

  return (
    <div className="panel">
      <p className="text-[13px] text-etyme-ink">
        {reading.inASeat
          ? reading.says
          : `Your own books. The program you run is on this page without the switch below.`}
      </p>
      <button
        type="button"
        onClick={() => onSwitch(otherBooks(books))}
        className="mt-2 text-[13px] text-etyme-action underline"
      >
        {switchLabel(books, 'books')}
      </button>
    </div>
  )
}
