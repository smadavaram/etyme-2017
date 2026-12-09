import { reportingErrors } from '@/lib/alerts'
import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext, refusalFor } from '@/lib/api-context'
import { hasPermission } from '@/lib/permissions'
import { accessActor, logAccess, recordRefusal } from '@/lib/access-log'
import { prisma } from '@/lib/db'
import { companyPayPeriods } from '@/lib/money/company-pay-periods'
import { storedPeriods } from '@/lib/money/stored-pay-periods-db'
import { finalPayDeadline, type Separation } from '@/lib/money/final-pay'

/**
 * GET /api/payroll/final-pay?buyContract=<pay line id>&person=<person id>[&separation=VOLUNTARY|INVOLUNTARY]
 *
 * When a person's final pay is due: her last day on the pay line, the
 * regular pay day of the written period holding it, and the state
 * deadline only where a rule confirmed with its source covers the state of
 * her work site (lib/money/final-pay). Otherwise the deadline is null and
 * the sentence says why. Nothing here pays or schedules anything.
 */
export const GET = reportingErrors('payroll/final-pay GET', async (request: NextRequest) => {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const companyId = caller.company?.id
  if (!companyId || !hasPermission(caller.permissions, 'payroll.read')) {
    const says = refusalFor(caller, { doing: 'Reading when final pay is due', needs: 'payroll.read' })
    await recordRefusal(companyId ? [{ companyId }] : [caller.person.id], { ...accessActor(caller), action: 'PAYROLL_VIEW', reason: says })
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: says } }, { status: 403 })
  }
  const q = request.nextUrl.searchParams
  const buyContractId = q.get('buyContract')
  const personId = q.get('person')
  const sep = q.get('separation')
  if (sep && sep !== 'VOLUNTARY' && sep !== 'INVOLUNTARY') {
    return NextResponse.json(
      { error: { code: 'VALIDATION', field: 'separation', message: 'Say whether she resigned (VOLUNTARY) or was let go (INVOLUNTARY).' } },
      { status: 422 },
    )
  }
  if (!buyContractId || !personId) {
    return NextResponse.json({ error: { code: 'VALIDATION', field: buyContractId ? 'person' : 'buyContract', message: 'Say which pay line and which person.' } }, { status: 422 })
  }
  const line = await prisma.buyContractCandidate.findUnique({
    where: { buyContractId_personId: { buyContractId, personId } },
    select: {
      personId: true, endDate: true,
      person: { select: { name: true } },
      buyContract: {
        select: {
          companyId: true, endDate: true,
          sellLinks: { select: { sellContract: { select: { personId: true, workLocation: { select: { state: true, country: true } } } } } },
        },
      },
    },
  })
  if (!line || line.buyContract.companyId !== companyId) {
    // Another firm's line reads exactly as a missing one.
    if (line) await recordRefusal([line.personId], { ...accessActor(caller), action: 'PAYROLL_VIEW', reason: 'Asked when final pay is due on a pay line another company pays.' })
    return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'No pay line of yours has that id.' } }, { status: 404 })
  }
  if (line.personId !== caller.person.id) {
    logAccess({ subjectId: line.personId, ...accessActor(caller), action: 'PAYROLL_VIEW', reason: 'Read when her final pay is due.' })
  }
  const lastDay = line.endDate ?? line.buyContract.endDate
  if (!lastDay) {
    return NextResponse.json(
      { error: { code: 'NO_LAST_DAY', message: `${line.person.name} has no last day recorded on this pay line, so final pay has no date yet.` } },
      { status: 409 },
    )
  }
  const sites = line.buyContract.sellLinks
    .map((l) => l.sellContract)
    .filter((s) => s.personId === line.personId && s.workLocation)
    .map((s) => s.workLocation!)
  const usStates = [...new Set(sites.filter((s) => s.country === 'US' && s.state).map((s) => s.state!.trim().toUpperCase()))]
  if (usStates.length > 1) {
    return NextResponse.json({
      data: {
        lastDay: lastDay.toISOString().slice(0, 10), nextPayDay: null, deadline: null, source: null, payBeforeRegularDay: false,
        says: `${line.person.name} works at sites in ${usStates.join(' and ')}, so Etyme gives no final pay deadline. Check it with HR.`,
      },
    })
  }
  if (usStates.length === 0 && sites.length > 0 && sites.every((s) => s.country !== 'US')) {
    return NextResponse.json({
      data: {
        lastDay: lastDay.toISOString().slice(0, 10), nextPayDay: null, deadline: null, source: null, payBeforeRegularDay: false,
        says: `${line.person.name} works outside the US, and no final pay rule for that country is confirmed, so Etyme gives no deadline. Check it with HR.`,
      },
    })
  }
  const [written, own] = await Promise.all([storedPeriods(companyId), companyPayPeriods(companyId)])
  const answer = finalPayDeadline({
    lastDay, written, frequency: own.rhythm.payPeriod, workState: usStates[0] ?? null, separation: (sep as Separation | null) ?? null,
  })
  return NextResponse.json({ data: answer })
})
