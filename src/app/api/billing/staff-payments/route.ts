import { reportingErrors } from '@/lib/alerts'
import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext, realPersonId } from '@/lib/api-context'
import { accessActor, recordAccess, recordRefusal, type AccessAction } from '@/lib/access-log'
import { confirmReportedPayment, decideRefund, readStaffPayments, refuseReportedPayment, requestRefund } from '@/lib/money/staff-payments-db'

/**
 * GET  /api/billing/staff-payments — the staff queue on Etyme's own
 *      invoices (decision 189 rule 6): payments firms reported, paid
 *      invoices, and refunds waiting or decided.
 * POST { act: CONFIRM | REFUSE_REPORT | REQUEST_REFUND | APPROVE_REFUND | REFUSE_REFUND }
 *      — confirm against the bank's proof; refuse a report with a reason;
 *      ask for a refund; approve or refuse it as a second person.
 * Etyme's staff only; a refusal is written before it is sent. Nothing here moves money.
 */
const READ = 'SUPERADMIN_BOOKS_READ' as string as AccessAction
const WRITE = 'SUPERADMIN_BOOKS_WRITE' as string as AccessAction
const REFUSED = "This is for Etyme's Superadmin only."
const BAD_DAY = 'Say the day the bank shows the payment as YYYY-MM-DD.'
/** The day the bank shows the payment, where staff give it: a real calendar day, or null when it is not one. */
function paidOnOf(v: unknown): Date | null {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null
  const d = new Date(`${v}T00:00:00.000Z`)
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? null : d
}

async function staff(request: NextRequest, action: AccessAction) {
  const { caller, error } = await getCallerContext(request)
  if (error) return { error }
  if (!caller.staff || caller.isService || !realPersonId(caller)) {
    await recordRefusal([caller.company ? { companyId: caller.company.id } : caller.person.id], { ...accessActor(caller), action, reason: 'Refused Etyme’s payment queue: not on Etyme’s staff list.' })
    return { error: NextResponse.json({ error: { code: 'FORBIDDEN', message: REFUSED } }, { status: 403 }) }
  }
  return { caller, by: realPersonId(caller) as string }
}

export const GET = reportingErrors('billing/staff-payments GET', async (request: NextRequest) => {
  const s = await staff(request, READ)
  if ('error' in s && s.error) return s.error
  const { caller, by } = s as Exclude<typeof s, { error: unknown }>
  const data = await readStaffPayments()
  await recordAccess([caller.person.id], { ...accessActor(caller), action: READ, reason: `Read Etyme’s payment queue: ${data.reported.length} reported, ${data.refunds.length} refunds.` })
  return NextResponse.json({ data: { ...data, me: by } }, { headers: { 'Cache-Control': 'no-store' } })
})

export const POST = reportingErrors('billing/staff-payments POST', async (request: NextRequest) => {
  const s = await staff(request, WRITE)
  if ('error' in s && s.error) return s.error
  const { caller, by } = s as Exclude<typeof s, { error: unknown }>
  const body = await request.json().catch(() => ({})) as Record<string, unknown>
  const str = (k: string) => (typeof body[k] === 'string' ? (body[k] as string) : '')
  let r: { ok: boolean; says?: string }
  if (body.act === 'CONFIRM' && body.paidOn != null && body.paidOn !== '' && !paidOnOf(body.paidOn)) {
    r = { ok: false, says: BAD_DAY }
  } else switch (body.act) {
    case 'CONFIRM': r = await confirmReportedPayment({ invoiceId: str('invoiceId'), bankProof: str('bankProof'), byPersonId: by, paidOn: paidOnOf(body.paidOn) ?? undefined, seen: str('seen') || undefined }); break
    case 'REFUSE_REPORT': r = await refuseReportedPayment({ invoiceId: str('invoiceId'), reason: str('reason'), byPersonId: by }); break
    case 'REQUEST_REFUND': r = await requestRefund({ invoiceId: str('invoiceId'), amountCents: Number(body.amountCents), reason: str('reason'), byPersonId: by }); break
    case 'APPROVE_REFUND': r = await decideRefund({ refundId: str('refundId'), approve: true, byPersonId: by }); break
    case 'REFUSE_REFUND': r = await decideRefund({ refundId: str('refundId'), approve: false, byPersonId: by }); break
    default: return NextResponse.json({ error: { code: 'BAD_REQUEST', message: 'Say what to do: CONFIRM, REFUSE_REPORT, REQUEST_REFUND, APPROVE_REFUND or REFUSE_REFUND.' } }, { status: 400 })
  }
  if (!r.ok) {
    await recordRefusal([caller.person.id], { ...accessActor(caller), action: WRITE, reason: `Etyme’s payment queue refused ${String(body.act)}: ${r.says}` })
    return NextResponse.json({ error: { code: 'REFUSED', message: r.says } }, { status: 409 })
  }
  await recordAccess([caller.person.id], { ...accessActor(caller), action: WRITE, reason: `Etyme’s payment queue: ${String(body.act)}.` })
  return NextResponse.json({ data: r })
})
