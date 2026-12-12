import { BAD_ADDRESS_SAYS, clientAddress } from '@/lib/candidate-to-client'

/**
 * The words of "Email to client" (duet package 2), out of the dialog so a
 * test can read them (a page exports nothing else).
 */
export const EMAIL_TO_CLIENT = 'Email to client'

/** Why Send is greyed, in a sentence; null when it may be pressed. */
export function whyNotSendYet(i: { drafted: boolean; mailCanLeave: boolean; says: string | null; email: string }): string | null {
  if (!i.drafted) return 'Reading the draft…'
  if (!i.mailCanLeave) return i.says ?? 'Email cannot leave from here yet, so nothing can be sent.'
  if (!clientAddress(i.email)) return BAD_ADDRESS_SAYS
  return null
}
