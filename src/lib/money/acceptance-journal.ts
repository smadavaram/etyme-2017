import { prisma } from '@/lib/db'
import { entryFor, onAcceptance, type AcceptanceKind } from '@/lib/gl'
import { bookMany, type Booking } from '@/lib/money/ledger-events'
import { reportError } from '@/lib/alerts'

/**
 * A week accepted, in each firm's own books (record 196).
 *
 * Derived from the order postings the acceptance already writes
 * (lib/order-postings), never typed. One posting row is one journal entry:
 *
 *   REVENUE → the seller's revenue earned, unbilled: Dr 1150 / Cr 4000.
 *       On a client's own approval, also the client's goods receipt:
 *       Dr Contract labor / Cr GR/IR, at the PO rate (the supplier's bill
 *       rate) times the hours accepted. In the client's books.
 *   PAY or PREMIUM, the firm's own payroll → Dr Consultant pay 5000 /
 *       Cr Accrued wages 2150, on the buy line. In the employer's books.
 *   PAY or PREMIUM, bought from a supplier → Dr Contract labor 5050 /
 *       Cr GR/IR 2160, on the buy line: the firm's goods receipt on its PO.
 *
 * The bill moves revenue from unbilled to AR (Dr 1100 / Cr 1150), so
 * revenue is credited once (records 200, 203). BURDEN is an estimate for
 * the margin screen; employer taxes are booked at payroll release from the
 * provider's figures.
 *
 * A reversal posting (an acceptance withdrawn or corrected) books the same
 * lines swapped, pointing at the entry it reverses. Nothing is edited.
 *
 * Every entry carries its assignment, derived from the posting: firm
 * (whose books), client, order, line, person, and period (the posting's
 * date). The journal reader (lib/money/ledger-views) resolves the line.
 */

export interface PostingLite {
  id: string
  companyId: string
  kind: string
  txAmountCents: number
  txCurrency: string
  postedAt: Date
  says: string
  source: string
  /** The signature behind a TIMESHEET posting. */
  sourceId?: string | null
  reversalOfId: string | null
  projectOrderId: string | null
  personId: string | null
  clientCompanyId: string | null
  sellContractId: string | null
  buyContractId: string | null
}

export interface AcceptanceContext {
  /** The role of the signature behind the posting (CLIENT_APPROVAL · PASS_THROUGH · EMPLOYER_ACCEPTANCE). */
  role: string | undefined
  /** True where the buy line is the firm's own payroll, not a supplier. */
  ownPayroll: boolean
}

/**
 * The day an entry is dated (record 203, row 3): the day worked while its
 * month is open; once that month is closed, the first day of the first
 * open month. `closedThrough` is the last day of the last closed month,
 * or null where the firm has closed nothing.
 */
export function bookedOn(worked: Date, closedThrough: Date | null): Date {
  if (!closedThrough || worked.getTime() > closedThrough.getTime()) return worked
  return new Date(Date.UTC(closedThrough.getUTCFullYear(), closedThrough.getUTCMonth() + 1, 1))
}

/**
 * The journal entries one posting books (records 200 and 203), none where
 * it books none:
 *
 *   REVENUE       the seller earns it at approval: Dr Unbilled 1150 /
 *                 Cr Revenue 4000, in the seller's books, on its sell line.
 *                 On the client's own approval, the client's goods receipt
 *                 too: Dr Contract labor 5050 / Cr GR/IR 2160.
 *   PAY, PREMIUM  the cost, on the buy line and the person, never on the
 *                 sales order: own W-2 Dr Consultant pay 5000 (premium
 *                 5010) / Cr Accrued wages 2150; bought from a supplier
 *                 Dr Contract labor 5050 / Cr GR/IR 2160.
 *   BURDEN        an estimate for the margin screen; books nothing.
 *
 * A firm in the middle posts both: its sell line when the firm above
 * accepts, its buy line when it accepts the firm below (row 8).
 */
export function acceptanceBookings(p: PostingLite, ctx: AcceptanceContext, closedThrough: Date | null = null): Booking[] {
  if (!p.txAmountCents) return []
  const reversal = p.source === 'REVERSAL' && !!p.reversalOfId
  const source = reversal ? 'REVERSAL' : 'TIMESHEET'
  const original = reversal ? p.reversalOfId! : p.id
  const postedAt = bookedOn(p.postedAt, closedThrough)

  if (p.kind === 'REVENUE') {
    const out: Booking[] = [{
      companyId: p.companyId, source, sourceId: p.id, currency: p.txCurrency,
      personId: p.personId, clientCompanyId: p.clientCompanyId, projectOrderId: p.projectOrderId,
      reverses: reversal ? { source: 'TIMESHEET', sourceId: original } : null,
      entry: entryFor({ kind: 'REVENUE', amountCents: p.txAmountCents, postedAt, says: p.says }),
    }]
    if (ctx.role === 'CLIENT_APPROVAL' && p.clientCompanyId) {
      // In the client's books the same figure is a cost received.
      out.push({
        companyId: p.clientCompanyId, source, sourceId: `gr:${p.id}`, currency: p.txCurrency,
        personId: p.personId, clientCompanyId: null, projectOrderId: null,
        reverses: reversal ? { source: 'TIMESHEET', sourceId: `gr:${original}` } : null,
        entry: onAcceptance({ kind: 'GOODS_RECEIPT', amountCents: p.txAmountCents, postedAt, says: p.says }),
      })
    }
    return out
  }
  if (p.kind === 'PAY' || p.kind === 'PREMIUM') {
    const kind: AcceptanceKind = ctx.ownPayroll ? 'DELIVERY_OWN' : 'DELIVERY_SUB'
    // A cost is negative in the order's books; a reversal of one is positive.
    // Tagged to the buy line (read from the posting) and the person; no
    // sales order or master contract rides on a cost (record 200).
    return [{
      companyId: p.companyId, source, sourceId: p.id, currency: p.txCurrency,
      personId: p.personId, clientCompanyId: p.clientCompanyId, projectOrderId: null,
      reverses: reversal ? { source: 'TIMESHEET', sourceId: original } : null,
      entry: onAcceptance({ kind, amountCents: -p.txAmountCents, postedAt, says: p.says, premium: p.kind === 'PREMIUM' }),
    }]
  }
  return []
}

