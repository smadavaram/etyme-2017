/**
 * Billing by service period (records 198 and 205 item 3).
 *
 * A bill takes the accepted days of a week up to its own period end, split
 * by month. A day of an earlier month whose bill was already sent rides on
 * this bill as its own line with its own service period; a day whose month
 * still has an unsent bill is left for that bill. A day already on a line
 * is never billed again, and nothing sent changes.
 */
export type ServiceSlice = { start: string; end: string; hours: number; priorMonth: boolean }

const iso = (d: Date) => d.toISOString().slice(0, 10)

export function serviceSlices(a: {
  /** Accepted hours by day, keyed YYYY-MM-DD. */
  days: Record<string, number>
  periodStart: Date
  periodEnd: Date
  /** Service periods already on a bill line for this week and sell line. */
  billed: readonly { start: string; end: string }[]
  /** Earlier months (YYYY-MM) that still have an unsent bill for this line. */
  unsentMonthsBefore: readonly string[]
}): ServiceSlice[] {
  const from = iso(a.periodStart)
  const to = iso(a.periodEnd)
  const thisMonth = from.slice(0, 7)
  const taken = (day: string) => a.billed.some((b) => day >= b.start && day <= b.end)
  const byMonth = new Map<string, [string, number][]>()
  for (const [day, h] of Object.entries(a.days).sort(([x], [y]) => x.localeCompare(y))) {
    if (!h || day > to || taken(day)) continue
    const month = day.slice(0, 7)
    if (day < from && (month >= thisMonth || a.unsentMonthsBefore.includes(month))) continue
    if (!byMonth.has(month)) byMonth.set(month, [])
    byMonth.get(month)!.push([day, h])
  }
  return [...byMonth].sort(([x], [y]) => x.localeCompare(y)).map(([month, ds]) => ({
    start: ds[0][0],
    // The line covers the week's own days in that month, up to the period end.
    end: Object.keys(a.days).filter((k) => k.startsWith(month) && k <= to).sort().pop()!,
    hours: Math.round(ds.reduce((n, [, h]) => n + h, 0) * 100) / 100,
    priorMonth: month < thisMonth,
  }))
}


/**
 * The month a line's service period is judged on (decision 198). A line
 * carries only some days of a week; the split in lib/periods reads them as
 * a month only on a month's own edges, and keeps a week whole for dates
 * that are not one. So a line's days are priced on the whole month they
 * sit in. Its own service period stays what the line says.
 */
export function monthJudged(start: Date): { start: Date; end: Date; label: string } {
  const y = start.getUTCFullYear(), m = start.getUTCMonth()
  return { start: new Date(Date.UTC(y, m, 1)), end: new Date(Date.UTC(y, m + 1, 0)), label: '' }
}
