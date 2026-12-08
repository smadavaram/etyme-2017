/**
 * Money — an amount and the currency it is in, which are one thing.
 *
 * This codebase has already shipped one bug from separating them: a $110/hr
 * requirement submitted a candidate at $1.10/hr, because one column held
 * dollars while another held cents and nothing said which. It looked
 * plausible on screen and nothing threw.
 *
 * The rule that fixes it:
 *
 *   An amount field must point at a currency field, so no amount can
 *   exist without saying what it is denominated in.
 *
 *   The number of decimal places comes from the currency, not from code.
 *   Most currencies have two. Japanese yen has none. Kuwaiti dinar has
 *   three. Look it up; never hardcode a division by a hundred.
 *
 *   One routine converts between what is stored and what is displayed.
 *   Application code never does the arithmetic by hand.
 *
 * That last point is why sixteen screens here each wrote their own
 * `/ 100`, and four of them defined a function called `money` with four
 * different signatures.
 *
 * Amounts are held in MINOR UNITS — cents, pence, yen — because that is
 * what the database holds and what avoids floating point drift. The minor
 * unit is not always a hundredth, which is the whole point.
 */

export interface Money {
  /** Whole minor units. Cents for USD, yen for JPY, fils for KWD. */
  readonly minor: number
  /** ISO 4217 code. Never optional — that is the invariant. */
  readonly currency: string
}

/**
 * How many decimal places each currency has, per ISO 4217.
 *
 * Anything not listed has two, which is true of most of the world. The
 * ones listed are the ones where assuming two is wrong — and assuming two
 * for yen makes every amount a hundred times too small.
 */
const EXPONENT: Record<string, number> = {
  // No minor unit at all.
  JPY: 0, KRW: 0, VND: 0, CLP: 0, ISK: 0, PYG: 0, RWF: 0,
  UGX: 0, VUV: 0, XAF: 0, XOF: 0, XPF: 0, KMF: 0, DJF: 0, GNF: 0,
  // Three decimal places.
  BHD: 3, IQD: 3, JOD: 3, KWD: 3, LYD: 3, OMR: 3, TND: 3,
}

/** Decimal places for a currency. Two unless the currency says otherwise. */
export function decimalsFor(currency: string): number {
  return EXPONENT[currency.toUpperCase()] ?? 2
}

/** The divisor between minor units and whole ones. 100 for USD, 1 for JPY. */
export function minorPerUnit(currency: string): number {
  return 10 ** decimalsFor(currency)
}

// ── Making money ───────────────────────────────────────────

/** From minor units already in the database. */
export function fromMinor(minor: number, currency: string): Money {
  return { minor: Math.round(minor), currency: currency.toUpperCase() }
}

/**
 * From a whole-currency number, as a person types it. 130.5 USD becomes
 * 13050 cents; 15000 JPY stays 15000 because yen has no minor unit.
 *
 * Rounds rather than truncating. Truncating loses a cent per conversion,
 * and finance notices.
 */
export function fromDecimal(value: number, currency: string): Money {
  return {
    minor: minorFromWhole(value, currency),
    currency: currency.toUpperCase(),
  }
}

/** From a Prisma Decimal, or anything that stringifies to a number. */
export function fromPrismaDecimal(d: { toString(): string }, currency: string): Money {
  return { minor: minorFromWhole(d, currency), currency: currency.toUpperCase() }
}

/**
 * A whole-currency figure as the database keeps it on `Invoice.total`,
 * `Invoice.paid` and `Expense.total` (Decimals in whole currency), read
 * as minor units by the currency's own exponent.
 *
 * This is the boundary every "total × 100 = the lines' cents" check got
 * wrong for the dong and the yen: 3,000,000 VND is 3,000,000 minor units,
 * not 300,000,000. The three-way check, invoice totals and the bill-shape
 * test all read it here, so the exponent is decided once.
 */
export function minorFromWhole(d: { toString(): string } | number, currency: string): number {
  const exact = minorFromDigits(String(d).trim(), decimalsFor(currency))
  if (exact !== null) return exact
  return Math.round(parseFloat(d.toString()) * minorPerUnit(currency))
}

/**
 * Whole-currency digits to minor units without a float in between
 * (M1, whole cents). "300.30" is 30030 exactly. Digits past the
 * currency's exponent round half away from zero, as the database's own
 * Decimal(12, 2) does on write. Null for anything that is not plain
 * digits (an exponent, a word), and the caller falls back.
 */
function minorFromDigits(s: string, exp: number): number | null {
  const m = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(s)
  if (!m || (m[2] === '' && (m[3] ?? '') === '')) return null
  const frac = m[3] ?? ''
  const kept = (frac + '0'.repeat(exp)).slice(0, exp)
  let minor = Number((m[2] || '0') + kept)
  if ((frac[exp] ?? '0') >= '5') minor += 1
  if (!Number.isSafeInteger(minor)) return null
  return m[1] === '-' && minor !== 0 ? -minor : minor
}

/**
 * Minor units to the whole-currency text a Decimal column is written
 * with: 30030 USD is "300.30", 15000 JPY is "15000". A string, so no
 * float ever reaches the column.
 */
export function wholeForColumn(minor: number, currency: string): string {
  const exp = decimalsFor(currency)
  const n = Math.round(minor)
  const digits = String(Math.abs(n)).padStart(exp + 1, '0')
  const whole = exp === 0 ? digits : `${digits.slice(0, -exp)}.${digits.slice(-exp)}`
  return n < 0 ? `-${whole}` : whole
}

