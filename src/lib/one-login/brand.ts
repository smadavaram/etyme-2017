import { lookFor, type StoredSite } from '@/lib/public-site/site-look'
import { prisma } from '@/lib/db'
import { isStaffAddress } from '@/lib/api-context'
import { seatsToOffer, managersWherePastDate } from '@/app/api/me/seats-on-offer'
import { seatAt, tenantFromLink, type DoorBrand, type SeatBrand } from '@/lib/one-login'

/**
 * What the sign-in page draws for the firm a link named (decision 161,
 * Amendment 1): its name and logo, only while the Owner's branding yes
 * covers the saved values (`lookFor`, record 79). Null is the plain Etyme
 * sign-in. Server side: the look's fingerprint is a hash.
 */
export function doorBrandOf(firm: (StoredSite & { name: string }) | null | undefined): DoorBrand | null {
  if (!firm || !firm.name) return null
  const look = lookFor(firm)
  if (!look.branded) return null
  return { name: firm.name, logoUrl: look.logoUrl }
}

const LOOK = {
  siteLogoRef: true, sitePrimaryColor: true, siteSecondaryColor: true, siteFontPairing: true,
  siteBrandingApprovedAt: true, siteBrandingApprovedHash: true,
} as const

/**
 * The sign-in page's look for the firm a link named. It reads the firm's
 * address alone, never an email or a person, so it answers the same for
 * everybody and the page still never says whether an address has an account.
 */
export async function doorBrandFor(from: string | null): Promise<DoorBrand | null> {
  const slug = tenantFromLink(from)
  if (!slug) return null
  const firm = await prisma.company.findUnique({ where: { slug }, select: { name: true, ...LOOK } }).catch(() => null)
  return doorBrandOf(firm)
}

export interface SeatBrands {
  signedIn: boolean
  seats: SeatBrand[]
  /** On Etyme's staff list: the chooser and the switcher offer Superadmin (record 138). */
  staff: boolean
  /** Her firm seat at the firm whose address she is on, or null: a visitor there. */
  seatHere: { contextId: string; companyName: string | null; roleName: string | null } | null
}

/**
 * The session's own seats, each with its firm's name and logo, for the
 * chooser after sign-in and the account menu's switcher (decision 161).
 * Only the seats the one caller check would let act now (`seatsToOffer`,
 * the account menu's own rule), so a paused or ended seat is never offered.
 * Only her own seats are read, so nothing is written to the access log.
 */
export async function seatBrandsFor(email: string | null, at: string | null): Promise<SeatBrands> {
  if (!email) return { signedIn: false, seats: [], staff: false, seatHere: null }
  const staff = isStaffAddress(email)
  const person = await prisma.person.findUnique({
    where: { primaryEmail: email },
    select: {
      contexts: {
        where: { revokedAt: null },
        orderBy: { grantedAt: 'desc' },
        select: {
          id: true, type: true, companyId: true, expiresAt: true, revokedAt: true, suspendedAt: true, invitedAt: true, lastUsedAt: true,
          role: { select: { name: true, permissions: true } },
          company: { select: { name: true, slug: true, kind: true, ...LOOK } },
        },
      },
    },
  })
  if (!person) return { signedIn: true, seats: [], staff, seatHere: null }
  const now = new Date()
  const { offered } = seatsToOffer(person.contexts, await managersWherePastDate(person.contexts, now), null, now)
  const seats: SeatBrand[] = offered.map((c) => ({
    contextId: c.id,
    type: c.type,
    companyName: c.company?.name ?? null,
    companySlug: c.company?.slug ?? null,
    companyKind: c.company?.kind ?? null,
    roleName: c.role?.name ?? null,
    logoUrl: c.company ? doorBrandOf(c.company)?.logoUrl ?? null : null,
  }))
  const here = seatAt(seats, at)
  return { signedIn: true, seats, staff, seatHere: here ? { contextId: here.contextId, companyName: here.companyName, roleName: here.roleName } : null }
}
