import { paidThroughDay } from '@/lib/money/paid-through-day'
import { NextResponse, type NextRequest } from 'next/server'
import { getCallerContext, isStaffAddress, realPersonId } from '@/lib/api-context'
import { accessActor, recordRefusal } from '@/lib/access-log'
import { prisma } from '@/lib/db'
import { markSubscriptionPaid } from '@/lib/money/affiliate-receipts'
import { mayRecordReceipt, parseReceiptBody } from '@/lib/money/subscription-door'

/**
 * POST /api/payroll/subscription-receipts
 *   { tenantCompanyId, periodStart, periodEnd, paidOn, contractorCents, platformFeeCents?, reference?, reason }
 *
 * Records that a firm paid its subscription (records 126, 127, 129).
 * Etyme never moves money: the money arrived outside Etyme and a person
 * records it. Etyme staff record any firm's; a firm's own Owner records
 * her own. A reason is required, a paid day that has not happened is
 * refused, and one receipt is kept per firm and period. The paid-through
 * day moves in the same write (`markSubscriptionPaid`). Every refusal is
 * written to the access log before it is sent. Open at day 61: payroll/**.
 */
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function POST(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const raw = await request.json().catch(() => ({}))
  const b = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const tenantId = typeof b.tenantCompanyId === 'string' ? b.tenantCompanyId.trim() : ''
  const refuse = async (status: number, code: string, says: string, field?: string) => {
    await recordRefusal(tenantId ? [{ companyId: tenantId }] : [], { ...accessActor(caller), action: 'PAYROLL_VIEW', reason: `Record a subscription payment: ${says}` })
    return NextResponse.json({ error: { code, message: says, ...(field ? { field } : {}) } }, { status, headers: NO_STORE })
  }

  const seat = caller.context.roleId ? await prisma.role.findUnique({ where: { id: caller.context.roleId }, select: { name: true } }) : null
  const who = {
    personId: realPersonId(caller), staff: isStaffAddress(caller.person.primaryEmail),
    companyId: caller.company?.id ?? null, roleName: seat?.name ?? null, asHerself: !caller.isService && !caller.readOnly,
  }
  const may = mayRecordReceipt(who, tenantId)
  if (!may.ok) return refuse(403, 'FORBIDDEN', may.says)
  const parsed = parseReceiptBody(b)
  if (!parsed.ok) return refuse(422, 'VALIDATION', parsed.says, parsed.field)

  const r = await markSubscriptionPaid(parsed.body, { personId: who.personId!, staff: who.staff, ownerOfTenant: may.ownerOfTenant })
  if (!r.ok) return refuse(409, 'REFUSED', r.says)
  const company = await prisma.company.findUnique({ where: { id: tenantId }, select: { paidThrough: true } })
  return NextResponse.json({ data: { receiptId: r.receiptId, paidThrough: paidThroughDay(company?.paidThrough), commissionCents: r.commissionCents, commissionNote: r.commissionNote } }, { status: 201, headers: NO_STORE })
}
