/**
 * The dry run of Tapin's first pay period (WBS T4, decision 191: "its Dec 27
 * payroll on the release"). Pure: no database.
 *
 * The first pay-period Sunday is Dec 27, 2026 (Owner's answers, record 92):
 * every other week, so the period is Dec 27 to Jan 9, worked out Jan 13 and
 * paid Jan 15 by the company's default offsets. The dry run works that period
 * out with the payroll run's own `calculate` in its mode that writes nothing,
 * and this file only guards where it may run and says what came back.
 *
 * It runs against a local database only. A database on any other host is
 * refused in a sentence before a connection is opened.
 */

import { draftRows, type DraftRow, type RunDetail } from '@/lib/money/payroll-draft'
import { totals } from '@/lib/money-display'

export const DEC27_PERIOD = Object.freeze({ start: '2026-12-27', end: '2027-01-09' })
/** What the first-pay-period walk already proves for this Sunday under the defaults. */
export const DEC27_EXPECTED_DATES = Object.freeze({ calcOn: '2027-01-13', payOn: '2027-01-15' })

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]'])

/**
 * Null where the database is on this machine; otherwise the sentence that
 * refuses. An unreadable or missing address is refused too: never guessed.
 */
export function refuseUnlessLocal(databaseUrl: string | undefined | null): string | null {
  if (!databaseUrl) return 'The dry run needs DATABASE_URL pointing at a local database. Nothing was run.'
  let url: URL
  try {
    url = new URL(databaseUrl)
  } catch {
    return 'The dry run could not read DATABASE_URL, so it ran nothing. Point it at a local database.'
  }
  // The connector takes a host query parameter over the URL's own host, so
  // every host named anywhere in the URL must be local. A host parameter
  // that starts with "/" is a local socket directory.
  const named = [url.hostname, ...url.searchParams.getAll('host')]
  for (const h of named) {
    // An empty host is the default local socket.
    if (h === '' || h.startsWith('/') || LOCAL_HOSTS.has(h)) continue
    return `The dry run runs on a local database only, and DATABASE_URL points at ${h}. Nothing was run.`
  }
  return null
}

export interface DryRunTally {
  automationLogs: number
  completedCycles: number
  payPeriods: number
  payrollDrafts: number
}

/** Each count that moved during the dry run, said. Empty means nothing was written. */
export function writesDuring(before: DryRunTally, after: DryRunTally): string[] {
  const names: Record<keyof DryRunTally, string> = {
    automationLogs: 'activity log rows',
    completedCycles: 'pay days marked',
    payPeriods: 'pay periods',
    payrollDrafts: 'payroll drafts',
  }
  return (Object.keys(names) as (keyof DryRunTally)[])
    .filter((k) => before[k] !== after[k])
    .map((k) => `${names[k]} went from ${before[k]} to ${after[k]}`)
}

export interface DryRunReport {
  period: string
  payOn: string | null
  rows: DraftRow[]
  totalHours: number
  /** Minor units per currency; never added across currencies. */
  grossByCurrency: Record<string, number>
  wrote: string[]
}

export function dryRunReport(
  data: { details?: RunDetail[]; payOn?: string | null } | null | undefined,
  wrote: string[],
  /** The period the run worked out; the Dec 27 two-week period unless said. */
  period: { start: string; end: string } = DEC27_PERIOD,
): DryRunReport {
  const rows = draftRows(data?.details ?? [])
  const grossByCurrency: Record<string, number> = {}
  for (const r of rows) grossByCurrency[r.currency] = (grossByCurrency[r.currency] ?? 0) + r.grossPay
  return {
    period: `${period.start} to ${period.end}`,
    payOn: data?.payOn ?? null,
    rows,
    totalHours: Math.round(rows.reduce((s, r) => s + r.hours, 0) * 100) / 100,
    grossByCurrency,
    wrote,
  }
}

/** The report as plain lines for a terminal: a table, then the verdict. */
export function reportLines(r: DryRunReport): string[] {
  const out = [`Dry run, pay period ${r.period}, pay day ${r.payOn ?? 'not set'}`]
  out.push('Person | Hours | Overtime | Gross | Held')
  for (const row of r.rows) {
    out.push(`${row.person} | ${row.hours} | ${row.overtimeHours} | ${totals([{ minor: row.grossPay, currency: row.currency }])} | ${row.held.join('; ') || '-'}`)
  }
  const gross = r.rows.length === 0 ? 'nothing' : totals(Object.entries(r.grossByCurrency).map(([currency, minor]) => ({ minor, currency })))
  out.push(`Total: ${r.totalHours} hours, ${gross} gross`)
  out.push(r.wrote.length === 0 ? 'Nothing was written.' : `Written, and it should not have been: ${r.wrote.join('; ')}`)
  return out
}
