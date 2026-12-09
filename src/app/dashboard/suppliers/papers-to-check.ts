/**
 * The papers a supplier filed on its own record that this client has not
 * checked yet: its certificate of insurance, its good standing.
 *
 * Ruling (hire-to-pay walk, D1): the supplier records its insurance and
 * the client's Procurement verifies it. `/api/documents?view=instances`
 * already lists these papers, only to a seat that looks at supplier
 * papers and only for firms the client buys from; this picks them out so
 * the Suppliers page, Procurement's own page, can offer the check.
 */
export interface PaperRow {
  id: string
  status: string
  subjectType: string
  examinedAt?: string | null
}

export function supplierPapersToCheck<T extends PaperRow>(rows: T[], ownCompanyId: string | null): T[] {
  return rows.filter((r) => r.status === 'KEPT' && r.subjectType === 'COMPANY' && !r.examinedAt && (r as any).subjectId !== ownCompanyId)
}
