/** A week the person already has: its period, and the days it holds hours on. */
export interface TakenWeek {
  periodStart: Date
  periodEnd: Date
  days: unknown
}

const DAY = 86400000

/**
 * The latest Sunday-to-Saturday week ending before `before` that sits inside
 * one calendar month (one billing period) and that none of `taken` covers.
 */
export function freeWeekInOneMonth(before: Date, taken: readonly TakenWeek[]): { sunday: Date; saturday: Date } | null {
  const sun = new Date(before.getTime() - 7 * DAY)
  sun.setUTCDate(sun.getUTCDate() - sun.getUTCDay())
  for (let tries = 0; tries < 60; tries++, sun.setUTCDate(sun.getUTCDate() - 7)) {
    const sat = new Date(sun.getTime() + 6 * DAY)
    if (sat >= before || sun.getUTCMonth() !== sat.getUTCMonth()) continue
    const lo = sun.toISOString().slice(0, 10), hi = sat.toISOString().slice(0, 10)
    const clash = taken.some((t) =>
      (t.periodStart <= sat && t.periodEnd >= sun) ||
      Object.keys((t.days ?? {}) as Record<string, unknown>).some((k) => k >= lo && k <= hi))
    if (!clash) return { sunday: new Date(sun), saturday: sat }
  }
  return null
}
