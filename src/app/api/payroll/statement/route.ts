import { NextResponse, type NextRequest } from 'next/server'
import { getCallerContext, isStaffAddress } from '@/lib/api-context'
import { accessActor, recordRefusal } from '@/lib/access-log'
import { prisma } from '@/lib/db'
import { readOwnStatement } from '@/lib/money/tenant-statement'
import { statementDocument } from '@/lib/money/statement-document'
import { mayReadStatement } from '@/lib/money/subscription-door'

/**
 * GET /api/payroll/statement?companyId=…   the statement as a printable page
 * GET /api/payroll/statement?list=1        staff only: firm name and amount due
 *
 * A firm's subscription statement (records 126, 127). The firm's Owner
 * reads her own; Etyme staff read any. The staff list is metadata only
 * (record 138): the firm's name and what is due, nothing of its data.
 * Nothing here moves money or sends email: a person sends the document.
 */
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const url = new URL(request.url)
  const staff = isStaffAddress(caller.person.primaryEmail)
  const refuse = async (status: number, says: string, companyId?: string) => {
    await recordRefusal(companyId ? [{ companyId }] : [caller.person.id], { ...accessActor(caller), action: 'PAYROLL_VIEW', reason: `Read a subscription statement: ${says}` })
    return NextResponse.json({ error: { code: status === 404 ? 'NOT_FOUND' : 'FORBIDDEN', message: says } }, { status, headers: NO_STORE })
  }

  if (url.searchParams.get('list')) {
    if (!staff) return refuse(403, 'The list of statements is for Etyme staff.')
    const firms = await prisma.company.findMany({
      where: { billingExempt: false, edition: { in: ['STARTER', 'ENTERPRISE'] } },
      select: { id: true, name: true }, orderBy: { name: 'asc' }, take: 500,
    })
    const rows = []
    for (const f of firms) {
      const s = await readOwnStatement(f.id)
      rows.push({ companyId: f.id, firm: f.name, dueMonthlyCents: s?.dueMonthlyCents ?? null })
    }
    return NextResponse.json({ data: rows }, { headers: NO_STORE })
  }

  const companyId = url.searchParams.get('companyId')?.trim() || caller.company?.id || ''
  if (!companyId) return refuse(403, 'Say which firm’s statement.')
  const seat = caller.context.roleId ? await prisma.role.findUnique({ where: { id: caller.context.roleId }, select: { name: true } }) : null
  const may = mayReadStatement({ personId: caller.person.id, staff, companyId: caller.company?.id ?? null, roleName: seat?.name ?? null, asHerself: !caller.readOnly }, companyId)
  if (!may.ok) return refuse(403, may.says, companyId)
  const firm = await prisma.company.findUnique({ where: { id: companyId }, select: { name: true } })
  const now = new Date()
  const s = firm ? await readOwnStatement(companyId, now) : null
  if (!firm || !s) return refuse(404, 'There is no such firm.', companyId)
  return new NextResponse(statementDocument({ firmName: firm.name, statement: s, now, bank: null }), {
    status: 200, headers: { ...NO_STORE, 'Content-Type': 'text/html; charset=utf-8' },
  })
}
