import type { Track } from './types'
import { NON_IT_SIMPLE, NON_IT_GOOD_AT } from './non-it-simple'
import { NON_IT_MEDIUM } from './non-it-medium'

/**
 * Non-IT, for a working person whose job is not in IT, in three levels:
 * Simple (chapters 1 to 3) and Medium (4 to 6) are built; Complex (7 to 9)
 * follows. The opening card stays "Not live yet" until the architect marks
 * it live.
 */
export const NON_IT: Track = {
  key: 'non-it',
  title: 'Non-IT',
  goodAt: NON_IT_GOOD_AT,
  levels: [NON_IT_SIMPLE, NON_IT_MEDIUM],
}
