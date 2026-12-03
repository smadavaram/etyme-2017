import type { Track } from './types'
import { ENTRY_LEVEL_SIMPLE, ENTRY_LEVEL_GOOD_AT } from './entry-level-simple'
import { ENTRY_LEVEL_MEDIUM } from './entry-level-medium'
import { ENTRY_LEVEL_COMPLEX, ENTRY_LEVEL_RECAP } from './entry-level-complex'

/**
 * Entry Level, for a person starting her first job, in three levels: Simple
 * (chapters 1 to 3), Medium (4 to 6) and Complex (7 to 9). The recap that
 * closes the track is in the last. The opening card stays "Not live yet"
 * until the architect marks it live.
 */
export const ENTRY_LEVEL: Track = {
  key: 'entry',
  title: 'Entry Level',
  goodAt: ENTRY_LEVEL_GOOD_AT,
  levels: [ENTRY_LEVEL_SIMPLE, ENTRY_LEVEL_MEDIUM, ENTRY_LEVEL_COMPLEX],
  recap: ENTRY_LEVEL_RECAP,
}
