import { offersSend, offersSubmit } from '@/lib/money/bill-sent-view'

/**
 * Why a bill raised and not sent offers no Send button, in a sentence.
 *
 * The walk of 2026-12-09 (D3): a raised bill with no lines showed one red
 * icon (Void bill, labeled only on hover) and no Send, and nothing said why.
 * A missing button is a refusal, and a refusal is a sentence with its door.
 * Pure: no database, no React. Null where Send is offered, or where the
 * bill was sent already (the page says that on its own).
 */
export function sendWaitsSays(b: {
  status: string
  direction: string
  /** How many lines the bill holds. */
  lineCount: number
  /** The three-way check's verdict; null while it has not been read. */
  matched: boolean | null
  /** The reading seat's permissions; null while they are being read (nothing is said then). */
  permissions: readonly string[] | null
  /** True where the seat reads another company's book. */
  readingInASeat?: boolean
}): string | null {
  if (b.permissions == null) return null
  if (b.direction !== 'RECEIVABLE' || !offersSend(b.status)) return null
  if (b.lineCount === 0) {
    return 'Send is not offered: this bill has no lines, so there is nothing to send. Void it, then bill its approved weeks again.'
  }
  if (b.matched === false) {
    return 'Send is not offered: the bill does not match its signed timesheets yet. Each check below says what to correct.'
  }
  if (!offersSubmit({ status: b.status, direction: b.direction, permissions: b.permissions, readingInASeat: b.readingInASeat })) {
    return 'Send is not offered to your role. A seat that sends bills sends it.'
  }
  return null
}
