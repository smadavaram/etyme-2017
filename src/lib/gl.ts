/**
 * The journal, and how a posting becomes one.
 *
 * ── What this is, and firmly is not ──────────────────────────────────
 *
 * Not a general ledger. We are not replacing anybody's ERP and should not
 * try: no trial balance, no period close, no statutory reporting, no
 * consolidation. A staffing platform that grows a finance system inside
 * it becomes a bad finance system attached to a good staffing platform.
 *
 * What it is: one canonical double-entry journal behind the postings, and
 * a mapping per accounting system.
 *
 * ── Why bother, rather than exporting the postings directly ──────────
 *
 * Because without it, every integration is its own transformation of our
 * posting shapes into somebody else's — an enterprise ERP for a client,
 * a mid-market one for a vendor, a small-business one for a smaller one, and a CSV
 * for the firm with no system at all. Five transformations, each able to
 * be wrong on its own, drifting apart as the posting kinds grow.
 *
 * With a journal there is one thing to get right and five mappings that
 * are only lookup tables. And a balanced journal is what an auditor asks
 * for anyway, so it earns its keep twice.
 *
 * ── The one rule ─────────────────────────────────────────────────────
 *
 * Debits equal credits. Every entry, no exceptions, checked before it is
 * written rather than reconciled afterwards.
 */

import { decimalsFor, wholeFromMinor } from '@/lib/money'
import type { PostingKind } from '@/lib/order'

export type AccountType = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE'
export type Side = 'DEBIT' | 'CREDIT'

export interface Account {
  code: string
  name: string
  type: AccountType
  normalSide: Side
}

/**
 * A starting chart of accounts for a staffing firm.
 *
 * Deliberately small. A firm with its own chart maps ours onto theirs and
 * never sees these codes; a firm without one can work from this on day
 * one. Neither group is served by forty accounts they have to read.
 */
export const DEFAULT_ACCOUNTS: Account[] = [
  // Balance sheet
  { code: '1100', name: 'Accounts receivable', type: 'ASSET', normalSide: 'DEBIT' },
  { code: '1150', name: 'Unbilled revenue', type: 'ASSET', normalSide: 'DEBIT' },
  { code: '1200', name: 'Cash', type: 'ASSET', normalSide: 'DEBIT' },
  // Money released by Etyme's bank file and not yet confirmed by the bank
  // (record 203, row 2). Only on the bank-file path; when the company's own
  // system pays, Etyme posts no cash entry at all.
  { code: '1210', name: 'Bank clearing', type: 'ASSET', normalSide: 'DEBIT' },
  { code: '2100', name: 'Accounts payable', type: 'LIABILITY', normalSide: 'CREDIT' },
  { code: '2150', name: 'Accrued wages', type: 'LIABILITY', normalSide: 'CREDIT' },
  // Goods received, invoice not yet received (record 196). Credited when a
  // week is accepted, cleared when the supplier's invoice is typed in.
  // Its balance at month end is the accrual for delivered, not invoiced.
  { code: '2160', name: 'GR/IR (received, not invoiced)', type: 'LIABILITY', normalSide: 'CREDIT' },
  { code: '2200', name: 'Payroll taxes payable', type: 'LIABILITY', normalSide: 'CREDIT' },
  { code: '2250', name: 'Sales tax payable', type: 'LIABILITY', normalSide: 'CREDIT' },
  // Payroll released before the provider returns its figures: gross is
  // owed to the provider's run, split into net pay and withholdings only
  // when the provider says what they are.
  { code: '2400', name: 'Payroll clearing', type: 'LIABILITY', normalSide: 'CREDIT' },
  { code: '2410', name: 'Net pay payable', type: 'LIABILITY', normalSide: 'CREDIT' },
  { code: '2420', name: 'Withholdings payable', type: 'LIABILITY', normalSide: 'CREDIT' },
  // An approved expense owed back to the worker (record 203 row 9, amendment):
  // credited on approval, cleared by the salary run or the payment run.
  { code: '2430', name: 'Expenses owed to workers', type: 'LIABILITY', normalSide: 'CREDIT' },
  // Held back from a consultant's share. Somebody else's money on our
  // balance sheet, which is exactly why it is a liability and not revenue.
  { code: '2300', name: 'Consultant bench reserve', type: 'LIABILITY', normalSide: 'CREDIT' },

  // Trading
  { code: '4000', name: 'Placement revenue', type: 'REVENUE', normalSide: 'CREDIT' },
  { code: '4100', name: 'Expenses rebilled', type: 'REVENUE', normalSide: 'CREDIT' },
  // Contra revenue: credit notes given. Debit-normal, read beside 4000.
  { code: '4900', name: 'Sales deductions (credit notes)', type: 'REVENUE', normalSide: 'DEBIT' },
  { code: '5000', name: 'Consultant pay', type: 'EXPENSE', normalSide: 'DEBIT' },
  { code: '5010', name: 'Overtime and on-call', type: 'EXPENSE', normalSide: 'DEBIT' },
  // Hours bought for the firm's own use, not sold onward: a client's
  // goods receipt lands here, on its cost center.
  { code: '5050', name: 'Contract labor', type: 'EXPENSE', normalSide: 'DEBIT' },
  { code: '5100', name: 'Employer burden', type: 'EXPENSE', normalSide: 'DEBIT' },
  { code: '5200', name: 'Reimbursed expenses', type: 'EXPENSE', normalSide: 'DEBIT' },
  { code: '5300', name: 'Commission', type: 'EXPENSE', normalSide: 'DEBIT' },
  { code: '5400', name: 'Immigration and legal', type: 'EXPENSE', normalSide: 'DEBIT' },
  { code: '5910', name: 'Purchase price variance', type: 'EXPENSE', normalSide: 'DEBIT' },
  { code: '5920', name: 'Purchase quantity variance', type: 'EXPENSE', normalSide: 'DEBIT' },
  { code: '6000', name: 'Back office and overhead', type: 'EXPENSE', normalSide: 'DEBIT' },
]

