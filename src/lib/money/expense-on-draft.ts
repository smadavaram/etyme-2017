/**
 * An expense rides on a placement that has started (D-007 row 5,
 * decision 151, 2026-12-03). Pure: no database.
 *
 * A placement recorded and not started is a DRAFT line. Nothing has been
 * spent on it yet, and the person may not have said yes to it, so the
 * firm's door refuses an expense on it in one sentence. The Add expense
 * picker never offers one, and "+ Add" there says the same thing after
 * a placement is recorded.
 */

/** Said on Add expense after a placement is recorded from "+ Add". */
export const RECORDED_NOT_STARTED = 'Recorded. An expense is filed once the placement starts.'

/** The refusal at POST /api/expenses for a line not started; null where it may carry one. */
export function expenseOnDraftRefusal(state: string, personName: string | null): string | null {
  if (state !== 'DRAFT') return null
  const who = personName?.trim() ? `${personName.trim()}’s placement` : 'This placement'
  return `${who} has not started yet. An expense is filed once the placement starts.`
}

/** Days after a placement's last day that its final expenses may still be filed (same as the final week's hours). */
export const EXPENSE_GRACE_DAYS = 14

/**
 * The placements the firm's Add expense picker offers (2026-12-15): live
 * ones, and ones ended within the grace period. A consultant's last trip
 * is usually claimed after the last day, and the nightly job marks the
 * placement ended before the receipt comes in; the picker used to list
 * only live placements, so that expense had no line to go on.
 */
export function offersExpense(c: { state: string; endDate: string | null }, today: string): boolean {
  if (c.state === 'IN_PROGRESS') return true
  if (c.state !== 'ENDED' || !c.endDate) return false
  const day = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))
  return day(today) - day(c.endDate) <= EXPENSE_GRACE_DAYS * 86_400_000
}

/** The list API's page size cap; the picker reads every page up to this many pages. */
export const PICKER_PAGE_SIZE = 50
export const PICKER_MAX_PAGES = 20
