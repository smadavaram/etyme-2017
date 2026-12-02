import { prisma } from '@/lib/db'
import { OWN_WORK_READS } from '@/lib/console-home'
import { isInternalStaff } from '@/lib/bench-filter'

/**
 * Which of these people are this firm's internal staff today (D-004).
 *
 * Read off the record, never typed: a live employee seat here, whether it
 * holds work beyond its own week (`OWN_WORK_READS`), and whether a project
 * line here ever named them. The rule is `isInternalStaff` in
 * lib/bench-filter; this only gathers its facts.
 *
 * The Owner's set or unset is not read yet: it needs a column nobody has
 * added (asked of the architect, 2026-12-02). Until then every person
 * reads the default, which is what the ruling makes the default.
 */
export async function internalStaffAt(companyId: string, personIds: string[], now: Date): Promise<Set<string>> {
  if (personIds.length === 0) return new Set()
  const [seats, sells, buys] = await Promise.all([
    prisma.context.findMany({
      where: {
        companyId, personId: { in: personIds }, type: 'EMPLOYEE', revokedAt: null, suspendedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      select: { personId: true, role: { select: { permissions: true } } },
    }),
    prisma.sellContract.findMany({
      where: { companyId, personId: { in: personIds }, state: { notIn: ['DRAFT', 'CANCELLED'] } },
      select: { personId: true },
      distinct: ['personId'],
    }),
    prisma.buyContractCandidate.findMany({
      where: {
        personId: { in: personIds },
        buyContract: { companyId, state: { notIn: ['DRAFT', 'CANCELLED'] } },
      },
      select: { personId: true },
      distinct: ['personId'],
    }),
  ])
  const seated = new Set(seats.map((s) => s.personId))
  const desk = new Set(
    seats.filter((s) => (s.role?.permissions ?? []).some((p) => !OWN_WORK_READS.has(p))).map((s) => s.personId)
  )
  const history = new Set([...sells, ...buys].map((r) => r.personId))
  return new Set(
    personIds.filter((id) =>
      isInternalStaff({ seatHere: seated.has(id), desk: desk.has(id), lineHistory: history.has(id), mark: null })
    )
  )
}
