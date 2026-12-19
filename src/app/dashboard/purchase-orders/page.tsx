'use client'

import { HelpTip } from '@/components/help-tip'
import { readJson } from '@/lib/read-response'

import { useEffect, useState, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ListSurface, type Column } from '@/components/list-surface'
import { Chip, EmptyState, ErrorState, Field, FormMessage, Input, Lbl, LoadingState, PageHead, Panel, RefusedState, Select, SubmitButton } from '@/components/ui'
import { lineName, type LineSide, type OrderSide } from '@/lib/order-naming'
import { lineDoesForReader } from '@/lib/money/order-line-words'
import { rate as displayRate } from '@/lib/money-display'
import { booksFrom, booksHref, otherBooks, switchLabel, BOOKS_PARAM, type Books } from '@/lib/money/books-view'
import { orderReferenceLabel } from '@/lib/money/order-reference'
import { useSession } from '@/components/session-provider'
import { usePageSection } from '@/components/page-section'
import { refusalOf, refusedRead } from '@/lib/money/refused-read'
import { ordersStance, ordersWords } from '@/lib/money/po-words'
import { PaperSet } from './paper-set'
import { FirstLine, AfterHeaderNote } from './first-line'
import { RecordOrder, type RecordedOrder } from './record-order'
import { Agreements } from './agreements'
import { afterHeader, type FirstLineSide } from '@/lib/money/order-first-line'
import { hasPermission } from '@/lib/permissions'
import { formatDay } from '@/lib/format-date'

/**
 * What has been authorized, and how much of it is left.
 *
 * Purchase orders were read in five places and created in none. The three
 * way match asks whether an invoice quotes a valid, open, unexhausted
 * purchase order — so on a real company with no way to raise one, that
 * check could only ever fail, and the money chain stopped at the first
 * customer who was not seeded.
 *
 * A purchase order running out is invisible until a supplier chases a
 * payment that will not match, so the ones near their ceiling lead.
 */

/** One line on the document: a person, at a site, at a rate. */
interface POLine {
  id: string
  side: LineSide
  personName: string
  siteName: string | null
  /** Cents per hour. Null on a buy line for a desk that does not read pay. */
  rate: number | null
  /** True where what the firm pays on this line is the payroll desks' to read, not this reader's. */
  payWithheld?: boolean
  currency: string
  state: string
  startDate: string
  endDate: string | null
  /** Whole currency, billed against the ceiling. Null on a buy line. */
  billed: number | null
  /** The firm we pay on a buy line. Null where we employ them. */
  paidToName: string | null
  /** Written at the other end of the order; its rate is a bill rate this reader may not read. */
  fromOtherEnd?: boolean
}

interface PO {
  id: string
  number: string
  /** This firm's contracts moved off this order on a rate or terms change (decision 213). */
  pastContracts?: { id: string; side: 'SELL' | 'BUY'; personName: string; nowOn: string | null }[]
  /** What this reader calls it: "purchase order" or "sales order". */
  noun: string
  /** PO · SO. One row, read from whichever end you stand at. */
  short: string
  /** Their number, or ours where we kept one. */
  reference: string
  /** Said out loud where the other end has not joined. */
  offSystem: string | null
  direction: 'issued' | 'received'
  /** The buyer: whose rules the order's paper set holds. */
  issuedById: string
  counterparty: { id: string; name: string }
  currency: string
  amount: number
  invoiced: number
  /** Bills drafted or raised against it and not sent yet. They draw nothing on it. */
  notSent?: number
  remaining: number
  consumedPercent: number
  overdrawn: boolean
  expired: boolean
  canInvoice: boolean
  reason: string
  status: string
  startDate: string
  endDate: string | null
  contractsAgainst: number
  /** BUYER · SELLER · BYSTANDER — which end of it the reader is at. */
  side: OrderSide
  lines: POLine[]
  /** Whether this reader writes a line of its own on it: the seller, or a buyer that bills a client above it. Set on the screen, never by the route. */
  writesLines?: boolean
}

function money(n: number, ccy: string): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: ccy, maximumFractionDigits: 0 }).format(n)
}

/** The bar. Clay once it is nearly gone, because that is when it matters. */
function Consumed({ po }: { po: PO }) {
  const pct = Math.min(100, po.consumedPercent)
  const tone = po.overdrawn || po.expired
    ? 'bg-etyme-attention'
    : pct >= 90
      ? 'bg-etyme-attention'
      : 'bg-etyme-action'
  return (
    <div className="w-full h-1.5 bg-etyme-rule rounded-full overflow-hidden">
      <div className={`h-full ${tone}`} style={{ width: `${pct}%` }} />
    </div>
  )
}

