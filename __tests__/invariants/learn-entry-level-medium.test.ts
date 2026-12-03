import { describe, it, expect } from 'vitest'
import { ENTRY_LEVEL_MEDIUM as LEVEL, ENTRY_MEDIUM_BUILDS_ON, ENTRY_MEDIUM_GLOSSARY, ENTRY_MEDIUM_TRY_SAMPLES } from '@/lib/training/courses/entry-level-medium'
import { ENTRY_LEVEL_SIMPLE, ENTRY_SIMPLE_GLOSSARY } from '@/lib/training/courses/entry-level-simple'
import { IT_UPGRADE_MEDIUM } from '@/lib/training/courses/it-upgrade-medium'
import { IT_UPGRADE_SIMPLE } from '@/lib/training/courses/it-upgrade-simple'
import { trackOf, lessonsOf, COURSES, VERSION } from '@/lib/training/courses/index'
import { lessonGaps, termGaps, foundationGaps, mentionsPrice, videoSlotWords } from '@/lib/training/courses/shape'
import { OPENING_CARDS } from '@/lib/training/courses/opening'
import { evaluateTryIt, checkExercise } from '@/lib/training/courses/try-it'
import type { Lesson, Track } from '@/lib/training/courses/types'
import { britishSpellings, wordsNobodyUses } from '@/lib/positioning'

const lessons: Lesson[] = LEVEL.chapters.flatMap((c) => c.lessons)
const itLessons: Lesson[] = IT_UPGRADE_MEDIUM.chapters.flatMap((c) => c.lessons)
const asTrack: Track = { key: 'entry', title: 'Entry Level', goodAt: [], levels: [LEVEL] }

