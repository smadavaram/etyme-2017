import { prisma } from '@/lib/db'
import { DEFAULT_ACCOUNTS } from '@/lib/gl'

/**
 * Two views of one ledger (record 197).
 *
 *   ownerView      the small-firm owner: earned, owed both ways, margin, and
 *                  delivered-not-invoiced, in plain words. No debit, no credit.
 *   journalView    the bookkeeper or accountant: every entry, its lines, and
 *                  its assignment (firm, client, order, line, person, period).
 *   grirBalance    month end: the GR/IR balance is the accrual for hours
 *                  delivered and not yet invoiced, per firm, per currency.
 *
 * All three read the same journal rows in the firm's own books, so they
 * cannot disagree. Each currency is its own figure: never added together.
 */

export interface LineRow {
  code: string
  debitCents: number
  creditCents: number
  currency: string
}

/** Net balance of accounts, credit-positive for liabilities and revenue, debit-positive otherwise. */
function net(lines: readonly LineRow[], codes: readonly string[], creditNormal: boolean): number {
  return lines
    .filter((l) => codes.includes(l.code))
    .reduce((n, l) => n + (creditNormal ? l.creditCents - l.debitCents : l.debitCents - l.creditCents), 0)
}

export interface OwnerFigures {
  currency: string
  /** Billed, less credit notes: what the firm earned on bills sent. */
  earnedCents: number
  /** Cost of the hours: own pay, bought-in hours, overtime, employer taxes, variances. */
  costCents: number
  marginCents: number
  /** Margin over earned, in basis points; null with nothing earned. */
  marginBps: number | null
  /** Customers owe the firm (receivable). */
  owedToYouCents: number
  /** The firm owes suppliers on invoices received (payable). */
  youOweSuppliersCents: number
  /** Accepted hours whose supplier invoice has not come in yet (GR/IR). */
  deliveredNotInvoicedCents: number
  /** Own people's accepted hours not paid through payroll yet (accrued wages), plus payroll released and not yet split by the provider. */
  wagesOwedCents: number
}

const COST = ['5000', '5010', '5050', '5100', '5910', '5920']

/** The owner's figures from journal lines, one currency at a time. Pure. */
export function ownerFigures(lines: readonly LineRow[]): OwnerFigures[] {
  const currencies = [...new Set(lines.map((l) => l.currency))].sort()
  return currencies.map((currency) => {
    const mine = lines.filter((l) => l.currency === currency)
    const earned = net(mine, ['4000'], true) - net(mine, ['4900'], false)
    const cost = net(mine, COST, false)
    const margin = earned - cost
    return {
      currency,
      earnedCents: earned,
      costCents: cost,
      marginCents: margin,
      marginBps: earned > 0 ? Math.round((margin / earned) * 10_000) : null,
      owedToYouCents: net(mine, ['1100'], false),
      youOweSuppliersCents: net(mine, ['2100'], true),
      deliveredNotInvoicedCents: net(mine, ['2160'], true),
      wagesOwedCents: net(mine, ['2150', '2400'], true),
    }
  })
}

/** GR/IR per currency from journal lines. Pure. */
export function grirFrom(lines: readonly LineRow[]): { currency: string; cents: number }[] {
  const currencies = [...new Set(lines.filter((l) => l.code === '2160').map((l) => l.currency))].sort()
  return currencies.map((currency) => ({ currency, cents: net(lines.filter((l) => l.currency === currency), ['2160'], true) }))
}

/** The flags record 197 asks for, said in a few words each. Pure. */
export function ownerFlags(f: OwnerFigures, targetMarginBps = 1_000): string[] {
  const out: string[] = []
  if (f.marginBps != null && f.marginBps < targetMarginBps) out.push('Margin under target')
  if (f.deliveredNotInvoicedCents < 0) out.push('Invoiced above accepted hours')
  return out
}

async function linesOf(companyId: string, to?: Date, from?: Date): Promise<LineRow[]> {
  const rows = await prisma.journalLine.findMany({
    where: { entry: { companyId, postedAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } },
    select: { debitCents: true, creditCents: true, currency: true, account: { select: { code: true } } },
  })
  return rows.map((r) => ({ code: r.account.code, debitCents: r.debitCents, creditCents: r.creditCents, currency: r.currency }))
}

/** Month end: GR/IR in a firm's books up to (not including) `before`. */
export async function grirBalance(companyId: string, before?: Date) {
  return grirFrom(await linesOf(companyId, before))
}

/**
 * The owner's page: earned and margin for the period, and what is owed
 * both ways as it stands at the period's end.
 */
export async function ownerView(companyId: string, from: Date, to: Date) {
  const [period, standing] = await Promise.all([linesOf(companyId, to, from), linesOf(companyId, to)])
  const p = ownerFigures(period)
  const s = ownerFigures(standing)
  return s.map((st) => {
    const inPeriod = p.find((x) => x.currency === st.currency)
    const figures: OwnerFigures = {
      ...st,
      earnedCents: inPeriod?.earnedCents ?? 0,
      costCents: inPeriod?.costCents ?? 0,
      marginCents: inPeriod?.marginCents ?? 0,
      marginBps: inPeriod?.marginBps ?? null,
    }
    return { ...figures, flags: ownerFlags(figures) }
  })
}

