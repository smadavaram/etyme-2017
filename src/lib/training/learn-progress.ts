/**
 * Progress on the learner micro-site, pure. A visitor's progress lives in
 * her own browser only; a signed-in worker's is the same shape, stored on
 * her enrollment (record 133).
 */
/**
 * What "a lesson is done" means (decision 158, item 14), said once:
 *
 *   A lesson is done when the learner ran its try-it to a pass AND answered
 *   its exercise right, in any order and on any visit; or when she pressed
 *   "Mark this lesson done" herself.
 *
 * The two halves are kept in `parts` until both are in; only then does the
 * lesson join `done`. `done` is therefore the one list of finished lessons,
 * and every display counts it through `lessonsDone` and `percentDone`.
 * Lessons finished under the older rule (a right exercise answer alone)
 * stay done: nothing a learner earned is taken back.
 */
export type LessonPart = 'try' | 'exercise'
export const LESSON_PARTS: readonly LessonPart[] = ['try', 'exercise']
export const DONE_RULE = 'A lesson is done when you pass its try-it and answer its exercise right, or when you mark it done yourself.'

export interface LearnProgress {
  /** Lesson keys finished, by the rule above. */
  done: string[]
  /** Checklist items ticked, by project key. */
  ticks: Record<string, string[]>
  /** The halves of a lesson not yet done: which of try-it and exercise she has passed. */
  parts?: Record<string, LessonPart[]>
}

export const EMPTY_PROGRESS: LearnProgress = { done: [], ticks: {}, parts: {} }

export function readProgress(raw: unknown): LearnProgress {
  const r = (raw ?? {}) as Partial<LearnProgress>
  const done = Array.isArray(r.done) ? r.done.filter((x): x is string => typeof x === 'string') : []
  const ticks: Record<string, string[]> = {}
  if (r.ticks && typeof r.ticks === 'object') for (const [k, v] of Object.entries(r.ticks)) if (Array.isArray(v)) ticks[k] = v.filter((x): x is string => typeof x === 'string')
  const parts: Record<string, LessonPart[]> = {}
  if (r.parts && typeof r.parts === 'object') for (const [k, v] of Object.entries(r.parts)) if (Array.isArray(v)) parts[k] = [...new Set(v.filter((x): x is LessonPart => (LESSON_PARTS as string[]).includes(x as string)))]
  return { done: [...new Set(done)], ticks, parts }
}

/** The one reader: is this lesson done? */
export const lessonDone = (p: LearnProgress, lessonKey: string): boolean => p.done.includes(lessonKey)

/** The one count: how many of these lessons are done. Keys not in the list never count. */
export const lessonsDone = (p: LearnProgress, lessonKeys: readonly string[]): number => lessonKeys.filter((k) => lessonDone(p, k)).length

/** Which halves of a lesson she has passed so far. */
export const partsOf = (p: LearnProgress, lessonKey: string): LessonPart[] => (lessonDone(p, lessonKey) ? [...LESSON_PARTS] : p.parts?.[lessonKey] ?? [])

/**
 * One half passed: the try-it ran to a pass, or the exercise was answered
 * right. The lesson joins `done` only when both halves are in.
 */
export function markPart(p: LearnProgress, lessonKey: string, part: LessonPart, known: string[]): LearnProgress {
  if (!known.includes(lessonKey) || lessonDone(p, lessonKey) || !LESSON_PARTS.includes(part)) return p
  const have = new Set(p.parts?.[lessonKey] ?? [])
  have.add(part)
  if (LESSON_PARTS.every((x) => have.has(x))) return markDone(p, lessonKey, known)
  return { ...p, parts: { ...(p.parts ?? {}), [lessonKey]: [...have] } }
}

export function markDone(p: LearnProgress, lessonKey: string, known: string[]): LearnProgress {
  if (!known.includes(lessonKey) || p.done.includes(lessonKey)) return p
  const parts = { ...(p.parts ?? {}) }
  delete parts[lessonKey]
  return { ...p, done: [...p.done, lessonKey], parts }
}

export function setTick(p: LearnProgress, project: string, item: string, on: boolean): LearnProgress {
  const cur = new Set(p.ticks[project] ?? [])
  if (on) cur.add(item); else cur.delete(item)
  return { ...p, ticks: { ...p.ticks, [project]: [...cur] } }
}

export const percentDone = (p: LearnProgress, lessonKeys: string[]): number =>
  lessonKeys.length === 0 ? 0 : Math.round((lessonsDone(p, lessonKeys) / lessonKeys.length) * 100)

/** The first lesson not yet done, in reading order; null when all are. */
export const nextLessonKey = (p: LearnProgress, lessonKeys: string[]): string | null => lessonKeys.find((k) => !lessonDone(p, k)) ?? null

export const isComplete = (p: LearnProgress, lessonKeys: string[]): boolean => lessonKeys.length > 0 && nextLessonKey(p, lessonKeys) === null

export const storageKey = (tenant: string, track: string): string => `learn:${tenant}:${track}`

/**
 * Two copies of her progress made one: every lesson done in either is done,
 * and halves passed in either are kept. Only lessons of this track count.
 * Ticks are not merged: projects are submitted now, not ticked.
 */
export function mergeProgress(into: LearnProgress, from: LearnProgress, keys: readonly string[]): LearnProgress {
  const known = new Set(keys)
  const f = readProgress(from)
  let out = into
  for (const k of f.done) if (known.has(k)) out = markDone(out, k, [...keys])
  for (const [k, ps] of Object.entries(f.parts ?? {})) if (known.has(k)) for (const part of ps) out = markPart(out, k, part, [...keys])
  return out
}