const proseOf = (l: Lesson): string[] => [
  l.title, l.intro, ...(l.example.mono ? [] : [l.example.text]), l.tryIt.prompt, l.tryIt.expected,
  ...l.tryIt.rules.map((r) => r.says), l.exercise.question, ...l.exercise.choices, l.exercise.reason,
]
const allOf = (l: Lesson): string => [...proseOf(l), l.example.text, l.tryIt.starter].join('\n')
const sentences = (text: string): string[] => text.split(/(?<=[.?!]|[.?!]”)\s+/).map((s) => s.trim()).filter(Boolean)
const says = (term: string) => new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?\\b`, 'i')
const everyWord = [LEVEL.project.title, ...LEVEL.project.checklist, ...LEVEL.chapters.map((c) => c.title), ...lessons.map(allOf)].join('\n')
const BUILT_LATER = ['lookup', 'chunk', 'citation', 'ledger', 'placeholder', 'MCP']

describe('Entry Level, the Medium level: its shape', () => {
  it('has three chapters, numbered four to six, each with at least three lessons', () => {
    expect(LEVEL.key).toBe('medium')
    expect(LEVEL.chapters.map((c) => c.key.slice(0, 9))).toEqual(['entry-ch4', 'entry-ch5', 'entry-ch6'])
    for (const c of LEVEL.chapters) expect(c.lessons.length, c.title).toBeGreaterThanOrEqual(3)
  })
  it('every lesson has an intro, an example, a try-it with checks and an exercise with at least three choices', () => {
    expect(lessonGaps(asTrack)).toEqual([])
    for (const l of lessons) expect(l.exercise.choices.length, l.key).toBeGreaterThanOrEqual(3)
  })
  it('no two lessons share a key, and every key says entry level two', () => {
    const keys = lessons.map((l) => l.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const k of keys) expect(k).toMatch(/^entry-2-[456]-\d$/)
  })
  it('the level closes with one hands-on project, ticked as a checklist', () => {
    expect(LEVEL.project.checklist.length).toBeGreaterThanOrEqual(6)
    expect(new Set(LEVEL.project.checklist).size).toBe(LEVEL.project.checklist.length)
    expect(LEVEL.project.checklist.join('\n')).toMatch(/needs neither/)
  })
  it('every lesson works without a video, and shows no video slot until one exists', () => {
    for (const l of lessons) expect(videoSlotWords(l.video), l.key).toBeNull()
  })
  it('the Entry Level track reads Simple then Medium, and the card is live', () => {
    const track = trackOf('entry')!
    expect(track.levels.slice(0, 2)).toEqual([ENTRY_LEVEL_SIMPLE, LEVEL])
    expect(lessonsOf(track)[0].lesson.key).toBe('entry-1-1-1')
    expect(lessonsOf(track)[ENTRY_SIMPLE_GLOSSARY.length].lesson.key).toBe('entry-2-4-1')
    expect(OPENING_CARDS.find((c) => c.track === 'entry')!.live).toBe(true)
  })
  it('adding the Medium level leaves the IT — Upgrade track as it was', () => {
    const it = trackOf('it-upgrade')!
    expect(it.levels[0]).toBe(IT_UPGRADE_SIMPLE)
    expect(it.levels[1]).toBe(IT_UPGRADE_MEDIUM)
  })
})

describe('Entry Level, the Medium level: one new idea a step', () => {
  it('every lesson builds exactly one term, in the glossary’s order', () => {
    for (const l of lessons) expect(l.introduces.length, l.key).toBe(1)
    expect(lessons.map((l) => l.introduces[0])).toEqual([...ENTRY_MEDIUM_GLOSSARY])
  })
  it('no Entry Level Medium lesson uses a term before the step that builds it', () => {
    expect(termGaps(trackOf('entry')!)).toEqual([])
    const found: string[] = []
    lessons.forEach((l, i) => {
      for (const later of ENTRY_MEDIUM_GLOSSARY.slice(i + 1)) if (says(later).test(allOf(l))) found.push(`${l.key} says "${later}" early`)
    })
    expect(found).toEqual([])
  })
  it('a lesson says the term it builds, and declares every earlier term of this level its words use', () => {
    const gaps: string[] = []
    lessons.forEach((l, i) => {
      if (!says(l.introduces[0]).test(l.intro)) gaps.push(`${l.key} never says "${l.introduces[0]}"`)
      for (const earlier of ENTRY_MEDIUM_GLOSSARY.slice(0, i)) if (says(earlier).test(allOf(l)) && !l.uses.includes(earlier)) gaps.push(`${l.key} says "${earlier}" and does not declare it`)
    })
    expect(gaps).toEqual([])
  })
  it('Agent, Skill and Agentic stay built in the Simple level, and this level uses them without building them again', () => {
    for (const t of ['agent', 'skill', 'agentic']) expect(ENTRY_MEDIUM_GLOSSARY, t).not.toContain(t)
    for (const t of ENTRY_MEDIUM_BUILDS_ON) expect(ENTRY_SIMPLE_GLOSSARY, t).toContain(t)
    for (const t of ENTRY_MEDIUM_GLOSSARY) expect(ENTRY_SIMPLE_GLOSSARY, t).not.toContain(t)
    expect(foundationGaps(trackOf('entry')!)).toEqual([])
  })
  it('the level goes from one agent to a system: the tool call first, then connecting and know-how, then who does what and the gateway, with the token last', () => {
    expect(lessons[0].introduces).toEqual(['tool call'])
    expect(LEVEL.chapters[1].lessons.map((l) => l.introduces[0])).toContain('connection server')
    expect(LEVEL.chapters[2].lessons.map((l) => l.introduces[0])).toContain('AI gateway')
    expect(lessons[lessons.length - 1].introduces).toEqual(['token'])
  })
  it('the level teaches the second module’s ideas: three parts of a description, three checks, a same-key retry, a skill opened when needed, a fixed rule wins, set fields, and five places to look', () => {
    const intro = (t: string) => lessons.find((x) => x.introduces[0] === t)!
    expect(intro('tool description').intro).toMatch(/three parts: a name, what the tool does and when to use it, and what to put in it/)
    expect(intro('rule').intro).toMatch(/right shape.*allowed.*sensible/)
    expect(intro('retry key').intro).toMatch(/same retry key/)
    expect(intro('retry key').intro).toMatch(/after three, pass it to a person/)
    expect(intro('permission').intro).toMatch(/does not decide what the helper may do/)
    expect(intro('progressive disclosure').intro).toMatch(/may need neither/)
    expect(intro('must-not list').intro).toMatch(/fixed rule wins any clash/)
    expect(intro('system map').intro).toMatch(/not by people’s job titles/)
    expect(intro('handoff').intro).toMatch(/never guessed/)
    expect(intro('trace').exercise.question).toMatch(/An order fails at Maple Mart/)
    expect(intro('token').exercise.question).not.toMatch(/order fails/)
    expect(intro('AI gateway').intro).toMatch(/single point of failure/)
  })
  it('no Entry Level Medium lesson names MCP, and the level never says a term the Complex level builds', () => {
    for (const l of lessons) expect(allOf(l), l.key).not.toMatch(/\bMCP\b|model context protocol/i)
    expect(BUILT_LATER.filter((t) => says(t).test(everyWord))).toEqual([])
  })
})

describe('Entry Level, the Medium level: try it and the exercise', () => {
  it('every try-it has a sample its checks accept and a sample they refuse', () => {
    expect(Object.keys(ENTRY_MEDIUM_TRY_SAMPLES).sort()).toEqual(lessons.map((l) => l.key).sort())
    for (const l of lessons) {
      const s = ENTRY_MEDIUM_TRY_SAMPLES[l.key]
      const right = evaluateTryIt(l, s.right)
      expect(right.passed, `${l.key}: ${JSON.stringify(right.lines)}`).toBe(true)
      expect(right.output, l.key).toBe(l.tryIt.expected)
      expect(evaluateTryIt(l, s.wrong).passed, l.key).toBe(false)
    }
  })
  it('no try-it is passed by the text it starts with, or by an empty box', () => {
    for (const l of lessons) {
      expect(evaluateTryIt(l, '').passed, l.key).toBe(false)
      if (l.tryIt.starter.trim()) expect(evaluateTryIt(l, l.tryIt.starter).passed, l.key).toBe(false)
    }
  })
  it('every exercise has exactly one right answer, and every wrong answer gets the one-line reason', () => {
    for (const l of lessons) {
      expect(new Set(l.exercise.choices).size, l.key).toBe(l.exercise.choices.length)
      l.exercise.choices.forEach((_, i) => expect(checkExercise(l, i).right, `${l.key} ${i}`).toBe(i === l.exercise.correctIndex))
      expect(sentences(l.exercise.reason).length, l.key).toBe(1)
    }
  })
})

describe('Entry Level, the Medium level: the words and our own examples', () => {
  it('no sentence a learner reads is longer than twenty-five words, and an intro is five sentences at most', () => {
    const prose = [LEVEL.project.title, ...LEVEL.project.checklist, ...LEVEL.chapters.map((c) => c.title), ...lessons.flatMap(proseOf)]
    expect(prose.flatMap(sentences).filter((s) => s.split(/\s+/).length > 25)).toEqual([])
    expect(lessons.filter((l) => sentences(l.intro).length > 5).map((l) => l.key)).toEqual([])
  })
  it('the level says no price, no real firm’s name, neither of the two words nobody uses, and no British spelling', () => {
    expect(mentionsPrice(everyWord)).toBe(false)
    expect(wordsNobodyUses(everyWord)).toEqual([])
    expect(britishSpellings(everyWord)).toEqual([])
    expect(everyWord.match(/\b(?:Inc|LLC|Ltd|Corp)\b/g) ?? []).toEqual([])
    expect(everyWord).not.toMatch(/\bTapin (trains|places|teaches)\b|\bfounder\b|\bEtyme’s own\b/i)
  })
  it('no lesson names a source, creator, video or transcript', () => {
    for (const l of lessons) expect(allOf(l), l.key).not.toMatch(/\b(source|creator|video|transcript|segment|channel)s?\b/i)
  })
  it('every example is at Maple Mart, and Nia, the newcomer, is in the level’s examples', () => {
    for (const l of lessons) expect(l.example.text, l.key).toMatch(/Maple Mart/)
    expect(lessons.filter((l) => /\bNia\b/.test(allOf(l))).length).toBeGreaterThanOrEqual(5)
  })
  it('the Entry Level Medium level has its own examples, not the IT track’s', () => {
    const itLines = new Set(itLessons.flatMap((l) => l.example.text.split('\n')).map((s) => s.trim().toLowerCase()).filter((s) => s.length > 12))
    const shared = lessons.flatMap((l) => l.example.text.split('\n').map((s) => s.trim().toLowerCase()).filter((s) => itLines.has(s)).map((s) => `${l.key}: ${s}`))
    expect(shared).toEqual([])
    lessons.forEach((l, i) => { expect(l.intro, l.key).not.toBe(itLessons[i]?.intro); expect(l.exercise.question, l.key).not.toBe(itLessons[i]?.exercise.question) })
    expect(everyWord).not.toMatch(/\b(milk|dairy|eggs?|cartons?|bread|bakery|farm shop|till notes?|holiday weekend|place_order|MM-0412)\b/i)
    // The module's own scenario stays its own.
    expect(everyWord).not.toMatch(/\brefunds?\b|\bwarranty\b/i)
  })
  it('the level carries the course version stamp, Version: Dec 2026', () => {
    expect(VERSION).toBe('Version: Dec 2026')
    expect(`Version: ${COURSES.find((c) => c.tracks.some((t) => t.levels.includes(LEVEL)))!.version}`).toBe(VERSION)
  })
})

describe('Entry Level: Maple Mart’s facts hold in every lesson', () => {
  const everyEntryLesson = lessonsOf(trackOf('entry')!).map((f) => f.lesson)
  it('only one Maple Mart agent places orders, in every Entry Level lesson', () => {
    for (const l of everyEntryLesson) {
      const text = allOf(l)
      expect(text, l.key).not.toMatch(/stock agent[^.\n]*(\borders\b|send_order \(|may call send_order|holds send_order)/)
      expect(text, l.key).not.toMatch(/\bagent \d +orders\b/)
      expect(text, l.key).not.toMatch(/(stock|notice|news|shift)[^.\n]*\b(holds?|may call)\b[^.\n]*send_order/)
    }
    const byKey = (k: string) => lessons.find((l) => l.key === k)!
    expect(byKey('entry-2-5-3').example.text).toMatch(/order agent +count_shelf, send_order/)
    expect(byKey('entry-2-6-2').example.text).toMatch(/order agent +the only agent that may call send_order/)
    expect(byKey('entry-2-6-2').example.text).toMatch(/stock agent +counts the shelves, and only counts/)
  })
})
