import type { Track } from './types'
import { NON_IT_SIMPLE, NON_IT_GOOD_AT } from './non-it-simple'
import { NON_IT_MEDIUM } from './non-it-medium'
import { NON_IT_COMPLEX, NON_IT_RECAP } from './non-it-complex'

/**
 * Non-IT, for a working person whose job is not in IT, in three levels:
 * Simple (chapters 1 to 3), Medium (4 to 6) and Complex (7 to 9). The recap
 * that closes the track is in the last. The opening card stays "Not live
 * yet" until the architect marks it live.
 */
export const NON_IT: Track = {
  key: 'non-it',
  title: 'Non-IT',
  goodAt: NON_IT_GOOD_AT,
  levels: [NON_IT_SIMPLE, NON_IT_MEDIUM, NON_IT_COMPLEX],
  recap: NON_IT_RECAP,
}
