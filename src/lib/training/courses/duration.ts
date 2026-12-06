import type { Lesson, Chapter, Level, Track } from './types'

/**
 * How long a lesson takes, computed from what it holds (decision 168: the
 * course page shows lesson lengths). Never typed by hand, so a length stays
 * true when the words change. The three constants are the whole rule.
 */
export const READING_WORDS_PER_MINUTE = 150
/** Typing an answer to the try-it and reading its feedback. */
export const TRY_IT_MINUTES = 2
/** Answering the exercise and reading why. */
export const EXERCISE_MINUTES = 1

const words = (s: string): number => s.split(/\s+/).filter(Boolean).length

/** Every word a learner reads in a lesson. */
export function readingWords(l: Lesson): number {
  return [
    l.title, l.intro, l.example.text,
    l.tryIt.prompt, l.tryIt.expected,
    l.exercise.question, ...l.exercise.choices, l.exercise.reason,
  ].reduce((n, s) => n + words(s), 0)
}

/** Whole minutes, never under one. */
export function lessonMinutes(l: Lesson): number {
  const reading = Math.max(1, Math.ceil(readingWords(l) / READING_WORDS_PER_MINUTE))
  return reading + TRY_IT_MINUTES + EXERCISE_MINUTES
}

export const chapterMinutes = (c: Chapter): number => c.lessons.reduce((n, l) => n + lessonMinutes(l), 0)
export const levelMinutes = (lv: Level): number => lv.chapters.reduce((n, c) => n + chapterMinutes(c), 0)
export const trackMinutes = (t: Track): number => t.levels.reduce((n, lv) => n + levelMinutes(lv), 0)

/** "about 7 min", "about 1 h 25 min". */
export function aboutTime(min: number): string {
  if (min < 60) return `about ${min} min`
  const h = Math.floor(min / 60)
  const m = min % 60
  return m === 0 ? `about ${h} h` : `about ${h} h ${m} min`
}

/**
 * Pax, 2026-12-06 (decision 168): "AI from Zero in 3 Hours" is the first two
 * levels (Beginner + Intermediate). The third level is shown apart, after the
 * 3 hours. The headline is locked; this split keeps it true.
 */
export const THREE_HOUR_LEVELS = 2
export const THREE_HOUR_LABEL = 'AI from Zero in 3 Hours'
export const ADVANCED_LABEL = 'Advanced: after the 3 hours'
export const threeHourMinutes = (t: Track): number => t.levels.slice(0, THREE_HOUR_LEVELS).reduce((n, lv) => n + levelMinutes(lv), 0)
export const advancedMinutes = (t: Track): number => t.levels.slice(THREE_HOUR_LEVELS).reduce((n, lv) => n + levelMinutes(lv), 0)
