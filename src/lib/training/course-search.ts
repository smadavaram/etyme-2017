/**
 * Course search across the three scopes (Pax, 2026-12-12): the firms the
 * searcher belongs to, firms she names, and the full directory. Free and
 * paid side by side. A paid course is marked paid and its amount is not
 * shown: the learning site never says an amount (records 133 and 181),
 * until the owner opens course charging. Pure.
 *
 * Who sees what:
 * - OWN: every course of a firm where she holds a seat or a granted listing.
 * - NAMED: the published courses (isPublic) of the firms she names.
 * - DIRECTORY: every published course, and the LearnAI shelf's own courses.
 * A firm whose Trainings are off shows nothing in any scope.
 */
export type Scope = 'OWN' | 'NAMED' | 'DIRECTORY'
export const SCOPES: Scope[] = ['OWN', 'NAMED', 'DIRECTORY']

export interface CourseRow {
  id: string; title: string; description: string | null; category: string | null
  trackKey: string | null; price: number | null; isPublic: boolean
  firm: { id: string; name: string; slug: string; open: boolean }
}

export interface Found {
  id: string; title: string; firm: string; firmSlug: string; scope: Scope
  free: boolean; startPath: string | null; enrolled: string | null
}

export function readScope(raw: string | null): Scope {
  const s = (raw ?? '').toUpperCase()
  return s === 'OWN' || s === 'NAMED' ? s : 'DIRECTORY'
}

/** The firms she names, as slugs: comma-separated, trimmed, at most ten. */
export function namedFirms(raw: string | null): string[] {
  return [...new Set((raw ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))].slice(0, 10)
}

const words = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean)

export function searchCourses(rows: CourseRow[], o: { q: string; scope: Scope; own: Set<string>; named: Set<string>; shelfFirmId: string | null; enrolled: Map<string, string> }): Found[] {
  const terms = words(o.q)
  const out: Found[] = []
  for (const c of rows) {
    if (!c.firm.open) continue
    const mine = o.own.has(c.firm.id)
    const visible =
      o.scope === 'OWN' ? mine
      : o.scope === 'NAMED' ? mine && o.named.has(c.firm.slug) || (c.isPublic && o.named.has(c.firm.slug))
      : mine || c.isPublic || c.firm.id === o.shelfFirmId
    if (!visible) continue
    const hay = [c.title, c.description ?? '', c.category ?? '', c.firm.name].join(' ').toLowerCase()
    if (terms.some((t) => !hay.includes(t))) continue
    const free = isFree(c)
    out.push({
      id: c.id, title: c.title, firm: c.firm.name, firmSlug: c.firm.slug,
      scope: mine ? 'OWN' : o.scope === 'NAMED' ? 'NAMED' : 'DIRECTORY',
      free,
      startPath: c.trackKey ? `/learn/${c.firm.slug}/${c.trackKey}` : null,
      enrolled: o.enrolled.get(c.id) ?? null,
    })
  }
  const rank: Record<Scope, number> = { OWN: 0, NAMED: 1, DIRECTORY: 2 }
  return out.sort((a, b) => rank[a.scope] - rank[b.scope] || a.title.localeCompare(b.title)).slice(0, 50)
}

/** Whether a course is free: no amount set. Only free or not leaves this library, never the amount. */
export function isFree(c: { price: number | null }): boolean {
  return c.price == null || c.price <= 0
}
