import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { accessActor, recordAccess, recordRefusal, type AccessAction } from '@/lib/access-log'
import { prisma } from '@/lib/db'
import { readOwnStatement } from '@/lib/money/tenant-statement'
import { subscriptionRow } from '@/components/settings/plan-words'

/**
 * GET /api/superadmin/subscriptions — every paying-edition firm's name, id,
 * paid-through day and amount due this month. Nothing else (record 138):
 * no person, no headcount, no line. Staff only; a refusal is written
 * before it is sent, and the read is logged before the list goes out.
 * The amount is the money domain's (`readOwnStatement`), never computed here.
 */
const LIST_READ = 'SUPERADMIN_SUBSCRIPTION_LIST_READ' as string as AccessAction
const REFUSED = "This is for Etyme's Superadmin only. A firm's Owner reads her own plan under Settings."

export async function GET(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  if (!caller.staff || caller.isService) {
    await recordRefusal([caller.company ? { companyId: caller.company.id } : caller.person.id], {
      ...accessActor(caller), action: LIST_READ,
      reason: 'Refused the subscriptions list on the Superadmin screen: not on Etyme’s staff list.',
    })
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: REFUSED } }, { status: 403 })
  }
  const firms = await prisma.company.findMany({
    where: { billingExempt: false, edition: { in: ['STARTER', 'ENTERPRISE'] } },
    select: { id: true, name: true, paidThrough: true }, orderBy: { name: 'asc' }, take: 500,
  })
  const rows = []
  for (const f of firms) rows.push(subscriptionRow(f, (await readOwnStatement(f.id))?.dueMonthlyCents ?? null))
  await recordAccess([caller.person.id], {
    ...accessActor(caller), action: LIST_READ,
    reason: `Read ${rows.length} firms’ subscriptions on the Superadmin screen: name, paid-through day and amount due.`,
  })
  return NextResponse.json({ data: rows }, { headers: { 'Cache-Control': 'no-store' } })
}
