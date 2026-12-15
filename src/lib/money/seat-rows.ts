/**
 * Seat rows for billing: one shape for every reader that counts a firm's
 * billable seats (the seat charge, the Plan & billing statement, and the
 * lifetime plan's seat cap), so they can never count differently.
 *
 * Owner rulings, 2026-12-13 and 2026-12-14 (Sharath, through Pax): a seat
 * needs an address on the tenant firm's OWN domain and an internal role; a
 * worker the firm placed on its own domain is a seat too. The firm's own
 * domain is one it claimed and proved (verified); an unproved claim, a free
 * mail provider, a client's domain or Etyme's own domain never counts.
 * Pax, 2026-12-14: a firm that has proved no domain yet still pays for staff
 * with an internal role, whatever their address (`isBillableSeat`).
 */
import type { PrismaClient, Prisma } from '@prisma/client'
import { prisma as defaultDb } from '@/lib/db'
import { holdsADesk } from '@/lib/nav-table'
import { OWN_WORK_READS } from '@/lib/console-home'
import { domainOfEmail, isConsumerDomain, isPlatformDomain } from '@/lib/company-domains'
import type { SeatRow } from './pricing-flow'

type Db = PrismaClient | Prisma.TransactionClient

/** The firm's own proved email domains, lower case, without free mail or Etyme's own. */
export async function companyEmailDomains(companyId: string, db: Db = defaultDb): Promise<Set<string>> {
  const rows = await (db as PrismaClient).companyDomain.findMany({ where: { companyId, verifiedAt: { not: null } }, select: { domain: true } })
  return new Set(rows.map((r) => r.domain.trim().toLowerCase().replace(/\.$/, '')).filter((d) => d && !isConsumerDomain(d) && !isPlatformDomain(d)))
}

/** Whether an address is on one of the firm's own domains (a subdomain counts). */
export function isCompanyEmail(email: string | null | undefined, domains: ReadonlySet<string>): boolean {
  const d = email ? domainOfEmail(email) : null
  if (!d) return false
  for (const own of domains) if (d === own || d.endsWith(`.${own}`)) return true
  return false
}

/** A role that holds only the reads of the person's own work: a placed worker's seat. */
export function isWorkerOnlyRole(permissions: readonly string[] | null | undefined): boolean {
  return Array.isArray(permissions) && permissions.length > 0 && permissions.every((p) => OWN_WORK_READS.has(p))
}

/** One seat, as billing reads it. */
export function seatRowOf(
  c: { type: string; revokedAt: Date | null; role: { permissions: readonly string[] | null; name: string | null } | null; email?: string | null },
  domains: ReadonlySet<string>,
): SeatRow {
  const perms = c.role?.permissions ?? null
  return {
    type: c.type,
    revokedAt: c.revokedAt,
    holdsWork: holdsADesk(perms),
    roleName: c.role?.name ?? null,
    onCompanyEmail: isCompanyEmail(c.email, domains),
    workerOnly: isWorkerOnlyRole(perms),
    firmHasOwnDomain: domains.size > 0,
  }
}

/** What the seat query selects, so every reader reads the same fields. */
export const SEAT_SELECT = {
  type: true, revokedAt: true,
  role: { select: { permissions: true, name: true } },
  person: { select: { primaryEmail: true } },
} as const
