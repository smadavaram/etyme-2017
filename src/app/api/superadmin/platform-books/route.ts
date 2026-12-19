import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext, realPersonId } from '@/lib/api-context'
import { accessActor, recordAccess, recordRefusal, type AccessAction } from '@/lib/access-log'
import { closeMonth, enterProviderInvoice, issueCreditNote, issueEtymeInvoice, readPlatformMonth, withParts } from '@/lib/money/etyme-books-db'
import { marginReview } from '@/lib/money/billing-db'
import { monthInvoiceLines, monthKey, recognitionCsv, recognitionEvents, SERVICE_RATES, TAX_NOT_CALCULATED } from '@/lib/money/billing-module'
import { prisma } from '@/lib/db'
import { issueFlowStatement } from '@/lib/money/flow-fee-db'
import { confirmReportedPayment } from '@/lib/money/staff-payments-db'

/**
 * GET  /api/superadmin/platform-books?month=YYYY-MM — Etyme's own books for
 *      a month (decision 177): the revenue ledger, the close report from the
 *      ledger alone, AI cost reconciliation and the AI margin report.
 * POST { act: CLOSE | PROVIDER_INVOICE | CREDIT_NOTE | MARK_PAID | ISSUE_SERVICE }
 *      — close and lock a month; enter a provider's invoice; correct an
 *      invoice by a credit note (never an edit); record a payment with its
 *      reference; issue an off-catalog service or royalty invoice at $200 an
 *      hour to a client or $150 to a partner; MATCH_WIRE marks the invoice a
 *      wire names by its number paid, with the bank's reference;
 *      CLOSE_FLOW_CYCLE closes a firm's running cycle early and issues its
 *      flow-fee statement now (a staff act on the record, decision 177).
 * GET ?month&export=recognition[&format=csv] — the month's revenue
 *      recognition events: contract, obligation, amount, service period,
 *      event date. Nothing here moves money.
 * Staff only; a refusal is written before it is sent.
 */
const READ = 'SUPERADMIN_BOOKS_READ' as string as AccessAction
const WRITE = 'SUPERADMIN_BOOKS_WRITE' as string as AccessAction
const REFUSED = "This is for Etyme's Superadmin only."

async function staff(request: NextRequest, action: AccessAction) {
  const { caller, error } = await getCallerContext(request)
  if (error) return { error }
  if (!caller.staff || caller.isService || !realPersonId(caller)) {
    await recordRefusal([caller.company ? { companyId: caller.company.id } : caller.person.id], { ...accessActor(caller), action, reason: 'Refused Etyme’s books: not on Etyme’s staff list.' })
    return { error: NextResponse.json({ error: { code: 'FORBIDDEN', message: REFUSED } }, { status: 403 }) }
  }
  return { caller, by: realPersonId(caller) as string }
}

const bad = (says: string) => NextResponse.json({ error: { code: 'BAD_REQUEST', message: says } }, { status: 400 })

