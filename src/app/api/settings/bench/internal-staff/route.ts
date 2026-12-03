import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { recordAccess, recordRefusal } from '@/lib/access-log'
import { OWNER_ROLE } from '@/lib/owner-rules'
import { mayMarkInternalStaff, internalStaffSays } from '@/lib/bench-filter'

/**
 * POST /api/settings/bench/internal-staff { personId, internal: true | false | null }
 *
 * D-004 (ruling 2026-12-01, answer 6): the Owner sets or unsets whether a
 * person is internal staff. True keeps them off the bench, false puts
 * project history back in charge, null returns them to the default
 * reading (`isInternalStaff` in lib/bench-filter). Reversible.
 *
 * Owner only for now. An admin the Owner chose may do it too once the
 * owner decides how that choice is recorded; until then `delegated` is
 * false. The mark lives on the person's live seat here, so somebody with
 * no seat at this firm cannot be marked. Every refusal is logged before
 * it is sent, and every change writes one ledger row naming the person,
 * the change, who made it and when.
 */

const refuse = (status: number, code: string, message: string, field?: string) =>
  NextResponse.json({ error: { code, message, ...(field ? { field } : {}) } }, { status })

export async function POST(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const personId = typeof body.personId === 'string' ? body.personId.trim() : ''
  const subject = personId
    ? await prisma.person.findUnique({ where: { id: personId }, select: { id: true, name: true } })
    : null
  const companyId = caller.company?.id ?? null

  const role = caller.context.roleId
    ? await prisma.role.findUnique({ where: { id: caller.context.roleId }, select: { name: true } })
    : null
  const may = mayMarkInternalStaff({ isOwner: Boolean(companyId) && role?.name === OWNER_ROLE, delegated: false })
  if (!may.ok) {
    if (subject) {
      await recordRefusal([subject.id], {
        actorPersonId: caller.person.id,
        actorCompanyId: companyId ?? undefined,
        action: 'PROFILE_VIEW',
        allowed: false,
        reason: 'Not the Owner, so may not mark somebody as internal staff',
      })
    }
    return refuse(403, 'OWNER_ONLY', may.says)
  }

  if (!subject) return refuse(422, 'VALIDATION', 'Say who this is: the person to mark as internal staff.', 'personId')
  const internal = body.internal
  if (internal !== true && internal !== false && internal !== null) {
    return refuse(422, 'VALIDATION', 'Choose internal staff, not internal staff, or the default reading.', 'internal')
  }

  const now = new Date()
  const seats = await prisma.context.findMany({
    where: {
      companyId: companyId!, personId: subject.id, type: 'EMPLOYEE', revokedAt: null, suspendedAt: null,
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    select: { id: true },
  })
  if (seats.length === 0) {
    await recordRefusal([subject.id], {
      actorPersonId: caller.person.id,
      actorCompanyId: companyId!,
      action: 'PROFILE_VIEW',
      allowed: false,
      reason: 'No live seat at this firm, so cannot be internal staff',
    })
    return refuse(409, 'NO_SEAT_HERE', `${subject.name} holds no seat at ${caller.company!.name}, so they cannot be internal staff here.`)
  }

  await recordAccess([subject.id], {
    actorPersonId: caller.person.id,
    actorCompanyId: companyId!,
    action: 'PROFILE_VIEW',
    reason: 'Set whether they are internal staff',
  })

  const message = internal === null
    ? `${subject.name} is back to the default reading, by ${caller.person.name}.`
    : internalStaffSays({ name: subject.name, internal, by: caller.person.name })

  await prisma.$transaction([
    prisma.context.updateMany({
      where: { id: { in: seats.map((s) => s.id) } },
      data: { internalStaff: internal, internalStaffSetById: caller.person.id, internalStaffSetAt: now },
    }),
    prisma.automationLog.create({
      data: {
        companyId: companyId!,
        action: 'INTERNAL_STAFF_MARKED',
        summary: `${caller.person.name} ${internal === null ? 'cleared the internal staff mark for' : internal ? 'marked as internal staff' : 'marked as not internal staff'} ${subject.name} on ${now.toISOString().slice(0, 10)}`,
        reason: 'Set by the Owner',
        payload: { personId: subject.id, internal, byPersonId: caller.person.id, at: now.toISOString() },
        reversible: true,
      },
    }),
  ])

  return NextResponse.json({ data: { personId: subject.id, internal, message } })
}
