import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { accessActor, recordAccess, recordRefusal, type AccessAction } from '@/lib/access-log'
import { confirmGrade, returnSubmission } from '@/lib/training/grading-db'

/**
 * POST /api/superadmin/learn-grading/:id — a person confirms a LearnAI project's grade
 * or returns the work (decision 168). Body: { action: "confirm", score,
 * feedback? } or { action: "return", reason }. Staff only. An agent's draft
 * never reaches CONFIRMED by itself: this is the only door to it.
 */
const GRADE = 'LEARN_PROJECT_GRADED' as string as AccessAction
const REFUSED = 'Grading LearnAI projects is for Etyme’s staff, the course’s owner.'

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  if (!caller.staff || caller.isService) {
    await recordRefusal([caller.company ? { companyId: caller.company.id } : caller.person.id], {
      ...accessActor(caller), action: GRADE, reason: 'Refused a LearnAI grade: not on Etyme’s staff list.',
    })
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: REFUSED } }, { status: 403 })
  }
  const { id } = await params
  const body = await request.json().catch(() => ({}))
  const r = body.action === 'confirm'
    ? await confirmGrade({ id, graderId: caller.person.id, score: body.score, feedback: body.feedback })
    : body.action === 'return'
      ? await returnSubmission({ id, graderId: caller.person.id, reason: body.reason })
      : null
  if (!r) return NextResponse.json({ error: { code: 'VALIDATION', message: 'Say confirm or return.', field: 'action' } }, { status: 422 })
  if (!r.ok) return NextResponse.json({ error: { code: r.status === 422 ? 'VALIDATION' : 'REFUSED', message: r.says, ...(r.field ? { field: r.field } : {}) } }, { status: r.status })
  await recordAccess([caller.person.id], { ...accessActor(caller), action: GRADE, reason: `${r.status === 'CONFIRMED' ? 'Confirmed' : 'Returned'} LearnAI project ${id}.` })
  return NextResponse.json({ data: { status: r.status, finished: r.finished } })
}
