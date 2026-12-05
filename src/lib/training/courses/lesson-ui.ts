import type { Track } from './types'
import { recapKey } from './structure'

/**
 * Pure. What the lesson screen draws for each control (decision 158, items
 * 4 to 7). No database, no browser: the screen reads these and nothing else.
 */

/** A choice is idle, or picked and right, or picked and wrong. Only the picked one changes. */
export type ChoiceState = 'idle' | 'right' | 'wrong'
export const choiceState = (picked: number | null, n: number, pickedIsRight: boolean | null): ChoiceState =>
  picked !== n || pickedIsRight == null ? 'idle' : pickedIsRight ? 'right' : 'wrong'

/** Every state says itself in an icon and a word, never in color alone. */
export const CHOICE_MARK: Record<ChoiceState, { icon: string; word: string }> = {
  idle: { icon: '○', word: '' },
  right: { icon: '✓', word: 'Your answer: right' },
  wrong: { icon: '✗', word: 'Your answer: not right' },
}

/** Run reads Run, then Checking while it checks, then Checked until the text changes. */
export type RunState = 'idle' | 'busy' | 'done'
export const RUN_LABEL: Record<RunState, { icon: string; word: string }> = {
  idle: { icon: '▶', word: 'Run' },
  busy: { icon: '…', word: 'Checking' },
  done: { icon: '✓', word: 'Checked' },
}
/** What the result area says before the first Run: a plain line, never an empty tinted box. */
export const TRY_IT_WAITING = 'Your result shows here after you press Run.'

/** One chapter in the sidebar: its pages, one recap, and whether it starts open. */
export interface SideChapter { key: string; title: string; open: boolean; lessons: { key: string; title: string }[]; recap: string }
export interface SideLevel { key: string; title: string; chapters: SideChapter[]; project: { key: string; title: string } }

/**
 * The sidebar of a track. The chapter holding the page being read starts
 * open and the rest closed; each chapter carries exactly one recap.
 */
export function sidebarOf(track: Track, currentKey: string): SideLevel[] {
  return track.levels.map((lv) => ({
    key: lv.key,
    title: lv.title,
    project: { key: lv.project.key, title: lv.project.title },
    chapters: lv.chapters.map((ch) => ({
      key: ch.key,
      title: ch.title,
      recap: recapKey(ch),
      open: currentKey === recapKey(ch) || ch.lessons.some((l) => l.key === currentKey),
      lessons: ch.lessons.map((l) => ({ key: l.key, title: l.title })),
    })),
  }))
}

/**
 * A drawing read line by line, so it reflows at any width. Each line keeps
 * its indent as a hanging indent, and wraps between words, never inside one.
 */
export function drawingLines(text: string): { indent: number; text: string }[] {
  return text.split('\n').map((line) => {
    const indent = line.length - line.trimStart().length
    return { indent, text: line.trim() }
  })
}
