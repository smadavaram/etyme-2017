/**
 * D-007 row 11: "+ Add" on "Send this job to suppliers". Pure: no
 * database, no React.
 *
 * The add hands back a company on this firm's register as a Supplier
 * (INLINE_ADD.SUPPLIER, POST /api/companies). The send route
 * (`/api/requisitions/[id]/distribute`) takes such a firm on a job with
 * no site of its own and no Procurement list, and refuses it otherwise:
 *  - a job at the sender's own site goes only to firms approved for the
 *    company and named at the site (`mayFillAtSite` in lib/site-rules),
 *    and a supplier just added has no standing yet, so it is never
 *    approved (`approvedFrom`: APPROVED or PREFERRED, or an agreement);
 *  - a job Procurement cleared for named suppliers goes only to those.
 * So "+ Add" is drawn only where the job reads neither, and never on a
 * job whose working view the seat could not read.
 */

import { mayInlineAdd } from '@/components/inline-add/rules'

export interface SendAddInput {
  permissions: readonly string[]
  /** The job's working view was read (the raising company's own seat). */
  jobRead: boolean
  /** `siteSuppliers` from the job: null on a job with no site of the sender's. */
  site: { ids: string[]; everyApproved: boolean } | null
  /** `clearedSupplierIds` from the job; empty means cleared by rule. */
  cleared: readonly string[] | null | undefined
}

export function maySendAdd(i: SendAddInput): boolean {
  return i.jobRead && i.site == null && (i.cleared ?? []).length === 0 && mayInlineAdd('SUPPLIER', i.permissions)
}

/** The supplier just added, on the list and ticked; nothing else ticked is lost. */
export function addedAndTicked<T extends { id: string; name: string }>(
  vendors: readonly T[],
  ticked: ReadonlySet<string>,
  made: { id: string; name: string },
  build: (m: { id: string; name: string }) => T,
): { vendors: T[]; ticked: Set<string> } {
  const list = vendors.some((v) => v.id === made.id) ? [...vendors] : [...vendors, build(made)]
  return { vendors: list, ticked: new Set([...ticked, made.id]) }
}