export interface Line {
  accountCode: string
  debitCents: number
  creditCents: number
  memo?: string
}

export interface Entry {
  postedAt: Date
  memo: string
  lines: Line[]
}

/**
 * The account each kind of posting hits, and its contra.
 *
 * Written as a table on purpose. Every argument about where a cost
 * belongs is settled here, once, in a place somebody who is not a
 * programmer can be walked through.
 */
const RULES: Record<PostingKind, { account: string; contra: string; what: string }> = {
  // Earned but not yet invoiced. Moves to receivable when the invoice is
  // raised; recognizing it straight into AR would report a debt the client
  // has never been told about.
  // Written debit-first like the rest: debit unbilled revenue (an asset),
  // credit placement revenue. It reaches this table with a positive sign
  // and so is not swapped.
  REVENUE: { account: '1150', contra: '4000', what: 'Revenue earned' },
  PAY: { account: '5000', contra: '2150', what: 'Consultant pay' },
  PREMIUM: { account: '5010', contra: '2150', what: 'Overtime and on-call' },
  BURDEN: { account: '5100', contra: '2200', what: 'Employer burden' },
  EXPENSE: { account: '5200', contra: '2100', what: 'Expenses' },
  COMMISSION: { account: '5300', contra: '2100', what: 'Commission' },
  VISA: { account: '5400', contra: '2100', what: 'Immigration and legal' },
  OVERHEAD: { account: '6000', contra: '2100', what: 'Back office and overhead' },
  // Held back from a consultant's share. It stops being an expense and
  // becomes something we owe them, so it sits on the balance sheet rather
  // than in the month's cost.
  RESERVE: { account: '5000', contra: '2300', what: 'Held to bench reserve' },
  SETTLEMENT: { account: '6000', contra: '6000', what: 'Settlement' },
}

/**
 * One posting, as a balanced pair of lines.
 *
 * The posting's own sign decides the direction: money in credits revenue
 * and debits the asset, money out debits the expense and credits what is
 * owed. Reversals fall out of this for free, because a reversal is a
 * posting with the opposite sign.
 */
