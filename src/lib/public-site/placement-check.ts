/**
 * "Where are you starting?": the short check on the /learnai door, after
 * "What are you?" has picked the track (decision 151, Phase 4.1).
 *
 * The ruling, word for word in effect: score the answers against each
 * level's outcomes; place her at the highest level whose prerequisite
 * outcomes she has shown; any gap drops her to the level that teaches it;
 * when in doubt, one level down (the lead's reading: a short check is
 * always in doubt short of every answer right); she may move up freely afterwards.
 *
 * Every question is a lesson's own exercise from the course data, so a
 * right answer is that level's outcome shown, never a quiz written for the
 * door. At most five: two from Simple, two from Medium, one from Complex.
 *
 * Pure and browser-safe: the door's form imports it to show the result at
 * once, and the routes import it to work the placement out again from the
 * answers, never trusting a level the browser sends.
 */
import type { LevelKey, Track } from '@/lib/training/courses/types'

export const MAX_QUESTIONS = 5
/** How many questions each level gives, in level order. */
const PER_LEVEL: Record<LevelKey, number> = { simple: 2, medium: 2, complex: 1 }

export interface PlacementQuestion {
  /** The lesson the exercise belongs to: the question's identity. */
  lessonKey: string
  level: LevelKey
  question: string
  choices: string[]
}

export interface Placement {
  level: LevelKey
  levelTitle: string
  /** The first lesson of the level she starts at. */
  firstLessonKey: string
  /** One sentence: why this level. */
  why: string
  /** How many of the questions she answered right, out of how many asked. */
  right: number
  asked: number
}

/** A level with at least one lesson, in reading order. Only these are ever recommended. */
export function liveLevels(track: Track) {
  return track.levels.filter((lv) => lv.chapters.some((ch) => ch.lessons.length > 0))
}

export function firstLessonOf(track: Track, level: LevelKey): string | null {
  const lv = track.levels.find((l) => l.key === level)
  for (const ch of lv?.chapters ?? []) if (ch.lessons[0]) return ch.lessons[0].key
  return null
}

/**
 * The questions for a track: from each level, its first lesson's exercise
 * and, where two are asked, its last lesson's (what the level ends on).
 * Deterministic, so the route scores the same questions the page showed.
 */
export function placementQuestions(track: Track): PlacementQuestion[] {
  const out: PlacementQuestion[] = []
  for (const lv of liveLevels(track)) {
    const lessons = lv.chapters.flatMap((ch) => ch.lessons)
    const n = PER_LEVEL[lv.key] ?? 0
    const picked = n >= 2 && lessons.length >= 2 ? [lessons[0], lessons[lessons.length - 1]] : n >= 1 ? [lessons[lessons.length - 1]] : []
    for (const l of picked) out.push({ lessonKey: l.key, level: lv.key, question: l.exercise.question, choices: l.exercise.choices })
  }
  return out.slice(0, MAX_QUESTIONS)
}

/** Her answers: the choice index per question's lesson key. A missing answer is a gap. */
export type PlacementAnswers = Record<string, number>

/** Pure. Whether each asked question was answered right, read against the course's own correct choice. */
export function scoreAnswers(track: Track, answers: PlacementAnswers): { lessonKey: string; level: LevelKey; right: boolean }[] {
  const byKey = new Map(track.levels.flatMap((lv) => lv.chapters.flatMap((ch) => ch.lessons.map((l) => [l.key, l] as const))))
  return placementQuestions(track).map((q) => {
    const a = answers[q.lessonKey]
    return { lessonKey: q.lessonKey, level: q.level, right: typeof a === 'number' && a === byKey.get(q.lessonKey)!.exercise.correctIndex }
  })
}

/**
 * Pure. Where she starts. A level counts as shown only when every one of its
 * questions, and every question below it, was answered right; a skipped
 * question is a gap, never a pass. Every answer right reaches the top
 * level. Otherwise a short check is in doubt, so she starts one level below
 * the first level she missed, never above it, and never below the first:
 * Medium only with all Simple and Medium right, Simple otherwise. She may
 * move up freely from the result.
 */
export function placeFrom(track: Track, answers: PlacementAnswers): Placement {
  const levels = liveLevels(track)
  const scored = scoreAnswers(track, answers)
  const right = scored.filter((s) => s.right).length
  const gapAt = levels.findIndex((lv) => scored.some((s) => s.level === lv.key && !s.right))
  const atIndex = gapAt === -1 ? levels.length - 1 : Math.max(0, gapAt - 1)
  const at = levels[atIndex]
  const why = gapAt === -1
    ? `You answered all ${scored.length} right, so you start at ${at.title}.`
    : gapAt === 0
      ? `A ${levels[0].title} question was missed or skipped, so you start at the beginning.`
      : `You showed what ${levels.slice(0, gapAt).map((l) => l.title).join(' and ')} teaches, but missed or skipped a ${levels[gapAt].title} question. A short check cannot be sure, so you start one level down, at ${at.title}. You can move up at any time.`
  return { level: at.key, levelTitle: at.title, firstLessonKey: firstLessonOf(track, at.key)!, why, right, asked: scored.length }
}

/** Pure. The address of a lesson on the course tenant's learning site; `base` is that site (courseEntryHref: "/learn/tapin" or https://tapin.etyme.com/learn). */
export function lessonHref(base: string, trackKey: string, lessonKey: string): string {
  return `${base.replace(/\/$/, '')}/${trackKey}/${lessonKey}`
}

/** Pure. Answers as they arrive in a request: only known question keys, only whole numbers. */
export function readAnswers(track: Track, raw: unknown): PlacementAnswers {
  const out: PlacementAnswers = {}
  if (!raw || typeof raw !== 'object') return out
  for (const q of placementQuestions(track)) {
    const v = (raw as Record<string, unknown>)[q.lessonKey]
    if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < q.choices.length) out[q.lessonKey] = v
  }
  return out
}

export const PLACEMENT_WORDS = {
  heading: 'Where are you starting?',
  hint: 'Up to five questions from the course itself. Skip any you do not know.',
  see: 'See where I start',
  result: (level: string) => `You start at ${level}`,
  open: 'Open the first lesson',
  earlier: 'Start at an earlier level instead',
  moveUp: 'Move up to',
  skip: 'Skip the questions and start at the beginning',
  kept: 'Your answers and where you start are saved to your course record.',
  notKept: 'Nothing you answered is saved unless you leave your email below.',
} as const

/** The ledger action for a placement, on her record or with her lead. */
export const PLACEMENT_LEDGER = 'COURSE_PLACEMENT'
