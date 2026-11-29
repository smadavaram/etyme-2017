import type { Track } from './types'
import { KIDS_SIMPLE, KIDS_GOOD_AT } from './kids-simple'
import { KIDS_MEDIUM } from './kids-medium'

/**
 * Kids / student, for a school-age learner, in three levels: Simple
 * (chapters 1 to 3) and Medium (4 to 6) are built; Complex is not yet. The
 * opening card stays "Not live yet" until the architect marks it live.
 */
export const KIDS: Track = {
  key: 'kids',
  title: 'Kids / student',
  goodAt: KIDS_GOOD_AT,
  levels: [KIDS_SIMPLE, KIDS_MEDIUM],
}