export function entryFor(p: {
  kind: PostingKind
  amountCents: number
  postedAt: Date
  says: string
}): Entry {
  const rule = RULES[p.kind]
  const magnitude = Math.abs(p.amountCents)

  // The table already puts the debit and the credit the right way round
  // for each kind — money in debits an asset and credits income, money
  // out debits an expense and credits a payable — so the sign only
  // decides which way to swap them. A reversal falls out for free,
  // because a reversal is a posting with the opposite sign.
  const [debitAccount, creditAccount] =
    p.amountCents >= 0 ? [rule.account, rule.contra] : [rule.contra, rule.account]

  const lines: Line[] = [
    { accountCode: debitAccount, debitCents: magnitude, creditCents: 0, memo: rule.what },
    { accountCode: creditAccount, debitCents: 0, creditCents: magnitude, memo: rule.what },
  ]

  return { postedAt: p.postedAt, memo: p.says, lines }
}

/**
 * A bill sent: the receivable raised from unbilled revenue (records 200,
 * 203). Revenue was earned when the week was approved (Dr 1150 / Cr 4000);
 * the bill moves it to AR and never credits revenue a second time. Tax on
 * the bill is owed to the state, never revenue.
 */
export function onInvoice(amountCents: number, postedAt: Date, ref: string, taxCents = 0): Entry {
  const n = Math.abs(amountCents)
  const tax = Math.min(Math.max(0, Math.round(taxCents)), n)
  const lines: Line[] = [
    { accountCode: '1100', debitCents: n, creditCents: 0, memo: 'Receivable raised' },
    { accountCode: '1150', debitCents: 0, creditCents: n - tax, memo: 'Unbilled revenue billed' },
  ]
  if (tax > 0) lines.push({ accountCode: '2250', debitCents: 0, creditCents: tax, memo: 'Sales tax on the bill' })
  return { postedAt, memo: `Billed ${ref}`, lines: lines.filter((l) => l.debitCents + l.creditCents > 0) }
}

/**
 * A credit note is the invoice entry, backwards, in the invoice's period.
 *
 * ── The two things this gets right that a manual credit does not ─────
 *
 * **It reverses revenue and not cash.** Crediting a client is not a
 * payment to them: no money moves. The receivable goes down and the
 * revenue that raised it goes down with it. Booking a credit against cash
 * would report a payment out that never happened.
 *
 * **It posts to the period the invoice belonged to.** March revenue
 * credited in June is a March correction. Posting it to June overstates
 * one quarter and understates the next, and the two errors never meet
 * because they are in different reports.
 *
 * The reason code travels in the memo rather than in the accounts. Which
 * account a credit hits is a question about revenue; WHY it was given is
 * a question about how we bill, and the second one is answered by
 * counting reason codes, not by reading a chart.
 */
export function onCreditNote(
  amountCents: number,
  /** The date the INVOICE belonged to, not today. */
  postedAt: Date,
  ref: string,
  reasonCode: string
): Entry {
  const n = Math.abs(amountCents)
  return {
    postedAt,
    memo: `Credit note against ${ref} — ${reasonCode}`,
    lines: [
      { accountCode: '4900', debitCents: n, creditCents: 0, memo: 'Revenue given up (sales deduction)' },
      { accountCode: '1100', debitCents: 0, creditCents: n, memo: 'Receivable reduced' },
    ],
  }
}

/** Cash arriving clears the receivable. Nothing about margin changes. */
export function onReceipt(amountCents: number, postedAt: Date, ref: string): Entry {
  const n = Math.abs(amountCents)
  return {
    postedAt,
    memo: `Received against ${ref}`,
    lines: [
      { accountCode: '1200', debitCents: n, creditCents: 0, memo: 'Cash in' },
      { accountCode: '1100', debitCents: 0, creditCents: n, memo: 'Receivable cleared' },
    ],
  }
}

/** Paying a consultant or a supplier clears what was owed. */
export function onPayment(
  amountCents: number,
  postedAt: Date,
  ref: string,
  owedAccount: '2150' | '2100' | '2200' | '2300' = '2150'
): Entry {
  const n = Math.abs(amountCents)
  return {
    postedAt,
    memo: `Paid ${ref}`,
    lines: [
      { accountCode: owedAccount, debitCents: n, creditCents: 0, memo: 'Liability cleared' },
      { accountCode: '1200', debitCents: 0, creditCents: n, memo: 'Cash out' },
    ],
  }
}

// ── Acceptance, invoice receipt and payroll (record 196) ─────────────

