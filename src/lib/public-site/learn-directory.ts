import type { CourseContent, Track } from '@/lib/training/courses/types'
import { trackMinutes, threeHourMinutes, advancedMinutes, aboutTime, THREE_HOUR_LEVELS, ADVANCED_LABEL } from '@/lib/training/courses/duration'
import { OPENING_CARDS } from '@/lib/training/courses/opening'
import { LEARN_WORDS } from './learn-tiles'
import { COURSE_TENANT_SLUG } from './course-door-page'

/**
 * /learnai as a course directory (Sharath, 2026-12-07: "this should be
 * directory page"; the layout is the approved "LearnAI Marketplace"
 * prototype). Real courses only: every card, count and minute below is read
 * from the course data. The prototype's example trainings, creators,
 * learner counts, ratings and prices are not drawn: nothing exists for them
 * on the record yet. No rating is shown until a real review exists, and no
 * learner count is shown at all (none is read from the record here).
 */

export type Audience = 'Worker' | 'Recruiter' | 'Fresher' | 'Kid' | 'Founder'

export interface DirectoryPath { key: string; label: string; line: string; minutes: string; startPath: string }

export interface DirectoryCourse {
  key: string
  title: string
  /** The locked "Free." half of a headline, drawn in its own color; empty when the title stands alone. */
  free: string
  badge: string
  line: string
  audiences: Audience[]
  facts: { value: string; label: string }[]
  paths: DirectoryPath[]
  /** Where "Start" leads once signed in: a /learn path on the course's own site. */
  startPath: string
  /** Searchable words: title, line and topics, so the box filters real courses only. */
  words: string
}

export const DIRECTORY_WORDS = {
  heading: 'Learn AI by doing',
  lead: 'Free courses. Workbook lessons, projects a person grades, a completion on your record.',
  search: 'Search courses',
  all: 'All',
  shelf: 'Courses',
  start: 'Start',
  continue: 'Continue',
  signIn: 'Starting a course needs sign-in. The list is open to everyone.',
  none: 'No course matches yet.',
  trust: [
    { title: 'A completion you can check', line: 'Every lesson done and every project passed, graded by a person.' },
    { title: 'Real reviews only', line: 'Only people who finished can review, and only with their yes to show it.' },
    { title: 'A path to work, if you want it', line: 'Finish, then choose to join a firm. Shown only with your consent.' },
  ],
} as const

export const AUDIENCES: Audience[] = ['Worker', 'Recruiter', 'Fresher', 'Kid', 'Founder']

/** Which door answer each AI track serves (the "What are you?" answers). */
const TRACK_AUDIENCE: Record<string, Audience[]> = {
  'kids': ['Kid'],
  'entry': ['Fresher', 'Recruiter'],
  'non-it': ['Worker'],
  'it-upgrade': ['Worker'],
}

export const lessonCount = (t: Track): number => t.levels.reduce((n, lv) => n + lv.chapters.reduce((m, c) => m + c.lessons.length, 0), 0)
const learnPath = (key: string): string => `/learn/${COURSE_TENANT_SLUG}/${key}`

/** The cards, in shelf order: the free flagship first, then every other real course. */
export function directoryCourses(c: CourseContent, founder: Track | null): DirectoryCourse[] {
  const tracks = c.tracks.filter((t) => !t.placeholder)
  const live = new Set(OPENING_CARDS.filter((o) => o.live).map((o) => o.track))
  const shown = tracks.filter((t) => live.has(t.key))
  const threeMax = Math.max(...shown.map(threeHourMinutes))
  const paths: DirectoryPath[] = shown.map((t) => {
    const card = OPENING_CARDS.find((o) => o.track === t.key)!
    return {
      key: t.key, label: card.label, line: card.line,
      minutes: `Levels 1–${THREE_HOUR_LEVELS} · ${aboutTime(threeHourMinutes(t))} · ${ADVANCED_LABEL.toLowerCase()} ${aboutTime(advancedMinutes(t))}`,
      startPath: learnPath(t.key),
    }
  })
  const flagship: DirectoryCourse = {
    key: 'ai-from-zero',
    title: LEARN_WORDS.headline,
    free: LEARN_WORDS.free,
    badge: 'Free · Start here',
    line: 'Pick the path that fits you. Each starts from zero.',
    audiences: Array.from(new Set(shown.flatMap((t) => TRACK_AUDIENCE[t.key] ?? []))),
    facts: [
      { value: String(shown.length), label: 'paths' },
      { value: aboutTime(threeMax).replace('about ', ''), label: `levels 1–${THREE_HOUR_LEVELS}, longest path` },
      { value: String(Math.max(...shown.map((t) => t.levels.length))), label: 'graded projects per path' },
    ],
    paths,
    startPath: paths[0]?.startPath ?? learnPath(''),
    words: [LEARN_WORDS.headline, ...shown.map((t) => t.title), ...paths.map((p) => `${p.label} ${p.line}`), 'llms agents tools rag data prompts'].join(' ').toLowerCase(),
  }
  const out = [flagship]
  if (founder) {
    out.push({
      key: founder.key,
      title: founder.title,
      free: '',
      badge: 'Free',
      line: 'Plan a one-person agency in a workbook, then set up its portal.',
      audiences: ['Founder'],
      facts: [
        { value: String(lessonCount(founder)), label: 'lessons' },
        { value: String(founder.levels.length), label: 'graded projects' },
        { value: aboutTime(trackMinutes(founder)).replace('about ', ''), label: 'in all' },
      ],
      paths: [],
      startPath: learnPath(founder.key),
      words: [founder.title, ...founder.goodAt, 'founder agency business portal'].join(' ').toLowerCase(),
    })
  }
  return out
}

/** Pure. The cards a visitor sees for a chip and a search. */
export function filterCourses(cards: DirectoryCourse[], audience: Audience | null, q: string): DirectoryCourse[] {
  const needle = q.trim().toLowerCase()
  return cards.filter((c) => (!audience || c.audiences.includes(audience)) && (!needle || c.words.includes(needle)))
}
