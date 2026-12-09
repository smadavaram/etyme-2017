import type { Entry } from '@/lib/gl'

/**
 * A company's expense types, how an approved expense posts, and when it is
 * paid back (records 202, 203 and its amendment, 205 item 6).
 *
 * Done the way an ERP does it: each expense type maps to a GL account in a
 * company table; approval posts the expense against a worker payable (2430);
 * the salary run or the payment run clears it. The type's rules warn and ask
 * for a reason; they never block (record 202).
 */

export interface ExpenseTypeRule {
  name: string
  glAccount: string
  /** A receipt is required above this amount. Null: always required. */
  receiptRequiredAboveCents: number | null
  capCents: number | null
  /** Per mile or per day. Null: claimed at cost. */
  rateCents: number | null
  billableDefault: boolean
  taxable: boolean
}

const t = (name: string, o: Partial<ExpenseTypeRule> = {}): ExpenseTypeRule => ({
  name, glAccount: '5200', receiptRequiredAboveCents: 7500, capCents: null, rateCents: null,
  billableDefault: true, taxable: false, ...o,
})

/**
 * The starting set, as drawn in record 203. A company edits or adds to it
 * without a release. Rates are starting values the company sets for itself;
 * mileage starts at 70 cents a mile and per diem at $59 a day.
 */
export const STARTING_EXPENSE_TYPES: readonly ExpenseTypeRule[] = [
  t('Airfare'),
  t('Lodging'),
  t('Meals'),
  t('Per diem', { rateCents: 5900 }),
  t('Mileage', { rateCents: 70 }),
  t('Car rental'),
  t('Fuel'),
  t('Parking and tolls'),
  t('Taxi and rideshare'),
  t('Equipment', { billableDefault: false }),
  t('Software', { billableDefault: false }),
  t('Training', { billableDefault: false }),
  t('Relocation', { billableDefault: false }),
  t('Immigration and legal', { glAccount: '5400', billableDefault: false }),
  t('Other'),
]

/** The free-text categories written before the list, onto the list. */
const OLD_CATEGORIES: Record<string, string> = {
  TRAVEL: 'Airfare',
  MEALS: 'Meals',
  EQUIPMENT: 'Equipment',
  TRAINING: 'Training',
  RELOCATION: 'Relocation',
  OTHER: 'Other',
}

/** The type an old category reads as. Unknown text falls to Other, never refused. */
export function typeForCategory(category: string): string {
  const c = category.trim()
  const old = OLD_CATEGORIES[c.toUpperCase()]
  if (old) return old
  const named = STARTING_EXPENSE_TYPES.find((x) => x.name.toLowerCase() === c.toLowerCase())
  return named ? named.name : 'Other'
}

