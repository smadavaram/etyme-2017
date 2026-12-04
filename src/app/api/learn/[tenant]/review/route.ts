import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { recordRefusal } from '@/lib/access-log'
import { learnTenant } from '@/lib/training/learn-read'
import { courseSlugFor } from '@/lib/training/learn-db'
import { checkReview } from '@/lib/training/course-review'

const NOT_FOUND = { error: { code: 'NOT_FOUND', message: 'There is no learning site at this address.' } }

type Caller = { person: { id: string } }
type Tenant = { id: string; name: string }
async function refuse(t: Tenant, caller: Caller, why: string, status: number, code: string, message: string) {
  await recordRefusal([{ companyId: t.id }], { actorPersonId: caller.person.id, actorCompanyId: t.id, action: 'PROFILE_VIEW', reason: `Refused a course review at ${t.name}: ${why}` })
  return NextResponse.json({ error: { code, message } }, { status })
}

/** Her own enrollment on this track at this firm, or null. */
async function ownEnrollment(t: Tenant, personId: string, track: unknown) {
  if (typeof track !== 'string') return null
  return prisma.enrollment.findFirst({
    where: { personId, companyId: t.id, trackKey: track, course: { slug: courseSlugFor(track) } },
    select: { id: true, status: true, completedAt: true, review: { select: { id: true, stars: true, text: true, consentName: true, consentTrack: true, publishedAt: true, withdrawnAt: true } } },
  })
}

/** GET /api/learn/:tenant/review?track=  Her own review of the track, or null. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ tenant: string }> }) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const { tenant } = await params
  const t = await learnTenant(tenant)
  if (!t) return NextResponse.json(NOT_FOUND, { status: 404 })
  const e = await ownEnrollment(t, caller.person.id, request.nextUrl.searchParams.get('track'))
  return NextResponse.json({ data: { complete: e?.status === 'COMPLETED', review: e?.review ?? null } })
}

/**
 * POST /api/learn/:tenant/review  { track, stars, text, publish, showName, showTrack }
 *
 * Only a learner whose enrollment on the track is COMPLETED may review it,
 * once. What she wrote is kept as written. Nothing is published unless she
 * says so, and only her name or the track where she says so. Every refusal
 * is written to the access log before it is sent; her act goes on the ledger.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ tenant: string }> }) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const { tenant } = await params
  const t = await learnTenant(tenant)
  if (!t) return NextResponse.json(NOT_FOUND, { status: 404 })
  const body = await request.json().catch(() => ({}))
  const e = await ownEnrollment(t, caller.person.id, body.track)
  if (!e || e.status !== 'COMPLETED' || !e.completedAt) return refuse(t, caller, 'the caller has not completed the track.', 409, 'NOT_COMPLETE', 'Only somebody who finished the track can review it. Finish every lesson first.')
  if (e.review) return refuse(t, caller, 'the caller already reviewed the track.', 409, 'ALREADY_REVIEWED', 'You already reviewed this track. A review is kept as written; you can withdraw it.')
  const check = checkReview(body)
  if (!check.ok) return refuse(t, caller, `the review was incomplete (${check.field}).`, 422, 'VALIDATION', check.message)
  const r = check.review
  const now = new Date()
  const row = await prisma.$transaction(async (tx) => {
    const created = await tx.courseReview.create({
      data: { companyId: t.id, personId: caller.person.id, enrollmentId: e.id, trackKey: body.track, stars: r.stars, text: r.text, consentName: r.publish && r.showName, consentTrack: r.publish && r.showTrack, publishedAt: r.publish ? now : null },
    })
    await tx.automationLog.create({
      data: {
        companyId: t.id, action: 'COURSE_REVIEW_WRITTEN',
        summary: `${caller.person.name} reviewed the track ${body.track} at ${t.name}: ${r.stars} of 5 stars, ${r.publish ? 'published' : 'not published'}.`,
        reason: r.publish
          ? `The learner chose to publish her review as written, showing ${[r.showName && 'her name', r.showTrack && 'the track'].filter(Boolean).join(' and ') || 'neither her name nor the track'}.`
          : 'The learner wrote a review and did not publish it. It stays on her own record.',
        // Publishing is undone by her withdrawal; what she wrote is never changed.
        payload: { reviewId: created.id, personId: caller.person.id, track: body.track }, reversible: r.publish,
      },
    })
    return created
  })
  return NextResponse.json({ data: { id: row.id, published: !!row.publishedAt } }, { status: 201 })
}

/** DELETE /api/learn/:tenant/review?track=  She withdraws her consent; it stops showing. The row stays on her record. */
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ tenant: string }> }) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const { tenant } = await params
  const t = await learnTenant(tenant)
  if (!t) return NextResponse.json(NOT_FOUND, { status: 404 })
  const e = await ownEnrollment(t, caller.person.id, request.nextUrl.searchParams.get('track'))
  if (!e?.review) return refuse(t, caller, 'the caller has no review of the track.', 404, 'NOT_FOUND', 'You have no review of this track to withdraw.')
  if (e.review.withdrawnAt) return NextResponse.json({ data: { withdrawn: true } })
  await prisma.$transaction([
    prisma.courseReview.update({ where: { id: e.review.id }, data: { withdrawnAt: new Date() } }),
    prisma.automationLog.create({
      data: {
        companyId: t.id, action: 'COURSE_REVIEW_WITHDRAWN',
        summary: `${caller.person.name} withdrew her review of the track ${request.nextUrl.searchParams.get('track')} at ${t.name}.`,
        reason: 'The learner withdrew her consent, so the review no longer shows anywhere. It stays on her own record.',
        payload: { reviewId: e.review.id, personId: caller.person.id }, reversible: false,
      },
    }),
  ])
  return NextResponse.json({ data: { withdrawn: true } })
}
