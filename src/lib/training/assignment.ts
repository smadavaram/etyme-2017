/**
 * Assigning training to a named person, pure (record 137 correction,
 * Sharath 2026-12-05). An Owner, or whoever develops the bench, picks a
 * track or one lesson of it and names a person on the firm's own record:
 * a seat at the firm, or a consultant who granted the firm her listing.
 * Nobody else can be picked. The assignment is complete when her progress
 * at this firm holds every lesson it names.
 */
type Refusal = { ok: false; message: string }

/** Where the named person stands with the firm, read from the record. */
export interface Standing { name: string; holdsSeat: boolean; grantedListing: boolean }

export function mayAssignTo(person: Standing | null, firmName: string): { ok: true } | Refusal {
  if (!person) return { ok: false, message: `That person is not on ${firmName}'s record. Only your own people and consultants who listed with you can be assigned.` }
  if (!person.holdsSeat && !person.grantedListing) return { ok: false, message: `${person.name} has not listed with ${firmName}, so you cannot assign her training.` }
  return { ok: true }
}

/** The lessons an assignment names: one lesson, or every lesson of the track. Empty where the lesson is not in the track. */
export function lessonsAssigned(trackLessonKeys: string[], lessonKey: string | null): string[] {
  if (!lessonKey) return trackLessonKeys
  return trackLessonKeys.includes(lessonKey) ? [lessonKey] : []
}

/** Done when every lesson it names is done. An assignment naming nothing is never done. */
export function assignmentDone(named: string[], done: string[]): boolean {
  return named.length > 0 && named.every((k) => done.includes(k))
}
