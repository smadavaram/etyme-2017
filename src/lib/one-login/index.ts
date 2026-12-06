/**
 * One login on several firms (decision 161, and its Amendment 1).
 *
 * Pure, no database, safe in a browser. `doorBrandOf` is in ./brand,
 * which reads the stored look on the server.
 *
 * - `doorBrandOf` decides what the sign-in page shows when a person
 *   arrives from a firm's own address: that firm's logo and name from its
 *   Settings branding, look only. The look counts only where the Owner's
 *   yes still covers the saved values (`lookFor`, record 79). Anything
 *   else is the plain Etyme sign-in. It never depends on an address, so
 *   the page still never says whether an address has an account.
 * - `chooserFor` decides, after sign-in, whether the person is asked which
 *   firm to open: two or more choices are listed, one goes straight in.
 *   Arriving from a firm's address preselects that firm where she holds a
 *   seat there; nothing is opened until she picks (record 78).
 * - `seatAt` answers a firm's own door: does this signed-in person hold a
 *   seat at the firm whose address she is on.
 */

/** A firm's address as a link carries it: the one label of `<slug>.etyme.com`. Anything else is nobody's. */
export function tenantFromLink(value: string | null | undefined): string | null {
  const v = (value ?? '').trim().toLowerCase()
  return /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])?$/.test(v) ? v : null
}

export interface DoorBrand {
  name: string
  /** An https address, or null where the firm's yes covers no drawable logo (the page draws its initial). */
  logoUrl: string | null
}

/** The one initial a firm without a drawable logo is shown by. */
export function initialOf(name: string | null | undefined): string {
  const c = (name ?? '').trim().charAt(0)
  return c ? c.toUpperCase() : '·'
}

export interface SeatBrand {
  contextId: string
  /** CONSULTANT is the person's own seat, the "You" line. */
  type: string | null
  companyName: string | null
  companySlug: string | null
  companyKind: string | null
  roleName: string | null
  /** The firm's logo where its branding is approved, else null. */
  logoUrl: string | null
}

export interface ChooserLine {
  contextId: string
  hat: 'firm' | 'you'
  /** "Tapin", or "You". */
  name: string
  /** "Owner", "No role yet"; null on the You line. */
  role: string | null
  logoUrl: string | null
  /** The firm whose address she arrived from. */
  arrivedFrom: boolean
}

export type Chooser =
  | { ask: false; open: ChooserLine | null }
  | { ask: true; lines: ChooserLine[]; preselected: string | null }

/**
 * After sign-in: every firm seat, then "You" where she holds her own seat
 * and no one-person firm of her own already is her. Two or more lines ask;
 * one goes straight in. The firm she arrived from is listed first and
 * preselected, and opened only when she picks it.
 */
export function chooserFor(seats: readonly SeatBrand[], arrivedFrom: string | null, roleWords: (r: string | null) => string): Chooser {
  const firms = seats.filter((s) => s.type !== 'CONSULTANT' && s.companyName)
  const own = seats.find((s) => s.type === 'CONSULTANT')
  const soloFirm = firms.some((s) => s.companyKind === 'CONSULTANT_CORP')
  const lines: ChooserLine[] = firms.map((s) => ({
    contextId: s.contextId,
    hat: 'firm',
    name: s.companyName!,
    role: roleWords(s.roleName),
    logoUrl: s.logoUrl,
    arrivedFrom: !!arrivedFrom && s.companySlug === arrivedFrom,
  }))
  if (own && !soloFirm) lines.push({ contextId: own.contextId, hat: 'you', name: 'You', role: null, logoUrl: null, arrivedFrom: false })
  if (lines.length < 2) return { ask: false, open: lines[0] ?? null }
  const first = lines.filter((l) => l.arrivedFrom)
  const ordered = [...first, ...lines.filter((l) => !l.arrivedFrom)]
  return { ask: true, lines: ordered, preselected: first[0]?.contextId ?? null }
}

/** The person's firm seat at the firm whose address she is on, or null: a visitor there. */
export function seatAt(seats: readonly SeatBrand[], slug: string | null): SeatBrand | null {
  const at = tenantFromLink(slug)
  if (!at) return null
  return seats.find((s) => s.type !== 'CONSULTANT' && s.companySlug === at) ?? null
}

/** Where a sign-in lands: the chooser, carrying the firm she arrived from. */
export function chooserHref(from: string | null): string {
  const at = tenantFromLink(from)
  return at ? `/choose?from=${encodeURIComponent(at)}` : '/choose'
}

/**
 * A LearnAI lesson to come back to after sign-in (decision 168), or null.
 * Only a path on this site under /learn/ is taken, never another address.
 */
export function learnReturnPath(raw: string | null): string | null {
  if (!raw) return null
  if (!/^\/learn\/[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9-]+$/i.test(raw)) return null
  return raw
}

/** Where a sign-in lands: back to the lesson she asked for, else the chooser. */
export function afterSignInHref(from: string | null, next: string | null): string {
  return learnReturnPath(next) ?? chooserHref(from)
}

/** The sign-in address for a lesson: her firm's door, and back to the lesson after. */
export function lessonSignInHref(tenant: string, path: string): string {
  return `/login?from=${encodeURIComponent(tenant)}&next=${encodeURIComponent(path)}`
}
