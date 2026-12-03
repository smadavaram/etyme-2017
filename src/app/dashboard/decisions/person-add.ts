/**
 * D-007 row 20 (decision 151): "+ Add" beside the decision queue's
 * "link a record" picker, when the kind chosen is a person. Pure.
 *
 * A person is consent-bearing. Add consultant asks her onto the bench by
 * invitation, and the picker lists only people on the firm's book, so she
 * is never chosen on save: the queue says she can be linked once she says
 * yes. Drawn only for a seat that may open a decision and holds
 * consultants.write, the route Add consultant posts to.
 */

import { hasPermission } from '@/lib/permissions'

export const PERSON_ADD_NEEDS = 'consultants.write' as const

export function mayAddPersonToDecision(i: { linkType: string; mayOpen: boolean; permissions: readonly string[] }): boolean {
  return i.linkType === 'Person' && i.mayOpen && hasPermission(i.permissions, PERSON_ADD_NEEDS)
}

/** Said after the add, in place of choosing her. */
export const PERSON_INVITED_SAYS = 'We sent them an invitation to your bench. They can be linked once they say yes.'

/** Said after the add where no email can leave this deployment (`mailLeaves`). */
export const PERSON_KEPT_SAYS = 'They were added to your list. Send the invitation from Bench. They can be linked once they say yes.'

/** The sentence after the add: a letter is promised only where one can leave. */
export function personAddedSays(mailLeaves: boolean | null): string {
  return mailLeaves === true ? PERSON_INVITED_SAYS : PERSON_KEPT_SAYS
}