export default function PurchaseOrdersPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { company, permissions, loading: sessionLoading } = useSession()
  // The section of the reader's own menu, read off the identity the
  // sidebar is drawn from; null while unknown, and then nothing is drawn.
  const eyebrow = usePageSection('/dashboard/purchase-orders')
  const [kindFilter, setKindFilter] = useState<OrderFilter>('ALL')
  const [pos, setPos] = useState<PO[] | null>(null)
  const [canRaise, setCanRaise] = useState(false)
  const [needsAttention, setNeedsAttention] = useState(0)
  const [error, setError] = useState<string | null>(null)
  /** What the route said when it refused the read; null where it did not. */
  const [refusedSaid, setRefusedSaid] = useState<string | null>(null)
  const [flash, setFlash] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  const [suppliers, setSuppliers] = useState<{ id: string; name: string }[]>([])
  // Recording the order a client or a prime handed this firm.
  const [recording, setRecording] = useState(false)
  // After a header: the sentence that says where its lines come from.
  const [nextNote, setNextNote] = useState<string | null>(null)
  // The order whose first line is being asked for, on this screen.
  const [lineFor, setLineFor] = useState<{
    order: { id: string; number: string; currency: string; counterparty: { id: string; name: string } }
    line: FirstLineSide
    says: string
  } | null>(null)

  // Whose orders are on screen. A program office in a client's seat
  // reads the client's, and the switch is how it gets back to its own.
  const [reading, setReading] = useState<
    { company: string; inASeat: boolean; says: string | null } | null
  >(null)
  // Whose orders, read out of the URL and written back into it, so a
  // refresh keeps the choice and a link says what it opens.
  const books = booksFrom(searchParams.get(BOOKS_PARAM))
  const ownBooks = books === 'own'
  const readInstead = useCallback(
    (next: Books) => router.replace(booksHref('/dashboard/purchase-orders', next) as any, { scroll: false }),
    [router]
  )

  const [number, setNumber] = useState('')
  const [supplierId, setSupplierId] = useState('')
  const [amount, setAmount] = useState('')
  const [endDate, setEndDate] = useState('')

  const load = useCallback(async () => {
    setError(null)
    try {
      const res = await fetch(booksHref('/api/purchase-orders', books))
      // A refusal is not an empty list: the page draws the sentence alone.
      if (res.status === 403) {
        setRefusedSaid(refusalOf(res.status, await res.json().catch(() => null)))
        return
      }
      setRefusedSaid(null)
      const body = await readJson(res)
      setPos(body.data.orders)
      setCanRaise(body.data.canRaise)
      setNeedsAttention(body.data.needsAttention)
      setReading(body.data.reading ?? null)
    } catch (e: any) {
      setError(e.message)
    }
  }, [books])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    if (!adding) return
    // The buyer's own suppliers, from the book the order will be written
    // on — the client's in a seat, ours with `?books=own` — never every
    // company this firm has heard of.
    fetch(booksHref('/api/companies/suppliers', books))
      .then((r) => r.json())
      .then((b) => setSuppliers((b.data?.companies ?? []).filter((c: any) => c.kind !== 'CLIENT')))
      .catch(() => setSuppliers([]))
  }, [adding, books])

  async function raise() {
    setBusy(true); setError(null); setFlash(null)
    try {
      // Into the book on screen: the client's in a seat, ours with
      // `?books=own` — the route writes where the list was read from.
      const res = await fetch(booksHref('/api/purchase-orders', books), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          number,
          issuedToId: supplierId,
          amount: Number(amount),
          endDate: endDate || null,
        }),
      })
      const body = await readJson(res)
      setFlash(body.data.message)
      // A header with no line is a ceiling nobody can pay from: the buyer
      // who raised it knows the person, the rate and the site, so its
      // first line is asked for here (lib/money/order-first-line).
      const supplierName = suppliers.find((s) => s.id === supplierId)?.name ?? 'the supplier'
      const next = afterHeader({
        end: 'BUYER',
        isClient: company?.kind === 'CLIENT',
        counterpartyName: supplierName,
        noun: body.data.noun ?? 'purchase order',
        number,
        linesAttached: body.data.contractsAttached ?? 0,
      })
      if (next.kind === 'ASK_FIRST_LINE') {
        setLineFor({
          order: { id: body.data.order.id, number, currency: body.data.order.currency, counterparty: { id: supplierId, name: supplierName } },
          line: next.line,
          says: next.says,
        })
        setNextNote(null)
      } else {
        setNextNote(next.says)
      }
      setNumber(''); setSupplierId(''); setAmount(''); setEndDate(''); setAdding(false)
      load()
    } catch (e: any) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  // Money pages wait (sign-up walk, round three, #17): until the session
  // says whose company this is, no direction word, no tab, no figure.
  if (!company) {
    return sessionLoading ? <LoadingState /> : <RefusedState says="These are a company’s books, and you are not signed in at a company." />
  }
  // Refused: the sentence and nothing else (sign-up walk, round four, #5).
  const refused = refusedRead(refusedSaid, { what: 'Orders', kind: company.kind, company: company.name })
  if (refused) {
    return <RefusedState says={refused} />
  }
  if (!pos) {
    return error ? <ErrorState says={error} /> : <LoadingState says="Opening the orders…" />
  }

  // The reader's end of the orders, in the same words the rows use (#9).
  const words = ordersWords(ordersStance({ kind: company.kind, sides: pos.map((p) => p.side), inASeat: !!reading?.inASeat }), pos.length)
  // A filter, never the structure (decision 213): the orders are read
  // under their contracts; this list is for billing and payment runs.
  const kinds = new Set(pos.map((p) => p.short))
  const shown = pos.filter((p) => orderShown(p, kindFilter))

  const isClient = company.kind === 'CLIENT'
  // The desk that records an agreement is the desk that may amend one.
  const mayRecordAgreement = hasPermission(permissions, 'rates.write') || hasPermission(permissions, 'settings.manage')

  function recorded(order: RecordedOrder) {
    setRecording(false)
    setFlash(order.message)
    const next = afterHeader({
      end: 'SELLER',
      isClient: false,
      counterpartyName: order.buyer.name,
      noun: order.noun,
      number: order.number,
      linesAttached: order.contractsAttached,
    })
    if (next.kind === 'ASK_FIRST_LINE') {
      setLineFor({
        order: { id: order.id, number: order.number, currency: order.currency, counterparty: order.buyer },
        line: next.line,
        says: next.says,
      })
    }
    else setNextNote(next.says)
    load()
  }

  /** Which line this firm writes on an order, or null where it writes none (a client). */
  function lineSideOn(po: PO): FirstLineSide | null {
    if (po.side === 'SELLER') return 'SELL'
    if (po.side === 'BUYER' && !isClient && !reading?.inASeat) return 'BUY'
    return null
  }

  function addLine(po: PO, line: FirstLineSide) {
    setLineFor({
      order: { id: po.id, number: po.number, currency: po.currency, counterparty: po.counterparty },
      line,
      says: `A line on ${po.number}: who works on it, at what rate, at which site, from when.`,
    })
  }

  const attention = shown.filter((p) => p.overdrawn || p.expired || p.consumedPercent >= 90)
  const rest = shown.filter((p) => !attention.includes(p))

  return (
    <>
      {/* The section of the reader's own menu, and none until it is known. */}
      <PageHead
        eyebrow={eyebrow}
        title={words.title}
        subtitle={words.subtitle}
        actions={canRaise && (
          <div className="flex gap-2">
            {/* A supplier is handed orders as often as it raises them: the
                prime's purchase order is its sales order. */}
            {!isClient && (
              <button
                onClick={() => { setRecording(!recording); setAdding(false) }}
                className="btn-secondary text-[13px]"
              >
                {recording ? 'Cancel' : 'Record an order you were given'}
              </button>
            )}
            <button
              onClick={() => { setAdding(!adding); setRecording(false) }}
              className="btn-secondary text-[13px]"
            >
              {adding ? 'Cancel' : 'Raise one'}
            </button>
          </div>
        )}
      />

      {(reading?.inASeat || ownBooks) && (
        <div className="panel mb-5">
          <p className="text-[13px] text-etyme-ink">
            {reading?.inASeat
              ? reading.says
              : 'Your own orders. The program you run is on this same page.'}
          </p>
          <button
            type="button"
            onClick={() => readInstead(otherBooks(books))}
            className="mt-2 text-[13px] text-etyme-action underline"
          >
            {switchLabel(books, 'orders')}
          </button>
        </div>
      )}

      {flash && <div className="mb-5"><FormMessage tone="ok">{flash}</FormMessage></div>}
      {nextNote && <AfterHeaderNote says={nextNote} />}
      {error && <div className="mb-5"><ErrorState says={error} /></div>}

      {recording && (
        <RecordOrder sellerCompanyId={company.id} onRecorded={recorded} onClose={() => setRecording(false)} />
      )}

      {lineFor && (
        <FirstLine
          order={lineFor.order}
          line={lineFor.line}
          selfCompanyId={company.id}
          says={lineFor.says}
          onDone={(message) => { setLineFor(null); setFlash(message); setNextNote(null); load() }}
          onClose={() => setLineFor(null)}
        />
      )}

      {adding && (
        <Panel title="Raise a purchase order" className="mb-5">
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Number your finance team will recognize">
              <Input value={number} onChange={(e) => setNumber(e.target.value)} placeholder="PO-2026-0412" className="font-mono" />
            </Field>
            <Field label="Supplier">
              <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">Choose…</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </Field>
            <Field label="Authorized amount">
              <Input value={amount} onChange={(e) => setAmount(e.target.value)} type="number" placeholder="250000" className="tabular-nums" />
            </Field>
            <Field label="Runs until (optional)">
              <Input value={endDate} onChange={(e) => setEndDate(e.target.value)} type="date" />
            </Field>
          </div>
          <p className="text-[12px] text-etyme-muted mt-3">
            Running contracts with this supplier and no purchase order attach to this one. Each person you award adds a line.
          </p>
          <SubmitButton
            type="button"
            onClick={raise}
            pending={busy}
            pendingLabel="Raising…"
            disabled={!number.trim() || !supplierId || !Number(amount)}
            className="mt-3"
          >
            Raise it
          </SubmitButton>
        </Panel>
      )}

      {pos.length === 0 && !adding && (
        <EmptyState says={words.empty} />
      )}

      {pos.length > 0 && (
        <ListSurface<PO>
          name="purchase-orders"
          defaultView="feed"
          columns={PO_COLUMNS}
          data={[...attention, ...rest]}
          rowKey={(po) => po.id}
          exportName="purchase-orders"
          defaultPageSize={50}
          searchPlaceholder="Search by number or firm…"
          searchFilter={(po, q) => `${po.number} ${po.counterparty.name} ${po.lines.map((l) => l.personName).join(' ')}`.toLowerCase().includes(q)}
          filters={
            <div className="flex gap-1.5 flex-wrap" role="group" aria-label="Which orders">
              {ORDER_FILTERS.filter(([k]) => k === 'ALL' || k === 'CLOSED' || kinds.has(k)).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={kindFilter === k}
                  onClick={() => setKindFilter(k)}
                  className={`chip ${kindFilter === k ? 'chip--verified' : ''}`}
                >
                  {label}
                </button>
              ))}
            </div>
          }
          card={(po) => {
            const line = canRaise ? lineSideOn(po) : null
            return <Row po={{ ...po, writesLines: line != null }} onAddLine={line ? () => addLine(po, line) : null} />
          }}
        />
      )}

      {/* The agreements this firm signed, either end, and the door to
          record one. A client keeps its own Agreements tab. */}
      {!isClient && !reading?.inASeat && <Agreements mayRecord={mayRecordAgreement} selfCompanyId={company.id} />}
    </>
  )
}


