/**
 * The home page's one LearnAI section (Sharath's order of 2026-12-02,
 * phase 2.3, and Pax's rulings of the same day): the free course is the
 * page's lead offer, placed right after Ask Etyme.
 *
 * What it says, and where each part comes from:
 *   - the headline is the owner's, locked: "AI from Zero in 3 Hours. Free."
 *     (`LEARN_WORDS` in ./learn-tiles). It is the only digit typed here.
 *   - the ten topic tiles are the locked ones (`LEARN_TILES`).
 *   - every other figure is counted from the course data (`syllabusOf`).
 *   - "What are you?" offers the door's own four answers (`DOOR_ANSWERS`).
 *   - "Why now" is two reports, cited and never restated as Etyme's claim.
 *     Each line is "According to <title> (<publisher>, <date>), <figure>.",
 *     with the link. A paraphrase, attributed: the wording was not checked
 *     word for word against the reports, so it is never in quotation marks. Etyme claims no part in any of it.
 *
 * The words around the numbers hold no digit; a test fails if they do.
 * Pure: no database, no request.
 */
import type { Syllabus } from './syllabus'
import { APPROVED_CITATIONS } from '@/lib/positioning'

export const HOME_LEARNAI_ID = 'learnai'

export const HOME_LEARNAI_WORDS = {
  eyebrowStrong: 'The course',
  cta: 'See the course',
  countsLead: 'Counted from the course itself:',
  syllabusLink: 'Read the whole syllabus',
  syllabusDownload: 'Download the syllabus',
  askHeading: 'What are you?',
  askHint: 'Pick the closest one. It takes you to where you start.',
  whyHeading: 'Why now',
  whyLead: 'Two reports, each with its link. They are not Etyme’s figures.',
  readReport: 'Read the report',
  track: 'track', tracks: 'tracks',
  lesson: 'lesson', lessons: 'lessons',
  exercise: 'exercise', exercises: 'exercises',
  project: 'project', projects: 'projects',
} as const

export interface Citation {
  /** Exactly one of `APPROVED_CITATIONS`: the report's title, publisher and date. */
  source: string
  /** The figure, as an attributed paraphrase, never in quotation marks. */
  figure: string
  href: string
}

const [WEF, PWC] = APPROVED_CITATIONS
const WEF_HREF = 'https://www.weforum.org/publications/the-future-of-jobs-report-2025/'
const PWC_HREF = 'https://www.pwc.com/gx/en/news-room/press-releases/2025/ai-linked-to-a-fourfold-increase-in-productivity-growth.html'

/** Pax's ruling, 2026-12-02: these figures only, cited by name, never ours. */
export const CITATIONS: readonly Citation[] = [
  { source: WEF, figure: '70% of employers plan to hire people with new AI skills', href: WEF_HREF },
  { source: WEF, figure: '63% of employers name skill gaps as the top barrier to transformation', href: WEF_HREF },
  { source: WEF, figure: '85% of employers plan to prioritize upskilling their workforce', href: WEF_HREF },
  { source: PWC, figure: 'jobs that require AI skills carry an average 56% wage premium over similar jobs without them', href: PWC_HREF },
]

/** Pure. One citation as the page says it. */
export function citationLine(c: Citation): string {
  return `According to ${c.source}, ${c.figure}.`
}

const say = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Pure. The course's counts, every one read from the syllabus. */
export function homeCourseCounts(s: Syllabus): string {
  const W = HOME_LEARNAI_WORDS
  const lessons = s.tracks.reduce((a, t) => a + t.lessonCount, 0)
  const exercises = s.tracks.reduce((a, t) => a + t.exerciseCount, 0)
  const projects = s.tracks.reduce((a, t) => a + t.projectCount, 0)
  return [
    say(s.tracks.length, W.track, W.tracks),
    say(lessons, W.lesson, W.lessons),
    say(exercises, W.exercise, W.exercises),
    say(projects, W.project, W.projects),
  ].join(' · ')
}
