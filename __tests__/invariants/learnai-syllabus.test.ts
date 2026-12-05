/**
 * The /learnai door tells the truth (Sharath, 2026-12-02): every figure it
 * says is counted from the course data, the whole syllabus is on the page
 * and in a file a visitor can download, and the signed-out walk from the
 * door to lesson one is checked step by step.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { course, lessonsOf } from '@/lib/training/courses/index'
import type { CourseContent } from '@/lib/training/courses/types'
import { mentionsPrice } from '@/lib/training/courses/shape'
import { OPENING_CARDS } from '@/lib/training/courses/opening'
import {
  syllabusOf, hasHigherLevels, syllabusText, trackFigures, levelFigures, courseFigures, SYLLABUS_WORDS, SYLLABUS_PATH, SYLLABUS_FILE,
} from '@/lib/public-site/syllabus'
import { LEARN_WORDS, LEARN_TILES, countWord } from '@/lib/public-site/learn-tiles'
import { DOOR_WORDS, DOOR_ANSWERS, CONSENT_LINE, GUARDIAN_LINE, OUTCOME_WORDS, HIGHER_LEVEL_OUTCOMES } from '@/lib/public-site/course-door-page'
import { CONSENT_WORDS } from '@/lib/public-site/course-door'
import { HOME_LEARNAI_WORDS } from '@/lib/public-site/home-learnai-words'
import { walkDoorToLesson, type PageGet } from '@/lib/public-site/door-to-lesson'
import { GET as downloadSyllabus } from '@/app/(site)/learnai/syllabus/route'

const ROOT = process.cwd()
const read = (f: string) => readFileSync(join(ROOT, f), 'utf8')
const PAGE = 'src/app/(site)/learnai/page.tsx'
const FORM = 'src/app/(site)/learnai/door-form.tsx'

/**
 * The one figure on the door not counted from the course data: the owner's
 * own headline, "AI from Zero in 3 Hours" (record 133). The course data
 * holds no time per lesson, so the three hours cannot be computed; it is
 * reported to the owner as a claim the data does not hold, never hidden.
 */
const OWNERS_HEADLINE = /AI from Zero in 3 Hours/g

