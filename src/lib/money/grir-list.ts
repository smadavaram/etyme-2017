/**
 * GR/IR at month end (record 205 item 5): what was received and not yet
 * invoiced, listed by PO and person as the accrual. A read; nothing posts.
 */
export interface GrirInput {
  orderId: string
  orderNumber: string
  personId: string
  personName: string
  /** Credited to 2160 when the week was accepted. */
  receivedCents: number
  /** Cleared from 2160 by invoice receipts since. */
  clearedCents: number
}

export interface GrirRow {
  orderId: string
  orderNumber: string
  personId: string
  personName: string
  openCents: number
}

export function grirByOrderAndPerson(rows: readonly GrirInput[]): { rows: GrirRow[]; totalCents: number } {
  const by = new Map<string, GrirRow>()
  for (const r of rows) {
    const k = `${r.orderId}\u0000${r.personId}`
    const row = by.get(k) ?? { orderId: r.orderId, orderNumber: r.orderNumber, personId: r.personId, personName: r.personName, openCents: 0 }
    row.openCents += r.receivedCents - r.clearedCents
    by.set(k, row)
  }
  const out = [...by.values()].filter((r) => r.openCents !== 0)
    .sort((a, b) => a.orderNumber.localeCompare(b.orderNumber) || a.personName.localeCompare(b.personName))
  return { rows: out, totalCents: out.reduce((n, r) => n + r.openCents, 0) }
}
