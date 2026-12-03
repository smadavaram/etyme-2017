import { NextResponse, type NextRequest } from 'next/server'
import { getCallerContext, isStaffAddress, realPersonId } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { takePayoutStep } from '@/lib/money/affiliate-payout-door'

/**
 * POST /api/payroll/affiliate-payouts — { step, ... }
 *
 * Affiliate payouts (records 129 and 140): close a month, draft a payout,
 * approve it, issue its file, record the bank's confirmation. Approving
 * needs an Owner of Etyme's own record, the verified-Owner gate and a
 * fresh second check; every other step is Etyme staff's. Etyme never
 * moves money: the issue step answers with a file for the payer's bank.
 * The reply is never cached.
 */

const NO_STORE = { 'Cache-Control': 'no-store' }

export async function POST(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const body = await request.json().catch(() => ({}))
  const seat = caller.context.roleId ? await prisma.role.findUnique({ where: { id: caller.context.roleId }, select: { name: true } }) : null
  const answer = await takePayoutStep(body && typeof body === 'object' ? body : {}, {
    personId: realPersonId(caller),
    staff: isStaffAddress(caller.person.primaryEmail),
    companyId: caller.company?.id ?? null,
    roleName: seat?.name ?? null,
    asHerself: !caller.isService && !caller.readOnly,
  })
  if ('csv' in answer) {
    return new NextResponse(answer.csv, { status: 200, headers: { ...NO_STORE, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${answer.filename}"` } })
  }
  if ('data' in answer) return NextResponse.json({ data: answer.data }, { status: 200, headers: NO_STORE })
  return NextResponse.json({ error: { code: answer.code, message: answer.says, ...(answer.extra ?? {}) } }, { status: answer.status, headers: NO_STORE })
}
