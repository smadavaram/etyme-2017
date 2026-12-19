/**
 * Who may print a bill as a PDF (item 150; GET /api/invoices/:id/pdf),
 * said once so the screen offers the button exactly where the route will
 * hand the file over: the firm that issued it always, the firm that pays
 * it once it was sent. A bill still DRAFT or ISSUED has not reached the
 * payer, so it is not the payer's to print.
 */
export const UNSENT_TO_PAYER: ReadonlySet<string> = new Set(['DRAFT', 'ISSUED'])

export function mayPrintBill(direction: string, status: string): boolean {
  if (direction === 'RECEIVABLE') return true
  return !UNSENT_TO_PAYER.has(status)
}
