import { appliedCreditsMinor, owedAfterCredits } from '@/lib/money/whole-cents'
import { reportError } from '@/lib/alerts'
import { DRAWS_NOTHING, BILL_NOT_SENT } from '@/lib/money/bill-state'
import { NextRequest, NextResponse } from 'next/server'
import { duplicateDraftsAt } from '@/lib/money/duplicate-drafts'
import { whatWeOwe } from '@/lib/money/what-we-owe'
import { matchInvoice } from '@/lib/invoice-match'
import { readReceipt } from '@/lib/money/receipt-read'
import { getCallerContext, refusalFor } from '@/lib/api-context'
import { hasPermission } from '@/lib/permissions'
import { prisma } from '@/lib/db'
import { fromPrismaDecimal } from '@/lib/money'
import {
  ageBook, BUCKETS,
  type ArInvoice, type Bucket, type Direction,
} from '@/lib/ar-ageing'
import { directionFrom, invoiceBetween, partiesOf } from '@/lib/money/invoice-parties'
import { booksFor, noteMoneyRead, seatedRefusal } from '@/lib/money/seated-books'
import { billDeliverySaysFor } from '@/lib/notify/bill-delivery'

/**
 * GET /api/invoices
 *
 * BUILD.md §3: "aging buckets"
 *
 * Returns invoices with aging classification:
 *   Current  — not yet due
 *   1–30     — 1 to 30 days past due
 *   31–60    — 31 to 60 days past due
 *   61–90    — 61 to 90 days past due
 *   90+      — more than 90 days past due
 *
 * LEGACY_RULES.md §4: Invoice states: DRAFT → ISSUED → SUBMITTED → PAID /
 * PARTIALLY_PAID / CANCELLED
 *
 * ── Three things the summary used to get wrong ───────────────────────
 *
 * The rows on this endpoint were always right. The summary block under
 * them was wrong in three ways at once, and all three had the same
 * shape: a figure that looks perfectly reasonable on screen.
 *
 * **It mixed receivables with payables.** The scope was "the agreement
 * mentions us anywhere", so a prime that both sells to a client and buys
 * from a sub had its own supplier bills summed into `totalOutstanding` —
 * the number the dashboard labels money owed. The bar went UP when the
 * firm owed MORE, and it read as good news. Direction is now decided per
 * invoice by `directionOf`, and the two sides are returned separately
 * with no total across them, because there is no arrangement of a
 * receivable and a payable that makes one figure mean anything.
 *
 * **It added currencies together.** `summary.totalOutstanding +=
 * outstanding` with no partition, so a dollar invoice and a rupee
 * invoice made a number in neither. Everything is now aged one book per
 * currency, by `ageBook`, which is the same code the AR screen uses.
 *
 * **It summed whole-currency Decimals** while every classified row in
 * the AR domain is in minor units, so two conventions met on one screen.
 * The whole response now speaks minor units and says so in `units`.
 *
 * The last one is worth a sentence on its own. `Invoice.total` and
 * `Invoice.paid` are Prisma Decimals in whole currency; `VendorBill`,
 * every rate column and every AR figure are integer minor units. The
 * conversion happens once, here at the edge, through
 * `fromPrismaDecimal` — which reads the exponent from the currency
 * rather than assuming a hundred, because yen has no minor unit and the
 * Kuwaiti dinar has three.
 */

/**
 * Nothing owed on these, and nothing to age.
 *
 * A draft is a working paper: nobody has been asked for the money, so it
 * is not a receivable and it is not a payable. It still appears as a ROW
 * — somebody has to finish it — but it is kept out of the totals, which
 * is what `/api/ar` already does. Two screens disagreeing about whether
 * a draft is owed is the same class of problem as two unit conventions.
 */
const NOT_COUNTABLE = [...DRAWS_NOTHING]

const AGING_KEYS = ['current', '1-30', '31-60', '61-90', '90+'] as const
type AgingKey = (typeof AGING_KEYS)[number]

