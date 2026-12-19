/**
 * A tenant's address always serves that tenant's own door (decision 174,
 * Websites module 2026-12-12). Only "/" used to be rewritten, so every other
 * path on a firm's address fell through to Etyme's own site: tapin.etyme.com/pricing
 * showed Etyme's pricing page under Tapin's name. This maps every path a
 * firm's address can be asked for onto the firm's own door, or leaves it to
 * the record flows that are meant to be reached there (a mailed link, a form
 * post, the learning site, signing in).
 *
 * Pure and edge-safe: no database, no file system. A test reads the
 * `src/app/(site)` folder so a new Etyme page is never left reachable here.
 */

/** Etyme's own pages (the `(site)` route group and the platform's legal and demo pages). Never served on a firm's address. */
export const ETYME_ONLY_PATHS = [
  'about', 'ai-from-zero', 'chain', 'compliance', 'contact', 'contracts', 'docs', 'for', 'get-started',
  'governance', 'invoices', 'learnai', 'partners', 'pricing', 'refunds', 'requisitions', 'security', 'submissions', 'timesheets',
  'demo', 'dpa', 'legal', 'map', 'privacy', 'terms',
] as const

/**
 * Where a path on a firm's address is served from, or null to leave it as asked.
 *
 *   /                      the firm's door
 *   /portal, /portal/x     the firm's own vendor portal, whatever x says
 *   /site/x/rest           the firm's own door, whatever x says
 *   /p/page                one of the firm's own saved pages
 *   /terms, /privacy       the firm's own Terms and Privacy pages, which every door has
 *   an Etyme-only page     looked up among the firm's own saved pages; where it
 *                          has none of that name, its door's "no page here"
 */
export function tenantDoorPath(value: string, path: string): string | null {
  const own = encodeURIComponent(value)
  if (path === '/' || path === '') return `/site/${own}`
  const parts = path.split('/').filter(Boolean)
  const head = parts[0]
  if (head === 'portal') return parts.length <= 2 ? `/portal/${own}` : `/portal/${own}/${parts.slice(2).join('/')}`
  if (head === 'site') return parts.length <= 2 ? `/site/${own}` : `/site/${own}/${parts.slice(2).join('/')}`
  if (head === 'p' && parts.length >= 2) return `/site/${own}/p/${parts.slice(1).join('/')}`
  // Every door has its own Terms and Privacy (2026-12-15); Etyme's own never shows on a firm's address.
  if (parts.length === 1 && (head === 'terms' || head === 'privacy')) return `/site/${own}/${head}`
  if ((ETYME_ONLY_PATHS as readonly string[]).includes(head)) return `/site/${own}/p/${parts.join('/')}`
  return null
}
