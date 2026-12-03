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
