import { reportingErrors } from '@/lib/alerts'
import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext, realPersonId } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { staffOnly } from '@/lib/seat'
import { hasPermission } from '@/lib/permissions'
import { closeMonth, reopenMonth } from '@/lib/money/posting-periods'

/**
 * POST /api/settings/posting-periods   { action: 'CLOSE', month: 'YYYY-MM' } | { action: 'REOPEN', reason }
 *
 * Finance or the Owner closes a month, or reopens the last closed one
 * (record 205 item 4). Who: a seat holding codes.manage (Finance and the
 * Owner by default). Every act writes a PostingPeriodEvent; a reopen also
 * writes an automation log row with its reason.
 */
export const POST = reportingErrors('settings/posting-periods POST', async (request: NextRequest) => {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const notStaff = staffOnly(caller, 'Posting periods')
  if (notStaff) return notStaff
  if (!caller.company) {
    return NextResponse.json({ error: { code: 'NO_COMPANY', message: 'Books are closed by a company.' } }, { status: 403 })
  }
  if (!hasPermission(caller.permissions, 'codes.manage')) {
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: 'Finance or the Owner closes and reopens a month.' } }, { status: 403 })
  }
  const by = realPersonId(caller)
  if (!by) return NextResponse.json({ error: { code: 'FORBIDDEN', message: 'A month is closed by a person, and this request names none.' } }, { status: 403 })
  const body = await request.json().catch(() => ({}))
  const companyId = caller.company.id
  const firm = await prisma.company.findUnique({ where: { id: companyId }, select: { booksClosedThrough: true } })
  const before = firm?.booksClosedThrough ?? null
  const action = body.action === 'REOPEN' ? 'REOPEN' : body.action === 'CLOSE' ? 'CLOSE' : null
  if (!action) return NextResponse.json({ error: { code: 'VALIDATION', message: 'Choose to close or reopen a month.', field: 'action' } }, { status: 422 })
  const reason = String(body.reason ?? '').trim()
  const act = action === 'CLOSE' ? closeMonth(before, String(body.month ?? '')) : reopenMonth(before, reason)
  if (!act.ok) return NextResponse.json({ error: { code: 'VALIDATION', message: act.says } }, { status: 422 })

  await prisma.$transaction([
    prisma.company.update({ where: { id: companyId }, data: { booksClosedThrough: act.closedThrough } }),
    prisma.postingPeriodEvent.create({
      data: { companyId, action, closedThrough: act.closedThrough, previousClosedThrough: before, byId: by, reason: reason || null },
    }),
    ...(action === 'REOPEN'
      ? [prisma.automationLog.create({
          data: {
            companyId, action: 'POSTING_PERIOD_REOPENED',
            summary: `Books reopened from ${before!.toISOString().slice(0, 10)}.`,
            reason, payload: { previousClosedThrough: before, closedThrough: act.closedThrough, byPersonId: by }, reversible: true,
          },
        })]
      : []),
  ])
  return NextResponse.json({ data: { closedThrough: act.closedThrough?.toISOString().slice(0, 10) ?? null } })
})
