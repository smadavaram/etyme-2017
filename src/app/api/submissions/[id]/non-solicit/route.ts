import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { recordAccess, recordRefusal } from '@/lib/access-log'
import { hopNumber, recordHop } from '@/lib/hop-record'
import { reportingErrors } from '@/lib/alerts'
import { nonSolicitTerms } from '@/lib/non-solicit'

/**
 * GET  /api/submissions/:id/non-solicit                 — the terms, and whether accepted
 * POST /api/submissions/:id/non-solicit { accept: true } — the receiving firm's click-accept
 *
 * Decision 215, release 2; trigger ruled by the owner 2026-12-13. On a hop
 * across business layers the firm she was sent to accepts, by one click,
 * not to go around the firm that sent her. The click is recorded on the
 * submission (who, when) and on her record. Only the receiving firm sees
 * or accepts; anyone else is answered as if there were no such submission.
 */

type Body = { accept?: unknown }

const fail = (status: number, code: string, message: string) =>
  NextResponse.json({ error: { code, message } }, { status })

async function load(id: string) {
  return prisma.submission.findUnique({
    where: { id },
    select: {
      id: true, personId: true, toCompanyId: true,
      nonSolicitRequired: true, nonSolicitAcceptedAt: true, nonSolicitMonths: true, nonSolicitAcceptedById: true,
      fromCompany: { select: { name: true } },
    },
  })
}

export const GET = reportingErrors('Non-solicit read', async function get(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const { id } = await params
  const sub = await load(id)
  if (!sub || !caller.company || sub.toCompanyId !== caller.company.id) return fail(404, 'NOT_FOUND', 'No such submission.')
  return NextResponse.json({
    required: sub.nonSolicitRequired,
    acceptedAt: sub.nonSolicitAcceptedAt,
    terms: sub.nonSolicitRequired ? nonSolicitTerms(sub.fromCompany.name, sub.nonSolicitMonths) : null,
  })
})

export const POST = reportingErrors('Non-solicit accepted', async function post(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const { id } = await params
  const body = ((await request.json().catch(() => ({}))) ?? {}) as Body
  const sub = await load(id)

  const trail = { actorPersonId: caller.person.id, actorCompanyId: caller.company?.id, action: 'NON_SOLICIT_ACCEPTED' as const }
  if (!sub || !caller.company || sub.toCompanyId !== caller.company.id) {
    if (sub) await recordRefusal([sub.personId], { ...trail, reason: 'Refused a non-solicit accept: the submission went to another firm.' })
    return fail(404, 'NOT_FOUND', 'No such submission.')
  }
  if (body.accept !== true) return fail(400, 'NOT_ACCEPTED', 'Tick to accept the non-solicit, then send.')
  if (!sub.nonSolicitRequired) return fail(409, 'NOT_REQUIRED', 'This submission carries no non-solicit: your firm already works with this candidate.')
  if (sub.nonSolicitAcceptedAt) {
    return NextResponse.json({ ok: true, acceptedAt: sub.nonSolicitAcceptedAt, already: true })
  }

  const now = new Date()
  // One click wins: a second seat pressing at the same moment reads the first.
  const done = await prisma.submission.updateMany({
    where: { id: sub.id, nonSolicitAcceptedAt: null },
    data: { nonSolicitAcceptedAt: now, nonSolicitAcceptedById: caller.person.id },
  })
  // The receiving firm's approval of this hop, on the record (Pax, 2026-12-14).
  if (done.count > 0) {
    await recordHop([{
      submissionId: sub.id, hop: await hopNumber(sub.id), party: 'RECEIVER', via: 'CLICK_ACCEPT',
      companyId: caller.company.id, approvedById: caller.person.id, toCompanyId: sub.toCompanyId, approvedAt: now,
    }])
  }
  if (done.count === 0) {
    const again = await load(id)
    return NextResponse.json({ ok: true, acceptedAt: again?.nonSolicitAcceptedAt ?? now, already: true })
  }
  await recordAccess([sub.personId], {
    ...trail,
    allowed: true,
    reason: `Accepted the non-solicit protecting ${sub.fromCompany.name}: ${nonSolicitTerms(sub.fromCompany.name, sub.nonSolicitMonths)}`,
  })
  return NextResponse.json({ ok: true, acceptedAt: now, already: false })
})
