import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { cronAuthorized } from '@/lib/cron-auth'
import { approvePack, runLearnerSequence, sequenceState } from '@/lib/notify/learner-sequence-run'

/**
 * The four learner letters (Phase 4.2).
 *
 * GET   a seat reads the pack's words, whether it is approved as it reads
 *       now, and the one sentence that says why nothing sends.
 * POST  { approve: true } from an Owner of the course firm approves the
 *       pack once. From the scheduler (the cron secret), one pass sends
 *       each consented person the one letter due, once.
 */
export async function GET(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  void caller
  return NextResponse.json({ data: await sequenceState() })
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { approve?: unknown } | null
  if (body?.approve !== true) {
    if (cronAuthorized(request)) return NextResponse.json({ data: await runLearnerSequence() })
    return NextResponse.json({ error: { code: 'NOTHING_ASKED', message: 'Send approve: true to approve the learner letter pack. Nothing changed.' } }, { status: 422 })
  }
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const out = await approvePack(caller.person.id)
  if (!out.ok) return NextResponse.json({ error: { code: 'NOT_APPROVED', message: out.says } }, { status: out.status })
  return NextResponse.json({ data: { says: out.says } })
}
