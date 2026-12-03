import { describe, it, expect } from 'vitest'
import { KIDS_SIMPLE as LEVEL, KIDS_GOOD_AT, KIDS_SIMPLE_GLOSSARY, KIDS_SIMPLE_TRY_SAMPLES } from '@/lib/training/courses/kids-simple'
import { IT_UPGRADE_SIMPLE } from '@/lib/training/courses/it-upgrade-simple'
import { ENTRY_LEVEL_SIMPLE } from '@/lib/training/courses/entry-level-simple'
import { NON_IT_SIMPLE } from '@/lib/training/courses/non-it-simple'
import { trackOf, lessonsOf, COURSES, VERSION } from '@/lib/training/courses/index'
import { lessonGaps, termGaps, foundationGaps, mentionsPrice, videoSlotWords, wordsOf } from '@/lib/training/courses/shape'
import { OPENING_CARDS, NOT_LIVE_YET, routeFor } from '@/lib/training/courses/opening'
import { evaluateTryIt, checkExercise } from '@/lib/training/courses/try-it'
import type { Lesson, Track } from '@/lib/training/courses/types'
import { britishSpellings, wordsNobodyUses } from '@/lib/positioning'

const lessons: Lesson[] = LEVEL.chapters.flatMap((c) => c.lessons)
const asTrack: Track = { key: 'kids', title: 'Kids / student', goodAt: KIDS_GOOD_AT, levels: [LEVEL] }

