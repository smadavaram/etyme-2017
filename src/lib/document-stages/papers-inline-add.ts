/**
 * "+ Add" beside the two consent-bearing person pickers on the papers
 * pages (D-007 rows 25 and 26, decision 151).
 *
 * A petition and a document request are started only for somebody who
 * has said yes. So "+ Add" opens Add consultant in place, which asks her
 * onto the bench, and she is NOT chosen on the picker: she is not on the
 * books until her yes (the petitions route reads seats and GRANTED
 * listings; the request picker skips an INVITED listing). The page says
 * so in one sentence, naming her yes.
 */

import { hasPermission, type Permission } from '@/lib/permissions'

export type PapersPicker = 'PETITION' | 'DOCUMENT_REQUEST'

/**
 * What each picker's own route asks, plus what Add consultant's route asks
 * (consultants.write). A petition is HR's and the compliance officer's
 * (governance.read, record 114). A document request is made from the
 * paperwork seat (consultants.read, `PAPERWORK_DESK`).
 */
export const PAPERS_INLINE_ADD: Record<PapersPicker, { needs: readonly Permission[]; act: string }> = {
  PETITION: { needs: ['governance.read', 'consultants.write'], act: 'A petition' },
  DOCUMENT_REQUEST: { needs: ['consultants.read', 'consultants.write'], act: 'A document request' },
}

/** "+ Add" is drawn only where the seat holds every permission both routes ask. */
export function mayAddForPapers(picker: PapersPicker, permissions: readonly string[] | null | undefined): boolean {
  const held = permissions ?? []
  return PAPERS_INLINE_ADD[picker].needs.every((p) => hasPermission(held, p))
}

/**
 * The sentence after she is added. She is never chosen. Where no email can
 * leave this deployment, the invitation is sent from Bench, and the
 * sentence says that rather than promising a letter.
 */
export function addedForPapersSays(picker: PapersPicker, name: string, mailLeaves: boolean): string {
  const who = name.trim()
  const after = `${PAPERS_INLINE_ADD[picker].act} can be started once they say yes.`
  return mailLeaves
    ? `We sent ${who || 'them'} an invitation to your bench. ${after}`
    : `${who || 'They'} ${who ? 'is' : 'are'} added. No email can be sent from here yet, so send the invitation from Bench. ${after}`
}
