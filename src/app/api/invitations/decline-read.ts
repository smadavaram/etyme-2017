import { prisma } from '@/lib/db'
import { declinesByInvitation, type DeclineShown } from '@/lib/invitation-decline'

/**
 * The decline messages a reader may see, read from the client's activity
 * log (lib/invitation-decline says why they live there).
 *
 * Two readers, each narrowed in the query itself, never after it:
 * the client reads the declines of ONE of its own jobs; a supplier reads
 * only the declines it wrote. A supplier's reader can never return what
 * another supplier said about the same job.
 */

/** Every decline on one job, for the client whose job it is. */
export async function declinesForJob(clientCompanyId: string, requirementId: string): Promise<Map<string, DeclineShown>> {
  const rows = await prisma.automationLog.findMany({
    where: {
      companyId: clientCompanyId,
      action: 'INVITATION_DECLINED',
      payload: { path: ['requirementId'], equals: requirementId },
    },
    select: { reason: true, payload: true, at: true },
  })
  return declinesByInvitation(rows)
}

/** The declines one supplier wrote, across the clients that invited it. */
export async function declinesBySupplier(supplierCompanyId: string, clientCompanyIds: string[]): Promise<Map<string, DeclineShown>> {
  if (clientCompanyIds.length === 0) return new Map()
  const rows = await prisma.automationLog.findMany({
    where: {
      companyId: { in: [...new Set(clientCompanyIds)] },
      action: 'INVITATION_DECLINED',
      payload: { path: ['vendorId'], equals: supplierCompanyId },
    },
    select: { reason: true, payload: true, at: true },
  })
  return declinesByInvitation(rows)
}
