/**
 * The filing week an OPEN week of the worker's own opens on, or null.
 *
 * An OPEN week is hers to change (hire-to-pay walk, D2): it opens in the
 * filing form on its own days, not as a read-only panel. Only a week the
 * filing door offers again (sent back, nothing acted on it) opens there.
 */
export function openWeekToEdit(
  row: { status: string; maySubmit?: boolean; periodStart: string; sellContract: { id: string } },
  rungs: { contractId: string; weeks: { periodStart: string }[] }[]
): { contractId: string; periodStart: string } | null {
  if (row.status !== 'OPEN' || !row.maySubmit) return null
  const start = row.periodStart.slice(0, 10)
  const rung = rungs.find((r) => r.contractId === row.sellContract.id)
  if (!rung || !rung.weeks.some((w) => w.periodStart === start)) return null
  return { contractId: rung.contractId, periodStart: start }
}