/**
 * An order number with the reader's own word in front of it — and not
 * a second time where the number already opens with it. "PO
 * PO-2026-K6KU1" is nobody's writing.
 */
function OrderRef({
  reference,
  short,
  sizeClass = '',
}: {
  reference: string
  short: string
  sizeClass?: string
}) {
  const label = orderReferenceLabel(reference, short)
  if (!label) return null
  return (
    <>
      {label.prefix && (
        <><span className={`chip mr-1.5 ${sizeClass}`}>{label.prefix}</span>{' '}</>
      )}
      {label.reference}
    </>
  )
}

type OrderFilter = 'ALL' | 'SO' | 'PO' | 'CLOSED'
const ORDER_FILTERS: [OrderFilter, string][] = [['ALL', 'All'], ['SO', 'Sales orders'], ['PO', 'Purchase orders'], ['CLOSED', 'Closed']]
const ENDED = new Set(['CLOSED', 'CANCELLED'])

function orderShown(po: PO, f: OrderFilter): boolean {
  if (f === 'ALL') return true
  if (f === 'CLOSED') return ENDED.has(po.status)
  return po.short === f
}

/** The contracts an order sits under: each line is one contract, opened on its own page. */
function ParentContracts({ po }: { po: PO }) {
  const past = po.pastContracts ?? []
  if (po.lines.length === 0 && past.length === 0) return <span className="text-etyme-faint">No contract yet</span>
  return (
    <span className="text-etyme-muted">
      {po.lines.map((l, i) => (
        <span key={l.id}>
          {i > 0 && ', '}
          <a
            className="text-etyme-action underline"
            href={`/dashboard/contracts?side=${l.side === 'SELL' ? 'sell' : 'buy'}&open=${l.id}`}
          >
            {l.personName}
          </a>
        </span>
      ))}
      {/* A contract moved to a new order on a rate or terms change still names this one as its old order. */}
      {past.map((l, i) => (
        <span key={`past-${l.id}`}>
          {(po.lines.length > 0 || i > 0) && ', '}
          <a
            className="text-etyme-action underline"
            href={`/dashboard/contracts?side=${l.side === 'SELL' ? 'sell' : 'buy'}&open=${l.id}`}
          >
            {l.personName}
          </a>
          <span className="text-etyme-faint"> (now on {l.nowOn ?? 'another order'})</span>
        </span>
      ))}
    </span>
  )
}