/**
 * A week accepted, in one firm's books.
 *
 *   GOODS_RECEIPT  the firm buys the hours for its own use (an end client):
 *                  Dr Contract labor / Cr GR/IR, at the PO rate.
 *   DELIVERY_SUB   the firm bought the hours from a supplier: Dr Contract
 *                  labor / Cr GR/IR, on its buy line (records 200, 203).
 *   DELIVERY_OWN   the firm employs the person: Dr Consultant pay /
 *                  Cr Accrued wages, on its buy line.
 *
 * A negative amount is a withdrawn acceptance: the same lines, swapped.
 */
export type AcceptanceKind = 'GOODS_RECEIPT' | 'DELIVERY_SUB' | 'DELIVERY_OWN'

export function onAcceptance(a: {
  kind: AcceptanceKind
  amountCents: number
  postedAt: Date
  says: string
  /** Overtime premium goes to its own cost line. */
  premium?: boolean
}): Entry {
  const n = Math.abs(a.amountCents)
  const cost = a.kind === 'DELIVERY_OWN' ? (a.premium ? '5010' : '5000') : '5050'
  const owed = a.kind === 'DELIVERY_OWN' ? '2150' : '2160'
  const what =
    a.kind === 'GOODS_RECEIPT' ? 'Goods receipt: hours accepted'
      : a.kind === 'DELIVERY_SUB' ? 'Goods receipt: hours accepted from the supplier'
        : 'Wages accrued: own employee hours accepted'
  const [dr, cr] = a.amountCents >= 0 ? [cost, owed] : [owed, cost]
  return {
    postedAt: a.postedAt,
    memo: (a.amountCents < 0 ? 'Reverses acceptance: ' : '') + a.says,
    lines: [
      { accountCode: dr, debitCents: n, creditCents: 0, memo: what },
      { accountCode: cr, debitCents: 0, creditCents: n, memo: what },
    ],
  }
}

/**
 * A supplier's invoice typed in: GR/IR cleared at what was received, AP at
 * what was billed, and any difference to a named variance account.
 *
 * The quantity variance is the hours billed beyond (or short of) the hours
 * accepted, at the PO rate the receipt was valued at; the price variance is
 * what is left. Lines with no hours (an expense, a milestone) and weeks with
 * no goods receipt on the books go to Contract labor, said in the memo.
 */
export function onSupplierInvoice(a: {
  postedAt: Date
  ref: string
  /** The whole invoice, what is owed the supplier. */
  billedCents: number
  /** The part of it on hours lines, and those hours. */
  hoursBilledCents: number
  hoursBilled: number
  /** What the goods receipt credited to GR/IR for these weeks and not yet cleared, and the hours accepted. Null where nothing was received on the books. */
  received: { cents: number; hours: number } | null
  /** How it reached the payer; typed in unless said (a bill sent through Etyme arrives by itself). */
  arrived?: string
}): Entry {
  const total = Math.abs(a.billedCents)
  const hoursPart = Math.min(Math.abs(a.hoursBilledCents), total)
  const other = total - hoursPart
  const lines: Line[] = []
  const push = (code: string, cents: number, memo: string) => {
    if (cents > 0) lines.push({ accountCode: code, debitCents: cents, creditCents: 0, memo })
    if (cents < 0) lines.push({ accountCode: code, debitCents: 0, creditCents: -cents, memo })
  }
  if (a.received && a.received.cents > 0) {
    const gr = a.received.cents
    push('2160', gr, 'GR/IR cleared at the received value')
    const diff = hoursPart - gr
    const poRate = a.received.hours > 0 ? gr / a.received.hours : 0
    const qty = poRate > 0 ? Math.round((a.hoursBilled - a.received.hours) * poRate) : 0
    push('5920', qty, 'Hours billed differ from hours accepted')
    push('5910', diff - qty, 'Billed rate differs from the PO rate')
  } else {
    push('5050', hoursPart, 'No goods receipt on the books for these weeks; booked straight to cost')
  }
  push('5050', other, 'Billed without hours (expense or milestone); no receipt to clear')
  lines.push({ accountCode: '2100', debitCents: 0, creditCents: total, memo: 'Owed to the supplier' })
  return { postedAt: a.postedAt, memo: `Invoice receipt ${a.ref} ${a.arrived ?? 'typed in'}`, lines }
}