/** Every quoted string and every piece of JSX text in a source file, comments and imports removed. */
function wordsIn(src: string): string[] {
  const code = src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/^import[\s\S]*?from\s+'[^']+'\s*$/gm, '')
  const quoted = [...code.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)].map((m) => m[1] ?? m[2] ?? m[3] ?? '')
  // JSX text, with every {expression} taken out first so text beside one is read too.
  let bare = code
  for (let i = 0; i < 4; i++) bare = bare.replace(/\{[^{}]*\}/g, ' ')
  const jsx = [...bare.matchAll(/>([^<>]+)</g)].map((m) => m[1].trim()).filter(Boolean)
  return [...quoted, ...jsx]
    // Machine strings a visitor never reads: class names, addresses, keys, media queries.
    .filter((w) => !/^[\w\-./@#:?=&%]*$/.test(w) && !/^\(prefers-/.test(w))
}

const typedWords = (): string[] => [
  ...Object.values(LEARN_WORDS),
  ...LEARN_TILES.flatMap((t) => [t.name, t.line]),
  ...Object.values(DOOR_WORDS),
  ...DOOR_ANSWERS.flatMap((a) => [a.label, a.line, a.track]),
  CONSENT_LINE, GUARDIAN_LINE,
  ...Object.values(OUTCOME_WORDS),
  ...HIGHER_LEVEL_OUTCOMES.map((o) => o.line),
  ...Object.values(SYLLABUS_WORDS),
  // The home page's LearnAI section (2026-12-02); its JSX text is read in home-learnai.test.ts.
  ...Object.values(HOME_LEARNAI_WORDS),
  ...wordsIn(read(PAGE)),
  ...wordsIn(read(FORM)),
]

/** A small course whose every count is different, so a typed number could not pass by luck. */
function fakeCourse(): CourseContent {
  const real = course()
  const t = real.tracks[0]
  const lv0 = t.levels[0]
  return {
    ...real,
    tracks: [{
      ...t,
      levels: [
        { ...lv0, chapters: [{ ...lv0.chapters[0], lessons: lv0.chapters[0].lessons.slice(0, 5) }] },
        { ...t.levels[1], chapters: t.levels[1].chapters.slice(0, 2).map((c) => ({ ...c, lessons: c.lessons.slice(0, 4) })) },
      ],
    }],
  }
}

describe('the /learnai door: every figure is counted from the course data', () => {
  it('no digit is typed into the door’s words, except the owner’s headline, which is reported as a claim the data does not hold', () => {
    const offenders = typedWords()
      .map((w) => w.replace(OWNERS_HEADLINE, ''))
      .filter((w) => /\d/.test(w))
    expect(offenders).toEqual([])
  })

  it('the syllabus words hold no digit, so every number in the syllabus is put there by a count', () => {
    expect(Object.values(SYLLABUS_WORDS).join(' ')).not.toMatch(/\d/)
  })

  it('each track’s lessons, exercises, chapters, levels and projects are the counts of the course data', () => {
    for (const t of course().tracks) {
      const s = syllabusOf(course()).tracks.find((x) => x.key === t.key)!
      const lessons = lessonsOf(t)
      expect(s.lessonCount, t.title).toBe(lessons.length)
      expect(s.exerciseCount, t.title).toBe(lessons.filter((l) => l.lesson.exercise.choices.length >= 2).length)
      expect(s.chapterCount, t.title).toBe(t.levels.reduce((a, lv) => a + lv.chapters.length, 0))
      expect(s.projectCount, t.title).toBe(t.levels.length)
      expect(trackFigures(s)).toBe(
        `${t.levels.length} levels · ${s.chapterCount} chapters · ${lessons.length} lessons · ${s.exerciseCount} exercises · ${t.levels.length} projects`,
      )
    }
  })

  it('when the course data changes, every figure on the door changes with it', () => {
    const syl = syllabusOf(fakeCourse())
    expect(courseFigures(syl)).toBe('1 track')
    expect(trackFigures(syl.tracks[0])).toBe('2 levels · 3 chapters · 13 lessons · 13 exercises · 2 projects')
    expect(levelFigures(syl.tracks[0].levels[0])).toBe('1 chapter · 5 lessons · 1 project')
    expect(levelFigures(syl.tracks[0].levels[1])).toBe('2 chapters · 8 lessons · 1 project')
  })

  it('the count of topics in the Learn section’s opening line is the number of tiles', () => {
    expect(LEARN_WORDS.lede.startsWith(`${countWord(LEARN_TILES.length)} topics`)).toBe(true)
  })

  it('a track with placeholder content is left out of the syllabus, so the door never lists what is not written', () => {
    const real = course()
    const c = { ...real, tracks: real.tracks.map((t, i) => (i === 0 ? { ...t, placeholder: true } : t)) }
    expect(syllabusOf(c).tracks.map((t) => t.key)).not.toContain(real.tracks[0].key)
  })
})

describe('the /learnai door: the whole syllabus, on the page and as a download', () => {
  it('the page draws the syllabus from the course data and links to the download', () => {
    const src = read(PAGE)
    expect(src).toContain('syllabusOf(course())')
    expect(src).toContain('href={SYLLABUS_PATH}')
    expect(SYLLABUS_PATH).toBe('/learnai/syllabus')
  })

  it('the page lists every track, level, chapter and project, and a live track links to its own page', () => {
    const src = read(PAGE)
    for (const needle of ['syl.tracks.map', 't.levels.map', 'lv.chapters.map', 'lv.project.title', 'entry.live.includes(t.key)']) {
      expect(src, needle).toContain(needle)
    }
  })

  it('the download serves every track, level, chapter, lesson and project the page lists', async () => {
    const r = downloadSyllabus()
    expect(r.status).toBe(200)
    expect(r.headers.get('content-type')).toMatch(/text\/markdown/)
    expect(r.headers.get('content-disposition')).toContain(SYLLABUS_FILE)
    const text = await r.text()
    const syl = syllabusOf(course())
    expect(text).toBe(syllabusText(syl))
    for (const t of syl.tracks) {
      expect(text, t.title).toContain(`## ${t.title}`)
      expect(text).toContain(trackFigures(t))
      for (const lv of t.levels) {
        expect(text, lv.title).toContain(`### ${lv.title}`)
        expect(text).toContain(`Project: ${lv.project.title}`)
        for (const ch of lv.chapters) {
          expect(text, ch.title).toContain(`Chapter ${ch.n}. ${ch.title}`)
          for (const l of ch.lessons) expect(text, l.title).toContain(`${l.n}. ${l.title}`)
        }
      }
    }
  })

  it('every track the door can send somebody to is in the syllabus', () => {
    const keys = syllabusOf(course()).tracks.map((t) => t.key)
    for (const c of OPENING_CARDS.filter((x) => x.live)) expect(keys).toContain(c.track)
  })

  it('the syllabus names no price, no pitch and no join the bench', () => {
    const text = syllabusText(syllabusOf(course()))
    expect(mentionsPrice(text)).toBe(false)
    expect(text).not.toMatch(/join the bench|sign up now|buy\b|\$\s?\d/i)
    expect(read(PAGE)).not.toMatch(/join the bench/i)
  })

  it('under the syllabus the page says the same consent words the lead route checks, unchanged', () => {
    expect(CONSENT_LINE).toBe(CONSENT_WORDS)
    expect(read(PAGE)).toContain('{CONSENT_LINE}')
  })
})

// ── The signed-out walk from the door to lesson one ──────────────────

const ORIGIN = 'https://door.example'
const firstOf = (key: string) => lessonsOf(course().tracks.find((t) => t.key === key)!)[0].lesson
const live = OPENING_CARDS.filter((c) => c.live).map((c) => c.track)
/** The first lesson of each level after the first: where "Where are you starting?" can send her. */
const levelFirsts = (key: string) => {
  const t = course().tracks.find((x) => x.key === key)!
  return t.levels.slice(1).map((lv) => lv.chapters[0].lessons[0])
}

function site(over: Partial<Record<string, { status: number; text: string }>> = {}): { get: PageGet; seen: { url: string; init: unknown }[] } {
  const pages: Record<string, { status: number; text: string }> = {
    [`${ORIGIN}/learnai`]: { status: 200, text: live.map((k) => `<a href="/learn/tapin/${k}">x</a>`).join('') },
  }
  for (const k of live) {
    pages[`${ORIGIN}/learn/tapin/${k}`] = { status: 200, text: `<a href="/learn/tapin/${k}/${firstOf(k).key}">Start</a>` }
    pages[`${ORIGIN}/learn/tapin/${k}/${firstOf(k).key}`] = { status: 200, text: `<h1>${firstOf(k).title.replace(/&/g, '&amp;').replace(/'/g, '&#x27;').replace(/"/g, '&quot;')}</h1>` }
    for (const lv of levelFirsts(k)) pages[`${ORIGIN}/learn/tapin/${k}/${lv.key}`] = { status: 200, text: `<h1>${lv.title}</h1>` }
  }
  Object.assign(pages, over)
  const seen: { url: string; init: unknown }[] = []
  const get = (async (url: string, init?: unknown) => {
    seen.push({ url, init })
    return pages[url] ?? { status: 404, text: 'not found' }
  }) as PageGet
  return { get, seen }
}

describe('the watchdog’s door-to-lesson check', () => {
  it('a signed-out visitor reaching lesson one of every live track reads as passing', async () => {
    const w = await walkDoorToLesson(site().get, ORIGIN, '/learn/tapin')
    expect(w.ok, w.says).toBe(true)
    expect(w.steps.filter((s) => s.step === 'lesson' && s.ok).length).toBe(live.length)
  })

  it('a door that does not answer fails at the door step and goes no further', async () => {
    const w = await walkDoorToLesson(site({ [`${ORIGIN}/learnai`]: { status: 500, text: '' } }).get, ORIGIN, '/learn/tapin')
    expect(w.ok).toBe(false)
    expect(w.steps).toHaveLength(1)
    expect(w.steps[0]).toMatchObject({ step: 'door', ok: false })
    expect(w.says).toContain('answered 500')
  })

  it('a door that cannot link to a track fails at the door step for that track, in a sentence', async () => {
    const w = await walkDoorToLesson(site({ [`${ORIGIN}/learnai`]: { status: 200, text: '<p>switched off</p>' } }).get, ORIGIN, '/learn/tapin')
    expect(w.ok).toBe(false)
    expect(w.steps.filter((s) => s.step === 'door' && !s.ok).map((s) => s.track)).toEqual(live)
    expect(w.says).toContain('does not link to the')
  })

  it('a track page that is not found fails at the track step', async () => {
    const k = live[0]
    const w = await walkDoorToLesson(site({ [`${ORIGIN}/learn/tapin/${k}`]: { status: 404, text: '' } }).get, ORIGIN, '/learn/tapin')
    expect(w.ok).toBe(false)
    expect(w.steps.find((s) => s.track === k && !s.ok)).toMatchObject({ step: 'track' })
  })

  it('a first lesson that does not render its title fails at the lesson step', async () => {
    const k = live[0]
    const w = await walkDoorToLesson(site({ [`${ORIGIN}/learn/tapin/${k}/${firstOf(k).key}`]: { status: 200, text: '<p>Something went wrong</p>' } }).get, ORIGIN, '/learn/tapin')
    expect(w.ok).toBe(false)
    expect(w.steps.find((s) => s.track === k && !s.ok)).toMatchObject({ step: 'lesson' })
  })

  it('a level the starting check can place her at, whose first lesson does not open, fails at the level step', async () => {
    const k = live[0]
    const lv = levelFirsts(k)[0]
    const w = await walkDoorToLesson(site({ [`${ORIGIN}/learn/tapin/${k}/${lv.key}`]: { status: 404, text: '' } }).get, ORIGIN, '/learn/tapin')
    expect(w.ok).toBe(false)
    expect(w.steps.find((s) => s.track === k && !s.ok)).toMatchObject({ step: 'level' })
  })

  it('a page that throws is reported as not answering rather than breaking the report', async () => {
    const w = await walkDoorToLesson(async () => { throw new Error('timed out') }, ORIGIN, '/learn/tapin')
    expect(w.ok).toBe(false)
    expect(w.says).toContain('did not answer: timed out')
  })

  it('the check only reads pages: it sends no body, no cookie and no form', async () => {
    const s = site()
    await walkDoorToLesson(s.get, ORIGIN, '/learn/tapin')
    expect(s.seen.every((x) => x.init === undefined)).toBe(true)
    const route = read('src/app/api/market/course-door/check/route.ts').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(route).not.toMatch(/method:\s*'POST'|cookie|prisma|headers:\s*\{/i)
    expect(route).toContain('export async function GET')
    expect(route).not.toMatch(/export async function (POST|PUT|PATCH|DELETE)/)
  })

  it('on etyme.com, where the course is on the course firm’s own address, the walk follows the absolute link', async () => {
    const base = 'https://tapin.etyme.example/learn'
    const k = live[0]
    const pages = {
      [`${ORIGIN}/learnai`]: { status: 200, text: `<a href="${base}/${k}">x</a>` },
      [`${base}/${k}`]: { status: 200, text: `<a href="/learn/tapin/${k}/${firstOf(k).key}">s</a>` },
      [`https://tapin.etyme.example/learn/tapin/${k}/${firstOf(k).key}`]: { status: 200, text: firstOf(k).title },
    }
    const w = await walkDoorToLesson(async (u) => pages[u] ?? { status: 404, text: '' }, ORIGIN, base)
    expect(w.steps.find((s) => s.track === k && s.step === 'lesson')).toMatchObject({ ok: true })
  })
})

/**
 * Course QA round 1, item 23: the door described a worker who uses a
 * chatbot, while the Medium and Complex levels teach specifying, governing
 * and running an agent system. Each line the door says about those levels
 * must be taught, in that level's own titles, on every track it is said for.
 */
const TAUGHT_BY: Record<string, RegExp[]> = {
  'Describe a tool so an agent can use it, and check every call before it runs': [/tool/i, /check/i],
  'Write down what each agent may do alone and what it must never do': [/must not do|never to do|dos and don/i],
  'Pass work between agents on set fields, and read the record of every step': [/set fields|on a form|boxes to fill/i, /every step|what happened/i],
  'Send every model call through one door and count what each call costs': [/door|gateway/i, /spend|paying|token limit/i],
  'Give an agent the right facts to stand on before it answers': [/stand on|right facts/i],
  'Explain where a model’s habits come from, and what it takes to run one': [/habits|behavior|learns/i, /run/i],
  'Test that a system of agents works, and keeps working week after week': [/keeps working|week after week|still work/i],
}

function titlesOf(lv: { title: string; chapters: { title: string; lessons: { title: string }[] }[]; project: { title: string } }): string {
  return [lv.title, lv.project.title, ...lv.chapters.flatMap((c) => [c.title, ...c.lessons.map((l) => l.title)])].join(' | ')
}

describe('the /learnai door says what the higher levels really teach', () => {
  it('the door says the higher levels teach specifying, governing and running an agent system', () => {
    expect(OUTCOME_WORDS.higherLevels).toMatch(/specify, govern and run a system of agents/)
  })

  it('the course’s own list is labeled as the first level’s, never as the whole course’s outcome', () => {
    expect(SYLLABUS_WORDS.goodAt).toBe(OUTCOME_WORDS.firstLevel)
    expect(SYLLABUS_WORDS.goodAt).not.toBe('What you will be good at')
  })

  it('every live track holds a Medium and a Complex level, so the higher-level lines are said for each', () => {
    for (const t of syllabusOf(course()).tracks) expect(hasHigherLevels(t), t.title).toBe(true)
  })

  it('every line the door says about a higher level is taught in that level’s own titles, on every track', () => {
    for (const o of HIGHER_LEVEL_OUTCOMES) {
      const proofs = TAUGHT_BY[o.line]
      expect(proofs, o.line).toBeDefined()
      for (const t of course().tracks.filter((x) => !x.placeholder)) {
        const lv = t.levels.find((l) => l.title === o.level)!
        expect(lv, `${t.title} has no ${o.level} level`).toBeDefined()
        for (const re of proofs) expect(titlesOf(lv), `${t.title} ${o.level}: ${o.line}`).toMatch(re)
      }
    }
  })

  it('a track without the Medium and Complex levels is never told it will learn them', () => {
    const syl = syllabusOf(fakeCourse())
    expect(hasHigherLevels(syl.tracks[0])).toBe(false)
    expect(syllabusText(syl)).not.toContain(OUTCOME_WORDS.higherLevels)
  })

  it('the page and the download both say the higher-level lines under the first level’s list', () => {
    expect(read(PAGE)).toContain('HIGHER_LEVEL_OUTCOMES.map')
    const text = syllabusText(syllabusOf(course()))
    for (const o of HIGHER_LEVEL_OUTCOMES) expect(text).toContain(`- ${o.line}`)
  })

  it('the higher-level lines never sell the course as a chatbot skill', () => {
    for (const o of HIGHER_LEVEL_OUTCOMES) expect(o.line).not.toMatch(/chatbot/i)
  })
})
