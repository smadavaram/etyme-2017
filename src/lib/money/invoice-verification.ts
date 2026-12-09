import { onSupplierInvoice, type Entry } from '@/lib/gl'

/**
 * Invoice verification (record 205 item 1), the way an enterprise ERP does
 * it: posting an invoice receipt clears GR/IR into the supplier's payable at
 * the PO rate times the accepted hours. A price or quantity difference goes
 * to 5910 / 5920 (`onSupplierInvoice`). A difference past tolerance sets a
 * payment block with its reason; a person other than the poster releases it.
 * Posted and unblocked is an open item due: there is no separate approval.
 */

/** The hours tolerance (CLAUDE.md, "Payment stays strict"): 0.5%. */
export const TOLERANCE_BPS = 50

export interface Verified {
  entry: Entry
  /** Null where payment is not blocked; else the reason, in a sentence. */
  block: string | null
  priceVarianceCents: number
  quantityVarianceCents: number
}

export function verifyInvoiceReceipt(a: {
  postedAt: Date
  ref: string
  poRateCents: number
  acceptedHours: number
  billedHours: number
  billedCents: number
}): Verified {
  const receivedCents = Math.round(a.poRateCents * a.acceptedHours)
  const entry = onSupplierInvoice({
    postedAt: a.postedAt, ref: a.ref, billedCents: a.billedCents,
    hoursBilledCents: a.billedCents, hoursBilled: a.billedHours,
    received: receivedCents > 0 ? { cents: receivedCents, hours: a.acceptedHours } : null,
  })
  const qty = Math.round((a.billedHours - a.acceptedHours) * a.poRateCents)
  const price = a.billedCents - receivedCents - qty
  const limit = Math.floor((receivedCents * TOLERANCE_BPS) / 10_000)
  const reasons: string[] = []
  if (Math.abs(qty) > limit) {
    reasons.push(`${a.billedHours} hours billed against ${a.acceptedHours} accepted`)
  }
  if (Math.abs(price) > limit) {
    reasons.push(`the billed rate is ${price > 0 ? 'above' : 'below'} the PO rate`)
  }
  const block = reasons.length === 0
    ? null
    : `Payment of ${a.ref} is blocked: ${reasons.join(', and ')}, past the 0.5% tolerance. Somebody other than the person who posted it releases it.`
  return { entry, block, priceVarianceCents: price, quantityVarianceCents: qty }
}

/** A payment block is released by a person, never by the one who posted the receipt. */
export function mayReleasePaymentBlock(
  r: { postedById: string | null; blockedReason: string | null },
  releaserId: string
): { ok: true } | { ok: false; says: string } {
  if (!r.blockedReason) return { ok: false, says: 'This invoice receipt has no payment block to release.' }
  if (r.postedById && r.postedById === releaserId) {
    return { ok: false, says: 'You posted this invoice receipt, so somebody else releases its payment block.' }
  }
  return { ok: true }
}

/**
 * The block, from what the booking already read (`receivedFor`): the hours
 * part billed against the value received on GR/IR. Null where nothing was
 * received on the books, since the three-way check already holds that.
 */
export function blockFromReceived(
  ref: string,
  r: { hoursBilledCents: number; hoursBilled: number; received: { cents: number; hours: number } | null }
): string | null {
  if (!r.received || r.received.cents <= 0 || r.received.hours <= 0) return null
  return verifyInvoiceReceipt({
    postedAt: new Date(0), ref, poRateCents: r.received.cents / r.received.hours,
    acceptedHours: r.received.hours, billedHours: r.hoursBilled, billedCents: r.hoursBilledCents,
  }).block
}
