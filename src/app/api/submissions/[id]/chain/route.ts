import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { reportingErrors } from '@/lib/alerts'
import { chainRecord, hopLine } from '@/lib/hop-record'

/**
 * GET /api/submissions/:id/chain — who approved each hop, when, at which hop.
 *
 * Read from the approval record alone (`lib/hop-record`, Pax 2026-12-14),
 * with any approval a hop should carry and does not named. She reads her
 * whole chain. A firm reads the hops it sent or received, never the rest:
 * each firm on a chain sees its own hop. Anyone else is answered as if
 * there were no such submission.
 */
export const GET = reportingErrors('Submission chain record', async function get(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const { id } = await params
  const chain = await chainRecord(id)
  const notFound = NextResponse.json({ error: { code: 'NOT_FOUND', message: 'No such submission.' } }, { status: 404 })
  if (!chain) return notFound

  const isHer = chain.personId === caller.person.id
  const firm = caller.company?.id ?? null
  const hops = isHer ? chain.hops : chain.hops.filter((h) => firm && (h.fromCompanyId === firm || h.toCompanyId === firm))
  if (!hops.length) return notFound

  return NextResponse.json({
    data: {
      hops: hops.map((h) => ({
        hop: h.hop,
        submissionId: h.submissionId,
        from: h.from,
        to: h.to,
        sentAt: h.sentAt,
        sender: h.sender,
        candidate: h.candidate,
        receiver: h.receiver,
        missing: h.missing,
        waiting: h.waiting,
        says: hopLine(h),
      })),
    },
  })
})
