/**
 * The last paid day. `Company.paidThrough` and `SubscriptionReceipt.periodEnd`
 * store the instant after the last paid day (an exclusive end), so the
 * day-61 rule compares instants. A person reads the last day paid, the day
 * before. Every screen that prints a paid-through day reads this one helper.
 */
export function paidThroughDay(paidThrough: Date | null | undefined): string | null {
  if (!paidThrough) return null
  return new Date(paidThrough.getTime() - 1).toISOString().slice(0, 10)
}
