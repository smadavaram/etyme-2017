import { describe, it, expect } from 'vitest'
import { IT_UPGRADE_MEDIUM as LEVEL, MEDIUM_BUILDS_ON, MEDIUM_GLOSSARY, MEDIUM_TRY_SAMPLES, MEDIUM_PICTURES } from '@/lib/training/courses/it-upgrade-medium'
import { lessonGaps, termGaps, mentionsPrice, videoSlotWords } from '@/lib/training/courses/shape'
import { evaluateTryIt, checkExercise } from '@/lib/training/courses/try-it'
import type { Lesson, Track } from '@/lib/training/courses/types'
import { COURSES, VERSION } from '@/lib/training/courses/index'

const lessons: Lesson[] = LEVEL.chapters.flatMap((c) => c.lessons)
const asTrack: Track = { key: 'it-upgrade', title: 'IT — Upgrade', goodAt: [], levels: [LEVEL] }

/** What a learner reads as sentences on one lesson; the monospace example is lines, not prose. */
const proseOf = (l: Lesson): string[] => [
  l.title, l.intro, ...(l.example.mono ? [] : [l.example.text]), l.tryIt.prompt, l.tryIt.expected,
  ...l.tryIt.rules.map((r) => r.says), l.exercise.question, ...l.exercise.choices, l.exercise.reason,
]
const allOf = (l: Lesson): string => [...proseOf(l), l.example.text, l.tryIt.starter].join('\n')
const sentences = (text: string): string[] => text.split(/(?<=[.?!])\s+/).map((s) => s.trim()).filter(Boolean)
const says = (term: string) => new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?\\b`, 'i')

describe('IT — Upgrade, the Medium level: its shape', () => {
  it('has three chapters, numbered four to six, each with lessons', () => {
    expect(LEVEL.key).toBe('medium')
    expect(LEVEL.chapters.map((c) => c.key.slice(0, 6))).toEqual(['it-ch4', 'it-ch5', 'it-ch6'])
    for (const c of LEVEL.chapters) expect(c.lessons.length, c.title).toBeGreaterThanOrEqual(3)
  })
  it('every lesson has an intro, an example, a try-it with rules and an exercise with a one-line reason', () => {
    expect(lessonGaps(asTrack)).toEqual([])
    for (const l of lessons) {
      expect(l.exercise.choices.length, l.key).toBeGreaterThanOrEqual(3)
      expect(l.tryIt.prompt.trim(), l.key).not.toBe('')
    }
  })
  it('no two lessons share a key, and every key says level two', () => {
    const keys = lessons.map((l) => l.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const k of keys) expect(k).toMatch(/^it-2-[456]-\d$/)
  })
  it('the level closes with one hands-on project, ticked as a checklist', () => {
    expect(LEVEL.project.checklist.length).toBeGreaterThanOrEqual(6)
    expect(new Set(LEVEL.project.checklist).size).toBe(LEVEL.project.checklist.length)
  })
  it('every lesson works without a video, and shows no video slot until one exists', () => {
    for (const l of lessons) expect(videoSlotWords(l.video), l.key).toBeNull()
  })
})

describe('IT — Upgrade, the Medium level: one new idea a step, in glossary order', () => {
  it('every lesson builds exactly one term, and the terms are built in the glossary’s order', () => {
    for (const l of lessons) expect(l.introduces.length, l.key).toBe(1)
    expect(lessons.map((l) => l.introduces[0])).toEqual([...MEDIUM_GLOSSARY])
  })
  it('no lesson declares a term before the step that builds it, counting what the Simple level built', () => {
    const simple: Lesson = { ...lessons[0], key: 'simple-stands-in', introduces: [...MEDIUM_BUILDS_ON], uses: [] }
    const track: Track = { ...asTrack, levels: [{ ...LEVEL, chapters: [{ key: 'simple', title: 'Simple', lessons: [simple] }, ...LEVEL.chapters] }] }
    expect(termGaps(track)).toEqual([])
  })
  it('no lesson’s words say a glossary term before the lesson that builds it', () => {
    const found: string[] = []
    lessons.forEach((l, i) => {
      for (const later of MEDIUM_GLOSSARY.slice(i + 1)) if (says(later).test(allOf(l))) found.push(`${l.key} says "${later}" early`)
    })
    expect(found).toEqual([])
  })
  it('a lesson says the term it builds, and declares every earlier term its words use', () => {
    const gaps: string[] = []
    lessons.forEach((l, i) => {
      if (!says(l.introduces[0]).test(l.intro)) gaps.push(`${l.key} never says "${l.introduces[0]}"`)
      for (const earlier of MEDIUM_GLOSSARY.slice(0, i)) {
        if (says(earlier).test(allOf(l)) && !l.uses.includes(earlier)) gaps.push(`${l.key} says "${earlier}" and does not declare it`)
      }
    })
    expect(gaps).toEqual([])
  })
  it('the level goes from one agent to a system: the tool call first, then connecting and know-how, then who owns what and the gateway, with the token last', () => {
    expect(lessons[0].introduces).toEqual(['tool call'])
    expect(LEVEL.chapters[1].lessons.map((l) => l.introduces[0])).toContain('connection server')
    expect(LEVEL.chapters[2].lessons.map((l) => l.introduces[0])).toContain('AI gateway')
    expect(lessons[lessons.length - 1].introduces).toEqual(['token'])
  })
  it('agent, skill and agentic are built in the Simple level, and this level uses them without building them again', () => {
    for (const t of ['agent', 'skill', 'agentic']) expect(MEDIUM_GLOSSARY, t).not.toContain(t)
    for (const t of ['agent', 'skill']) expect(MEDIUM_BUILDS_ON, t).toContain(t)
  })
  it('the level builds rule, permission and describe, never act, which the Complex level uses', () => {
    for (const t of ['rule', 'permission', 'describe, never act']) expect(MEDIUM_GLOSSARY, t).toContain(t)
  })
})

describe('IT — Upgrade, the Medium level: try it and the exercise', () => {
  it('every try-it has a sample its rules accept and a wrong answer they refuse', () => {
    expect(Object.keys(MEDIUM_TRY_SAMPLES).sort()).toEqual(lessons.map((l) => l.key).sort())
    for (const l of lessons) {
      const s = MEDIUM_TRY_SAMPLES[l.key]
      const right = evaluateTryIt(l, s.right)
      expect(right.passed, `${l.key} refuses: ${s.right}`).toBe(true)
      expect(right.output).toBe(l.tryIt.expected)
      const wrong = evaluateTryIt(l, s.wrong)
      expect(wrong.passed, `${l.key} accepts: ${s.wrong}`).toBe(false)
      expect(wrong.lines.some((x) => !x.ok && x.text.trim() !== '')).toBe(true)
    }
  })
  it('the text a try-it starts with does not pass before the learner has done anything', () => {
    for (const l of lessons) expect(evaluateTryIt(l, l.tryIt.starter).passed, l.key).toBe(false)
  })
  it('every exercise has one right answer, and a wrong pick reads the same one-line reason', () => {
    for (const l of lessons) {
      const picks = l.exercise.choices.map((_, n) => checkExercise(l, n))
      expect(picks.filter((p) => p.right).length, l.key).toBe(1)
      for (const p of picks) expect(p.reason).toBe(l.exercise.reason)
      expect(sentences(l.exercise.reason).length, l.key).toBe(1)
    }
  })
})

describe('IT — Upgrade, the Medium level: the words', () => {
  it('no sentence a learner reads is longer than twenty-five words', () => {
    const long: string[] = []
    for (const text of [...lessons.flatMap(proseOf), LEVEL.project.title, ...LEVEL.project.checklist, ...LEVEL.chapters.map((c) => c.title)]) {
      for (const s of sentences(text)) if (s.split(/\s+/).length > 25) long.push(s)
    }
    expect(long).toEqual([])
  })
  it('an intro is short: five sentences at most', () => {
    expect(lessons.filter((l) => sentences(l.intro).length > 5).map((l) => l.key)).toEqual([])
  })
  it('nothing says a price, and nothing uses the two words nobody uses or a British spelling', () => {
    const all = [...lessons.map(allOf), LEVEL.project.title, ...LEVEL.project.checklist, ...LEVEL.chapters.map((c) => c.title), ...Object.values(MEDIUM_PICTURES).flatMap((p) => [p.alt, p.svg])].join('\n')
    expect(mentionsPrice(all)).toBe(false)
    expect(all).not.toMatch(/\b(desk|program office)\b/i)
    expect(all).not.toMatch(/\b(programme|authoris|colour|centre|organis|recognis|licence)\w*/i)
  })
  it('a picture is original inline SVG with a sentence for a reader who cannot see it, and belongs to a lesson', () => {
    for (const [key, p] of Object.entries(MEDIUM_PICTURES)) {
      expect(lessons.some((l) => l.key === key), key).toBe(true)
      expect(p.svg).toMatch(/^<svg [^>]*role="img"/)
      expect(p.svg).not.toMatch(/<image|href=|<script|animate/i)
      expect(p.alt.trim().split(/\s+/).length).toBeGreaterThan(5)
    }
  })
})

describe('IT — Upgrade, the Medium level: the locked lesson format and our own example', () => {
  it('every Medium lesson has an intro, an Example, a Try it Yourself and an exercise with a right answer its rules accept and a wrong one they refuse', () => {
    for (const l of lessons) {
      expect(l.intro.trim(), l.key).not.toBe('')
      expect(l.example.text.trim(), l.key).not.toBe('')
      expect(l.tryIt.rules.length, l.key).toBeGreaterThan(0)
      expect(evaluateTryIt(l, MEDIUM_TRY_SAMPLES[l.key].right).passed, l.key).toBe(true)
      expect(evaluateTryIt(l, MEDIUM_TRY_SAMPLES[l.key].wrong).passed, l.key).toBe(false)
      expect(checkExercise(l, l.exercise.correctIndex).right, l.key).toBe(true)
      l.exercise.choices.forEach((_, i) => { if (i !== l.exercise.correctIndex) expect(checkExercise(l, i).right, `${l.key} choice ${i}`).toBe(false) })
    }
  })
  it('every example names Milo or Maple Mart', () => {
    for (const l of lessons) expect(l.example.text, l.key).toMatch(/\bMilo\b|Maple Mart/)
  })
  it('no Medium lesson names a source, creator, video or transcript', () => {
    for (const l of lessons) expect(allOf(l), l.key).not.toMatch(/\b(source|creator|video|transcript|segment|channel)s?\b/i)
  })
  it('no Medium lesson names a real company or product', () => {
    const all = [...lessons.map(allOf), ...LEVEL.project.checklist].join('\n')
    expect(all.match(/\b(?:Inc|LLC|Ltd|Corp)\b/g) ?? []).toEqual([])
  })
  it('every Medium lesson carries the course version stamp, Version: Dec 2026', () => {
    expect(VERSION).toBe('Version: Dec 2026')
    expect(`Version: ${COURSES.find((c) => c.tracks.some((t) => t.levels.includes(LEVEL)))!.version}`).toBe(VERSION)
  })
})

describe('IT — Upgrade, the Medium level: each example is a Maple Mart job of its own', () => {
  const byKey = (k: string): Lesson => lessons.find((l) => l.key === k)!
  const jobs: [string, string, RegExp[]][] = [
    ['it-2-4-1', 'the tool-call example is Milo’s agent ordering 12 cases of milk from the dairy', [/place_order\(item: milk, cases: 12, supplier: dairy\)/, /Maple Mart/]],
    ['it-2-4-2', 'the tool-description example sets a vague do_stuff beside a clear place_order for Maple Mart', [/do_stuff/, /use it when a shelf runs low/]],
    ['it-2-4-3', 'the three-checks example stops an order for 400 cases of milk on the values check', [/cases: 400/, /values .*stop/]],
    ['it-2-4-4', 'the propose-and-decide example is a 30-case bread order before a long weekend that waits for Milo’s yes', [/bread, cases: 30/, /long weekend/, /Milo says yes/]],
    ['it-2-4-5', 'the failed-tool example is a dairy timeout on order MM-0412, sent again with the same key so Milo gets 12 cases, not 24', [/MM-0412/, /12 cases, not 24/]],
    ['it-2-4-6', 'the trace example tells four causes of the milk never coming apart, with a Maple Mart trace line', [/The milk never came/, /blocked by check/, /Maple Mart trace line/]],
    ['it-2-5-1', 'the glue-code example is three Maple Mart apps wired by hand to four Maple Mart systems, twelve joins', [/till helper/, /loyalty card list/, /3 x 4 = 12/]],
    ['it-2-5-2', 'the shared-connection example is one stock server in front of Maple Mart’s stock sheet, then a bakery server every app finds with no new glue code', [/stock connection server/, /bakery’s order sheet/, /no new glue code/]],
    ['it-2-5-3', 'the permission example gives the weekly report helper check_stock only, and the order agent ordering up to 40 cases', [/weekly report helper +check_stock$/m, /1 to 40 cases/]],
    ['it-2-5-4', 'the context-rot example is sixty tool descriptions from six servers loaded before a bread reorder', [/60 tool descriptions from 6 servers/, /reorder the bread/]],
    ['it-2-5-5', 'the skill example is Maple Mart’s way of marking down bread near closing, never a party cake', [/markdown-bread/, /cake ordered for a party/, /6 pm/]],
    ['it-2-6-1', 'the must-not example is the order agent trying an unknown farm shop on a closed Sunday, with its must-not list and fixed rules apart from its steps', [/closed Sunday/, /farm shop/, /must-not/, /fixed rules/, /steps/]],
    ['it-2-6-2', 'the system-map example names the order agent as the only one that may call place_order', [/Maple Mart system map/, /only one that may call place_order/, /count in cases, never cartons/, /11 pm to 6 am/]],
    ['it-2-6-3', 'the handoff example passes 6 cases of eggs needed by Friday from the stock agent to the order agent', [/eggs/, /needed by +Friday/, /sent back, not guessed/]],
    ['it-2-6-4', 'the gateway example is Maple Mart before and after one shared door: three keys and three edits before, a receipt after', [/each holds its own key/, /three edits/, /receipt: app, model/]],
    ['it-2-6-5', 'the token example is one Tuesday’s counts, where three report requests outspend nine hundred till requests', [/900 requests +40,000 tokens/, /3 requests +120,000 tokens/, /only today’s changes/]],
  ]
  it('there is one example check here for every Medium lesson', () => {
    expect(jobs.map(([k]) => k).sort()).toEqual(lessons.map((l) => l.key).sort())
  })
  for (const [key, name, marks] of jobs) {
    it(name, () => {
      const l = byKey(key)
      expect(l.example.text, key).toMatch(/\bMilo\b|Maple Mart/)
      for (const m of marks) expect(l.example.text, `${key}: ${m}`).toMatch(m)
    })
  }
})


describe('IT — Upgrade, the Medium level: the fixes from the independent check', () => {
  const byKey = (k: string): Lesson => lessons.find((l) => l.key === k)!
  it('only one Maple Mart agent places orders, in every lesson', () => {
    for (const l of lessons) {
      const text = allOf(l)
      expect(text, l.key).not.toMatch(/stock agent[^.\n]*(orders|place_order \(|may call place_order)/)
      expect(text, l.key).not.toMatch(/stock agent +(dairy orders|check_stock, place_order)/)
    }
    expect(byKey('it-2-5-3').example.text).toMatch(/order agent +check_stock, place_order/)
    expect(byKey('it-2-6-2').example.text).toMatch(/order agent +the only one that may call place_order/)
    expect(byKey('it-2-6-1').intro).toMatch(/the order agent keeps place_order/)
  })
  it('the stock agent is never told it may not do what an earlier lesson let it do', () => {
    for (const l of lessons) expect(allOf(l), l.key).not.toMatch(/never places an order/)
  })
  it('the skill lesson says a small agent with one clear job may need neither a tool nor a skill', () => {
    const l = byKey('it-2-5-5')
    expect(allOf(l)).toMatch(/neither/)
    expect(LEVEL.project.checklist.join('\n')).toMatch(/needs neither/)
  })
  it('the skill lesson says a skill is written without a release and a server is software to run and secure', () => {
    const t = byKey('it-2-5-5').example.text
    expect(t).toMatch(/skill is written by the person who knows the job, with no new release/)
    expect(t).toMatch(/server is software Milo must run, update and keep secure/)
  })
  it('the must-not lesson keeps fixed rules apart from the steps and says a fixed rule wins a clash', () => {
    const l = byKey('it-2-6-1')
    expect(l.intro).toMatch(/fixed rules sit in their own list, apart from its working steps/)
    expect(l.intro).toMatch(/fixed rule wins any clash/)
    expect(l.exercise.choices[l.exercise.correctIndex]).toMatch(/fixed rule wins/)
    expect(LEVEL.project.checklist.join('\n')).toMatch(/fixed rules apart from the steps/)
  })
  it('no chapter six example repeats a three-agent drift, a shopper-only rule, a leaked test key or a runaway night', () => {
    const six = lessons.filter((l) => l.key.startsWith('it-2-6-')).map(allOf).join('\n')
    for (const m of [/week one/, /writes to shoppers/, /never to a shopper/, /test key/, /nobody can say which app/, /nightly budget/, /re-reading/, /check_delivery/])
      expect(six, String(m)).not.toMatch(m)
    expect(allOf(byKey('it-2-5-2'))).not.toMatch(/check_delivery/)
  })
})
