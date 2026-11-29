import type { Track } from './types'
import { ENTRY_LEVEL_SIMPLE, ENTRY_LEVEL_GOOD_AT } from './entry-level-simple'

/**
 * Entry Level, for a person starting her first job. Only the Simple level
 * (chapters 1 to 3) is written; Medium and Complex follow, one level at a
 * time. Until they are, the opening card stays "Not live yet".
 */
export const ENTRY_LEVEL: Track = {
  key: 'entry',
  title: 'Entry Level',
  goodAt: ENTRY_LEVEL_GOOD_AT,
  levels: [ENTRY_LEVEL_SIMPLE],
}