/**
 * Payroll released. With the provider's figures: Dr Accrued wages + Dr
 * Employer taxes / Cr Net pay payable / Cr Withholdings / Cr Employer
 * taxes payable. Without them (not returned yet), gross only: Dr Accrued
 * wages / Cr Payroll clearing, and the memo says so. No tax is worked out
 * here.
 */
export function onPayrollRelease(a: {
  postedAt: Date
  ref: string
  grossCents: number
  provider: { netPayCents: number; withholdingsCents: number; employerTaxesCents: number } | null
}): Entry {
  const gross = Math.abs(a.grossCents)
  if (!a.provider) {
    return {
      postedAt: a.postedAt,
      memo: `Payroll released ${a.ref}: gross only, the payroll provider has not returned net pay and taxes yet`,
      lines: [
        { accountCode: '2150', debitCents: gross, creditCents: 0, memo: 'Accrued wages cleared' },
        { accountCode: '2400', debitCents: 0, creditCents: gross, memo: 'Gross owed to the payroll run, split when the provider returns it' },
      ],
    }
  }
  const { netPayCents: net, withholdingsCents: wh, employerTaxesCents: er } = a.provider
  const lines: Line[] = [
    { accountCode: '2150', debitCents: gross, creditCents: 0, memo: 'Accrued wages cleared' },
    { accountCode: '5100', debitCents: er, creditCents: 0, memo: 'Employer taxes, as the provider returned them' },
    { accountCode: '2410', debitCents: 0, creditCents: net, memo: 'Net pay owed to the person' },
    { accountCode: '2420', debitCents: 0, creditCents: wh, memo: 'Withheld from pay' },
    { accountCode: '2200', debitCents: 0, creditCents: er, memo: 'Employer taxes owed' },
  ]
  return { postedAt: a.postedAt, memo: `Payroll released ${a.ref}`, lines: lines.filter((l) => l.debitCents + l.creditCents > 0) }
}

// ── The payroll register and bank clearing (record 203) ─────────────

/** One person's figures from the payroll provider's register for a run. */
export interface RegisterRow {
  personId: string
  /** How the person is named in a refusal. Falls back to the id. */
  label?: string
  grossCents: number
  netCents: number
  withholdingsCents: number
  employerTaxesCents: number
}

/** Net plus withholdings must equal gross for every person, or nothing is posted. */
export function checkPayrollRegister(rows: readonly RegisterRow[]): { ok: true } | { ok: false; says: string } {
  if (rows.length === 0) return { ok: false, says: 'The register has no people in it. Upload the register for this run.' }
  const NAMES = { grossCents: 'gross', netCents: 'net pay', withholdingsCents: 'withholdings', employerTaxesCents: 'employer taxes' } as const
  for (const r of rows) {
    for (const [f, n] of Object.entries(NAMES) as [keyof typeof NAMES, string][]) {
      if (r[f] < 0) return { ok: false, says: `${r.label ?? r.personId}: ${n} is below zero. A register amount is never negative; fix the register and upload it again.` }
    }
    const sum = r.netCents + r.withholdingsCents
    if (sum !== r.grossCents) {
      return { ok: false, says: `${r.label ?? r.personId}: net pay ${money(r.netCents)} plus withholdings ${money(r.withholdingsCents)} is ${money(sum)}, not the gross ${money(r.grossCents)}. Fix the register and upload it again.` }
    }
  }
  return { ok: true }
}

/**
 * The payroll result, from the provider's register (record 203, rows 1, 4,
 * 6). The release already moved the gross off Accrued wages to Payroll
 * clearing (record 196), so the register clears Payroll clearing, never
 * Accrued wages a second time: Dr Payroll clearing (what was released) +
 * Dr Employer burden / Cr Net pay payable, Cr Withholdings payable, Cr
 * Payroll taxes payable. A gross that differs from what was released posts
 * the difference to Consultant pay as a payroll true-up line, with its
 * reason. Throws on a register that does not add up: it is never posted.
 */
