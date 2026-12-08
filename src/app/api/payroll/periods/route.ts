import { reportingErrors } from '@/lib/alerts'
import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext, refusalFor } from '@/lib/api-context'
import { hasPermission } from '@/lib/permissions'
import { accessActor, recordRefusal } from '@/lib/access-log'
import { isDayKey } from '@/lib/money/pay-periods'
import { asPeriodOn } from '@/lib/money/stored-pay-periods'
import { storedPeriods, writePayPeriods } from '@/lib/money/stored-pay-periods-db'

/**
 * GET  /api/payroll/periods          the company's written pay periods
 * POST /api/payroll/periods {through} write every period up to the one
 *                                     holding `through`; never rewrites one
 *
 * A period once written keeps its pay day: a holiday added later moves
 * only periods not written yet (the Owner's answer, docs/decisions/92).
 */
export const GET = reportingErrors('payroll/periods GET', async (request: NextRequest) => {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const companyId = caller.company?.id
  if (!companyId || !hasPermission(caller.permissions, 'payroll.read')) {
    const says = refusalFor(caller, { doing: 'Reading pay periods', needs: 'payroll.read' })
    await recordRefusal(companyId ? [{ companyId }] : [caller.person.id], { ...accessActor(caller), action: 'PAYROLL_VIEW', reason: says })
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: says } }, { status: 403 })
  }
  const rows = await storedPeriods(companyId)
  return NextResponse.json({
    data: rows.map((r) => ({ id: r.id, ...asPeriodOn(r), frequency: r.frequency, fileMadeAt: r.fileGeneratedAt ?? null })),
  })
})

export const POST = reportingErrors('payroll/periods POST', async (request: NextRequest) => {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const companyId = caller.company?.id
  if (!companyId || !hasPermission(caller.permissions, 'payroll.run')) {
    const says = refusalFor(caller, { doing: 'Writing pay periods', needs: 'payroll.run' })
    // No write action exists on the access trail yet; the reason says it was a write.
    await recordRefusal(companyId ? [{ companyId }] : [caller.person.id], { ...accessActor(caller), action: 'PAYROLL_VIEW', reason: `Refused a write of pay periods, not a read: ${says}` })
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: says } }, { status: 403 })
  }
  const body = (await request.json().catch(() => null)) as { through?: unknown } | null
  const through = body?.through
  if (!isDayKey(through)) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', field: 'through', message: 'Say the day to write pay periods up to, such as 2027-03-31.' } },
      { status: 422 },
    )
  }
  const r = await writePayPeriods(companyId, through, { personId: caller.person.id, name: caller.person.name })
  if (!r.ok) return NextResponse.json({ error: { code: 'NOT_BY_PERIOD', field: 'through', message: r.message } }, { status: 409 })
  return NextResponse.json({ data: { written: r.written } })
})
