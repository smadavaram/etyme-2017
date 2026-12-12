/**
 * The free course's syllabus as the door publishes it, and every figure the
 * door says about the course (Sharath, 2026-12-02: the door tells the truth).
 *
 * Every number here is counted from the course data (`course()` in
 * lib/training/courses), never typed. The words around the numbers live in
 * `SYLLABUS_WORDS`, which holds no digit, and a test fails if it ever does.
 * The page and the download route both read `syllabusOf`, so the file a
 * visitor downloads is the list the page shows.
 *
 * Pure: no database, no request. Safe for a server page and a route.
 */
import type { CourseContent, Track } from '@/lib/training/courses/types'
import { OUTCOME_WORDS, HIGHER_LEVEL_OUTCOMES } from './course-door-page'

export interface SyllabusChapter { n: number; title: string; lessons: { n: number; title: string }[] }
export interface SyllabusLevel { title: string; chapters: SyllabusChapter[]; project: { title: string; checklist: string[] }; lessonCount: number }
export interface SyllabusTrack {
  key: string
  title: string
  goodAt: string[]
  levels: SyllabusLevel[]
  lessonCount: number
  exerciseCount: number
  chapterCount: number
  projectCount: number
}
export interface Syllabus { title: string; version: string; tracks: SyllabusTrack[] }

/** The words around the numbers. No digit may appear here. */
export const SYLLABUS_WORDS = {
  heading: 'The whole syllabus',
  download: 'Download the syllabus (text file)',
  /** The course's `goodAt` list is the first level's; the higher levels are said apart (item 23). */
  goodAt: OUTCOME_WORDS.firstLevel,
  project: 'Project',
  chapter: 'Chapter',
  lesson: 'lesson',
  lessons: 'lessons',
  exercise: 'exercise',
  exercises: 'exercises',
  level: 'level',
  levels: 'levels',
  chapterWord: 'chapter',
  chapters: 'chapters',
  projectWord: 'project',
  projects: 'projects',
  track: 'track',
  tracks: 'tracks',
  each: 'Each lesson ends with one exercise.',
  startTrack: 'Start this track',
} as const

/** Where the download is served, and the file name it is saved under. */
export const SYLLABUS_PATH = '/learnai/syllabus'
export const SYLLABUS_FILE = 'etyme-learn-ai-syllabus.md'

const W = SYLLABUS_WORDS
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function trackOf(t: Track): SyllabusTrack {
  let chapterNo = 0
  const levels: SyllabusLevel[] = t.levels.map((lv) => {
    const chapters = lv.chapters.map((ch) => ({
      n: ++chapterNo,
      title: ch.title,
      lessons: ch.lessons.map((l, i) => ({ n: i + 1, title: l.title })),
    }))
    return {
      title: lv.title,
      chapters,
      project: { title: lv.project.title, checklist: [...lv.project.checklist] },
      lessonCount: chapters.reduce((a, c) => a + c.lessons.length, 0),
    }
  })
  const lessons = t.levels.flatMap((lv) => lv.chapters.flatMap((ch) => ch.lessons))
  return {
    key: t.key,
    title: t.title,
    goodAt: [...t.goodAt],
    levels,
    lessonCount: lessons.length,
    // A lesson carries one exercise; one with no choices is not an exercise.
    exerciseCount: lessons.filter((l) => l.exercise && l.exercise.choices.length >= 2).length,
    chapterCount: chapterNo,
    projectCount: t.levels.filter((lv) => lv.project && lv.project.checklist.length > 0).length,
  }
}

/**
 * Pure. The course's title as a public page says it: the generic title,
 * never the firm label after a dash ("— Tapin onboarding"). A firm's name
 * stays on that firm's own site and records (Pax, Phase 5 ruling e).
 */
export function publicCourseTitle(title: string): string {
  return title.split(/\s+[—–-]\s+/)[0].trim()
}

/** Pure. Whether a track holds both the Medium and the Complex level, so the door may say what they teach. */
export function hasHigherLevels(t: SyllabusTrack): boolean {
  const titles = t.levels.map((lv) => lv.title)
  return titles.includes('Medium') && titles.includes('Complex')
}

/** Pure. The syllabus, read from the course data. Placeholder tracks are left out: they teach nothing yet. */
export function syllabusOf(c: CourseContent): Syllabus {
  return { title: publicCourseTitle(c.title), version: c.version, tracks: c.tracks.filter((t) => !t.placeholder).map(trackOf) }
}

/** Pure. The one line of counts said under a track's title. */
export function trackFigures(t: SyllabusTrack): string {
  return [
    count(t.levels.length, W.level, W.levels),
    count(t.chapterCount, W.chapterWord, W.chapters),
    count(t.lessonCount, W.lesson, W.lessons),
    count(t.exerciseCount, W.exercise, W.exercises),
    count(t.projectCount, W.projectWord, W.projects),
  ].join(' · ')
}

/** Pure. The counts said under a level's title. */
export function levelFigures(lv: SyllabusLevel): string {
  return [count(lv.chapters.length, W.chapterWord, W.chapters), count(lv.lessonCount, W.lesson, W.lessons), count(lv.project.checklist.length ? 1 : 0, W.projectWord, W.projects)].join(' · ')
}

/** Pure. The line said over the whole syllabus. */
export function courseFigures(s: Syllabus): string {
  return count(s.tracks.length, W.track, W.tracks)
}

/**
 * Pure. The downloadable file: the same tracks, levels, chapters, lessons and
 * projects the page lists, as plain Markdown that prints as it reads.
 */
export function syllabusText(s: Syllabus): string {
  const out: string[] = [`# ${s.title}`, '', `${W.heading}. Version: ${s.version}. ${courseFigures(s)}. ${W.each}`, '']
  for (const t of s.tracks) {
    out.push(`## ${t.title}`, '', trackFigures(t), '', `${W.goodAt}:`, ...t.goodAt.map((g) => `- ${g}`), '')
    if (hasHigherLevels(t)) out.push(`${OUTCOME_WORDS.higherLevels}:`, ...HIGHER_LEVEL_OUTCOMES.map((o) => `- ${o.line}`), '')
    for (const lv of t.levels) {
      out.push(`### ${lv.title}`, '', levelFigures(lv), '')
      for (const ch of lv.chapters) {
        out.push(`${W.chapter} ${ch.n}. ${ch.title}`, ...ch.lessons.map((l) => `  ${l.n}. ${l.title}`), '')
      }
      out.push(`${W.project}: ${lv.project.title}`, ...lv.project.checklist.map((x) => `- [ ] ${x}`), '')
    }
  }
  return out.join('\n')
}
