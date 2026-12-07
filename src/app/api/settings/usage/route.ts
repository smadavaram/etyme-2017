import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { accessActor, recordRefusal, type AccessAction } from '@/lib/access-log'
import { prisma } from '@/lib/db'
import { hasPermission } from '@/lib/permissions'
import { OWNER_ROLE } from '@/lib/owner-rules'
import { monthBounds, monthOf } from '@/lib/usage/tenant-usage'
import { readTenantUsage } from '@/lib/usage/tenant-usage-db'
import { readBilling } from '@/lib/money/billing-db'

/**
 * GET /api/settings/usage?month=2026-12 — the caller's own firm's usage for
 * one month, by kind, with what it cost Etyme (record 160). The firm's
 * Owner only, signed in as herself; staff reach does not open it, as on
 * the plan. Read from the ledgers alone. Nothing here is a price and
 * nothing is charged. Any other seat, or a request naming another firm, is
 * refused in a sentence and the refusal is logged before it is sent.
 */
const READ = 'TENANT_USAGE_READ' as string as AccessAction
const NOT_OWNER = 'Your firm’s usage is read by its Owner.'
const NOT_YOURS = 'A firm’s usage is read only by its own Owner.'
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const url = new URL(request.url)
  const companyId = caller.company?.id ?? null
  const asked = url.searchParams.get('companyId')
  const refuse = async (message: string, why: string) => {
    await recordRefusal([asked ? { companyId: asked } : companyId ? { companyId } : caller.person.id], {
      ...accessActor(caller), action: READ, reason: `Refused a firm’s usage: ${why}.`,
    })
    return NextResponse.json({ error: { code: 'FORBIDDEN', message } }, { status: 403, headers: NO_STORE })
  }
  if (!hasPermission(caller.permissions, 'settings.manage')) return refuse(NOT_OWNER, 'not the firm’s Owner')
  if (!companyId) return refuse(NOT_OWNER, 'no seat at a firm')
  if (asked && asked !== companyId) return refuse(NOT_YOURS, 'another firm was named')
  const role = caller.context.roleId
    ? await prisma.role.findUnique({ where: { id: caller.context.roleId }, select: { name: true } })
    : null
  if (role?.name !== OWNER_ROLE || caller.readOnly || caller.isService) return refuse(NOT_OWNER, 'not the firm’s Owner')

  const month = url.searchParams.get('month') ?? monthOf(new Date())
  const b = monthBounds(month)
  if (!b) return NextResponse.json({ error: { code: 'VALIDATION', message: 'Say the month like 2026-12.' } }, { status: 400, headers: NO_STORE })
  // Decision 169: the same page shows every figure the firm is charged — seats, credits and their draws, charges and their links.
  const [data, billing] = await Promise.all([readTenantUsage(companyId, month, b.from, b.to), readBilling(companyId, b.from, b.to)])
  return NextResponse.json({ data, billing }, { headers: NO_STORE })
}
