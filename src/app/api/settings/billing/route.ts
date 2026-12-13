import { reportingErrors } from '@/lib/alerts'
import { payLinkShown } from '@/lib/money/billing-status'
import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { accessActor, recordRefusal, type AccessAction } from '@/lib/access-log'
import { prisma } from '@/lib/db'
import { hasPermission } from '@/lib/permissions'
import { monthBounds, monthOf } from '@/lib/usage/tenant-usage'
import { readBilling } from '@/lib/money/billing-db'
import { readFirmInvoices } from '@/lib/money/etyme-books-db'
import { firmStatement } from '@/lib/money/etyme-statement'
import { mayReadFirmBilling, TAX_NOT_CALCULATED, REFUND_RULE, refundRuleShown } from '@/lib/money/billing-module'

/**
 * GET /api/settings/billing — the caller's own firm's Plan & billing
 * (decision 177): Etyme's invoices to it with their credit notes and pay
 * links, the credits balance, packages and charges. Read by the Owner and
 * by a seat that reads bills; never by an Admin. Only the caller's own
 * firm; a refusal is logged before it is sent. Nothing here charges.
 */
const READ = 'TENANT_BILLING_READ' as string as AccessAction
const NO_STORE = { 'Cache-Control': 'no-store' }

export const GET = reportingErrors('settings/billing GET', async (request: NextRequest) => {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const companyId = caller.company?.id ?? null
  const refuse = async () => {
    await recordRefusal([companyId ? { companyId } : caller.person.id], { ...accessActor(caller), action: READ, reason: 'Refused a firm’s billing: not its Owner or Finance.' })
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: 'Your firm’s billing is read by its Owner and Finance.' } }, { status: 403, headers: NO_STORE })
  }
  if (!hasPermission(caller.permissions, 'invoices.read')) return refuse()
  const role = caller.context.roleId
    ? await prisma.role.findUnique({ where: { id: caller.context.roleId }, select: { name: true } })
    : null
  const may = !!companyId && !caller.isService && mayReadFirmBilling({ roleName: role?.name ?? null, readsBills: hasPermission(caller.permissions, 'invoices.read'), readOnly: !!caller.readOnly })
  if (!may) return refuse()
  const month = new URL(request.url).searchParams.get('month') ?? monthOf(new Date())
  const b = monthBounds(month)
  if (!b) return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Say the month as YYYY-MM.' } }, { status: 400, headers: NO_STORE })
  const [billing, rows] = await Promise.all([readBilling(companyId!, b.from, b.to), readFirmInvoices(companyId!)])
  const ids = rows.map((r) => r.chargeId).filter((x): x is string => !!x)
  const links = ids.length ? await prisma.billingCharge.findMany({ where: { id: { in: ids } }, select: { id: true, linkUrl: true } }) : []
  const linkOf = new Map(links.map((l) => [l.id, l.linkUrl]))
  // Each invoice read back as its statement (B3): lines in words, late lines with their month, credits, the net.
  const statements = rows.map((r) => firmStatement(r))
  // A pay link charges the invoice's original total. Once a credit note
  // stands against it the link would ask for more than is due, so it is
  // not shown; the statement names the amount due instead.
  const credited = (i: number) => rows[i].creditNotes.reduce((t, c) => t + c.amountCents, 0) > 0
  const invoices = rows.map((r, i) => ({ ...r, payLinkUrl: payLinkShown(r.status) && r.chargeId && !credited(i) ? linkOf.get(r.chargeId) ?? null : null }))
  return NextResponse.json({ data: { billing, invoices, statements, mayBuy: role?.name === 'Owner', taxNote: TAX_NOT_CALCULATED, refundRule: refundRuleShown(REFUND_RULE) } }, { headers: NO_STORE })
})