export interface JournalRow {
  id: string
  postedAt: string
  source: string
  memo: string
  reverses: boolean
  /** Derived, never typed (record 197). */
  assignment: { firm: string; client: string | null; order: string | null; line: string | null; person: string | null; period: string }
  lines: { code: string; account: string; debitCents: number; creditCents: number; currency: string; memo: string | null }[]
  balanced: boolean
}

const NAME = new Map(DEFAULT_ACCOUNTS.map((a) => [a.code, a.name]))

/** The accountant's journal for a period, newest first, each entry with its assignment. */
export async function journalView(companyId: string, from: Date, to: Date, take = 500): Promise<JournalRow[]> {
  const entries = await prisma.journalEntry.findMany({
    where: { companyId, postedAt: { gte: from, lt: to } },
    orderBy: [{ postedAt: 'desc' }, { createdAt: 'desc' }],
    take,
    select: {
      id: true, postedAt: true, source: true, sourceId: true, memo: true, reversalOfId: true,
      company: { select: { name: true } },
      projectOrder: { select: { name: true } },
      lines: {
        select: {
          debitCents: true, creditCents: true, currency: true, memo: true,
          account: { select: { code: true, name: true } },
          person: { select: { name: true } },
          clientCompany: { select: { name: true } },
        },
      },
    },
  })
  // The line each acceptance entry sits on, read from the posting behind it.
  const postingIds = entries
    .filter((e) => (e.source === 'TIMESHEET' || e.source === 'REVERSAL') && e.sourceId)
    .map((e) => e.sourceId!.replace(/^gr:/, ''))
  const postings = postingIds.length
    ? await prisma.orderPosting.findMany({ where: { id: { in: postingIds } }, select: { id: true, sellContractId: true, buyContractId: true } })
    : []
  const postingOf = new Map(postings.map((p) => [p.id, p]))
  const invoiceIds = entries.filter((e) => e.source === 'INVOICE' && e.sourceId).map((e) => e.sourceId!)
  const billIds = entries.filter((e) => e.source === 'VENDOR_BILL' && e.sourceId).map((e) => e.sourceId!.replace(/:reversal$/, ''))
  const [invoices, bills] = await Promise.all([
    invoiceIds.length ? prisma.invoice.findMany({ where: { id: { in: invoiceIds } }, select: { id: true, number: true } }) : [],
    billIds.length ? prisma.vendorBill.findMany({ where: { id: { in: billIds } }, select: { id: true, number: true } }) : [],
  ])
  const invNo = new Map(invoices.map((i) => [i.id, i.number]))
  const billNo = new Map(bills.map((b) => [b.id, b.number]))

  return entries.map((e) => {
    const sid = e.sourceId ?? ''
    const posting = postingOf.get(sid.replace(/^gr:/, ''))
    const isGr = sid.startsWith('gr:')
    const line = posting
      ? lineOfPosting(posting, isGr)
      : e.source === 'INVOICE' ? `Bill ${invNo.get(sid) ?? short(sid)}`
        : e.source === 'VENDOR_BILL' ? `Invoice receipt ${billNo.get(sid.replace(/:reversal$/, '')) ?? short(sid)}`
          : null
    const first = e.lines.find((l) => l.person || l.clientCompany)
    const debit = e.lines.reduce((n, l) => n + l.debitCents, 0)
    const credit = e.lines.reduce((n, l) => n + l.creditCents, 0)
    return {
      id: e.id,
      postedAt: e.postedAt.toISOString().slice(0, 10),
      source: e.source,
      memo: e.memo,
      reverses: !!e.reversalOfId,
      assignment: {
        firm: e.company.name,
        client: first?.clientCompany?.name ?? null,
        order: e.projectOrder?.name ?? null,
        line,
        person: first?.person?.name ?? null,
        period: e.postedAt.toISOString().slice(0, 7),
      },
      lines: e.lines.map((l) => ({
        code: l.account.code, account: l.account.name ?? NAME.get(l.account.code) ?? l.account.code,
        debitCents: l.debitCents, creditCents: l.creditCents, currency: l.currency, memo: l.memo,
      })),
      balanced: debit === credit,
    }
  })
}

/**
 * The line an acceptance entry sits on (record 200): a cost on its buy
 * line, never the sales order; revenue on the sell line; a client's goods
 * receipt on the supplier's line, which is the client's PO line.
 */
export function lineOfPosting(p: { sellContractId: string | null; buyContractId: string | null }, goodsReceipt: boolean): string {
  if (goodsReceipt) return `PO line ${short(p.sellContractId)}`
  if (p.buyContractId) return `PO line ${short(p.buyContractId)}`
  return `SO line ${short(p.sellContractId)}`
}

function short(id: string | null | undefined): string {
  return id ? id.slice(-6) : '—'
}
