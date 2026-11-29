import type { Track } from './types'
import { KIDS_SIMPLE, KIDS_GOOD_AT } from './kids-simple'

/**
 * Kids / student, for a school-age learner, in three levels: Simple
 * (chapters 1 to 3) is built; Medium and Complex are not yet. The opening
 * card stays "Not live yet" until the architect marks it live.
 */
export const KIDS: Track = {
  key: 'kids',
  title: 'Kids / student',
  goodAt: KIDS_GOOD_AT,
  levels: [KIDS_SIMPLE],
}