const SELECT = {
  id: true, companyId: true, kind: true, txAmountCents: true, txCurrency: true, postedAt: true, says: true,
  source: true, reversalOfId: true, projectOrderId: true, personId: true, clientCompanyId: true,
  sellContractId: true, buyContractId: true,
} as const

/** Contexts for posting rows: the signature's role and whether the buy line is the firm's own payroll. */
export async function contextsFor(rows: readonly PostingLite[]): Promise<Map<string, AcceptanceContext>> {
  const origIds = rows.filter((r) => r.reversalOfId).map((r) => r.reversalOfId!)
  const originals = origIds.length
    ? await prisma.orderPosting.findMany({ where: { id: { in: origIds } }, select: { id: true, sourceId: true } })
    : []
  const sigOfOriginal = new Map(originals.map((o) => [o.id, o.sourceId]))
  const sigOf = (r: PostingLite) =>
    r.reversalOfId ? sigOfOriginal.get(r.reversalOfId) ?? null : r.source === 'TIMESHEET' ? r.sourceId ?? null : null
  const sigIds = [...new Set(rows.map(sigOf).filter((x): x is string => !!x))]
  const buyIds = [...new Set(rows.map((r) => r.buyContractId).filter((x): x is string => !!x))]
  const [sigs, buys] = await Promise.all([
    sigIds.length ? prisma.workAssertion.findMany({ where: { id: { in: sigIds } }, select: { id: true, role: true } }) : [],
    buyIds.length ? prisma.buyContract.findMany({ where: { id: { in: buyIds } }, select: { id: true, supplierSellContractId: true } }) : [],
  ])
  const roleOf = new Map(sigs.map((s) => [s.id, s.role]))
  const buyOf = new Map(buys.map((b) => [b.id, b]))
  const out = new Map<string, AcceptanceContext>()
  for (const r of rows) {
    const sig = sigOf(r)
    const buy = r.buyContractId ? buyOf.get(r.buyContractId) : undefined
    out.set(r.id, { role: sig ? roleOf.get(sig) : undefined, ownPayroll: !!buy && !buy.supplierSellContractId })
  }
  return out
}

/** Books the journal entries behind these postings. Idempotent: an entry already booked stays. */
export async function bookPostingRows(given: readonly PostingLite[]): Promise<number> {
  if (given.length === 0) return 0
  // A reversal needs its original on the books to point at. A week accepted
  // before the books existed has none, so its original is booked in the
  // same batch, ahead of the reversal; one already booked is skipped.
  const have = new Set(given.map((r) => r.id))
  const missing = [...new Set(given.filter((r) => r.reversalOfId && !have.has(r.reversalOfId)).map((r) => r.reversalOfId!))]
  const originals = missing.length > 0
    ? await prisma.orderPosting.findMany({ where: { id: { in: missing } }, select: { ...SELECT, sourceId: true } })
    : []
  const rows = [...originals, ...given]
  const ctx = await contextsFor(rows)
  const bookings = rows.flatMap((r) => acceptanceBookings(r, ctx.get(r.id)!))
  if (bookings.length === 0) return 0
  // A handful of statements however many weeks: the seed posts every
  // signed week of the demo world through here against a query budget.
  await bookMany(bookings)
  return bookings.length
}

/**
 * Books every posting the given signatures wrote (and any reversal of
 * them). Called after the approve route posts. A failure is reported to
 * staff, never swallowed, and the next call books what was missed.
 */
export async function bookAcceptances(assertionIds: readonly string[]): Promise<number> {
  if (assertionIds.length === 0) return 0
  try {
    const rows = await prisma.orderPosting.findMany({
      where: { source: 'TIMESHEET', sourceId: { in: [...assertionIds] } },
      select: { ...SELECT, sourceId: true },
    })
    return await bookPostingRows(rows)
  } catch (err) {
    void reportError('Booking accepted weeks to the journal', err, { path: 'lib/money/acceptance-journal' })
    return 0
  }
}

/**
 * Books postings this call has just written, from the rows themselves,
 * without reading them back. Reported to staff on failure, like the others.
 */
export async function bookWrittenRows(rows: readonly PostingLite[]): Promise<number> {
  try {
    return await bookPostingRows(rows)
  } catch (err) {
    void reportError('Booking accepted weeks to the journal', err, { path: 'lib/money/acceptance-journal' })
    return 0
  }
}

/** Books the reversal postings just written for a withdrawn or corrected acceptance. */
export async function bookReversals(postingIds: readonly string[]): Promise<number> {
  if (postingIds.length === 0) return 0
  try {
    const rows = await prisma.orderPosting.findMany({ where: { id: { in: [...postingIds] } }, select: { ...SELECT, sourceId: true } })
    return await bookPostingRows(rows)
  } catch (err) {
    void reportError('Booking a withdrawn acceptance to the journal', err, { path: 'lib/money/acceptance-journal' })
    return 0
  }
}
