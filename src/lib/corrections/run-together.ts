/**
 * Decision 211: the live records whose spaces were lost before they were
 * loaded. Only the values the owner confirmed are corrected; every other
 * run-together name or skill is listed for a person, never changed.
 */
export const CONFIRMED_NAMES = ['Anudeep Kumar Panchireddy', 'Sowjanya Kuppili'] as const
export const CONFIRMED_SKILLS = ['Java Developer'] as const

const squash = (s: string) => s.replace(/\s+/g, '').toLowerCase()
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length

/**
 * The confirmed spelling a run-together value stands for, or null when it
 * is not one. A value that kept every space (capitals, a doubled space) lost
 * nothing, so it is not run-together and is never touched.
 */
export function correctionFor(value: string, confirmed: readonly string[]): string | null {
  for (const good of confirmed) {
    if (squash(value) === squash(good) && words(value) < words(good)) return good
  }
  return null
}

/** The only records the correction reads: one firm's listings, and the people and profiles on them. */
export function recordsOf(companyId: string) {
  const onItsBench = { listings: { some: { companyId } } }
  return { listings: { companyId }, profiles: onItsBench, people: { consultant: onItsBench } }
}

/** The log row written with each correction ("a logged act on the record"). */
export function correctionLogRow(i: {
  companyId: string
  record: 'person' | 'profile' | 'listing'
  recordId: string
  field: 'name' | 'skill'
  before: string
  after: string
}) {
  return {
    companyId: i.companyId,
    action: 'RUN_TOGETHER_CORRECTED',
    summary: `${i.field === 'name' ? 'Name' : 'Skill'} corrected from "${i.before}" to "${i.after}".`,
    reason: 'The spaces were lost before the record was loaded. The correct form was confirmed from the source data of the load (decision 211).',
    payload: { record: i.record, recordId: i.recordId, field: i.field, before: i.before, after: i.after },
    // The log has no undo for it; the name and skills are edited on the record.
    reversible: false,
  }
}

/** A lowercase letter straight before a capital: "KumarPanchireddy". Listed only. */
export function looksRunTogether(value: string): boolean {
  return /\p{Ll}\p{Lu}/u.test(value)
}