export function onPayrollRegister(a: { postedAt: Date; ref: string; rows: readonly RegisterRow[]; releasedCents: number }): Entry {
  const check = checkPayrollRegister(a.rows)
  if (!check.ok) throw new Error(check.says)
  if (a.releasedCents < 0) throw new Error('What a run released is never below zero.')
  const sum = (f: (r: RegisterRow) => number) => a.rows.reduce((n, r) => n + f(r), 0)
  const gross = sum((r) => r.grossCents)
  const net = sum((r) => r.netCents)
  const wh = sum((r) => r.withholdingsCents)
  const er = sum((r) => r.employerTaxesCents)
  const released = a.releasedCents
  const diff = gross - released
  const why = `Payroll true-up: the provider’s gross ${money(gross)} differs from the ${money(released)} released`
  const lines: Line[] = [
    { accountCode: '2400', debitCents: released, creditCents: 0, memo: 'Payroll clearing closed: the gross the release moved off accrued wages' },
    { accountCode: '5000', debitCents: Math.max(diff, 0), creditCents: Math.max(-diff, 0), memo: why },
    { accountCode: '5100', debitCents: er, creditCents: 0, memo: 'Employer taxes, from the provider’s register' },
    { accountCode: '2410', debitCents: 0, creditCents: net, memo: 'Net pay owed to the people' },
    { accountCode: '2420', debitCents: 0, creditCents: wh, memo: 'Withheld from pay' },
    { accountCode: '2200', debitCents: 0, creditCents: er, memo: 'Employer taxes owed' },
  ]
  return { postedAt: a.postedAt, memo: `Payroll result ${a.ref}, from the provider’s register`, lines: lines.filter((l) => l.debitCents + l.creditCents > 0) }
}

/** How a kind of payment leaves: Etyme's bank file, or the company's own system (record 203, row 2). */
export type PaymentPath = 'ETYME_FILE' | 'OWN_ERP'

function clearing(postedAt: Date, memo: string, owed: string, cents: number): Entry {
  const n = Math.abs(cents)
  return {
    postedAt, memo,
    lines: [
      { accountCode: owed, debitCents: n, creditCents: 0, memo: 'Liability cleared' },
      { accountCode: '1210', debitCents: 0, creditCents: n, memo: 'Released in Etyme’s bank file, not yet confirmed by the bank' },
    ],
  }
}

/** Net pay released. Etyme's file: Dr Net pay payable / Cr Bank clearing. Own system: no cash entry. */
export function onNetPayReleased(a: { postedAt: Date; ref: string; amountCents: number; path: PaymentPath }): Entry | null {
  return a.path === 'ETYME_FILE' ? clearing(a.postedAt, `Net pay released ${a.ref}`, '2410', a.amountCents) : null
}

/** A supplier paid. Etyme's file: Dr Accounts payable / Cr Bank clearing. Own system: no cash entry. */
export function onVendorPaid(a: { postedAt: Date; ref: string; amountCents: number; path: PaymentPath }): Entry | null {
  return a.path === 'ETYME_FILE' ? clearing(a.postedAt, `Supplier paid ${a.ref}`, '2100', a.amountCents) : null
}

/** The bank confirms a file Etyme released: Dr Bank clearing / Cr Cash. */
export function onBankConfirmed(a: { postedAt: Date; ref: string; amountCents: number }): Entry {
  const n = Math.abs(a.amountCents)
  return {
    postedAt: a.postedAt, memo: `Bank confirmed ${a.ref}`,
    lines: [
      { accountCode: '1210', debitCents: n, creditCents: 0, memo: 'Bank clearing cleared' },
      { accountCode: '1200', debitCents: 0, creditCents: n, memo: 'Cash out, as the bank confirmed' },
    ],
  }
}

// ── The one rule ──────────────────────────────────────────────────────

export interface Balance {
  balanced: boolean
  debitCents: number
  creditCents: number
  differenceCents: number
  says: string
}

/**
 * Debits equal credits, checked before writing.
 *
 * Reconciling afterwards means discovering in March that February was
 * wrong, by which time somebody has already filed something.
 */
export function balance(e: Entry): Balance {
  const debit = e.lines.reduce((n, l) => n + l.debitCents, 0)
  const credit = e.lines.reduce((n, l) => n + l.creditCents, 0)
  const diff = debit - credit

  return {
    balanced: diff === 0,
    debitCents: debit,
    creditCents: credit,
    differenceCents: diff,
    says:
      diff === 0
        ? `Balanced at ${money(debit)}.`
        : `Out by ${money(Math.abs(diff))} — ${money(debit)} debit against ${money(credit)} credit. ` +
          `This will not be written.`,
  }
}

