import { describe, it, expect } from 'vitest'
import { NON_IT_SIMPLE as LEVEL, NON_IT_GOOD_AT, NON_IT_SIMPLE_GLOSSARY, NON_IT_SIMPLE_TRY_SAMPLES } from '@/lib/training/courses/non-it-simple'
import { ENTRY_LEVEL_SIMPLE, ENTRY_LEVEL_GOOD_AT } from '@/lib/training/courses/entry-level-simple'
import { IT_UPGRADE_SIMPLE, IT_UPGRADE_GOOD_AT } from '@/lib/training/courses/it-upgrade-simple'
import { trackOf, lessonsOf, COURSES, VERSION } from '@/lib/training/courses/index'
import { lessonGaps, termGaps, foundationGaps, mentionsPrice, videoSlotWords } from '@/lib/training/courses/shape'
import { OPENING_CARDS, routeFor } from '@/lib/training/courses/opening'
import { evaluateTryIt, checkExercise } from '@/lib/training/courses/try-it'
import type { Lesson, Track } from '@/lib/training/courses/types'
import { britishSpellings, wordsNobodyUses } from '@/lib/positioning'

const lessons: Lesson[] = LEVEL.chapters.flatMap((c) => c.lessons)
const itLessons: Lesson[] = IT_UPGRADE_SIMPLE.chapters.flatMap((c) => c.lessons)
const entryLessons: Lesson[] = ENTRY_LEVEL_SIMPLE.chapters.flatMap((c) => c.lessons)
const asTrack: Track = { key: 'non-it', title: 'Non-IT', goodAt: NON_IT_GOOD_AT, levels: [LEVEL] }

