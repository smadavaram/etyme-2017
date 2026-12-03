import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { readOwnStatement } from '@/lib/money/tenant-statement'
import { mayReadStatement } from '@/lib/money/subscription-door'
import { paidThroughDay } from '@/lib/money/paid-through-day'
import { statementHref, type OwnPlan } from '@/components/settings/plan-words'

/**
 * GET /api/settings/plan — the caller's own firm's Etyme plan, for its
 * Owner: paid-through day, amount due and the statement link. Anybody who
 * is not the firm's Owner reads `null` and the panel is not drawn. Only the
 * caller's own firm is read here, never another's, so nothing is refused.
 */
export async function GET(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const companyId = caller.company?.id
  if (!companyId) return NextResponse.json({ data: null })
  const seat = caller.context.roleId
    ? await prisma.role.findUnique({ where: { id: caller.context.roleId }, select: { name: true } })
    : null
  // Staff reach is for the staff tools: here only the Owner's seat counts.
  const may = mayReadStatement({ personId: caller.person.id, staff: false, companyId, roleName: seat?.name ?? null, asHerself: !caller.readOnly }, companyId)
  if (!may.ok) return NextResponse.json({ data: null })
  const [company, s] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { paidThrough: true } }),
    readOwnStatement(companyId),
  ])
  if (!company || !s) return NextResponse.json({ data: null })
  const plan: OwnPlan = {
    paidThrough: paidThroughDay(company.paidThrough),
    dueMonthlyCents: s.dueMonthlyCents,
    says: s.says,
    statementHref: statementHref(companyId),
  }
  return NextResponse.json({ data: plan }, { headers: { 'Cache-Control': 'no-store' } })
}
