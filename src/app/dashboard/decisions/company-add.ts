/**
 * D-007 row 21: "+ Add" beside the decision queue's "link a record"
 * picker, when the kind chosen is a company. Pure: no database, no React.
 *
 * Drawn only where both doors would take it: opening a decision is the
 * Owner's or an Admin's (`mayOpenDecision`, carried as the queue's
 * `mayOpen`), and Add company offers every classified answer, which posts
 * a customer to POST /api/clients (assignments.write) and an MSP, Prime
 * Vendor or Supplier to POST /api/companies (vendors.manage). So the seat
 * must hold both, or one of the answers offered would be refused.
 */

import { hasPermission } from '@/lib/permissions'

export const COMPANY_ADD_NEEDS = ['vendors.manage', 'assignments.write'] as const

export function mayAddCompanyToDecision(i: { linkType: string; mayOpen: boolean; permissions: readonly string[] }): boolean {
  return i.linkType === 'Company' && i.mayOpen && COMPANY_ADD_NEEDS.every((p) => hasPermission(i.permissions, p))
}
