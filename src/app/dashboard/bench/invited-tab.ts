/** The bench's invited tab (decision 213): "Invited · waiting (47)". */
export function invitedTabLabel(n: number): string {
  return `Invited \u00b7 waiting (${n})`
}

/**
 * The bench heading's count says what it counts (decision 213): "8 listed ·
 * 2 free now" where the list holds placed people too, the one number where
 * the two agree, and the list's own size while the bench reader is unknown.
 */
export function benchHeadCount(listed: number, freeNow: number | null): string {
  if (freeNow == null || freeNow === listed) return String(listed)
  return `${listed} listed · ${freeNow} free now`
}

/** The Available cell's short form: "Placed to Oct 8, 2027" (decision 213); the full line is its tooltip. */
export function availableShort(text: string): string {
  return text.replace(/^On a placement until /, 'Placed to ')
}