const proseOf = (l: Lesson): string[] => [
  l.title, l.intro, ...(l.example.mono ? [] : [l.example.text]), l.tryIt.prompt, l.tryIt.expected,
  ...l.tryIt.rules.map((r) => r.says), l.exercise.question, ...l.exercise.choices, l.exercise.reason,
]
const allOf = (l: Lesson): string => [...proseOf(l), l.example.text, l.tryIt.starter].join('\n')
const sentences = (text: string): string[] => text.split(/(?<=[.?!]|[.?!]”)\s+/).map((s) => s.trim()).filter(Boolean)
const says = (term: string) => new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?\\b`, 'i')
const everyWord = [...KIDS_GOOD_AT, LEVEL.project.title, ...LEVEL.project.checklist, ...LEVEL.chapters.map((c) => c.title), ...lessons.map(allOf)].join('\n')
const SAID: Record<string, RegExp> = { approval: /\bapprov/i, reply: /\brepl(y|ies|ied)\b/i, 'routine step': /\broutine\b/i }
const BUILT_LATER = ['rule', 'lookup', 'chunk', 'citation', 'ledger', 'placeholder', 'permission', 'MCP']
const others = (['it-upgrade', 'entry', 'non-it'] as const).map((k) => trackOf(k)!)

describe('Kids / student, the Simple level: its shape', () => {
  it('has three chapters, numbered one to three, each with at least three lessons', () => {
    expect(LEVEL.key).toBe('simple')
    expect(LEVEL.chapters.map((c) => c.key.slice(0, 8))).toEqual(['kids-ch1', 'kids-ch2', 'kids-ch3'])
    for (const c of LEVEL.chapters) expect(c.lessons.length, c.title).toBeGreaterThanOrEqual(3)
  })
  it('every lesson has an intro, an example, a try-it with checks and an exercise with a one-line reason', () => {
    expect(lessonGaps(asTrack)).toEqual([])
  })
  it('no two lessons share a key, and every key says Kids level one', () => {
    const keys = lessons.map((l) => l.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const k of keys) expect(k).toMatch(/^kids-1-[123]-\d$/)
  })
  it('the level closes with one hands-on project, ticked as a checklist', () => {
    expect(LEVEL.project.checklist.length).toBeGreaterThanOrEqual(6)
    expect(new Set(LEVEL.project.checklist).size).toBe(LEVEL.project.checklist.length)
  })
  it('every lesson works without a video, and shows no video slot until one exists', () => {
    for (const l of lessons) expect(videoSlotWords(l.video), l.key).toBeNull()
  })
  it('the track opens with what you will be good at, each line starting with a plain verb', () => {
    for (const g of KIDS_GOOD_AT) expect(g, g).toMatch(/^(Explain|Write|Say|Check|Plan) /)
    expect(trackOf('kids')!.goodAt).toEqual(KIDS_GOOD_AT)
  })
  it('the Kids card routes to this track and its first lesson opens first', () => {
    expect(routeFor('tapin', 'kids')).toBe('/learn/tapin/kids')
    const track = trackOf('kids')!
    expect(track.levels[0]).toBe(LEVEL)
    expect(track.placeholder).toBeUndefined()
    expect(lessonsOf(track)[0].lesson.key).toBe('kids-1-1-1')
  })
  it('adding the Kids track leaves the IT — Upgrade, Entry Level and Non-IT tracks as they were', () => {
    expect(trackOf('it-upgrade')!.levels[0]).toBe(IT_UPGRADE_SIMPLE)
    expect(trackOf('entry')!.levels[0]).toBe(ENTRY_LEVEL_SIMPLE)
    expect(trackOf('non-it')!.levels[0]).toBe(NON_IT_SIMPLE)
    for (const t of others) expect(t.levels.length, t.key).toBe(3)
  })
})

describe('Kids / student, the Simple level: one new idea a step', () => {
  it('every lesson builds exactly one term, in the glossary’s order', () => {
    for (const l of lessons) expect(l.introduces.length, l.key).toBe(1)
    expect(lessons.map((l) => l.introduces[0])).toEqual([...KIDS_SIMPLE_GLOSSARY])
  })
  it('no lesson declares a term before the step that builds it', () => {
    expect(termGaps(asTrack)).toEqual([])
  })
  it('no lesson’s words say a glossary term before the lesson that builds it', () => {
    const found: string[] = []
    lessons.forEach((l, i) => {
      for (const later of KIDS_SIMPLE_GLOSSARY.slice(i + 1)) if ((SAID[later] ?? says(later)).test(allOf(l))) found.push(`${l.key} says "${later}" early`)
    })
    expect(found).toEqual([])
  })
  it('the lesson that builds a term says the term', () => {
    lessons.forEach((l) => expect((SAID[l.introduces[0]] ?? says(l.introduces[0])).test(l.intro), l.key).toBe(true))
  })
  it('the level never says a term that a later level builds', () => {
    expect(BUILT_LATER.filter((t) => says(t).test(everyWord))).toEqual([])
  })
  it('Agent, Skill and Agentic are taught in story words before use in the Kids track', () => {
    const chapterOf = (t: string) => LEVEL.chapters.findIndex((c) => c.lessons.some((l) => l.introduces.includes(t)))
    expect(['agent', 'skill', 'agentic'].map(chapterOf)).toEqual([0, 1, 2])
    expect(LEVEL.chapters.map((c) => c.lessons[c.lessons.length - 1].introduces[0])).toEqual(['agent', 'skill', 'agentic'])
    expect(foundationGaps(trackOf('kids')!)).toEqual([])
    // Story words: each is told through Ayla's day at Maple Mart, with a picture a child knows.
    const l = (t: string) => lessons.find((x) => x.introduces[0] === t)!
    for (const w of ['helper', 'does not just answer', 'does steps for you', 'look up facts', 'use tools', 'small job is done']) expect(l('agent').intro, w).toContain(w)
    for (const w of ['one job the agent knows how to do well', 'written down as steps', 'recipe card', 'Each new skill adds one more job']) expect(l('skill').intro, w).toContain(w)
    for (const w of ['step by step toward a goal', 'checking as you go', 'how an agent works', 'a whole task, not just one answer']) expect(l('agentic').intro, w).toContain(w)
    for (const t of ['agent', 'skill', 'agentic']) expect(l(t).example.text, t).toMatch(/herb pot|plant corner/)
  })
  it('the level teaches the first module’s ideas: an agent works in a loop, five parts, one agent first, memory is built, and the window has a limit', () => {
    const intro = (t: string) => lessons.find((x) => x.introduces[0] === t)!.intro
    expect(intro('agent')).toMatch(/picks a step.*reads what happened.*picks another step/)
    expect(intro('five parts')).toMatch(/Reading.*Deciding.*Acting.*Remembering.*Passing on/)
    expect(intro('multi-agent')).toMatch(/^Start with one agent/)
    expect(intro('memory')).toMatch(/does not happen by itself/)
    expect(intro('context window')).toMatch(/budget/)
  })
  it('keeping track is told as a class log, never as hours or pay', () => {
    expect(lessons.find((l) => l.introduces[0] === 'class log')!.intro).toMatch(/A class log is a list your class keeps/)
    expect(everyWord).not.toMatch(/\b(timesheets?|payroll|paid|pay|wages?|salary|hours worked|overtime|employer|tax)\b/i)
  })
})

describe('Kids / student, the Simple level: try it and the exercise', () => {
  it('every try-it has a sample its checks accept and a sample they refuse', () => {
    expect(Object.keys(KIDS_SIMPLE_TRY_SAMPLES).sort()).toEqual(lessons.map((l) => l.key).sort())
    for (const l of lessons) {
      const s = KIDS_SIMPLE_TRY_SAMPLES[l.key]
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
  it('no Kids lesson asks the learner for a name, age, school, address or email', () => {
    const ASKS = /\b(your|you)\b[^.?!]*\b(name|age|school|address|e-?mail|phone|birthday|town|city|password)\b|\bhow old\b|\bwhere (do )?you live\b|\be-?mail\b|\baddress\b|\bpassword\b/i
    for (const l of lessons) {
      for (const text of [l.tryIt.prompt, l.tryIt.starter, ...l.tryIt.rules.map((r) => r.says), l.exercise.question]) {
        expect(text, l.key).not.toMatch(ASKS)
      }
    }
    for (const c of LEVEL.project.checklist) expect(c, c).not.toMatch(ASKS)
  })
})

describe('Kids / student, the Simple level: the words and our own examples', () => {
  it('no Kids sentence is longer than twenty words', () => {
    const prose = [...KIDS_GOOD_AT, LEVEL.project.title, ...LEVEL.project.checklist, ...lessons.flatMap(proseOf)]
    expect(prose.flatMap(sentences).filter((s) => s.split(/\s+/).length > 20)).toEqual([])
  })
  it('the level says no price, no real firm’s name, neither of the two words nobody uses, no British spelling, and no money advice', () => {
    expect(mentionsPrice(everyWord)).toBe(false)
    expect(wordsNobodyUses(everyWord)).toEqual([])
    expect(britishSpellings(everyWord)).toEqual([])
    expect(everyWord.match(/\b(?:Inc|LLC|Ltd|Corp)\b/g) ?? []).toEqual([])
    expect(everyWord).not.toMatch(/\bTapin\b|\bfounder\b|\bEtyme’s own\b/i)
    expect(everyWord).not.toMatch(/\b(save money|savings|invest\w*|pocket money|allowance|borrow|loan|credit card|bank)\b/i)
  })
  it('nothing in a Kids lesson is meant to frighten', () => {
    expect(everyWord).not.toMatch(/\b(danger\w*|scary|afraid|hurt|injur\w*|fire|slipped|accident|die|dead|death|blood|punish\w*)\b/i)
  })
  it('no lesson names a source, creator, video or transcript', () => {
    for (const l of lessons) expect(allOf(l), l.key).not.toMatch(/\b(source|creator|video|transcript|segment|channel)s?\b/i)
  })
  it('every example is at Maple Mart, and Ayla, the student helping out there, is in the level’s examples', () => {
    for (const l of lessons) expect(l.example.text, l.key).toMatch(/Maple Mart/)
    expect(lessons.filter((l) => /\bAyla\b/.test(l.example.text)).length).toBeGreaterThanOrEqual(lessons.length / 2)
  })
  it('the Kids track has its own examples, not another track’s', () => {
    const lines = (ls: Lesson[]) => new Set(ls.flatMap((l) => l.example.text.split('\n')).map((s) => s.trim().toLowerCase()).filter((s) => s.length > 12))
    for (const t of others) {
      const theirs = lessons.length ? lines(lessonsOf(t).map((f) => f.lesson)) : new Set<string>()
      const shared = lessons.flatMap((l) => l.example.text.split('\n').map((s) => s.trim().toLowerCase()).filter((s) => theirs.has(s)).map((s) => `${t.key} / ${l.key}: ${s}`))
      expect(shared).toEqual([])
      const theirLessons = lessonsOf(t).map((f) => f.lesson)
      lessons.forEach((l, i) => { expect(l.intro, l.key).not.toBe(theirLessons[i]?.intro); expect(l.exercise.question, l.key).not.toBe(theirLessons[i]?.exercise.question) })
      expect(KIDS_GOOD_AT, t.key).not.toEqual(t.goodAt)
    }
    // No long phrase, forty characters or more, is copied from another track. Read inside one
    // line at a time; the course's agreed definitions, which every track says the same way, are set aside.
    const AGREED = [
      'a helper that does not just answer, because it does steps for you',
      'a skill is one job the agent knows how to do well, written down as steps',
      'step by step toward a goal', 'checking as you go',
      'the only agent that places orders', 'and only counts', 'reading, deciding, acting, remembering, passing on',
    ]
    const flat = (s: string) => AGREED.reduce((t, a) => t.split(a).join('\u0001'), s.toLowerCase().replace(/\s+/g, ' '))
    const theirText = others.map((t) => wordsOf(t).split('\n').map(flat).join('\u0000')).join('\u0000')
    const copied: string[] = []
    const kidsText = [wordsOf(trackOf('kids')!), ...lessons.map((l) => l.tryIt.expected), ...Object.values(KIDS_SIMPLE_TRY_SAMPLES).flatMap((x) => [x.right, x.wrong])].join('\n')
    for (const line of kidsText.split('\n').map(flat)) {
      for (let i = 0; i + 40 <= line.length; i++) {
        const piece = line.slice(i, i + 40)
        if (!piece.includes('\u0001') && theirText.includes(piece)) { copied.push(line); break }
      }
    }
    expect(copied).toEqual([])
    // The other tracks' own people and scenarios stay theirs.
    expect(everyWord).not.toMatch(/\b(Grace|Nia|Sam|Rosa|Ana|Joe Okafor|milk|dairy|eggs?|cartons?|bread|apples?|bananas?|mangoes|pears|forklift|delivery van|till notes?|holiday weekend|cake|scarf|lunch break|shift list|first week)\b/i)
    // Never the scenarios the course was drawn from.
    expect(everyWord).not.toMatch(/\b(refunds?|broken order|support tickets?|supplier briefing|handyman|CVs?|blender)\b/i)
  })
  it('the level carries the course version stamp, Version: Dec 2026', () => {
    expect(VERSION).toBe('Version: Dec 2026')
    expect(`Version: ${COURSES.find((c) => c.tracks.some((t) => t.levels.includes(LEVEL)))!.version}`).toBe(VERSION)
  })
})

describe('Kids / student, the Simple level: the agreed limits', () => {
  it('no Kids Simple lesson names MCP', () => {
    for (const l of lessons) expect(allOf(l), l.key).not.toMatch(/\bMCP\b|model context protocol/i)
    expect(wordsOf({ ...trackOf('kids')!, recap: [], levels: trackOf('kids')!.levels.filter((lv) => lv.key !== 'complex') })).not.toMatch(/\bMCP\b/)
  })
  it('only one Maple Mart agent places orders, in every Kids lesson', () => {
    for (const { lesson: l } of lessonsOf(trackOf('kids')!)) {
      const text = allOf(l)
      for (const line of text.split('\n')) if (/\borders?\b/i.test(line) && /\bagent\b/i.test(line)) expect(line, l.key).toMatch(/order agent/)
      expect(text, l.key).not.toMatch(/stock agent[^.\n]*\b(orders|places)\b/)
    }
    const ex = lessons.find((l) => l.introduces[0] === 'multi-agent')!.example.text
    expect(ex).toMatch(/the order agent +the only agent that places orders/)
    expect(ex).toMatch(/the stock agent +counts the seed packets, and only counts/)
    // Spending past a limit waits for Milo's yes.
    expect(lessons.find((l) => l.introduces[0] === 'approval')!.intro).toMatch(/spending past a set limit waits for Milo’s yes/)
  })
  it('the Kids card is live, its track being complete', () => {
    const card = OPENING_CARDS.find((c) => c.track === 'kids')!
    expect(card.live).toBe(true)
    expect(card.live ? 'Live' : NOT_LIVE_YET).toBe('Live')
  })
})
