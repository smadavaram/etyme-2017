import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { hasPermission } from '@/lib/permissions'
import { isConsultantSeat } from '@/lib/seat'
import { recordRefusal } from '@/lib/access-log'
import { learnTenant } from '@/lib/training/learn-read'
import { assignTraining, assignedTo, assignablePeople, assignmentsAt, assignableTracks } from '@/lib/training/assignment-db'

const NOT_FOUND = { error: { code: 'NOT_FOUND', message: 'There is no learning site at this address.' } }

type Caller = NonNullable<Awaited<ReturnType<typeof getCallerContext>>['caller']>

/** Whoever develops the bench at this firm: a staff seat here holding consultants.write (the Owner holds it). */
function mayManage(caller: Caller, tenantId: string): boolean {
  return caller.company?.id === tenantId && !isConsultantSeat(caller) && hasPermission(caller.permissions, 'consultants.write')
}

/**
 * GET /api/learn/:tenant/assignments
 *
 * What is assigned to the signed-in person at this firm ("Assigned to
 * you"). With ?manage=1, for whoever may assign: the people she may pick,
 * the tracks, and every assignment at the firm. A manage read by anybody
 * else is refused, and the refusal is logged before it is sent.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ tenant: string }> }) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const { tenant } = await params
  const t = await learnTenant(tenant)
  if (!t) return NextResponse.json(NOT_FOUND, { status: 404 })
  const mine = await assignedTo(t.id, caller.person.id)
  if (request.nextUrl.searchParams.get('manage') !== '1') {
    // Her live paths here too: a path her mentor said yes to is assigned training (the learner loop, Pax 2026-12-12).
    const paths = await prisma.learningPath.findMany({ where: { companyId: t.id, personId: caller.person.id, state: { in: ['APPROVED', 'ACTIVE', 'COMPLETE'] } }, orderBy: { createdAt: 'asc' }, select: { id: true, state: true, sourceLabel: true, approvedAt: true, completedAt: true, course: { select: { title: true, trackKey: true } } } })
    return NextResponse.json({ data: { mine, paths: paths.map((p) => ({ id: p.id, title: p.sourceLabel ?? p.course?.title ?? 'Your path', href: p.course?.trackKey ?? null, state: p.state, assignedOn: p.approvedAt?.toISOString().slice(0, 10) ?? null, completedOn: p.completedAt?.toISOString().slice(0, 10) ?? null })) } })
  }
  if (!mayManage(caller, t.id)) {
    await recordRefusal([{ companyId: t.id }], { actorPersonId: caller.person.id, actorCompanyId: caller.company?.id, action: 'PROFILE_VIEW', reason: `Refused the list of people training can be assigned to at ${t.name}: the reader may not assign training there.` })
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: `Assigning training is for whoever develops the bench at ${t.name}.` } }, { status: 403 })
  }
  const [people, assignments] = await Promise.all([assignablePeople(t.id), assignmentsAt(t.id)])
  return NextResponse.json({ data: { mine, people, tracks: assignableTracks(), assignments } })
}

/**
 * POST /api/learn/:tenant/assignments  { personId, trackKey, lessonKey? }
 *
 * Assigns a track, or one lesson of it, to a named person on the firm's
 * record: a seat here, or a consultant who granted the firm her listing.
 * Live at once. No email is sent.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ tenant: string }> }) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const { tenant } = await params
  const t = await learnTenant(tenant)
  if (!t) return NextResponse.json(NOT_FOUND, { status: 404 })
  const body = await request.json().catch(() => ({}))
  const personId = typeof body.personId === 'string' ? body.personId : ''
  if (!mayManage(caller, t.id)) {
    await recordRefusal([personId ? { personId } : { companyId: t.id }], { actorPersonId: caller.person.id, actorCompanyId: caller.company?.id, action: 'PROFILE_VIEW', reason: `Refused assigning training at ${t.name}: the caller may not assign training there.` })
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: `Assigning training is for whoever develops the bench at ${t.name}.` } }, { status: 403 })
  }
  if (!personId) return NextResponse.json({ error: { code: 'VALIDATION', message: 'Say who the training is for.', field: 'personId' } }, { status: 422 })
  if (typeof body.trackKey !== 'string' || !body.trackKey) return NextResponse.json({ error: { code: 'VALIDATION', message: 'Choose a track.', field: 'trackKey' } }, { status: 422 })
  const r = await assignTraining({
    companyId: t.id, firmName: t.name, personId, trackKey: body.trackKey,
    lessonKey: typeof body.lessonKey === 'string' && body.lessonKey ? body.lessonKey : null,
    byId: caller.person.id, byName: caller.person.name,
  })
  if (!r.ok) {
    if (r.code === 'NOT_ON_RECORD') {
      await recordRefusal([{ personId }], { actorPersonId: caller.person.id, actorCompanyId: t.id, action: 'PROFILE_VIEW', reason: `Refused assigning training at ${t.name} to somebody not on its record.` })
    }
    return NextResponse.json({ error: { code: r.code, message: r.message } }, { status: r.status })
  }
  return NextResponse.json({ data: { id: r.id, complete: r.complete, says: r.complete ? `Assigned. ${r.title} is already finished.` : `Assigned: ${r.title}.` } }, { status: 201 })
}
