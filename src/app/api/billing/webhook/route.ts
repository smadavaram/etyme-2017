import { NextRequest, NextResponse } from 'next/server'
import { PAID_EVENT_TYPES, PAYMENT_WEBHOOK_ENV, chargeUnpaidOf, paidChargeOf, railPaymentOf, signatureOk } from '@/lib/money/pay-link'
import { recordPaid } from '@/lib/money/billing-db'
import { recordRailPayment } from '@/lib/money/rail-match-db'

/**
 * POST /api/billing/webhook — the payment provider's report that a link was
 * paid (decision 169). No seat: the signature is the credential, checked on
 * the raw body with the webhook secret before anything is read. A report
 * with a bad or missing signature is refused and writes nothing. Each event
 * is recorded once; a repeat is a no-op. Nothing is ever paid out from here.
 */
export async function POST(request: NextRequest) {
  const body = await request.text()
  const ok = signatureOk({ body, header: request.headers.get('stripe-signature'), secret: process.env[PAYMENT_WEBHOOK_ENV], nowSec: Math.floor(Date.now() / 1000) })
  if (!ok) return NextResponse.json({ error: { code: 'BAD_SIGNATURE', message: 'Not signed by the payment provider.' } }, { status: 400 })
  let event: unknown
  try { event = JSON.parse(body) } catch { return NextResponse.json({ error: { code: 'VALIDATION', message: 'Not a report.' } }, { status: 400 }) }
  const paid = paidChargeOf(event)
  if (!paid) return NextResponse.json({ error: { code: 'VALIDATION', message: 'Not a report.' } }, { status: 400 })
  if (!PAID_EVENT_TYPES.includes(paid.type)) return NextResponse.json({ data: { ignored: true } })
  // B6: a client payment is marked PAID only on a match; anything else stays open for staff.
  const rail = railPaymentOf(event)
  if (rail) {
    const m = await recordRailPayment(rail)
    return NextResponse.json({ data: m.ok ? { paymentId: m.paymentId, already: m.already } : { unmatched: true, says: m.says } })
  }
  // A bank debit whose checkout completed has not paid yet: the charge waits for the provider to say it settled.
  const r = await recordPaid(chargeUnpaidOf(event) ? { ...paid, settled: false } : paid)
  return NextResponse.json({ data: r.ok ? { chargeId: r.chargeId, already: r.already } : { unmatched: true } })
}
