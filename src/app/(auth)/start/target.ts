/**
 * Where an old /start link goes (record 140, item 2). Sign-up and claim
 * emails sent before /start moved to /setup still carry /start. A person
 * who is signed in lands on /setup with the link's query kept; anybody
 * else gets null, and the page answers the same not found as any address
 * that does not exist (record 133: no door, no public redirect).
 */
export function oldStartTarget(signedIn: boolean, query: Record<string, string | string[] | undefined>): string | null {
  if (!signedIn) return null
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined) continue
    for (const one of Array.isArray(v) ? v : [v]) qs.append(k, one)
  }
  const s = qs.toString()
  return s ? `/setup?${s}` : '/setup'
}