/**
 * The money columns in whole currency (Invoice.total, Invoice.paid,
 * Payment.amount, CreditNote.amount) hold two decimal places. A currency
 * with three (the dinars) cannot be written there exactly, so it is
 * refused in a sentence at every write, never rounded by the database.
 * Null where the column holds the currency exactly.
 */
export function columnRefuses(currency: string): string | null {
  const c = currency.toUpperCase()
  return decimalsFor(c) > 2
    ? `Amounts in ${c} carry three decimal places and Etyme's books hold two, so this is not written. Ask Etyme support to open ${c}.`
    : null
}

/**
 * A typed amount read once, and validated as the figure that is written
 * (M1). Text or a number of plain digits only; the minor figure must be a
 * whole number above zero, and the currency must fit the column.
 */
export function typedAmount(
  raw: unknown,
  currency: string,
  says: string,
  intoDecimalColumn = true
): { ok: true; minor: number } | { ok: false; says: string } {
  const column = intoDecimalColumn ? columnRefuses(currency) : null
  if (column) return { ok: false, says: column }
  if (typeof raw !== 'string' && typeof raw !== 'number') return { ok: false, says }
  const minor = minorFromDigits(String(raw).trim(), decimalsFor(currency))
  if (minor === null || !Number.isSafeInteger(minor) || minor <= 0) return { ok: false, says }
  return { ok: true, minor }
}

/** The other way: minor units to the whole-currency figure a Decimal column stores. */
export function wholeFromMinor(minor: number, currency: string): number {
  return minor / minorPerUnit(currency)
}

/** Back to whole currency units, for arithmetic that has to leave here. */
export function toDecimal(m: Money): number {
  return m.minor / minorPerUnit(m.currency)
}

export function zero(currency: string): Money {
  return { minor: 0, currency: currency.toUpperCase() }
}

// ── The one place that formats ─────────────────────────────

export interface FormatOptions {
  /** "$130.50" with the symbol, or "130.50" without. Default true. */
  symbol?: boolean
  /** Drop ".00" on whole amounts — for dense tables. Default false. */
  compact?: boolean
}

/**
 * The single formatter. Nothing else in the codebase should divide by a
 * hundred, because nothing else knows whether a hundred is the right
 * number.
 */
export function format(m: Money, opts: FormatOptions = {}): string {
  const { symbol = true, compact = false } = opts
  const decimals = decimalsFor(m.currency)
  const value = toDecimal(m)

  const showDecimals = compact && m.minor % minorPerUnit(m.currency) === 0
    ? 0
    : decimals

  return new Intl.NumberFormat('en-US', {
    style: symbol ? 'currency' : 'decimal',
    currency: m.currency,
    minimumFractionDigits: showDecimals,
    maximumFractionDigits: showDecimals,
  }).format(value)
}

/** A rate, with its unit. The commonest thing shown in this product. */
export function formatRate(m: Money, per: string = 'hr'): string {
  return `${format(m, { compact: true })}/${per}`
}

// ── The one place that parses ──────────────────────────────

/**
 * What somebody typed into a box. Tolerates symbols, commas and spaces,
 * because people paste from spreadsheets.
 *
 * Returns null rather than throwing or guessing — an unparseable rate is a
 * question for the user, not a zero to be quietly stored.
 */
export function parse(input: string, currency: string): Money | null {
  const cleaned = input.replace(/[^0-9.\-]/g, '')
  if (cleaned === '' || cleaned === '-' || cleaned === '.') return null
  const value = parseFloat(cleaned)
  if (!Number.isFinite(value)) return null
  return fromDecimal(value, currency)
}

// ── Arithmetic that cannot silently mix currencies ─────────

function sameCurrency(a: Money, b: Money, op: string): void {
  if (a.currency !== b.currency) {
    // A programming error, not user input. Adding dollars to yen has no
    // right answer, so there is nothing sensible to return.
    throw new Error(
      `Cannot ${op} ${a.currency} and ${b.currency}. Convert one of them first.`
    )
  }
}

export function add(a: Money, b: Money): Money {
  sameCurrency(a, b, 'add')
  return { minor: a.minor + b.minor, currency: a.currency }
}

export function subtract(a: Money, b: Money): Money {
  sameCurrency(a, b, 'subtract')
  return { minor: a.minor - b.minor, currency: a.currency }
}

/** A rate times hours, or an amount times a count. */
export function multiply(m: Money, factor: number): Money {
  return { minor: Math.round(m.minor * factor), currency: m.currency }
}

export function sum(items: Money[], currency: string): Money {
  return items.reduce((acc, m) => add(acc, m), zero(currency))
}

export function compare(a: Money, b: Money): number {
  sameCurrency(a, b, 'compare')
  return a.minor - b.minor
}

export function isGreater(a: Money, b: Money): boolean {
  return compare(a, b) > 0
}

export function isZero(m: Money): boolean {
  return m.minor === 0
}

/**
 * How far above or below one amount is against another, as a percentage.
 *
 * Used for rate variances. Returns null when the reference is zero, rather
 * than dividing by it and reporting Infinity as a percentage.
 */
export function percentDifference(actual: Money, reference: Money): number | null {
  sameCurrency(actual, reference, 'compare')
  if (reference.minor === 0) return null
  return Math.round(((actual.minor - reference.minor) / reference.minor) * 1000) / 10
}
