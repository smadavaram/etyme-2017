import { prisma } from '@/lib/db'
import { onAcceptance, type AcceptanceKind } from '@/lib/gl'
import { book, type Booking } from '@/lib/money/ledger-events'
import { reportError } from '@/lib/alerts'

/**
 * A week accepted, in each firm's own books (record 196).
 *
 * Derived from the order postings the acceptance already writes
 * (lib/order-postings), never typed. One posting row is one journal entry:
 *
 *   REVENUE on a client's own approval  → the client's goods receipt:
 *       Dr Contract labor / Cr GR/IR, at the PO rate (the supplier's bill
 *       rate) times the hours accepted. In the client's books.
 *   PAY or PREMIUM, the firm's own payroll → delivery, own W-2:
 *       Dr COGS / Cr Accrued wages. In the employer's books.
 *   PAY or PREMIUM, bought from a supplier → delivery, sub-supplied:
 *       Dr COGS / Cr GR/IR, on the firm's own sales line. This is also the
 *       firm's goods receipt on its PO: one cost, booked once.
 *
 * A REVENUE row is not revenue in the books: revenue is booked when the
 * bill is sent. BURDEN is an estimate for the margin screen; employer taxes
 * are booked at payroll release from the provider's figures.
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

/** The journal entry one posting books, or null where it books none. */
export function acceptanceBooking(p: PostingLite, ctx: AcceptanceContext): Booking | null {
  if (!p.txAmountCents) return null
  const reversal = p.source === 'REVERSAL' && !!p.reversalOfId
  const source = reversal ? 'REVERSAL' : 'TIMESHEET'
  const original = reversal ? p.reversalOfId! : p.id

  if (p.kind === 'REVENUE') {
    if (ctx.role !== 'CLIENT_APPROVAL' || !p.clientCompanyId) return null
    // Revenue is positive in the seller's books; in the client's books the
    // same figure is a cost received. A reversal row carries the opposite sign.
    return {
      companyId: p.clientCompanyId, source, sourceId: `gr:${p.id}`, currency: p.txCurrency,
      personId: p.personId, clientCompanyId: null, projectOrderId: null,
      reverses: reversal ? { source: 'TIMESHEET', sourceId: `gr:${original}` } : null,
      entry: onAcceptance({ kind: 'GOODS_RECEIPT', amountCents: p.txAmountCents, postedAt: p.postedAt, says: p.says }),
    }
  }
  if (p.kind === 'PAY' || p.kind === 'PREMIUM') {
    const kind: AcceptanceKind = ctx.ownPayroll ? 'DELIVERY_OWN' : 'DELIVERY_SUB'
    // A cost is negative in the order's books; a reversal of one is positive.
    return {
      companyId: p.companyId, source, sourceId: p.id, currency: p.txCurrency,
      personId: p.personId, clientCompanyId: p.clientCompanyId, projectOrderId: p.projectOrderId,
      reverses: reversal ? { source: 'TIMESHEET', sourceId: original } : null,
      entry: onAcceptance({ kind, amountCents: -p.txAmountCents, postedAt: p.postedAt, says: p.says, premium: p.kind === 'PREMIUM' }),
    }
  }
  return null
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
export async function bookPostingRows(rows: readonly PostingLite[]): Promise<number> {
  if (rows.length === 0) return 0
  const ctx = await contextsFor(rows)
  const bookings = rows.map((r) => acceptanceBooking(r, ctx.get(r.id)!)).filter((b): b is Booking => !!b)
  if (bookings.length === 0) return 0
  await prisma.$transaction(async (tx) => {
    for (const b of bookings) await book(tx, b)
  })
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
