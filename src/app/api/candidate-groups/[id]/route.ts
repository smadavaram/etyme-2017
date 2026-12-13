import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { reportingErrors } from '@/lib/alerts'
import { GROUP_COPY, nameTaken, readGroupName } from '@/lib/candidate-groups'
import { groupOfFirm, notFound, refused, refusedAtGroups, shownGroup } from '../shared'

/**
 * PATCH  /api/candidate-groups/:id   { name }
 * DELETE /api/candidate-groups/:id
 *
 * Rename or delete one of the caller's firm's groups (legacy parity B14).
 * Deleting a group removes the list and its memberships and nothing
 * else: no candidate, listing or record is touched. Another firm's group
 * is the same nothing as no group.
 */
type Ctx = { params: Promise<{ id: string }> }

export const PATCH = reportingErrors('candidate-groups/[id] PATCH', async (request: NextRequest, { params }: Ctx) => {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const no = refusedAtGroups(caller, 'write')
  if (no) return no
  const companyId = caller.company!.id
  const { id } = await params

  const body = await request.json().catch(() => ({}))
  const named = readGroupName(body?.name)
  if (!named.ok) return refused(named.error, 'name')

  const group = await groupOfFirm(id, companyId)
  if (!group) return notFound()

  const existing = await prisma.candidateGroup.findMany({ where: { companyId }, select: { id: true, name: true } })
  if (nameTaken(named.name, existing, id)) return refused(GROUP_COPY.nameTaken, 'name', 409, 'NAME_TAKEN')

  await prisma.candidateGroup.update({ where: { id }, data: { name: named.name } })
  return NextResponse.json({
    data: { group: await shownGroup(companyId, { ...group, name: named.name }), says: `Renamed to ${named.name}.` },
  })
})

export const DELETE = reportingErrors('candidate-groups/[id] DELETE', async (request: NextRequest, { params }: Ctx) => {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const no = refusedAtGroups(caller, 'write')
  if (no) return no
  const companyId = caller.company!.id
  const { id } = await params

  const group = await groupOfFirm(id, companyId)
  if (!group) return notFound()

  // Narrowed by the firm again in the write itself, never by the id alone.
  await prisma.candidateGroup.deleteMany({ where: { id, companyId } })
  return NextResponse.json({ data: { id, says: `Deleted ${group.name}. The candidates are unchanged.` } })
})
