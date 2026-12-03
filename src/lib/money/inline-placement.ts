/**
 * "+ Add" on the money forms (D-007 rows 5 to 8, decision 151,
 * 2026-12-03). Pure: no database, no React.
 *
 * Rows 5 to 7 open Record a placement in place. A placement recorded
 * there is a draft, and she has not said yes to it yet, so nothing on
 * the form underneath chooses it: an expense rides on a placement that
 * has started, and an invoice receipt on a week the firm accepted. The
 * dialog closes with the sentence that says when the form can be used.
 *
 * Row 8 opens Invite teammate. Naming somebody as earning a commission
 * is consent-bearing: her acceptance of the invitation is her yes, and
 * a person invited and not yet accepted is "Invited, not a member" and
 * never earns.
 */

import { hasPermission } from '@/lib/permissions'
export { RECORDED_NOT_STARTED } from './expense-on-draft'

/** Said on the invoice receipt form after a placement is recorded from "+ Add". */
export const RECORDED_RECEIPT_WAITS = 'Recorded. The invoice receipt can be entered once the week is accepted.'

/** Said on the commission panel after a teammate is invited from "+ Add". */
export const INVITED_NAMED_ON_ACCEPT = 'Invited. They can be named here once they accept the invitation.'

/**
 * Record a placement in place: drawn only where POST /api/contracts would
 * take it from this seat (assignments.write), and only in the firm's own
 * book. A seat in a client's program records nothing on the client's book.
 */
export function mayRecordPlacementInline(permissions: readonly string[], readsSeatedBook: boolean): boolean {
  return !readsSeatedBook && hasPermission(permissions, 'assignments.write')
}

/**
 * Invite teammate in place, beside Who earns it: drawn only where the seat
 * may invite (team.manage, POST /api/access/invite) and may set the
 * commission (the panel's own `mayEdit`, the Owner or a Contract Manager).
 */
export function mayInviteCommissionPayee(permissions: readonly string[], maySetCommission: boolean): boolean {
  return maySetCommission && hasPermission(permissions, 'team.manage')
}

/** The refusal when a commission names somebody invited who has not accepted. */
export function invitedNotMemberSays(name: string | null): string {
  const who = name?.trim() || 'They'
  return `${who} is invited, not a member yet. They can be named once they accept the invitation.`
}
