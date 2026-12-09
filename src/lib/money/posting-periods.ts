/**
 * Posting periods (record 205 item 4). A company's books are closed
 * through the last day of a month (Company.booksClosedThrough). A posting
 * dated in a closed month books in the first open month and keeps the day
 * worked as its document date (`bookedOn` in lib/money/acceptance-journal).
 * Finance or the Owner closes and reopens a month; every act is a
 * PostingPeriodEvent row, a reopen with its reason.
 */
export type PeriodAct = { ok: true; closedThrough: Date | null } | { ok: false; says: string }

export function monthEndOf(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))
}

const label = (d: Date) => d.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })

/** Close the books through the end of `month` (YYYY-MM). */
export function closeMonth(current: Date | null, month: string, today: Date = new Date()): PeriodAct {
  if (!/^\d{4}-\d{2}$/.test(month)) return { ok: false, says: 'Choose the month to close, as YYYY-MM.' }
  const end = monthEndOf(new Date(`${month}-01T00:00:00Z`))
  if (current && end.getTime() <= current.getTime()) return { ok: false, says: `${label(end)} is already closed.` }
  if (end.getTime() >= Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())) {
    return { ok: false, says: `${label(end)} has not ended yet, so it cannot be closed.` }
  }
  return { ok: true, closedThrough: end }
}

/** Reopen the last closed month. A reason is required and kept on the ledger. */
export function reopenMonth(current: Date | null, reason: string): PeriodAct {
  if (!current) return { ok: false, says: 'No month is closed, so there is nothing to reopen.' }
  if (!reason?.trim()) return { ok: false, says: `Say why ${label(current)} is reopened.` }
  return { ok: true, closedThrough: new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth(), 0)) }
}
