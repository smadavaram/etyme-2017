import { NextRequest, NextResponse } from 'next/server'
import { reportError } from '@/lib/alerts'
import { cronAuthorized } from '@/lib/cron-auth'
import { prisma } from '@/lib/db'
import { issueFlowStatement } from '@/lib/money/flow-fee-db'

/**
 * GET /api/cron/flow-statements
 *
 * Decision 177: one statement a month. Each firm with a flow fee recorded
 * in a cycle that has ended gets that cycle's statement, once (its source
 * key). An issued statement never changes.
 */
export async function GET(request: NextRequest) {
  if (!cronAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const now = new Date()
  try {
    const firms = await prisma.billingCharge.findMany({
      where: { kind: 'FLOW_SELLER', periodEnd: { lt: now } },
      select: { tenantCompanyId: true }, distinct: ['tenantCompanyId'],
    })
    let issued = 0
    for (const f of firms) {
      const r = await issueFlowStatement({ companyId: f.tenantCompanyId, now })
      if (r.ok && !r.already) issued++
    }
    return NextResponse.json({ data: { issued, says: `${issued} monthly statement${issued === 1 ? '' : 's'} issued.` } })
  } catch (err) {
    reportError('flow-statements', err)
    return NextResponse.json({ error: { code: 'INTERNAL', message: 'The monthly statements did not run.' } }, { status: 500 })
  }
}
