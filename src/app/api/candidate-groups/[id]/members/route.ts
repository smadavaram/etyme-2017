import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { reportingErrors } from '@/lib/alerts'
import { addOutcome, addedSays, readCandidateIds, removedSays } from '@/lib/candidate-groups'
import { groupOfFirm, notFound, readableAmong, refused, refusedAtGroups, shownGroup } from '../../shared'

/**
 * POST   /api/candidate-groups/:id/members   { candidateIds: string[] }
 * DELETE /api/candidate-groups/:id/members   { candidateIds: string[] }
 *
 * Add many candidates to a group at once, or take many off (legacy
 * parity B14). Up to 500 a call.
 *
 * Every candidate named is asked of the same rule the candidates list
 * uses: a live bench listing to this firm, or a live seat at it. One the
 * firm may not read is left out and counted, never named and never
 * refused apart: a firm cannot learn from this route whether an id it
 * guessed is a real person. Adding somebody already on the list is
 * counted, not an error, so a second press of the button is harmless.
 */
type Ctx = { params: Promise<{ id: string }> }

export const POST = reportingErrors('candidate-groups/[id]/members POST', async (request: NextRequest, { params }: Ctx) => {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const no = refusedAtGroups(caller, 'write')
  if (no) return no
  const companyId = caller.company!.id
  const { id } = await params

  const body = await request.json().catch(() => ({}))
  const ids = readCandidateIds(body?.candidateIds)
  if (!ids.ok) return refused(ids.error, 'candidateIds')

  const group = await groupOfFirm(id, companyId)
  if (!group) return notFound()

  const may = await readableAmong(companyId, ids.ids)
  const { toAdd, ...counts } = addOutcome(ids.ids, may, group.members.map((m) => m.consultantId))

  if (toAdd.length > 0) {
    // skipDuplicates: two seats pressing Add at once both succeed.
    await prisma.candidateGroupMember.createMany({
      data: toAdd.map((consultantId) => ({ groupId: id, consultantId })),
      skipDuplicates: true,
    })
  }

  const after = await groupOfFirm(id, companyId)
  return NextResponse.json({
    data: { group: await shownGroup(companyId, after ?? group), ...counts, says: addedSays(group.name, counts) },
  })
})

export const DELETE = reportingErrors('candidate-groups/[id]/members DELETE', async (request: NextRequest, { params }: Ctx) => {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const no = refusedAtGroups(caller, 'write')
  if (no) return no
  const companyId = caller.company!.id
  const { id } = await params

  const body = await request.json().catch(() => ({}))
  const ids = readCandidateIds(body?.candidateIds)
  if (!ids.ok) return refused(ids.error, 'candidateIds')

  const group = await groupOfFirm(id, companyId)
  if (!group) return notFound()

  const { count } = await prisma.candidateGroupMember.deleteMany({
    where: { groupId: id, consultantId: { in: ids.ids }, group: { companyId } },
  })

  const after = await groupOfFirm(id, companyId)
  return NextResponse.json({
    data: { group: await shownGroup(companyId, after ?? group), removed: count, says: removedSays(group.name, count) },
  })
})