/** A line with a debit and a credit on it is a mistake, not a shortcut. */
export function wellFormed(e: Entry): string[] {
  const problems: string[] = []
  if (e.lines.length < 2) problems.push('An entry needs at least two lines.')
  for (const [i, l] of e.lines.entries()) {
    if (l.debitCents < 0 || l.creditCents < 0) {
      problems.push(`Line ${i + 1} has a negative amount. Use the other side instead.`)
    }
    if (l.debitCents > 0 && l.creditCents > 0) {
      problems.push(`Line ${i + 1} has both a debit and a credit. It has to be one or the other.`)
    }
    if (l.debitCents === 0 && l.creditCents === 0) {
      problems.push(`Line ${i + 1} moves nothing.`)
    }
  }
  if (!balance(e).balanced) problems.push(balance(e).says)
  return problems
}

/** Reverses an entry by swapping every side. Nothing is deleted. */
export function reverse(e: Entry, why: string): Entry {
  return {
    // The period it belonged to, not the period somebody noticed.
    postedAt: e.postedAt,
    memo: `Reverses: ${e.memo} — ${why}`,
    lines: e.lines.map((l) => ({
      accountCode: l.accountCode,
      debitCents: l.creditCents,
      creditCents: l.debitCents,
      memo: l.memo,
    })),
  }
}

// ── Speaking their language ───────────────────────────────────────────

export type ErpSystem =
  | 'SAP' | 'ORACLE' | 'WORKDAY'
  | 'NETSUITE' | 'QUICKBOOKS' | 'XERO'
  | 'CSV'

/**
 * Which accounting systems each side of the market actually runs.
 *
 * Not a preference. A client running an enterprise ERP will not adopt our
 * chart of accounts and a two-person vendor on a small-business ledger has
 * no chart to adopt.
 * The mapping goes to them.
 */
export const TYPICALLY: Record<ErpSystem, 'CLIENT' | 'VENDOR' | 'EITHER'> = {
  SAP: 'CLIENT',
  ORACLE: 'CLIENT',
  WORKDAY: 'CLIENT',
  NETSUITE: 'VENDOR',
  QUICKBOOKS: 'VENDOR',
  XERO: 'VENDOR',
  CSV: 'EITHER',
}

export interface ExportRow {
  /** Their account code, from the map. */
  account: string
  debit: string
  credit: string
  currency: string
  date: string
  memo: string
  /** Their cost object, where their system demands one on every line. */
  costObject?: string
  reference?: string
}

/**
 * Turns one entry into rows in a shape a given system will take.
 *
 * Refuses on an unmapped account rather than substituting a default. A
 * line landing in a suspense account is a line somebody has to chase in a
 * month, and they will chase it in our direction.
 */
export function toExport(
  e: Entry,
  system: ErpSystem,
  map: Record<string, { account: string; costObject?: string }>,
  currency: string,
  reference?: string
): { rows: ExportRow[]; unmapped: string[] } {
  const unmapped = [...new Set(e.lines.map((l) => l.accountCode).filter((c) => !map[c]))]
  if (unmapped.length > 0) return { rows: [], unmapped }

  const date = e.postedAt.toISOString().slice(0, 10)

  return {
    rows: e.lines.map((l) => ({
      account: map[l.accountCode].account,
      // Whole currency by the currency's own exponent: 450,000 yen is 450000, never 4500.00.
      debit: l.debitCents === 0 ? '' : wholeOf(l.debitCents, currency),
      credit: l.creditCents === 0 ? '' : wholeOf(l.creditCents, currency),
      currency,
      date,
      memo: l.memo ?? e.memo,
      costObject: map[l.accountCode].costObject,
      reference,
    })),
    unmapped: [],
  }
}

/** A figure for an accounting file: whole units, the currency's own decimals, no grouping. */
function wholeOf(minor: number, currency: string): string {
  return wholeFromMinor(minor, currency).toFixed(decimalsFor(currency))
}

function money(cents: number): string {
  const n = Math.abs(cents) / 100
  return `${cents < 0 ? '-' : ''}$${n.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}
