import { reportingErrors } from '@/lib/alerts'
import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext, refusalFor } from '@/lib/api-context'
import { hasPermission } from '@/lib/permissions'
import { accessActor, logBulkAccess, recordRefusal } from '@/lib/access-log'
import { asPeriodOn } from '@/lib/money/stored-pay-periods'
import { bonusOnStub } from '@/lib/money/one-time-pay'
import { storedPeriods, issuedStubs } from '@/lib/money/stored-pay-periods-db'

/**
 * GET /api/payroll/stubs                  the stubs of the latest written period that has any
 * GET /api/payroll/stubs?period=YYYY-MM-DD the stubs of the period starting that day
 *
 * A stub is written when a payroll run releases the pay, from the hours
 * and gross pay released, and is fixed once issued (docs/decisions/191).
 * This route only reads. Totals are per currency, never added across currencies.
 */
export const GET = reportingErrors('payroll/stubs GET', async (request: NextRequest) => {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const companyId = caller.company?.id
  if (!companyId || !hasPermission(caller.permissions, 'payroll.read')) {
    const says = refusalFor(caller, { doing: 'Reading pay stubs', needs: 'payroll.read' })
    await recordRefusal(companyId ? [{ companyId }] : [caller.person.id], { ...accessActor(caller), action: 'PAYROLL_VIEW', reason: says })
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: says } }, { status: 403 })
  }
  const asked = request.nextUrl.searchParams.get('period')
  const periods = await storedPeriods(companyId)
  let period = null as (typeof periods)[number] | null
  if (asked) {
    period = periods.find((p) => asPeriodOn(p).start === asked) ?? null
    if (!period) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', field: 'period', message: `No pay period starting ${asked} is written.` } },
        { status: 404 },
      )
    }
  } else {
    period = [...periods].reverse().find((p) => p.fileGeneratedAt != null) ?? null
  }
  // periods: [] too, so the screen reading view.periods never reads undefined.
  if (!period) return NextResponse.json({ data: { period: null, periods: [], stubs: [], totals: {} } })

  const stubs = await issuedStubs(companyId, period.id)
  const others = [...new Set(stubs.map((s) => s.personId).filter((id) => id !== caller.person.id))]
  logBulkAccess(others, { ...accessActor(caller), action: 'PAYROLL_VIEW', reason: `Read the pay stubs of the period starting ${asPeriodOn(period).start}.` })
  const totals: Record<string, number> = {}
  for (const s of stubs) totals[s.currency] = (totals[s.currency] ?? 0) + s.grossCents
  return NextResponse.json({
    data: {
      period: asPeriodOn(period),
      periods: periods.filter((p) => p.fileGeneratedAt != null).map((p) => asPeriodOn(p).start),
      // A bonus stub carries its reason sentence; the rest of the lines stay off the reply.
      stubs: stubs.map(({ lines, ...s }) => ({ ...s, bonus: bonusOnStub(lines) })),
      totals,
    },
  })
})
