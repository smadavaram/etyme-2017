import { OWNER_ROLE } from '@/lib/owner-rules'
import type { BenchStanding } from '@/lib/bench-filter'

/**
 * Whether a Candidates row offers the Owner's internal staff switch (D-004).
 *
 * Only the Owner sees it, because only the Owner's press is taken
 * (POST /api/settings/bench/internal-staff). It sits on rows the firm
 * employs: somebody reading as internal staff, employed here, or on the
 * bench. A person asked and not answered, one who said no, or one on a
 * project through a listing holds no seat here, so the route would refuse.
 */
export const INTERNAL_STAFF_SWITCH_ROWS: readonly BenchStanding[] = ['INTERNAL_STAFF', 'EMPLOYED', 'ON_BENCH']

export function internalStaffSwitchShown(o: { roleName: string | null; standing: BenchStanding | null | undefined }): boolean {
  return o.roleName === OWNER_ROLE && o.standing != null && INTERNAL_STAFF_SWITCH_ROWS.includes(o.standing)
}

/** The rows whose person is not internal staff here: rolloff leaves internal staff off (D-004). Pure. */
export function notInternalStaff<T>(rows: readonly T[], personOf: (r: T) => string, internal: ReadonlySet<string>): T[] {
  return rows.filter((r) => !internal.has(personOf(r)))
}
