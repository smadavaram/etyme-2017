import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { accessActor, recordAccess, recordRefusal, type AccessAction } from '@/lib/access-log'
import { gradingQueue } from '@/lib/training/grading-db'

/**
 * GET /api/superadmin/learn-grading — LearnAI projects waiting for a person's grade
 * (decision 168). Etyme is the course's owner, and its staff grade. Graded
 * blind: the firm and the work, never the learner's name. A refusal is
 * written before it is sent; the read is logged before the list goes out.
 */
const READ = 'LEARN_GRADING_QUEUE_READ' as string as AccessAction
const REFUSED = 'Grading LearnAI projects is for Etyme’s staff, the course’s owner.'
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  if (!caller.staff || caller.isService) {
    await recordRefusal([caller.company ? { companyId: caller.company.id } : caller.person.id], {
      ...accessActor(caller), action: READ, reason: 'Refused the LearnAI grading queue: not on Etyme’s staff list.',
    })
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: REFUSED } }, { status: 403, headers: NO_STORE })
  }
  const items = await gradingQueue()
  await recordAccess([caller.person.id], { ...accessActor(caller), action: READ, reason: `Read ${items.length} LearnAI projects waiting for a grade, by firm and without learner names.` })
  return NextResponse.json({ data: { items } }, { headers: NO_STORE })
}