const BUCKET_TO_KEY: Record<Bucket, AgingKey> = {
  CURRENT: 'current',
  D1_30: '1-30',
  D31_60: '31-60',
  D61_90: '61-90',
  D90_PLUS: '90+',
}

interface CurrencySummary {
  currency: string
  /** Minor units. Never added to another currency's figure. */
  outstandingMinor: number
  /** Everything past due, which is the total less `current`. */
  overdueMinor: number
  buckets: Record<AgingKey, { count: number; minor: number }>
  invoiceCount: number
}

export async function GET(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  // Whose invoice book this is. A program office in a client's seat
  // reads the CLIENT's book — the supplier invoices addressed to the
  // client — and not the office's own. One door, `lib/money/seated-books`,
  // with `invoiceBetween` still answering the unseated case unchanged.
  let reading = null
  if (caller.company) {
    const whose = await booksFor(caller, request)
    if (whose.error) return whose.error
    reading = whose.books
  }

  if (!hasPermission(reading?.caller.permissions ?? caller.permissions, 'invoices.read')) {
    return NextResponse.json(
      {
        error: {
          code: 'FORBIDDEN',
          message: reading?.seat
            ? seatedRefusal(reading.seat, 'The invoice book')
            : refusalFor(caller, { doing: 'Reading the invoice book', needs: 'invoices.read' }),
        },
      },
      { status: 403 }
    )
  }

  const url = request.nextUrl
  const status = url.searchParams.get('status')
  const engagementId = url.searchParams.get('engagementId')
  const aging = url.searchParams.get('aging') // current | 1-30 | 31-60 | 61-90 | 90+
  const directionParam = (url.searchParams.get('direction') ?? '').toUpperCase()
  const page = Math.max(1, parseInt(url.searchParams.get('page') ?? '1', 10))
  const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get('limit') ?? '20', 10)))

  const companyId = reading?.companyId ?? caller.company?.id ?? null
  if (reading) noteMoneyRead(reading, 'Invoice book read')

  // `?duplicates=drafts`: the firm's drafts that hold a week another of
  // its bills holds, and which one the repair keeps
  // (lib/money/duplicate-drafts). The repair itself is the withdraw route.
  if (url.searchParams.get('duplicates') === 'drafts') {
    // The repair is drawn only for a seat the withdraw route takes.
    const mayWithdraw = hasPermission(caller.permissions, 'invoices.issue')
    if (!companyId || !mayWithdraw) return NextResponse.json({ data: [], mayWithdraw })
    // Walk 7, 2026-11-08: a read that failed here answered 500 on every
    // Bills open. The repair is a side panel; a failure is reported to
    // staff and said in a sentence, and the Bills list beside it is never
    // taken down with it.
    try {
      return NextResponse.json({ data: await duplicateDraftsAt(companyId), mayWithdraw })
    } catch (err) {
      await reportError('Duplicate drafts read failed', err)
      return NextResponse.json(
        { error: { code: 'DUPLICATES_UNREADABLE', message: 'Drafts that hold the same week could not be read just now. The bills below are unaffected.' } },
        { status: 503 },
      )
    }
  }

  const where: any = {}

  // Scope to the caller's company through whichever document says who
  // the invoice is between: the agreement, the order, or a line billed
  // on it (`lib/money/invoice-parties`). It used to read the agreement
  // alone, and an agreement is optional now — a relation filter on a
  // null relation matches nothing, so a supplier's own bill would have
  // vanished from its own list rather than merely losing a name.
  //
  // Deliberately two-sided: a prime genuinely wants to see both what it
  // has billed and what it has been billed on one screen. What it must
  // never see is the two ADDED, which is what the summary below refuses
  // to do.
  if (companyId) {
    Object.assign(where, invoiceBetween(companyId))
  }

  if (status) where.status = status.toUpperCase()
  if (engagementId) where.engagementId = engagementId

  // Aging bucket filter
  const now = new Date()
  if (aging) {
    switch (aging) {
      case 'current':
        where.dueAt = { gte: now }
        break
      case '1-30':
        where.dueAt = {
          lt: now,
          gte: new Date(now.getTime() - 30 * 86400000),
        }
        break
      case '31-60':
        where.dueAt = {
          lt: new Date(now.getTime() - 30 * 86400000),
          gte: new Date(now.getTime() - 60 * 86400000),
        }
        break
      case '61-90':
        where.dueAt = {
          lt: new Date(now.getTime() - 60 * 86400000),
          gte: new Date(now.getTime() - 90 * 86400000),
        }
        break
      case '90+':
        where.dueAt = { lt: new Date(now.getTime() - 90 * 86400000) }
        break
    }
  }

  const [invoices, total] = await Promise.all([
    prisma.invoice.findMany({
      where,
      include: {
        engagement: {
          select: {
            id: true,
            title: true,
            msa: {
              select: {
                vendorId: true,
                clientId: true,
                vendor: { select: { id: true, name: true } },
                client: { select: { id: true, name: true } },
              },
            },
          },
        },
        // Where there is no agreement, the order says who the two firms
        // are: the buyer raised it, the seller bills against it.
        workOrder: {
          select: {
            number: true,
            issuedById: true,
            issuedToId: true,
            issuedBy: { select: { id: true, name: true } },
            issuedTo: { select: { id: true, name: true } },
          },
        },
        payments: {
          select: { id: true, amount: true, currency: true, receivedAt: true },
          orderBy: { receivedAt: 'desc' },
        },
      },
      orderBy: { dueAt: 'asc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.invoice.count({ where }),
  ])

  /**
   * Which way this invoice runs for the caller.
   *
   * With no company on the caller — a platform-level session — nothing
   * is ours to collect or to pay, so every row is NEITHER and the
   * summary comes back empty rather than guessing a side.
   */
  const partiesFor = (inv: (typeof invoices)[number]) =>
    partiesOf({ agreement: inv.engagement.msa, order: inv.workOrder })

  const sideOf = (inv: (typeof invoices)[number]): Direction =>
    directionFrom(partiesFor(inv), companyId)

  // Classify aging for each invoice
  const classified = invoices
    .map((inv) => {
      const dueDate = new Date(inv.dueAt)
      const daysOverdue = Math.floor((now.getTime() - dueDate.getTime()) / 86400000)
      let agingBucket: AgingKey

      if (daysOverdue <= 0) agingBucket = 'current'
      else if (daysOverdue <= 30) agingBucket = '1-30'
      else if (daysOverdue <= 60) agingBucket = '31-60'
      else if (daysOverdue <= 90) agingBucket = '61-90'
      else agingBucket = '90+'

      const totalMinor = fromPrismaDecimal(inv.total, inv.currency).minor
      const paidMinor = fromPrismaDecimal(inv.paid, inv.currency).minor

      const parties = partiesFor(inv)

      return {
        id: inv.id,
        number: inv.number,
        engagement: {
          id: inv.engagement.id,
          title: inv.engagement.title,
          // Null where nothing behind the invoice could say. A screen
          // shows the sentence rather than a name nobody chose.
          vendorCompany: parties.vendor,
          clientCompany: parties.client,
          between: parties.says,
          betweenFrom: parties.basis,
        },
        /** RECEIVABLE — ours to collect. PAYABLE — ours to pay. */
        direction: sideOf(inv),
        periodStart: inv.periodStart.toISOString(),
        periodEnd: inv.periodEnd.toISOString(),
        /** The day it was actually billed. Null on rows raised before it was held. */
        issuedAt: inv.issuedAt ? inv.issuedAt.toISOString() : null,
        currency: inv.currency,
        totalMinor,
        paidMinor,
        // Nothing is outstanding on a bill nobody was sent, or one cancelled
        // or void (walk 9b, 2026-11-09: Brightmoor's raised, unsent $22,080
        // read "Outstanding" on its own row). The row still shows its total.
        outstandingMinor: NOT_COUNTABLE.includes(inv.status) ? 0 : totalMinor - paidMinor,
        /** Nobody has been asked for this money: drafted or raised, not sent. */
        notSent: BILL_NOT_SENT.includes(inv.status),
        dueAt: inv.dueAt.toISOString(),
        status: inv.status,
        aging: agingBucket,
        daysOverdue: Math.max(0, daysOverdue),
        payments: inv.payments.map((p) => ({
          id: p.id,
          amountMinor: fromPrismaDecimal(p.amount, p.currency ?? inv.currency).minor,
          currency: p.currency ?? inv.currency,
          receivedAt: p.receivedAt.toISOString(),
        })),
      }
    })
    .filter((row) => (directionParam === 'RECEIVABLE' || directionParam === 'PAYABLE'
      ? row.direction === directionParam
      : true))
    // A draft is the issuing firm's working paper (the supplier's twin
    // writes them, 2026-10-18), and a bill raised on the Bills page and
    // never sent is the same (walk 9, 2026-11-09: Brightmoor's unsent
    // $22,080 read as owed on Northbend's Payables). The firm it would be
    // sent to does not see it until it is sent.
    .filter((row) => !(BILL_NOT_SENT.includes(row.status) && row.direction !== 'RECEIVABLE'))

  // ── What the payer needs to decide, on the row ──────────────────────
  //
  // "I can't see anything about the job except the title — how can
  // anyone approve such content." The founder, on this list, 2026-09-30.
  // Each invoice this firm is asked to pay carries the check's verdict in
  // words, who worked, the hours billed against the hours signed, and the
  // order with what is left on it (lib/money/receipt-read). Read through
  // the same match the invoice's own page and the pay route use.
  // Whom each of our own bills reached, and when — "Sent to
  // dana@acme.com on Oct 19", or why it was not — read from what the
  // sending recorded, never from the status (lib/notify/bill-delivery).
  // Only on the side that collects: an invoice receipt says nothing about
  // whom its supplier emailed. One query for the page.
  const sentTo = await billDeliverySaysFor(classified.filter((r) => r.direction === 'RECEIVABLE').map((r) => r.id))
  const withReceipt = await Promise.all(
    classified.map(async (row) => {
      const deliverySays = row.direction === 'RECEIVABLE' ? sentTo.get(row.id) ?? null : null
      if (row.direction !== 'PAYABLE') return { ...row, deliverySays, receipt: null }
      const m = await matchInvoice(row.id)
      if (!m) return { ...row, deliverySays, receipt: null }
      const read = readReceipt({ matched: m.matched, checks: m.checks, lines: m.lines, currency: row.currency })
      const inv = invoices.find((i) => i.id === row.id)
      return {
        ...row,
        deliverySays,
        receipt: {
          ...read,
          // Where a question about it is asked: the job request behind
          // the first line, on the thread with the supplier.
          requirementId: m.lines.find((l) => l.requirementId)?.requirementId ?? null,
          supplierId: row.engagement.vendorCompany?.id ?? null,
          po: inv?.workOrder
            ? { number: inv.workOrder.number, leftMinor: m.poAfter ? m.poAfter.remainingCents : null }
            : null,
        },
      }
    })
  )

  // ── The summary ─────────────────────────────────────────────────────
  //
  // Read over the whole book rather than the current page, and split
  // three ways before a single figure is added: by direction, then by
  // currency, then into buckets. Nothing crosses any of those lines.
  const allInvoices = await prisma.invoice.findMany({
    where: {
      ...where,
      dueAt: undefined, // remove the aging filter for the summary
      status: { notIn: NOT_COUNTABLE },
    },
    select: {
      id: true,
      number: true,
      currency: true,
      total: true,
      paid: true,
      dueAt: true,
      status: true,
      // A credit note applied to a bill clears it as a payment does: one
      // test of open for the tile and the line (Pax, 2026-12-18).
      creditNotes: { select: { amount: true, appliedAt: true } },
      engagement: { select: { msa: { select: { vendorId: true, clientId: true } } } },
      workOrder: { select: { issuedById: true, issuedToId: true } },
    },
    take: 10_000,
  })

  const bySide: Record<'RECEIVABLE' | 'PAYABLE', ArInvoice[]> = {
    RECEIVABLE: [],
    PAYABLE: [],
  }
  let unattributed = 0

  for (const i of allInvoices) {
    const side = directionFrom(
      partiesOf({ agreement: i.engagement.msa, order: i.workOrder }),
      companyId
    )
    if (side === 'NEITHER') {
      unattributed += 1
      continue
    }
    bySide[side].push({
      id: i.id,
      number: i.number,
      currency: i.currency,
      totalMinor: owedAfterCredits({ totalMinor: fromPrismaDecimal(i.total, i.currency).minor, paidMinor: 0, creditedMinor: appliedCreditsMinor(i.creditNotes, i.currency) }).netMinor,
      paidMinor: fromPrismaDecimal(i.paid, i.currency).minor,
      dueAt: i.dueAt,
      // The summary aggregates by direction and currency, not by
      // customer, so a single key is enough here.
      customerId: side,
      customerName: side,
      status: i.status,
    })
  }

  const summarize = (rows: ArInvoice[]): CurrencySummary[] =>
    ageBook(rows, now).byCurrency.map((cb) => {
      const buckets = Object.fromEntries(
        AGING_KEYS.map((k) => [k, { count: 0, minor: 0 }])
      ) as Record<AgingKey, { count: number; minor: number }>

      for (const b of BUCKETS) {
        buckets[BUCKET_TO_KEY[b]] = cb.buckets[b]
      }

      return {
        currency: cb.currency,
        outstandingMinor: cb.outstandingMinor,
        overdueMinor: cb.overdueMinor,
        buckets,
        invoiceCount: cb.invoices.length,
      }
    })

  const receivable = summarize(bySide.RECEIVABLE)
  const payable = summarize(bySide.PAYABLE)

  const gaps: string[] = []
  if (unattributed > 0) {
    gaps.push(
      `${unattributed} invoice${unattributed === 1 ? '' : 's'} in scope belong${
        unattributed === 1 ? 's' : ''
      } to two other companies — or have no agreement, no order and no line to say who ` +
        `they are between — and ${unattributed === 1 ? 'is' : 'are'} left out of both totals. ` +
        `That is a record to fix, not a figure to be shown on either side.`
    )
  }
  if (receivable.length > 1 || payable.length > 1) {
    gaps.push(
      'More than one currency is in play, so there is a book for each and no total across ' +
        'them. Dollars and rupees have no sum.'
    )
  }

  return NextResponse.json({
    data: {
      invoices: withReceipt,
      // Whose book this is, said on the page. A program office reading a
      // client's invoices from the client's own desk must never be left
      // to assume the rows are its own.
      reading: reading
        ? { company: reading.companyName, inASeat: reading.seated, says: reading.says }
        : null,
      summary: {
        /** Every amount in this response is in minor units — cents, pence. */
        units: 'MINOR',
        /** Ours to collect. */
        receivable,
        /** Ours to pay. Never added to the line above. */
        payable,
        unattributedCount: unattributed,
        // What this firm owes its suppliers in all, from the one door
        // Accounts payable reads too: the bills generated to it and the
        // invoice receipts keyed in there (lib/money/what-we-owe).
        owedInAll: companyId ? await whatWeOwe(companyId, new Date()) : null,
        gaps,
        says:
          'What we are owed and what we owe are shown apart and never summed. A prime that ' +
          'both sells and buys used to see its own invoice receipts raise the bar labeled ' +
          'money owed to us.',
      },
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    },
  })
}
