import type { Track } from './types'
import { KIDS_SIMPLE, KIDS_GOOD_AT } from './kids-simple'
import { KIDS_MEDIUM } from './kids-medium'
import { KIDS_COMPLEX, KIDS_RECAP } from './kids-complex'

/**
 * Kids / student, for a school-age learner, in three levels: Simple
 * (chapters 1 to 3), Medium (4 to 6) and Complex (7 to 9). The recap that
 * closes the track is in the last. The opening card stays "Not live yet"
 * until the architect marks it live.
 */
export const KIDS: Track = {
  key: 'kids',
  title: 'Kids / student',
  goodAt: KIDS_GOOD_AT,
  levels: [KIDS_SIMPLE, KIDS_MEDIUM, KIDS_COMPLEX],
  recap: KIDS_RECAP,
  look: 'friendly',
}