const PO_COLUMNS: Column<PO>[] = [
  // A client reads its own purchase orders; a supplier reads the same
  // rows as its sales orders. One list, and each row says which it is —
  // a GSI has both in the same week.
  { key: 'number', label: 'Reference', render: (po) => (
    <span className="font-mono text-etyme-ink">
      <OrderRef reference={po.reference} short={po.short} />
    </span>
  ), sortValue: (po) => po.reference },
  { key: 'counterparty', label: 'With', render: (po) => <span className="text-etyme-muted">{po.direction === 'issued' ? 'to' : 'from'} {po.counterparty.name}</span>, sortValue: (po) => po.counterparty.name },
  { key: 'contract', label: 'Contract', render: (po) => <ParentContracts po={po} />, sortValue: (po) => po.lines[0]?.personName ?? '' },
  { key: 'amount', label: 'Ceiling', align: 'right', render: (po) => <span className="tabular-nums">{money(po.amount, po.currency)}</span> },
  { key: 'invoiced', label: 'Invoiced', align: 'right', render: (po) => (
    <span className="tabular-nums">
      {money(po.invoiced, po.currency)}
      {/* A bill not sent draws nothing; said apart, never added in. */}
      {(po.notSent ?? 0) > 0 && <span className="block text-[12px] text-etyme-faint">{money(po.notSent!, po.currency)} not sent</span>}
    </span>
  ), hideOnMobile: true },
  { key: 'remaining', label: 'Left', align: 'right', render: (po) => <span className={`tabular-nums ${po.overdrawn ? 'text-etyme-attention' : ''}`}>{money(po.remaining, po.currency)}</span> },
  { key: 'consumedPercent', label: 'Used', align: 'right', render: (po) => <span className="tabular-nums">{po.consumedPercent}%</span> },
  { key: 'lines', label: 'Lines', align: 'right', render: (po) => (
    <span className="tabular-nums text-etyme-muted">{po.lines.length}</span>
  ), sortValue: (po) => po.lines.length, hideOnMobile: true },
  { key: 'canInvoice', label: 'Standing', render: (po) => ENDED.has(po.status) ? <Chip>Closed</Chip> : <Chip tone={po.overdrawn || po.expired ? 'attention' : 'verified'}>{po.overdrawn ? 'Overdrawn' : po.expired ? 'Expired' : 'Open'}</Chip>, sortValue: (po) => (po.canInvoice ? 1 : 0) },
]

