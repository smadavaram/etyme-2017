/**
 * The tenant's own record of another party (record 147, D-006): the firm
 * class, the objective and its gaps. Shared by the party routes.
 *
 * Read and written only by the firm whose record it is, about a company it
 * already deals with (`dealsWith`); anything else is answered exactly as
 * an id that does not exist, logged first.
 */
import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext, type CallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { staffOnly } from '@/lib/seat'
import { recordRefusal } from '@/lib/access-log'
import { OWNER_ROLE } from '@/lib/owner-rules'
import { dealsWith, NOT_ON_YOUR_LIST } from './dealing'

export interface PartyDoor {
  caller: CallerContext & { company: NonNullable<CallerContext['company']> }
  other: { id: string; name: string }
  isOwner: boolean
}

export async function refuseParty(caller: CallerContext, otherId: string, status: number, code: string, says: string, field?: string): Promise<NextResponse> {
  await recordRefusal([{ companyId: otherId }], {
    actorPersonId: caller.isService ? undefined : caller.person.id,
    actorCompanyId: caller.company?.id,
    action: 'CONTRACT_VIEW',
    reason: `Refused a change to ${caller.company?.name ?? 'the caller'}’s record of ${otherId}: ${says}`,
  })
  return NextResponse.json({ error: { code, message: says, ...(field ? { field } : {}) } }, { status })
}

export async function openParty(request: NextRequest, id: string): Promise<{ error: NextResponse } | ({ error?: undefined } & PartyDoor)> {
  const { caller, error } = await getCallerContext(request)
  if (error) return { error }
  const notStaff = staffOnly(caller, 'Companies')
  if (notStaff) return { error: notStaff }
  if (!caller.company) {
    return { error: NextResponse.json({ error: { code: 'NO_COMPANY', message: 'A record of a company belongs to a company, and you are not signed in at one.' } }, { status: 403 }) }
  }
  const other = await prisma.company.findUnique({ where: { id }, select: { id: true, name: true, claimedAt: true, listedById: true, isDemo: true } })
  if (!other || other.id === caller.company.id || other.isDemo !== (caller.company.isDemo === true) || !(await dealsWith(caller.company.id, other))) {
    return { error: await refuseParty(caller, id, 404, 'NOT_FOUND', NOT_ON_YOUR_LIST) }
  }
  const seat = caller.context.roleId ? await prisma.role.findUnique({ where: { id: caller.context.roleId }, select: { name: true } }) : null
  return {
    caller: caller as PartyDoor['caller'],
    other: { id: other.id, name: other.name },
    isOwner: seat?.name === OWNER_ROLE && !caller.readOnly,
  }
}

/** The party record and its gaps, as the page reads them. */
export async function readParty(me: string, otherId: string) {
  const row = await prisma.partyRecord.findUnique({
    where: { companyId_otherCompanyId: { companyId: me, otherCompanyId: otherId } },
    select: {
      id: true, firmClass: true, firmClassSetAt: true, objective: true,
      firmClassSetBy: { select: { name: true } },
      gaps: {
        orderBy: { createdAt: 'asc' },
        select: { id: true, text: true, createdAt: true, completedAt: true, createdBy: { select: { name: true } }, completedBy: { select: { name: true } } },
      },
    },
  })
  return {
    firmClass: row?.firmClass ?? null,
    firmClassSetBy: row?.firmClassSetBy?.name ?? null,
    firmClassSetAt: row?.firmClassSetAt?.toISOString() ?? null,
    objective: row?.objective ?? null,
    gaps: (row?.gaps ?? []).map((g) => ({
      id: g.id, text: g.text, typedBy: g.createdBy.name, typedAt: g.createdAt.toISOString(),
      completedAt: g.completedAt?.toISOString() ?? null, completedBy: g.completedBy?.name ?? null,
    })),
  }
}

/** The caller's record of the party, made on first write. */
export async function ensureParty(me: string, otherId: string) {
  return prisma.partyRecord.upsert({
    where: { companyId_otherCompanyId: { companyId: me, otherCompanyId: otherId } },
    update: {},
    create: { companyId: me, otherCompanyId: otherId },
    select: { id: true },
  })
}
