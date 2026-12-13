import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { reportingErrors } from '@/lib/alerts'
import { hasPermission } from '@/lib/permissions'
import { GROUP_COPY, GROUPS_MAX, addOutcome, addedSays, nameTaken, readCandidateIds, readGroupName, sortGroups } from '@/lib/candidate-groups'
import { readableAmong, refused, refusedAtGroups } from './shared'

/**
 * GET  /api/candidate-groups
 * POST /api/candidate-groups   { name, candidateIds? }
 *
 * A firm's own named lists of candidates (legacy parity B14). GET answers
 * every group the caller's firm keeps, each with the ids of its members
 * the firm may read today; a member the firm can no longer read is not
 * sent and not counted. No name and no detail of a person is sent: the
 * screen already holds the candidates list and matches ids against it.
 *
 * POST creates a group, and may put many candidates on it in the same
 * call, so "select twelve, make a group of them" is one act.
 *
 * The firm is the caller's own, read from the seat and never from the
 * request.
 */
export const GET = reportingErrors('candidate-groups GET', async (request: NextRequest) => {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const no = refusedAtGroups(caller, 'read')
  if (no) return no
  const companyId = caller.company!.id

  const groups = await prisma.candidateGroup.findMany({
    where: { companyId },
    select: { id: true, name: true, members: { select: { consultantId: true } } },
  })
  const may = await readableAmong(companyId, [...new Set(groups.flatMap((g) => g.members.map((m) => m.consultantId)))])

  return NextResponse.json({
    data: {
      groups: sortGroups(groups).map((g) => ({
        id: g.id,
        name: g.name,
        members: g.members.map((m) => m.consultantId).filter((id) => may.has(id)),
      })),
      // Whether this seat may change them, so the screen offers only what the route will do.
      mayChange: hasPermission(caller.permissions, 'consultants.write'),
    },
  })
})

export const POST = reportingErrors('candidate-groups POST', async (request: NextRequest) => {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const no = refusedAtGroups(caller, 'write')
  if (no) return no
  const companyId = caller.company!.id

  const body = await request.json().catch(() => ({}))
  const named = readGroupName(body?.name)
  if (!named.ok) return refused(named.error, 'name')
  // The candidates are optional here; where sent they are read before anything is written.
  const ids = body?.candidateIds === undefined ? null : readCandidateIds(body.candidateIds)
  if (ids && !ids.ok) return refused(ids.error, 'candidateIds')

  const existing = await prisma.candidateGroup.findMany({ where: { companyId }, select: { id: true, name: true } })
  if (nameTaken(named.name, existing)) return refused(GROUP_COPY.nameTaken, 'name', 409, 'NAME_TAKEN')
  if (existing.length >= GROUPS_MAX) return refused(GROUP_COPY.tooManyGroups, 'name', 409, 'TOO_MANY')

  const asked = ids?.ok ? ids.ids : []
  const may = await readableAmong(companyId, asked)
  const outcome = addOutcome(asked, may, [])

  const group = await prisma.candidateGroup.create({
    data: {
      companyId,
      name: named.name,
      members: { create: outcome.toAdd.map((consultantId) => ({ consultantId })) },
    },
    select: { id: true, name: true },
  })

  const { toAdd, ...counts } = outcome
  return NextResponse.json(
    {
      data: {
        group: { id: group.id, name: group.name, members: toAdd },
        ...counts,
        says: asked.length > 0 ? addedSays(group.name, counts) : `Created ${group.name}.`,
      },
    },
    { status: 201 }
  )
})
