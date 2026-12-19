import { reportingErrors } from '@/lib/alerts'
import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { pluginHref } from '@/lib/plugin-registry'
import { courseToJoin } from '@/lib/training/course-search-db'

/**
 * POST /api/learn/enroll  { courseId }
 *
 * A signed-in learner joins a course she found (Pax, 2026-12-12). The
 * enrollment is hers, on the course's firm's record. Choosing a paid course
 * records her intent on the ledger, and nothing is charged: course charging
 * stays off until the owner opens it. The amount stays on the course and is
 * never read or said here (records 133 and 181).
 */
export const POST = reportingErrors('Join a course', async (request: NextRequest) => {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const body = await request.json().catch(() => ({}))
  const c = typeof body.courseId === 'string' ? await courseToJoin(caller.person.id, body.courseId) : null
  if (!c) return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'That course is not offered right now.' } }, { status: 404 })
  const paid = !c.free
  const row = await prisma.enrollment.upsert({
    where: { courseId_personId: { courseId: c.id, personId: caller.person.id } },
    create: { courseId: c.id, personId: caller.person.id, companyId: c.companyId, trackKey: c.trackKey },
    update: {}, select: { id: true, status: true },
  })
  await prisma.automationLog.create({
    data: {
      companyId: c.companyId, action: paid ? 'PAID_COURSE_INTENT' : 'COURSE_ENROLLED',
      summary: paid ? `${caller.person.name} chose ${c.title}, a paid course. Nothing was charged.` : `${caller.person.name} joined ${c.title}, which is free.`,
      reason: paid ? 'Course charging is off until the owner opens it, so her intent is recorded and no money moves.' : 'She joined a free course she found in Trainings search.',
      payload: { enrollmentId: row.id, courseId: c.id, personId: caller.person.id, ...(paid ? { charged: false } : {}) }, reversible: false,
    },
  })
  return NextResponse.json({
    data: {
      enrollmentId: row.id, status: row.status, paid,
      startPath: c.trackKey ? pluginHref('TRAIN_TO_BENCH', `/${c.firmSlug}/${c.trackKey}`) : null,
      says: paid ? 'Your choice is recorded. Nothing was charged.' : 'Joined. It is free.',
    },
  }, { status: 201 })
})