const proseOf = (l: Lesson): string[] => [
  l.title, l.intro, ...(l.example.mono ? [] : [l.example.text]), l.tryIt.prompt, l.tryIt.expected,
  ...l.tryIt.rules.map((r) => r.says), l.exercise.question, ...l.exercise.choices, l.exercise.reason,
]
const allOf = (l: Lesson): string => [...proseOf(l), l.example.text, l.tryIt.starter].join('\n')
const sentences = (text: string): string[] => text.split(/(?<=[.?!]|[.?!]”)\s+/).map((s) => s.trim()).filter(Boolean)
const says = (term: string) => new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?\\b`, 'i')
const everyWord = [...NON_IT_GOOD_AT, LEVEL.project.title, ...LEVEL.project.checklist, ...LEVEL.chapters.map((c) => c.title), ...lessons.map(allOf)].join('\n')
const SAID: Record<string, RegExp> = { approval: /\bapprov/i, reply: /\brepl(y|ies|ied)\b/i, 'routine step': /\broutine\b/i }
const BUILT_LATER = ['rule', 'lookup', 'chunk', 'citation', 'ledger', 'placeholder', 'permission', 'MCP']

describe('Non-IT, the Simple level: its shape', () => {
  it('has three chapters, numbered one to three, each with at least three lessons', () => {
    expect(LEVEL.key).toBe('simple')
    expect(LEVEL.chapters.map((c) => c.key.slice(0, 9))).toEqual(['nonit-ch1', 'nonit-ch2', 'nonit-ch3'])
    for (const c of LEVEL.chapters) expect(c.lessons.length, c.title).toBeGreaterThanOrEqual(3)
  })
  it('every lesson has an intro, an example, a try-it with checks and an exercise with a one-line reason', () => {
    expect(lessonGaps(asTrack)).toEqual([])
  })
  it('no two lessons share a key, and every key says Non-IT level one', () => {
    const keys = lessons.map((l) => l.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const k of keys) expect(k).toMatch(/^nonit-1-[123]-\d$/)
  })
  it('the level closes with one hands-on project, ticked as a checklist', () => {
    expect(LEVEL.project.checklist.length).toBeGreaterThanOrEqual(6)
    expect(new Set(LEVEL.project.checklist).size).toBe(LEVEL.project.checklist.length)
  })
  it('every lesson works without a video, and shows no video slot until one exists', () => {
    for (const l of lessons) expect(videoSlotWords(l.video), l.key).toBeNull()
  })
  it('the track opens with what you will be good at, each line starting with a plain verb', () => {
    for (const g of NON_IT_GOOD_AT) expect(g, g).toMatch(/^(Explain|File|Write|Find|Say|Check|Read|Plan) /)
    expect(trackOf('non-it')!.goodAt).toEqual(NON_IT_GOOD_AT)
  })
  it('the Non-IT card routes to this track and its first lesson opens first', () => {
    expect(routeFor('tapin', 'non-it')).toBe('/learn/tapin/non-it')
    const track = trackOf('non-it')!
    expect(track.levels[0]).toBe(LEVEL)
    expect(lessonsOf(track)[0].lesson.key).toBe('nonit-1-1-1')
  })
  it('adding the Non-IT track leaves the IT — Upgrade and Entry Level tracks as they were', () => {
    expect(trackOf('it-upgrade')!.levels[0]).toBe(IT_UPGRADE_SIMPLE)
    expect(lessonsOf(trackOf('it-upgrade')!)[0].lesson.key).toBe('it-1-1-1')
    expect(trackOf('entry')!.levels[0]).toBe(ENTRY_LEVEL_SIMPLE)
    expect(lessonsOf(trackOf('entry')!)[0].lesson.key).toBe('entry-1-1-1')
  })
})

describe('Non-IT, the Simple level: one new idea a step', () => {
  it('every lesson builds exactly one term, in the glossary’s order', () => {
    for (const l of lessons) expect(l.introduces.length, l.key).toBe(1)
    expect(lessons.map((l) => l.introduces[0])).toEqual([...NON_IT_SIMPLE_GLOSSARY])
  })
  it('no lesson declares a term before the step that builds it', () => {
    expect(termGaps(asTrack)).toEqual([])
  })
  it('no lesson’s words say a glossary term before the lesson that builds it', () => {
    const found: string[] = []
    lessons.forEach((l, i) => {
      for (const later of NON_IT_SIMPLE_GLOSSARY.slice(i + 1)) if ((SAID[later] ?? says(later)).test(allOf(l))) found.push(`${l.key} says "${later}" early`)
    })
    expect(found).toEqual([])
  })
  it('the lesson that builds a term says the term', () => {
    lessons.forEach((l) => expect((SAID[l.introduces[0]] ?? says(l.introduces[0])).test(l.intro), l.key).toBe(true))
  })
  it('the level never says a term that a later level builds', () => {
    expect(BUILT_LATER.filter((t) => says(t).test(everyWord))).toEqual([])
  })
  it('Agent, Skill and Agentic are taught before use in the Non-IT track', () => {
    const chapterOf = (t: string) => LEVEL.chapters.findIndex((c) => c.lessons.some((l) => l.introduces.includes(t)))
    expect(['agent', 'skill', 'agentic'].map(chapterOf)).toEqual([0, 1, 2])
    expect(LEVEL.chapters.map((c) => c.lessons[c.lessons.length - 1].introduces[0])).toEqual(['agent', 'skill', 'agentic'])
    expect(foundationGaps(trackOf('non-it')!)).toEqual([])
  })
  it('agent is taught as a helper that does not just answer: it does steps, looks things up, uses tools and finishes a small job', () => {
    const l = lessons.find((x) => x.introduces[0] === 'agent')!
    for (const w of ['helper', 'does not just answer', 'does steps for you', 'looks things up', 'uses tools', 'finishes a small job']) expect(l.intro, w).toContain(w)
  })
  it('skill is taught as one job the agent knows how to do well, written down as steps, like a recipe card, and more skills mean more jobs', () => {
    const l = lessons.find((x) => x.introduces[0] === 'skill')!
    for (const w of ['one job the agent knows how to do well', 'written down as steps', 'recipe card', 'More skills mean more jobs']) expect(l.intro, w).toContain(w)
  })
  it('agentic is taught as working step by step toward a goal and checking as you go: a whole task, not just one answer', () => {
    const l = lessons.find((x) => x.introduces[0] === 'agentic')!
    for (const w of ['step by step toward a goal', 'checking as you go', 'how an agent works', 'a whole task, not just one answer']) expect(l.intro, w).toContain(w)
  })
  it('the level teaches the first module’s ideas: an agent works in a loop, five parts, one agent first, memory is built, and the window has a limit', () => {
    const intro = (t: string) => lessons.find((x) => x.introduces[0] === t)!.intro
    expect(intro('agent')).toMatch(/picks a step.*reads what happened.*picks again/)
    expect(intro('five parts')).toMatch(/Reading.*Deciding.*Acting.*Remembering.*Passing on/)
    expect(intro('multi-agent')).toMatch(/^Start with one agent/)
    expect(intro('memory')).toMatch(/does not happen by itself/)
    expect(intro('context window')).toMatch(/budget/)
  })
})

describe('Non-IT, the Simple level: try it and the exercise', () => {
  it('every try-it has a sample its checks accept and a sample they refuse', () => {
    expect(Object.keys(NON_IT_SIMPLE_TRY_SAMPLES).sort()).toEqual(lessons.map((l) => l.key).sort())
    for (const l of lessons) {
      const s = NON_IT_SIMPLE_TRY_SAMPLES[l.key]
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

describe('Non-IT, the Simple level: the words and our own examples', () => {
  it('no sentence a learner reads is longer than twenty-five words', () => {
    const prose = [...NON_IT_GOOD_AT, LEVEL.project.title, ...LEVEL.project.checklist, ...lessons.flatMap(proseOf)]
    expect(prose.flatMap(sentences).filter((s) => s.split(/\s+/).length > 25)).toEqual([])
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
  it('every example is at Maple Mart, and Grace, who runs fresh produce, is in the level’s examples', () => {
    for (const l of lessons) expect(l.example.text, l.key).toMatch(/Maple Mart/)
    expect(lessons.filter((l) => /\bGrace\b/.test(l.example.text)).length).toBeGreaterThanOrEqual(lessons.length / 2)
  })
  it('the Non-IT track has its own examples, not the IT or Entry Level tracks’', () => {
    const itLines = new Set(itLessons.flatMap((l) => l.example.text.split('\n')).map((s) => s.trim().toLowerCase()).filter((s) => s.length > 12))
    const shared = lessons.flatMap((l) => l.example.text.split('\n').map((s) => s.trim().toLowerCase()).filter((s) => itLines.has(s)).map((s) => `${l.key}: ${s}`))
    expect(shared).toEqual([])
    lessons.forEach((l, i) => { expect(l.intro, l.key).not.toBe(itLessons[i]?.intro); expect(l.exercise.question, l.key).not.toBe(itLessons[i]?.exercise.question) })
    // The IT track's own scenarios stay the IT track's.
    expect(everyWord).not.toMatch(/\b(milk|dairy|eggs?|cartons?|till notes?|holiday weekend)\b/i)
    expect(NON_IT_GOOD_AT).not.toEqual(IT_UPGRADE_GOOD_AT)
    const entryLines = new Set(entryLessons.flatMap((l) => l.example.text.split('\n')).map((s) => s.trim().toLowerCase()).filter((s) => s.length > 12))
    const sharedEntry = lessons.flatMap((l) => l.example.text.split('\n').map((s) => s.trim().toLowerCase()).filter((s) => entryLines.has(s)).map((s) => `${l.key}: ${s}`))
    expect(sharedEntry).toEqual([])
    lessons.forEach((l, i) => { expect(l.intro, l.key).not.toBe(entryLessons[i]?.intro); expect(l.exercise.question, l.key).not.toBe(entryLessons[i]?.exercise.question) })
    // The Entry Level track's own scenarios stay the Entry Level track's.
    expect(everyWord).not.toMatch(/\b(Nia|Sam|Rosa|cake|scarf|lunch break|shift list|first week)\b/i)
    expect(NON_IT_GOOD_AT).not.toEqual(ENTRY_LEVEL_GOOD_AT)
    // Never the scenarios the course was drawn from.
    expect(everyWord).not.toMatch(/\b(refunds?|broken order|support tickets?|supplier briefing|handyman|CVs?)\b/i)
  })
  it('the level carries the course version stamp, Version: Dec 2026', () => {
    expect(VERSION).toBe('Version: Dec 2026')
    expect(`Version: ${COURSES.find((c) => c.tracks.some((t) => t.levels.includes(LEVEL)))!.version}`).toBe(VERSION)
  })
})

describe('Non-IT, the Simple level: the agreed limits', () => {
  it('no Non-IT Simple lesson names MCP', () => {
    for (const l of lessons) expect(allOf(l), l.key).not.toMatch(/\bMCP\b|model context protocol/i)
    expect(everyWord).not.toMatch(/\bMCP\b/)
  })
  it('only one Maple Mart agent places orders, in every Non-IT lesson', () => {
    for (const { lesson: l } of lessonsOf(trackOf('non-it')!)) {
      const text = allOf(l)
      for (const line of text.split('\n')) if (/\borders?\b/i.test(line) && /\bagent\b/i.test(line)) expect(line, l.key).toMatch(/order agent/)
      expect(text, l.key).not.toMatch(/stock agent[^.\n]*\b(orders|places)\b/)
      expect(text, l.key).not.toMatch(/\bagent \d +orders\b/)
    }
    const ex = lessons.find((l) => l.introduces[0] === 'multi-agent')!.example.text
    expect(ex).toMatch(/the order agent +is the only agent that places orders/)
    expect(ex).toMatch(/the stock agent +counts the fruit crates, and only counts/)
  })
  it('the Non-IT card is live, its track being complete', () => {
    expect(OPENING_CARDS.find((c) => c.track === 'non-it')!.live).toBe(true)
  })
})
