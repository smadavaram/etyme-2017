import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { accessActor, recordAccess, recordRefusal, type AccessAction } from '@/lib/access-log'
import { monthBounds, monthOf } from '@/lib/usage/tenant-usage'
import { readStaffUsage } from '@/lib/usage/tenant-usage-db'

/**
 * GET /api/superadmin/usage?month=2026-12 — per tenant, what its work cost
 * Etyme this month beside the subscription money recorded for it (record
 * 160). Totals only (record 138): a firm's name and id and five figures,
 * never a person, a record or a line. Staff only; a refusal is written
 * before it is sent, and the read is logged before the list goes out.
 */
const LIST_READ = 'SUPERADMIN_USAGE_LIST_READ' as string as AccessAction
const REFUSED = "This is for Etyme's Superadmin only. A firm's Owner reads her own usage under Settings."
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  if (!caller.staff || caller.isService) {
    await recordRefusal([caller.company ? { companyId: caller.company.id } : caller.person.id], {
      ...accessActor(caller), action: LIST_READ,
      reason: 'Refused the usage list on the Superadmin screen: not on Etyme’s staff list.',
    })
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: REFUSED } }, { status: 403, headers: NO_STORE })
  }
  const month = new URL(request.url).searchParams.get('month') ?? monthOf(new Date())
  const b = monthBounds(month)
  if (!b) return NextResponse.json({ error: { code: 'VALIDATION', message: 'Say the month like 2026-12.' } }, { status: 400, headers: NO_STORE })
  const rows = await readStaffUsage(b.from, b.to)
  await recordAccess([caller.person.id], {
    ...accessActor(caller), action: LIST_READ,
    reason: `Read ${rows.length} firms’ usage totals for ${month} on the Superadmin screen: cost to Etyme and money recorded.`,
  })
  return NextResponse.json({ data: { month, rows } }, { headers: NO_STORE })
}
