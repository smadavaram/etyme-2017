/**
 * Which billing statuses are closed. Rule 6 (Pax, 2026-12-07): the payer never
 * clears its own collection state, so a REPORTED invoice reads as unpaid until
 * staff confirm it; a REVERSED charge is terminal like PAID and VOID.
 */
const CLOSED_CHARGE = new Set(['PAID', 'VOID', 'REVERSED'])
const UNPAID_INVOICE = new Set(['ISSUED', 'REPORTED'])

export const chargeIsSettledOrClosed = (status: string): boolean => CLOSED_CHARGE.has(status)
export const invoiceStillUnpaid = (status: string): boolean => UNPAID_INVOICE.has(status)
export const UNPAID_INVOICE_STATUSES = [...UNPAID_INVOICE] as ('ISSUED' | 'REPORTED')[]
export const payLinkShown = invoiceStillUnpaid
/** What a firm still has to pay: unpaid, with something still due after its credit notes. An amount that cannot be read (null) still counts. */
export const invoiceToPay = (status: string, amountDueCents: number | null): boolean => invoiceStillUnpaid(status) && amountDueCents !== 0