/** Minor units per hour, as a person reads a rate, in the currency's own decimals. */
function rate(minor: number, ccy: string): string {
  return displayRate(minor, ccy)
}

/**
 * The lines under the document they are on.
 *
 * A header with a ceiling and no names is half the paper. Five people on
 * one order is one ceiling and five lines, and which of them is eating
 * it is the question this page is open for — so each line carries what
 * it has billed rather than the header's total divided by the headcount,
 * which would be a figure nobody could stand behind.
 */
function Lines({ po }: { po: PO }) {
  if (po.lines.length === 0) {
    return (
      <p className="text-[12px] text-etyme-faint mt-2">
        {po.writesLines
          ? `No lines on it yet. Add the first one, so there is something to ${po.side === 'SELLER' ? 'bill' : 'pay'} from.`
          : `No lines on it yet. ${po.counterparty.name} adds a line for each person on it from its side.`}
      </p>
    )
  }
  return (
    <div className="mt-3 border-t border-etyme-rule pt-2">
      <Lbl>{po.lines.length === 1 ? 'Its line' : `Its ${po.lines.length} lines`}</Lbl>
      <ul className="mt-1.5 space-y-1.5">
        {po.lines.map((l, i) => (
          <li key={l.id} className="flex items-baseline justify-between gap-3">
            <span className="text-[13px] text-etyme-ink">
              <span className="text-etyme-faint text-[12px] mr-1.5 tabular-nums">{i + 1}</span>
              {lineName({ side: l.side, personName: l.personName, siteName: l.siteName })}
              <span className="text-[12px] text-etyme-muted ml-2">
                {lineDoesForReader(
                  { side: l.side, personName: l.personName, paidToName: l.paidToName },
                  po.side,
                  po.counterparty.name
                )}
              </span>
            </span>
            <span className="text-[12px] tabular-nums text-etyme-muted shrink-0">
              {l.payWithheld && (l.fromOtherEnd || l.side === 'SELL')
                ? <span title="What this line bills at is shown only to the people who price and bill it.">Rate not shown</span>
                : l.payWithheld
                ? <span title="What each person is paid is shown only to the people who run payroll.">Pay not shown</span>
                : l.rate == null ? "—" : rate(l.rate, l.currency)}
              {l.billed != null && (
                <span className="text-etyme-ink ml-2">
                  {money(l.billed, l.currency)} billed
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Row({ po, onAddLine }: { po: PO; onAddLine: (() => void) | null }) {
  return (
    <div id={`order-${po.id}`} className="scroll-mt-20">
    <Panel as="article">
      <div className="flex items-baseline justify-between gap-4 mb-2">
        <div>
          <span className="text-[14px] font-mono text-etyme-ink">
            <OrderRef reference={po.reference} short={po.short} sizeClass="text-[12px]" />
          </span>{' '}
          <span className="ml-3 text-[13px] text-etyme-muted">
            {po.direction === 'issued' ? 'to' : 'from'} {po.counterparty.name}
          </span>
          {/* A firm not on Etyme is a badge; the sentence is behind the "?" (decision 213). */}
          {po.offSystem && (
            <span className="ml-2 inline-flex items-center gap-1 align-middle">
              <span className="chip chip--passive">Not on Etyme</span>
              <HelpTip label={`About ${po.counterparty.name}`}>{po.offSystem}</HelpTip>
            </span>
          )}{' '}
          {po.contractsAgainst > 0 && (
            <span className="ml-2 text-[12px] text-etyme-faint tabular-nums">
              · {po.contractsAgainst} contract{po.contractsAgainst === 1 ? '' : 's'}
            </span>
          )}
        </div>
        <span className="text-[13px] tabular-nums text-etyme-ink shrink-0">
          {money(po.remaining, po.currency)} <span className="text-etyme-faint">left of {money(po.amount, po.currency)}</span>
        </span>
      </div>

      <p className="text-[12px] mb-2"><span className="text-etyme-faint">Contract </span><ParentContracts po={po} />{ENDED.has(po.status) && <span className="ml-2 chip">Closed</span>}</p>

      <Consumed po={po} />

      <p className={`text-[12px] mt-2 ${po.canInvoice ? 'text-etyme-muted' : 'text-etyme-attention'}`}>
        {po.reason}
        {po.endDate && <span className="text-etyme-faint"> · runs to {formatDay(po.endDate)}</span>}
      </p>
      {(po.notSent ?? 0) > 0 && (
        <p className="text-[12px] mt-1 text-etyme-muted">
          {money(po.notSent!, po.currency)} more is on bills not sent yet. It draws on the order once it is sent.
        </p>
      )}

      <Lines po={po} />
      {onAddLine && (
        <button type="button" onClick={onAddLine} className="mt-2 text-[12px] text-etyme-action underline">
          {po.lines.length === 0 ? 'Add the first line' : 'Add a line'}
        </button>
      )}

      {/* What this order asks for on paper, read-only here; the change is
          offered only to a desk the document-set route would let make it. */}
      <PaperSet
        target={{ workOrderId: po.id }}
        buyerCompanyId={po.issuedById}
        title={`Papers this ${po.noun} asks for`}
      />
    </Panel>
    </div>
  )
}
