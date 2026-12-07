import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext, realPersonId } from '@/lib/api-context'
import { accessActor, recordAccess, recordRefusal, type AccessAction } from '@/lib/access-log'
import { closeMonth, enterProviderInvoice, issueCreditNote, issueEtymeInvoice, markEtymeInvoicePaid, readPlatformMonth } from '@/lib/money/etyme-books-db'
import { marginReview } from '@/lib/money/billing-db'
import { monthInvoiceLines, monthKey, SERVICE_RATES, TAX_NOT_CALCULATED } from '@/lib/money/billing-module'

/**
 * GET  /api/superadmin/platform-books?month=YYYY-MM — Etyme's own books for
 *      a month (decision 177): the revenue ledger, the close report from the
 *      ledger alone, AI cost reconciliation and the AI margin report.
 * POST { act: CLOSE | PROVIDER_INVOICE | CREDIT_NOTE | MARK_PAID | ISSUE_SERVICE }
 *      — close and lock a month; enter a provider's invoice; correct an
 *      invoice by a credit note (never an edit); record a payment with its
 *      reference; issue an off-catalog service or royalty invoice at $200 an
 *      hour to a client or $150 to a partner. Nothing here moves money.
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
    case 'MARK_PAID': r = await markEtymeInvoicePaid({ invoiceId: str('invoiceId'), reference: str('reference'), byPersonId: by }); break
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
    default: return bad('Say what to do: CLOSE, PROVIDER_INVOICE, CREDIT_NOTE, MARK_PAID or ISSUE_SERVICE.')
  }
  if (!r.ok) return NextResponse.json({ error: { code: 'REFUSED', message: r.says } }, { status: 409 })
  await recordAccess([caller.person.id], { ...accessActor(caller), action: WRITE, reason: `Etyme’s books: ${String(body.act)}.` })
  return NextResponse.json({ data: r })
}