export async function GET(request: NextRequest) {
  const s = await staff(request, READ)
  if ('error' in s && s.error) return s.error
  const { caller } = s as Exclude<typeof s, { error: unknown }>
  const month = new URL(request.url).searchParams.get('month') ?? monthKey(new Date())
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return bad('Say the month as YYYY-MM.')
  const [y, m] = month.split('-').map(Number)
  const url = new URL(request.url)
  if (url.searchParams.get('export') === 'recognition') {
    const from = new Date(Date.UTC(y, m - 1, 1)), to = new Date(Date.UTC(y, m, 1))
    const notes = await prisma.etymeCreditNote.findMany({ where: { issuedAt: { gte: from, lt: to } }, select: { invoiceId: true } })
    const heads = await prisma.etymeInvoice.findMany({ where: { OR: [{ issuedAt: { gte: from, lt: to } }, { id: { in: notes.map((n) => n.invoiceId) } }] } })
    const invs = await withParts(heads)
    const inMonth = (d: Date) => d >= from && d < to
    const events = invs.flatMap((inv) => recognitionEvents({ ...inv, lines: inMonth(inv.issuedAt) ? inv.lines : [], creditNotes: inv.creditNotes.filter((c) => inMonth(c.issuedAt)) }))
    await recordAccess([caller.person.id], { ...accessActor(caller), action: READ, reason: `Exported ${events.length} recognition events for ${month}.` })
    if (url.searchParams.get('format') === 'csv') return new NextResponse(recognitionCsv(events), { headers: { 'Content-Type': 'text/csv', 'Content-Disposition': `attachment; filename="recognition-${month}.csv"`, 'Cache-Control': 'no-store' } })
    return NextResponse.json({ data: events }, { headers: { 'Cache-Control': 'no-store' } })
  }
  const [books, margin] = await Promise.all([readPlatformMonth(month), marginReview(null, new Date(Date.UTC(y, m - 1, 1)), new Date(Date.UTC(y, m, 1)))])
  await recordAccess([caller.person.id], { ...accessActor(caller), action: READ, reason: `Read Etyme’s books for ${month}: ${books.entries.length} ledger entries.` })
  return NextResponse.json({ data: { ...books, margin, rates: SERVICE_RATES } }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest) {
  const s = await staff(request, WRITE)
  if ('error' in s && s.error) return s.error
  const { caller, by } = s as Exclude<typeof s, { error: unknown }>
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const str = (k: string) => (typeof body[k] === 'string' ? (body[k] as string) : '')
  let r: { ok: boolean; says?: string } & Record<string, unknown>
  switch (body.act) {
    case 'CLOSE': r = await closeMonth({ month: str('month'), byPersonId: by }); break
    case 'PROVIDER_INVOICE': r = await enterProviderInvoice({ provider: str('provider'), month: str('month'), totalMicros: body.totalMicros, byPersonId: by }); break
    case 'CREDIT_NOTE': r = await issueCreditNote({ invoiceId: str('invoiceId'), amountCents: Number(body.amountCents), reason: str('reason'), byPersonId: by }); break
    case 'MATCH_WIRE': {
      const inv = await prisma.etymeInvoice.findUnique({ where: { number: str('number').trim() }, select: { id: true } })
      if (!inv) return bad('No invoice has that number. Read the number off the wire’s reference.')
      r = await confirmReportedPayment({ invoiceId: inv.id, bankProof: str('reference'), byPersonId: by }); break
    }
    case 'CLOSE_FLOW_CYCLE': {
      if (!str('companyId')) return bad('Name the firm whose cycle to close.')
      r = await issueFlowStatement({ companyId: str('companyId'), closeNow: true, byPersonId: by }); break
    }
    // Decision 219 item 7: one locked confirmation (the 218 seat check inside it); an invoice already paid is refused, never a success.
    case 'MARK_PAID': r = await confirmReportedPayment({ invoiceId: str('invoiceId'), bankProof: str('reference'), byPersonId: by }); break
    case 'ISSUE_SERVICE': {
      const rate = Number(body.ratePerHourCents)
      if (rate !== SERVICE_RATES.CLIENT_HOURLY_CENTS && rate !== SERVICE_RATES.PARTNER_HOURLY_CENTS) return bad('Services bill at $200 an hour to a client or $150 an hour to a partner.')
      const lines = monthInvoiceLines({ services: [{ description: str('description'), hours: Number(body.hours), ratePerHourCents: rate }] })
      if (!lines.ok) return bad(lines.says)
      const key = str('key')
      if (!key || !str('tenantCompanyId')) return bad('Name the firm and send a key.')
      r = await issueEtymeInvoice({ tenantCompanyId: str('tenantCompanyId'), kind: 'SERVICE', lines: lines.lines, taxNote: TAX_NOT_CALCULATED, sourceKey: `service:${key}`, byPersonId: by })
      break
    }
    default: return bad('Say what to do: CLOSE, PROVIDER_INVOICE, CREDIT_NOTE, MARK_PAID, MATCH_WIRE, ISSUE_SERVICE or CLOSE_FLOW_CYCLE.')
  }
  if (!r.ok) {
    // A refused payment confirmation is written before it is sent (decision 218).
    if (body.act === 'MARK_PAID' || body.act === 'MATCH_WIRE') await recordRefusal([caller.person.id], { ...accessActor(caller), action: WRITE, reason: `Etyme’s books refused ${String(body.act)}: ${r.says}` })
    return NextResponse.json({ error: { code: 'REFUSED', message: r.says } }, { status: 409 })
  }
  await recordAccess([caller.person.id], { ...accessActor(caller), action: WRITE, reason: `Etyme’s books: ${String(body.act)}${body.act === 'CLOSE_FLOW_CYCLE' ? ` for ${str('companyId')}, closed early by staff` : ''}.` })
  return NextResponse.json({ data: r })
}
