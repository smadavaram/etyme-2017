import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { accessActor, recordAccess, recordRefusal, type AccessAction } from '@/lib/access-log'
import { trainingConsole } from '@/lib/training/console-counts'
import { reportingErrors } from '@/lib/alerts'

/**
 * GET /api/superadmin/learn-counts — the trainings console (181 §6, ruling
 * #3): counts per firm and for the platform. Etyme's staff only. No learner
 * names, no answers, no earnings. A refusal is written before it is sent;
 * the read is logged before the counts go out.
 */
const READ = 'LEARN_CONSOLE_READ' as string as AccessAction
const REFUSED = 'The trainings console is for Etyme’s staff.'
const NO_STORE = { 'Cache-Control': 'no-store' }

export const GET = reportingErrors('Trainings console', async function get(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  if (!caller.staff || caller.isService) {
    await recordRefusal([caller.company ? { companyId: caller.company.id } : caller.person.id], {
      ...accessActor(caller), action: READ, reason: 'Refused the trainings console: not on Etyme’s staff list.',
    })
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: REFUSED } }, { status: 403, headers: NO_STORE })
  }
  const data = await trainingConsole()
  await recordAccess([caller.person.id], { ...accessActor(caller), action: READ, reason: `Read the trainings console: counts for ${data.firms.length} firms, no learner names.` })
  return NextResponse.json({ data }, { headers: NO_STORE })
})
