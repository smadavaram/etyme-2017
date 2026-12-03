import type { Chapter, Lesson, Level, Track } from './types'
import type { LearnProgress } from '../learn-progress'

/**
 * Pure. The pages of a track in the order a learner reads them: each
 * chapter's lessons then its recap, and at the end of each level its project
 * and its wrap-up, and after the last level the track's completion page.
 * Every page is served at /learn/<tenant>/<track>/<key>.
 */
export type Step =
  | { kind: 'lesson'; key: string; level: Level; chapter: Chapter; lesson: Lesson }
  | { kind: 'recap'; key: string; level: Level; chapter: Chapter }
  | { kind: 'project'; key: string; level: Level }
  | { kind: 'wrap'; key: string; level: Level }
  | { kind: 'complete'; key: string }

export const COMPLETE_KEY = 'complete'
export const recapKey = (ch: Chapter): string => `${ch.key}-recap`
export const wrapKey = (t: Track, lv: Level): string => `${t.key}-${lv.key}-wrap-up`

export function stepsOf(t: Track): Step[] {
  const out: Step[] = []
  for (const level of t.levels) {
    for (const chapter of level.chapters) {
      for (const lesson of chapter.lessons) out.push({ kind: 'lesson', key: lesson.key, level, chapter, lesson })
      out.push({ kind: 'recap', key: recapKey(chapter), level, chapter })
    }
    out.push({ kind: 'project', key: level.project.key, level })
    out.push({ kind: 'wrap', key: wrapKey(t, level), level })
  }
  out.push({ kind: 'complete', key: COMPLETE_KEY })
  return out
}

export const stepByKey = (t: Track, key: string): Step | null => stepsOf(t).find((s) => s.key === key) ?? null

/** The first sentence of a text: a lesson's own key point, never new teaching. */
export function firstSentence(text: string): string {
  const m = text.trim().match(/^[\s\S]*?[.!?](?=\s|$)/)
  return (m ? m[0] : text).trim()
}

/** A chapter's recap: each lesson's title and the first sentence of its own intro. */
export const recapOf = (ch: Chapter): { title: string; point: string }[] =>
  ch.lessons.map((l) => ({ title: l.title, point: firstSentence(l.intro) }))

/** The terms a level built, in the order its lessons built them. */
export const termsBuiltIn = (lv: Level): string[] =>
  [...new Set(lv.chapters.flatMap((c) => c.lessons.flatMap((l) => l.introduces)))]

/** A project is done when every item on its checklist is ticked, in the same store as the ticks. */
export const projectDone = (p: LearnProgress, lv: Level): boolean =>
  lv.project.checklist.length > 0 && lv.project.checklist.every((i) => (p.ticks[lv.project.key] ?? []).includes(i))

/**
 * Pure. How an example is drawn. A text whose every line is two columns
 * split by a run of spaces is a table, read row by row; anything else is
 * kept exactly as written, never wrapped, so a drawing keeps its shape.
 */
export type ExampleView =
  | { kind: 'text'; text: string }
  | { kind: 'table'; head: [string, string]; rows: [string, string][] }
  | { kind: 'drawing'; text: string }

export function exampleView(e: { text: string; mono?: boolean }): ExampleView {
  if (!e.mono) return { kind: 'text', text: e.text }
  const lines = e.text.split('\n').filter((l) => l.trim())
  const cells = lines.map((l) => l.trim().split(/\s{2,}/))
  const twoCols = lines.length >= 2 && cells.every((c) => c.length === 2) && !/(-->|->|→|[│|┌└])/.test(e.text)
  if (twoCols) {
    const [head, ...rows] = cells as [string, string][]
    return { kind: 'table', head, rows }
  }
  return { kind: 'drawing', text: e.text }
}
