import type { Track } from './types'
import { ENTRY_LEVEL_SIMPLE, ENTRY_LEVEL_GOOD_AT } from './entry-level-simple'
import { ENTRY_LEVEL_MEDIUM } from './entry-level-medium'

/**
 * Entry Level, for a person starting her first job. The Simple level
 * (chapters 1 to 3) and the Medium level (chapters 4 to 6) are written;
 * Complex follows. Until they are, the opening card stays "Not live yet".
 */
export const ENTRY_LEVEL: Track = {
  key: 'entry',
  title: 'Entry Level',
  goodAt: ENTRY_LEVEL_GOOD_AT,
  levels: [ENTRY_LEVEL_SIMPLE, ENTRY_LEVEL_MEDIUM],
}