const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`

export interface Claim {
  amountCents: number
  hasReceipt: boolean
  billable: boolean
  /** Miles or days, for a type with a rate. */
  quantity?: number
}

/** Each rule a claim is outside of, as a sentence. Empty: nothing to say. */
export function claimWarnings(type: ExpenseTypeRule, c: Claim): string[] {
  const w: string[] = []
  if (type.capCents !== null && c.amountCents > type.capCents) {
    w.push(`${type.name} is capped at ${usd(type.capCents)} a claim; this one is ${usd(c.amountCents)}.`)
  }
  const receiptAbove = type.receiptRequiredAboveCents
  // A type paid at a rate (miles, days) needs no receipt.
  if (type.rateCents === null && !c.hasReceipt && (receiptAbove === null || c.amountCents > receiptAbove)) {
    w.push(receiptAbove === null
      ? `${type.name} needs a receipt.`
      : `${type.name} needs a receipt above ${usd(receiptAbove)}.`)
  }
  if (type.rateCents !== null && c.quantity !== undefined && c.amountCents !== Math.round(c.quantity * type.rateCents)) {
    w.push(`${type.name} is paid at ${usd(type.rateCents)} each: ${c.quantity} comes to ${usd(Math.round(c.quantity * type.rateCents))}, not ${usd(c.amountCents)}.`)
  }
  if (c.billable && !type.billableDefault) {
    w.push(`${type.name} is not billed to a client by default; the agreement with the client decides.`)
  }
  if (type.taxable) {
    w.push(`${type.name} is taxable: it is paid inside taxable pay.`)
  }
  return w
}

/** A warned claim proceeds once a reason is captured (record 202). */
export function mayProceed(warnings: readonly string[], reason: string | null | undefined): { ok: true } | { ok: false; says: string } {
  if (warnings.length === 0 || (reason ?? '').trim().length > 0) return { ok: true }
  return { ok: false, says: `Add a reason to go ahead: ${warnings[0]}` }
}

/**
 * Approval: Dr the type's account / Cr 2430 Expenses owed to workers.
 * Billable also: Dr 1150 Unbilled revenue / Cr 4100 Expenses rebilled; the
 * bill later moves it to AR like any other unbilled revenue.
 */
export function onExpenseApproved(a: { glAccount: string; amountCents: number; billable: boolean; postedAt: Date; ref: string }): Entry {
  const n = Math.abs(a.amountCents)
  const lines = [
    { accountCode: a.glAccount, debitCents: n, creditCents: 0, memo: 'Expense' },
    { accountCode: '2430', debitCents: 0, creditCents: n, memo: 'Owed to the worker' },
  ]
  if (a.billable) {
    lines.push(
      { accountCode: '1150', debitCents: n, creditCents: 0, memo: 'Billable to the client, not yet billed' },
      { accountCode: '4100', debitCents: 0, creditCents: n, memo: 'Expenses rebilled' },
    )
  }
  return { postedAt: a.postedAt, memo: `Expense approved ${a.ref}`, lines }
}

export type PayBackRule = 'ON_APPROVAL' | 'WHEN_CLIENT_PAYS'
export interface PayBackSettings { expenseRepayBillable: string; expenseRepayNonBillable: string }

/** "When the client pays" applies only to an expense billed to a client. */
export function payBackRule(billable: boolean, s: PayBackSettings): PayBackRule {
  if (!billable) return 'ON_APPROVAL'
  return s.expenseRepayBillable === 'ON_APPROVAL' ? 'ON_APPROVAL' : 'WHEN_CLIENT_PAYS'
}

export interface PayBackStatus {
  ready: boolean
  run: 'SALARY_RUN' | 'PAYMENT_RUN'
  waitingOn: string | null
  daysWaited: number
}

const DAY = 86_400_000

/** What the worker's own page says: ready, or what it waits on and for how long. */
export function payBackStatus(a: {
  billable: boolean
  workerKind: string
  approvedAt: Date | null
  settings: PayBackSettings
  now: Date
  bill?: { clientName: string; number: string; lineSettled: boolean } | null
}): PayBackStatus {
  const run = a.workerKind === 'W2' ? 'SALARY_RUN' : 'PAYMENT_RUN'
  if (!a.approvedAt) return { ready: false, run, waitingOn: 'Waiting for approval', daysWaited: 0 }
  const daysWaited = Math.max(0, Math.floor((a.now.getTime() - a.approvedAt.getTime()) / DAY))
  if (payBackRule(a.billable, a.settings) === 'ON_APPROVAL') return { ready: true, run, waitingOn: null, daysWaited: 0 }
  if (!a.bill) return { ready: false, run, waitingOn: 'Waiting for the bill to the client to be sent', daysWaited }
  if (!a.bill.lineSettled) {
    return { ready: false, run, waitingOn: `Waiting for ${a.bill.clientName} to pay bill ${a.bill.number}`, daysWaited }
  }
  return { ready: true, run, waitingOn: null, daysWaited: 0 }
}

/** Seed a company's list with the starting set. Types already there are kept as they are. */
export async function seedExpenseTypes(
  db: { expenseType: { createMany: (a: { data: object[]; skipDuplicates: boolean }) => Promise<{ count: number }> } },
  companyId: string,
): Promise<number> {
  const r = await db.expenseType.createMany({
    data: STARTING_EXPENSE_TYPES.map((x) => ({ companyId, ...x })),
    skipDuplicates: true,
  })
  return r.count
}
