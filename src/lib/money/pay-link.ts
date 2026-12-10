/**
 * Payment links and the provider's signed reports (decision 169). Every
 * charge is a link the firm opens and pays; nothing is kept on file. The
 * keys come from the environment only and are never logged or returned.
 *
 *   STRIPE_SECRET_KEY       creates a link
 *   STRIPE_WEBHOOK_SECRET   proves a report came from the provider
 *
 * With no secret key, no payable link exists: the charge is recorded as not
 * live and nothing is shown to the firm as payable.
 */

import { createHmac, timingSafeEqual } from 'node:crypto'

export const PAYMENT_KEY_ENV = 'STRIPE_SECRET_KEY'
export const PAYMENT_WEBHOOK_ENV = 'STRIPE_WEBHOOK_SECRET'
const API = 'https://api.stripe.com/v1'

type Env = Record<string, string | undefined>
export const hasPaymentKey = (env: Env = process.env): boolean => Boolean(env[PAYMENT_KEY_ENV]?.trim())

export interface LinkAsk { chargeId: string; amountCents: number; currency: string; description: string }
export type LinkResult = { ok: true; id: string; url: string } | { ok: false; says: string }

const form = (o: Record<string, string>) => new URLSearchParams(o).toString()

/**
 * Creates one price and one payment link for one charge. The charge id rides
 * in the link's metadata, so the paid report names the charge it pays.
 */
export async function createPaymentLink(a: LinkAsk, deps: { env?: Env; fetch?: typeof fetch } = {}): Promise<LinkResult> {
  const env = deps.env ?? process.env
  const key = env[PAYMENT_KEY_ENV]?.trim()
  if (!key) return { ok: false, says: 'Payment links are not live yet.' }
  const call = deps.fetch ?? fetch
  const headers = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded' }
  try {
    const priceRes = await call(`${API}/prices`, {
      method: 'POST', headers,
      body: form({ unit_amount: String(a.amountCents), currency: a.currency.toLowerCase(), 'product_data[name]': a.description }),
    })
    if (!priceRes.ok) return { ok: false, says: 'The payment provider did not create the price, so no link was sent.' }
    const price = await priceRes.json() as { id?: string }
    if (!price.id) return { ok: false, says: 'The payment provider did not create the price, so no link was sent.' }
    const linkRes = await call(`${API}/payment_links`, {
      method: 'POST', headers,
      body: form({ 'line_items[0][price]': price.id, 'line_items[0][quantity]': '1', 'metadata[chargeId]': a.chargeId }),
    })
    if (!linkRes.ok) return { ok: false, says: 'The payment provider did not create the link, so none was sent.' }
    const link = await linkRes.json() as { id?: string; url?: string }
    if (!link.id || !link.url) return { ok: false, says: 'The payment provider did not create the link, so none was sent.' }
    return { ok: true, id: link.id, url: link.url }
  } catch {
    return { ok: false, says: 'The payment provider could not be reached, so no link was sent.' }
  }
}

/**
 * Checks the provider's signature header ("t=…,v1=…") against the raw body:
 * HMAC-SHA256 of "t.body" with the webhook secret, compared in constant time,
 * and the timestamp within five minutes. False for anything else.
 */
export function signatureOk(i: { body: string; header: string | null; secret: string | undefined; nowSec: number; toleranceSec?: number }): boolean {
  if (!i.secret || !i.header) return false
  const parts = new Map<string, string[]>()
  for (const p of i.header.split(',')) {
    const [k, v] = p.split('=')
    if (!k || !v) continue
    parts.set(k.trim(), [...(parts.get(k.trim()) ?? []), v.trim()])
  }
  const t = Number(parts.get('t')?.[0])
  if (!Number.isFinite(t) || Math.abs(i.nowSec - t) > (i.toleranceSec ?? 300)) return false
  const want = createHmac('sha256', i.secret).update(`${t}.${i.body}`).digest()
  return (parts.get('v1') ?? []).some((sig) => {
    const got = Buffer.from(sig, 'hex')
    return got.length === want.length && timingSafeEqual(got, want)
  })
}

/** The charge a paid report names: by the link's metadata where it is carried, else by the link it was paid through. */
export function paidChargeOf(event: unknown): { eventId: string; type: string; chargeId: string | null; linkId: string | null; reference: string | null } | null {
  const e = event as { id?: unknown; type?: unknown; data?: { object?: { id?: unknown; metadata?: { chargeId?: unknown }; payment_intent?: unknown; payment_link?: unknown } } }
  if (typeof e?.id !== 'string' || typeof e?.type !== 'string') return null
  const o = e.data?.object
  const chargeId = typeof o?.metadata?.chargeId === 'string' ? o.metadata.chargeId : null
  const reference = typeof o?.payment_intent === 'string' ? o.payment_intent : typeof o?.id === 'string' ? o.id : null
  const linkId = typeof o?.payment_link === 'string' ? o.payment_link : null
  return { eventId: e.id, type: e.type, chargeId, linkId, reference }
}

/**
 * Whether a paid report for one of Etyme's own charges says the money has
 * not arrived. A completed checkout on a bank debit says payment_status
 * 'unpaid' and settles, or fails, days later, so the charge is not paid on
 * it. A report that names no payment status is read as before.
 */
export function chargeUnpaidOf(event: unknown): boolean {
  const s = (event as { data?: { object?: { payment_status?: unknown } } })?.data?.object?.payment_status
  return typeof s === 'string' && s !== 'paid'
}

/**
 * B6: a client payment the rail reports, where the link carries its Payment id.
 * The amount is the provider's own whole minor units, the currency upper-cased;
 * either missing is null, and the match then leaves it for staff.
 */
export function railPaymentOf(event: unknown): { eventId: string; type: string; paymentId: string; paidCents: number | null; paidCurrency: string | null; railReference: string | null; settled: boolean } | null {
  const e = event as { id?: unknown; type?: unknown; data?: { object?: { id?: unknown; metadata?: { paymentId?: unknown }; payment_intent?: unknown; amount_total?: unknown; currency?: unknown; payment_status?: unknown } } }
  if (typeof e?.id !== 'string' || typeof e?.type !== 'string') return null
  const o = e.data?.object
  const paymentId = typeof o?.metadata?.paymentId === 'string' && o.metadata.paymentId.trim() ? o.metadata.paymentId : null
  if (!paymentId) return null
  const paidCents = typeof o?.amount_total === 'number' && Number.isInteger(o.amount_total) ? o.amount_total : null
  const paidCurrency = typeof o?.currency === 'string' && o.currency.trim() ? o.currency.trim().toUpperCase() : null
  const railReference = typeof o?.payment_intent === 'string' ? o.payment_intent : null
  // A completed checkout on a bank debit is not money arrived: it says
  // payment_status 'unpaid' and settles, or fails, days later. Only 'paid'
  // is settled; anything else stays open until the provider says it paid.
  const settled = o?.payment_status === 'paid'
  return { eventId: e.id, type: e.type, paymentId, paidCents, paidCurrency, railReference, settled }
}

/**
 * The reports that can say money arrived: a checkout completed (paid by
 * card at once), and a bank debit that settled later. A debit that failed
 * is not here: nothing was marked paid on its completed report.
 */
export const PAID_EVENT_TYPES: readonly string[] = ['checkout.session.completed', 'checkout.session.async_payment_succeeded']
