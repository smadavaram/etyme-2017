import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { hasPermission } from '@/lib/permissions'
import { recordAccess, recordRefusal } from '@/lib/access-log'
import { reportingErrors } from '@/lib/alerts'
import { formatDay } from '@/lib/format-date'
import { mayMoveLink, resumeLinkUntilFrom } from '@/lib/resume-link'

/**
 * POST /api/submissions/:id/resume-link  { move: 'REVOKE' | 'RENEW' }
 *
 * The résumé on a submission leaves only as a private link (decision 215,
 * release 2): seven days, revocable, every open recorded. She, or the firm
 * that sent her, takes it back; the firm that sent her may send it again
 * for another seven days, unless she took it back herself. Every move is
 * recorded on her record. Anyone else is answered as if there were no
 * such submission.
 */

type Body = { move?: unknown }

const fail = (status: number, code: string, message: string) =>
  NextResponse.json({ error: { code, message } }, { status })

export const POST = reportingErrors('Résumé link moved', async function post(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const { id } = await params
  const body = ((await request.json().catch(() => ({}))) ?? {}) as Body
  if (body.move !== 'REVOKE' && body.move !== 'RENEW') {
    return fail(400, 'BAD_MOVE', 'Say REVOKE to take the link back, or RENEW to send it again.')
  }
  const move = body.move

  const sub = await prisma.submission.findUnique({
    where: { id },
    select: {
      id: true, personId: true, fromCompanyId: true, resumeId: true,
      resumeLinkRevokedAt: true, resumeLinkRevokedById: true,
      toCompany: { select: { name: true } },
    },
  })

  const isHer = !!sub && sub.personId === caller.person.id
  const isSender = !!sub && !!caller.company && sub.fromCompanyId === caller.company.id
  const trail = {
    actorPersonId: caller.person.id,
    actorCompanyId: caller.company?.id,
    action: 'RESUME_LINK_MOVED' as const,
  }

  const verdict = mayMoveLink({
    move,
    isHer,
    isSender,
    revokedByHer: !!sub?.resumeLinkRevokedAt && sub.resumeLinkRevokedById === sub.personId,
  })
  if (!sub || !verdict.ok) {
    if (sub) {
      await recordRefusal([sub.personId], {
        ...trail,
        reason: verdict.ok ? 'No such submission.' : `Refused to ${move === 'REVOKE' ? 'take back' : 'send again'} a résumé link: ${verdict.says}`,
      })
    }
    if (!sub || (!verdict.ok && verdict.code === 'NOT_FOUND')) return fail(404, 'NOT_FOUND', 'No such submission.')
    return fail(verdict.ok ? 404 : 403, verdict.ok ? 'NOT_FOUND' : verdict.code, verdict.ok ? 'No such submission.' : verdict.says)
  }
  if (isSender && !isHer && !hasPermission(caller.permissions, 'submissions.create')) {
    await recordRefusal([sub.personId], { ...trail, reason: 'Refused to move a résumé link: the role cannot put candidates forward.' })
    return fail(403, 'FORBIDDEN', 'Your role cannot put candidates forward. Ask whoever submits candidates at your company.')
  }
  if (!sub.resumeId) return fail(409, 'NO_RESUME', 'No résumé went with this submission.')

  const now = new Date()
  const data = move === 'REVOKE'
    ? { resumeLinkRevokedAt: now, resumeLinkRevokedById: caller.person.id }
    : { resumeLinkRevokedAt: null, resumeLinkRevokedById: null, resumeLinkUntil: resumeLinkUntilFrom(now) }
  const done = await prisma.submission.update({ where: { id: sub.id }, data, select: { resumeLinkUntil: true } })

  const says = move === 'REVOKE'
    ? `${sub.toCompany.name} can no longer open the résumé.`
    : `${sub.toCompany.name} can open the résumé until ${formatDay(done.resumeLinkUntil!)}.`
  await recordAccess([sub.personId], { ...trail, allowed: true, reason: `${move === 'REVOKE' ? 'Took back' : 'Sent again'} the résumé link. ${says}` })

  return NextResponse.json({ ok: true, move, resumeLinkUntil: move === 'RENEW' ? done.resumeLinkUntil : null, says })
})
