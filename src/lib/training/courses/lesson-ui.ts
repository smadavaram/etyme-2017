import type { Chapter, Level, Track } from './types'
import { recapKey, wrapKey } from './structure'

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
  done: { icon: '↻', word: 'Run again' },
}
/** What the result area says before the first Run: a plain line, never an empty tinted box. */
export const TRY_IT_WAITING = 'Your result shows here after you press Run.'
/** Over the result lines: each line is a check on her answer, marked ✓ or ✗, never a verdict that contradicts itself. */
export const TRY_CHECKS = 'What we check in your answer:'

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

/** The look a track's pages carry (item 10): read off the track's own flag, so one set of pages draws both. */
export const lookOf = (track: Track): 'friendly' | 'standard' => track.look ?? 'standard'

/** A chapter is done when every one of its lessons is done (item 13). A chapter with no lessons is never done. */
export const chapterDone = (done: readonly string[], ch: Chapter): boolean =>
  ch.lessons.length > 0 && ch.lessons.every((l) => done.includes(l.key))

/**
 * Whether finishing this lesson is the one that completes its chapter: the
 * chapter was not done before and is done after. It fires once, on that
 * lesson; a lesson already done, or one in another chapter, never fires it.
 */
export const finishesChapter = (doneBefore: readonly string[], lessonKey: string, ch: Chapter): boolean =>
  ch.lessons.some((l) => l.key === lessonKey) && !chapterDone(doneBefore, ch) && chapterDone([...doneBefore, lessonKey], ch)

/** The calm line the learner reads when a chapter is done. Words only: no animation beyond a fade, which reduced motion turns off. */
export const chapterDoneSays = (n: number, ch: Chapter): string =>
  `Chapter ${n} done: ${ch.title}. You finished all ${ch.lessons.length} lessons.`

/** What a project page says (item 11), read off the level: nothing here is invented beyond the level's own words. */
export interface ProjectBrief {
  title: string
  builds: string
  steps: string[]
  done: string
  place: string
  next: { key: string; label: string }
}

export function projectBrief(track: Track, level: Level): ProjectBrief {
  const n = level.chapters.length
  const items = level.project.checklist.length
  return {
    title: level.project.title,
    builds: `You build one piece of work: ${lowerFirst(level.project.title)}. It uses what the ${n} chapters of the ${level.title} level taught: ${level.chapters.map((c) => c.title).join('; ')}.`,
    steps: level.project.checklist,
    done: `Done looks like: all ${items} steps answered in your own words, submitted, and a passing grade a person confirmed.`,
    place: `This project closes the ${level.title} level, after its ${n} chapters. The level wrap-up comes next.`,
    next: { key: wrapKey(track, level), label: `Next: the ${level.title} level wrap-up` },
  }
}

const lowerFirst = (s: string): string => (s ? s[0].toLowerCase() + s.slice(1) : s)

/** A chapter as the sidebar names it (item 19): its number across the whole track, then its title. */
export const chapterLabel = (n: number, title: string): string => `${n}. ${title}`

/**
 * A lesson's number inside its chapter (item 19). A bridge lesson carries
 * the learner across a jump between levels and teaches no new term, so it is
 * not numbered: the lessons after it count from 1, which is the number their
 * own keys carry (kids-2-4-1 is lesson 1 of chapter 4). Null for a bridge.
 */
export function lessonNumber(ch: Chapter, lessonKey: string): { n: number; of: number } | null {
  const numbered = ch.lessons.filter((l) => l.kind !== 'bridge')
  const i = numbered.findIndex((l) => l.key === lessonKey)
  return i < 0 ? null : { n: i + 1, of: numbered.length }
}

/**
 * What a project page says happens to the work (item 18). No review path
 * reaches a level project today: a mentor approves learning paths, not
 * project work. So the page says so, plainly, and promises nothing more.
 */
export const PROJECT_HONEST = {
  signedIn: 'Answer each step from your own work, then submit it. An agent drafts a grade, and a person confirms it. The project counts once a person confirms a passing grade.',
  visitor: 'Sign in to submit this project. An agent drafts a grade, and a person confirms it. The project counts once a person confirms a passing grade.',
} as const

/**
 * Whether a project step may be ticked yet (P-006). A step is tied to one
 * chapter of its level, and it opens only once every lesson of that chapter
 * is done, read from the same `done` list the chapter-done line reads. A
 * locked step names the chapter by its number across the whole track, the
 * number the sidebar shows. Nothing here grades the work.
 */
export type StepLock = { open: true } | { open: false; chapter: number; says: string }

export function projectStepLock(track: Track, level: Level, stepIndex: number, done: readonly string[]): StepLock {
  const ci = level.project.stepChapters[stepIndex]
  const ch = level.chapters[ci]
  if (!ch) return { open: false, chapter: 0, says: 'This step is not tied to a chapter yet' }
  if (chapterDone(done, ch)) return { open: true }
  const before = track.levels.slice(0, track.levels.indexOf(level)).reduce((n, lv) => n + lv.chapters.length, 0)
  const n = before + ci + 1
  return { open: false, chapter: n, says: `Finish Chapter ${n} first` }
}

/**
 * The one gate a tick passes, on the screen and at the route alike. Taking a
 * tick off is always allowed; putting one on needs the step's chapter done.
 * An item that is not a step of the named project is refused.
 */
export function mayTick(track: Track, projectKey: string, item: string, on: boolean, done: readonly string[]): boolean {
  const level = track.levels.find((lv) => lv.project.key === projectKey)
  if (!level) return false
  const i = level.project.checklist.indexOf(item)
  if (i < 0) return false
  return !on || projectStepLock(track, level, i, done).open
}
