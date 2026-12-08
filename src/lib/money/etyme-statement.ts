/**
 * A firm's monthly statement from Etyme (decisions 177, 189, 191): one issued
 * invoice read back as lines a person reads, in dollars and counts. Pure, no
 * database. It never computes a fee: it says what the invoice already holds,
 * and refuses rather than show a statement whose lines do not add up.
 */
import { ETYME_LINE_KINDS, lateLineDescription, lateMonthOf } from './tenant-fee'
import { TAX_NOT_CALCULATED } from './billing-module'

/**
 * The heading for each line kind. A heading names the kind and never a
 * rate or a share: what the line is for, at what rate, for which client,
 * is the line's own stored description, printed under it.
 */
export const STATEMENT_LINE_WORDS: Record<(typeof ETYME_LINE_KINDS)[number], string> = {
  SEATS: 'Seats',
  CLIENT_FEE: 'Client fee',
  CLIENT_FEE_ABSORBED: 'Client fee you pay',
  FLOW_BUYER: 'Flow fee',
  FLOW_SELLER: 'Flow fee',
  CREDIT_PACKAGE: 'AI credits package',
  CREDIT_PACK: 'AI credits package',
  SERVICE: 'Services',
  ROYALTY: 'Royalty',
  TAX: 'Tax',
}

export { lateLineDescription, lateMonthOf }

export interface StatementInvoice {
  number: string
  periodStart: Date | string | null
  currency: string
  subtotalCents: number
  taxCents: number
  totalCents: number
  status: 'ISSUED' | 'PAID' | 'REPORTED'
  lines: readonly { kind: string; description: string; quantity: number; amountCents: number }[]
  creditNotes: readonly { number: string; amountCents: number; reason: string }[]
}

export interface StatementLine {
  kind: string
  /** The kind's heading, with no rate in it. */
  label: string
  /** The invoice line's own words, as stored: rate, client, service. */
  description: string
  /** The month a late line belongs to; null for this month's own lines. */
  lateFor: string | null
  quantity: number
  amountCents: number
}

export type StatementBadge = 'Paid' | 'Reported, waiting for Etyme' | 'Due' | 'Credited in full'

export type FirmStatement =
  | {
      ok: true
      number: string
      /** YYYY-MM of the period, or null where the invoice names none. */
      month: string | null
      lines: StatementLine[]
      credits: { number: string; amountCents: number; reason: string }[]
      totalCents: number
      creditedCents: number
      /** What the statement comes to after its credit notes. */
      netCents: number
      /** What is owed on it now: the net after credits, nothing once paid. */
      amountDueCents: number
      /** The invoice's tax note where tax was not worked out ("Tax not yet calculated"). */
      taxNote: string | null
      counts: { lines: number; lateLines: number; creditNotes: number }
      badge: StatementBadge
    }
  | { ok: false; number: string; says: string }

const isCents = (n: number) => Number.isInteger(n) && n >= 0
const monthKey = (d: Date | string | null): string | null => {
  if (d == null) return null
  const t = typeof d === 'string' ? new Date(d) : d
  return Number.isNaN(t.getTime()) ? null : t.toISOString().slice(0, 7)
}

/** One invoice as a statement, or a sentence saying why it cannot be shown. */
export function firmStatement(inv: StatementInvoice): FirmStatement {
  const no = (says: string): FirmStatement => ({ ok: false, number: inv.number, says })
  if (inv.currency !== 'USD') return no(`Statement ${inv.number} is in ${inv.currency}. Etyme bills in dollars, so a person checks it before it is shown.`)
  for (const l of inv.lines) {
    if (!(l.kind in STATEMENT_LINE_WORDS)) return no(`Statement ${inv.number} holds a line Etyme does not bill (${l.kind}). A person checks it before it is shown.`)
    if (!isCents(l.amountCents)) return no(`Statement ${inv.number} holds a line that is not whole cents. A person checks it before it is shown.`)
  }
  if (inv.creditNotes.some((c) => !isCents(c.amountCents))) return no(`Statement ${inv.number} holds a credit note that is not whole cents. A person checks it before it is shown.`)
  const taxLines = inv.lines.filter((l) => l.kind === 'TAX').reduce((t, l) => t + l.amountCents, 0)
  const feeLines = inv.lines.filter((l) => l.kind !== 'TAX').reduce((t, l) => t + l.amountCents, 0)
  if (feeLines !== inv.subtotalCents || taxLines !== inv.taxCents || inv.subtotalCents + inv.taxCents !== inv.totalCents)
    return no(`Statement ${inv.number}: its lines do not add up to its total. A person checks it before it is shown.`)
  const creditedCents = inv.creditNotes.reduce((t, c) => t + c.amountCents, 0)
  if (creditedCents > inv.totalCents) return no(`Statement ${inv.number}: its credit notes come to more than it billed. A person checks it before it is shown.`)
  // Tax at $0 was not worked out (177), so its line says so, never "Tax".
  const taxNote = inv.taxCents === 0 ? TAX_NOT_CALCULATED : null
  const lines: StatementLine[] = inv.lines.map((l) => ({
    kind: l.kind,
    label: l.kind === 'TAX' && l.amountCents === 0 ? TAX_NOT_CALCULATED : STATEMENT_LINE_WORDS[l.kind as keyof typeof STATEMENT_LINE_WORDS],
    description: l.description,
    lateFor: lateMonthOf(l.description),
    quantity: l.quantity,
    amountCents: l.amountCents,
  }))
  const netCents = inv.totalCents - creditedCents
  return {
    ok: true,
    number: inv.number,
    month: monthKey(inv.periodStart),
    lines,
    credits: inv.creditNotes.map((c) => ({ number: c.number, amountCents: c.amountCents, reason: c.reason })),
    totalCents: inv.totalCents,
    creditedCents,
    netCents,
    amountDueCents: inv.status === 'PAID' ? 0 : netCents,
    taxNote,
    counts: { lines: lines.filter((l) => l.kind !== 'TAX').length, lateLines: lines.filter((l) => l.lateFor).length, creditNotes: inv.creditNotes.length },
    badge:
      inv.status === 'PAID' ? 'Paid'
      : netCents === 0 ? 'Credited in full'
      : inv.status === 'REPORTED' ? 'Reported, waiting for Etyme'
      : 'Due',
  }
}
