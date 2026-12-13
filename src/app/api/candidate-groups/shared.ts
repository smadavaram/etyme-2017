import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { hasPermission } from '@/lib/permissions'
import { benchClosedSays } from '@/lib/bench-filter'
import { GROUP_COPY, type GroupShown } from '@/lib/candidate-groups'
import type { CallerContext } from '@/lib/api-context'

/**
 * What the candidate-group routes share (legacy parity B14).
 *
 * Two questions are asked here and nowhere else, so the routes cannot
 * answer them two ways: may this seat read or change the firm's groups,
 * and which of the candidates named may this firm read at all.
 */

/** The refusal for a seat that may not, or null where it may. Reading needs the candidates read; changing needs the write. */
export function refusedAtGroups(caller: CallerContext, need: 'read' | 'write'): NextResponse | null {
  const permission = need === 'write' ? 'consultants.write' : 'consultants.read'
  if (caller.company?.id && hasPermission(caller.permissions, permission)) return null
  return NextResponse.json(
    { error: { code: 'FORBIDDEN', message: benchClosedSays(caller.company?.name) } },
    { status: 403 }
  )
}

/**
 * Of the candidates named, the ones this firm may read today: somebody
 * with a live bench listing to it, or in a live seat at it. The same two
 * ways GET /api/consultants lists a record. A group is never a third.
 */
export async function readableAmong(companyId: string, consultantIds: string[]): Promise<Set<string>> {
  if (consultantIds.length === 0) return new Set()
  const rows = await prisma.consultantProfile.findMany({
    where: {
      id: { in: consultantIds },
      OR: [
        { listings: { some: { companyId, revokedAt: null } } },
        { person: { contexts: { some: { companyId, revokedAt: null } } } },
      ],
    },
    select: { id: true },
  })
  return new Set(rows.map((r) => r.id))
}

/** One of this firm's groups by id, or null: another firm's group is the same nothing as no group. */
export function groupOfFirm(id: string, companyId: string) {
  return prisma.candidateGroup.findFirst({
    where: { id, companyId },
    select: { id: true, name: true, members: { select: { consultantId: true } } },
  })
}

export const notFound = () =>
  NextResponse.json({ error: { code: 'NOT_FOUND', message: GROUP_COPY.notFound } }, { status: 404 })

export const refused = (message: string, field: string, status = 422, code = 'VALIDATION') =>
  NextResponse.json({ error: { code, message, field } }, { status })

/** A group as the screen is given it: only the members this firm may read today. */
export async function shownGroup(companyId: string, g: { id: string; name: string; members: { consultantId: string }[] }): Promise<GroupShown> {
  const may = await readableAmong(companyId, g.members.map((m) => m.consultantId))
  return { id: g.id, name: g.name, members: g.members.map((m) => m.consultantId).filter((id) => may.has(id)) }
}
