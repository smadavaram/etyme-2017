import { NextRequest, NextResponse } from 'next/server'
import { reportError } from '@/lib/alerts'
import { cronAuthorized } from '@/lib/cron-auth'
import { prisma } from '@/lib/db'
import { issueFlowStatement, flowCyclesDue } from '@/lib/money/flow-fee-db'
import { issueClientCycle, clientCyclesDue } from '@/lib/money/client-cycle-db'

/**
 * GET /api/cron/flow-statements
 *
 * Decision 177: one statement a month. Each supplier with a flow fee in a
 * cycle that has ended gets that cycle's statement, once (its source key).
 * Each activated client gets its cycle statement: seats, its 1% fee, any
 * absorbed slice on the agency's invoice, and extra lines for earlier
 * months (B1/B2). A night that did not run is caught up: every ended cycle
 * not yet stated is issued, oldest first. An issued statement never changes.
 */
export async function GET(request: NextRequest) {
  if (!cronAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const now = new Date()
  try {
    let issued = 0
    const refused: string[] = []
    const firms = await prisma.billingCharge.findMany({
      where: { kind: 'FLOW_SELLER', periodEnd: { lt: now }, status: { in: ['NOT_LIVE', 'AWAITING_APPROVAL'] } },
      select: { tenantCompanyId: true }, distinct: ['tenantCompanyId'],
    })
    for (const f of firms) {
      for (const n of await flowCyclesDue(f.tenantCompanyId, now)) {
        const r = await issueFlowStatement({ companyId: f.tenantCompanyId, cycleIndex: n, now })
        if (r.ok && !r.already) issued++
      }
    }
    const clients = await prisma.company.findMany({ where: { kind: 'CLIENT', activatedAt: { not: null }, billingExempt: false }, select: { id: true } })
    for (const c of clients) {
      for (const n of await clientCyclesDue(c.id, now)) {
        const r = await issueClientCycle({ clientId: c.id, cycleIndex: n, now })
        if (r.ok && !r.already) issued++
        // A cycle a rule refuses stops this client's catch-up: a later cycle never jumps a refused one.
        if (!r.ok && !/Nothing is owed/.test(r.says)) { refused.push(`${c.id} cycle ${n}: ${r.says}`); break }
      }
    }
    for (const x of refused) reportError('flow-statements', new Error(x))
    return NextResponse.json({ data: { issued, refused: refused.length, says: `${issued} monthly statement${issued === 1 ? '' : 's'} issued.` } })
  } catch (err) {
    reportError('flow-statements', err)
    return NextResponse.json({ error: { code: 'INTERNAL', message: 'The monthly statements did not run.' } }, { status: 500 })
  }
}
