import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getCallerContext } from '@/lib/api-context'
import { trackOf } from '@/lib/training/courses/index'
import { trackIsOpen } from '@/lib/training/courses/opening'
import { learnTenant } from '@/lib/training/learn-read'
import { courseSlugFor } from '@/lib/training/learn-db'
import { COURSE_TENANT_SLUG } from '@/lib/public-site/course-door-page'
import { placeFrom, readAnswers, scoreAnswers } from '@/lib/public-site/placement-check'

/**
 * POST /api/market/course-door/placement
 *
 * "Where are you starting?" on the /learnai door (decision 151). The page
 * shows the result at once by itself; this route works the placement out
 * again from the answers, never from a level the browser sends, and:
 *   - for a signed-in learner, writes her answers and placement to her
 *     record at the course firm, with her enrollment where she has one;
 *   - for a signed-out visitor, writes nothing at all. Her answers go on
 *     the record only with her lead, if she then ticks the yes and sends
 *     her email (the door's own route does that).
 */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const trackKey = typeof body?.track === 'string' ? body.track : ''
  const track = trackOf(trackKey)
  if (!track || !trackIsOpen(track.key)) {
    return NextResponse.json({ error: { code: 'NO_TRACK', message: 'That track is not open yet, so there is nothing to place you in.' } }, { status: 404 })
  }
  const answers = readAnswers(track, body?.answers)
  const placement = placeFrom(track, answers)

  const { caller } = await getCallerContext(request).catch(() => ({ caller: null }))
  if (!caller) return NextResponse.json({ data: { placement, kept: false } })

  const tenant = await learnTenant(COURSE_TENANT_SLUG)
  const c = tenant ? await prisma.course.findFirst({ where: { companyId: tenant.id, slug: courseSlugFor(track.key) }, select: { id: true } }) : null
  const enrollment = c
    ? await prisma.enrollment.findUnique({ where: { courseId_personId: { courseId: c.id, personId: caller.person.id } }, select: { id: true } })
    : null

  await prisma.automationLog.create({
    data: {
      companyId: tenant?.id ?? null,
      action: 'COURSE_PLACEMENT',
      summary: `${caller.person.name} answered the starting check on ${track.title} and starts at ${placement.levelTitle}`,
      reason: 'A signed-in learner answered "Where are you starting?"; she starts at the level of her first missed question (decision 151) and may move up freely',
      payload: {
        personId: caller.person.id,
        enrollmentId: enrollment?.id ?? null,
        track: track.key,
        answers,
        scored: scoreAnswers(track, answers),
        level: placement.level,
        firstLessonKey: placement.firstLessonKey,
      },
      reversible: false,
    },
  })
  return NextResponse.json({ data: { placement, kept: true } })
}
