import { describe, it, expect } from 'vitest'
import { IT_UPGRADE_SIMPLE as LEVEL, IT_UPGRADE_GOOD_AT, SIMPLE_GLOSSARY, SIMPLE_TRY_SAMPLES, SIMPLE_PICTURES } from '@/lib/training/courses/it-upgrade-simple'
import { trackOf, lessonsOf, COURSES, VERSION } from '@/lib/training/courses/index'
import { lessonGaps, termGaps, foundationGaps, mentionsPrice, videoSlotWords } from '@/lib/training/courses/shape'
import { evaluateTryIt, checkExercise } from '@/lib/training/courses/try-it'
import type { Lesson, Track } from '@/lib/training/courses/types'
import { britishSpellings, wordsNobodyUses } from '@/lib/positioning'

const lessons: Lesson[] = LEVEL.chapters.flatMap((c) => c.lessons)
const asTrack: Track = { key: 'it-upgrade', title: 'IT — Upgrade', goodAt: IT_UPGRADE_GOOD_AT, levels: [LEVEL] }

/** What a learner reads as sentences on one lesson; the monospace example is lines, not prose. */
const proseOf = (l: Lesson): string[] => [
  l.title, l.intro, ...(l.example.mono ? [] : [l.example.text]), l.tryIt.prompt, l.tryIt.expected,
  ...l.tryIt.rules.map((r) => r.says), l.exercise.question, ...l.exercise.choices, l.exercise.reason,
]
const allOf = (l: Lesson): string => [...proseOf(l), l.example.text, l.tryIt.starter].join('\n')
const sentences = (text: string): string[] => text.split(/(?<=[.?!]|[.?!]”)\s+/).map((s) => s.trim()).filter(Boolean)
const says = (term: string) => new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?\\b`, 'i')
const everyWord = [...IT_UPGRADE_GOOD_AT, LEVEL.project.title, ...LEVEL.project.checklist, ...LEVEL.chapters.map((c) => c.title), ...lessons.map(allOf)].join('\n')

/** How each glossary term shows up in a sentence, where the plain plural is not enough. */
const SAID: Record<string, RegExp> = {
  approval: /\bapprov/i,
  reply: /\brepl(y|ies|ied)\b/i,
  'routine step': /\broutine\b/i,
}
/**
 * Terms the Medium and Complex levels build. The Simple level never says them.
 * "Tool" is not here: the agent lesson says an agent uses tools, in the plain
 * sense, and the Complex level says what a tool is in Etyme.
 */
const BUILT_LATER = ['rule', 'lookup', 'chunk', 'citation', 'ledger', 'placeholder', 'permission']

describe('IT — Upgrade, the Simple level: its shape', () => {
  it('has three chapters, numbered one to three, each with lessons', () => {
    expect(LEVEL.key).toBe('simple')
    expect(LEVEL.chapters.map((c) => c.key.slice(0, 6))).toEqual(['it-ch1', 'it-ch2', 'it-ch3'])
    for (const c of LEVEL.chapters) expect(c.lessons.length, c.title).toBeGreaterThanOrEqual(3)
  })
  it('every lesson has an intro, an example, a try-it with rules and an exercise with a one-line reason', () => {
    expect(lessonGaps(asTrack)).toEqual([])
    for (const l of lessons) {
      expect(l.exercise.choices.length, l.key).toBeGreaterThanOrEqual(2)
      expect(l.tryIt.prompt.trim(), l.key).not.toBe('')
    }
  })
  it('no two lessons share a key, and every key says level one', () => {
    const keys = lessons.map((l) => l.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const k of keys) expect(k).toMatch(/^it-1-[123]-\d$/)
  })
  it('the level closes with one hands-on project, ticked as a checklist', () => {
    expect(LEVEL.project.checklist.length).toBeGreaterThanOrEqual(6)
    expect(new Set(LEVEL.project.checklist).size).toBe(LEVEL.project.checklist.length)
  })
  it('every lesson works without a video, and its slot reads Video coming', () => {
    for (const l of lessons) expect(videoSlotWords(l.video), l.key).toBe('Video coming')
  })
  it('the track opens with what you will be good at, each line starting with a plain verb', () => {
    expect(IT_UPGRADE_GOOD_AT.length).toBeGreaterThanOrEqual(3)
    for (const g of IT_UPGRADE_GOOD_AT) expect(g, g).toMatch(/^(Explain|File|Write|Find|Say|Check|Read|Plan) /)
    expect(trackOf('it-upgrade')!.goodAt).toEqual(IT_UPGRADE_GOOD_AT)
  })
  it('the track’s first level is this one, and its first lesson is the first lesson a learner opens', () => {
    const track = trackOf('it-upgrade')!
    expect(track.levels[0]).toBe(LEVEL)
    expect(lessonsOf(track)[0].lesson.key).toBe('it-1-1-1')
  })
})

describe('IT — Upgrade, the Simple level: one new idea a step, in glossary order', () => {
  it('every lesson builds exactly one term, and the terms are built in the glossary’s order', () => {
    for (const l of lessons) expect(l.introduces.length, l.key).toBe(1)
    expect(lessons.map((l) => l.introduces[0])).toEqual([...SIMPLE_GLOSSARY])
  })
  it('no lesson declares a term before the step that builds it', () => {
    expect(termGaps(asTrack)).toEqual([])
  })
  it('no lesson’s words say a glossary term before the lesson that builds it', () => {
    const found: string[] = []
    lessons.forEach((l, i) => {
      for (const later of SIMPLE_GLOSSARY.slice(i + 1)) if ((SAID[later] ?? says(later)).test(allOf(l))) found.push(`${l.key} says "${later}" early`)
    })
    expect(found).toEqual([])
  })
  it('the lesson that builds a term says the term', () => {
    lessons.forEach((l) => expect((SAID[l.introduces[0]] ?? says(l.introduces[0])).test(l.intro), l.key).toBe(true))
  })
  it('the level never says a term that a later level builds', () => {
    const found = BUILT_LATER.filter((t) => says(t).test(everyWord))
    expect(found).toEqual([])
  })
  it('the level follows one path: from a chat that only answers to an agent, then the parts around it, then memory and the window as a budget', () => {
    expect(LEVEL.chapters.map((c) => c.lessons.map((l) => l.introduces[0]))).toEqual([
      ['chatbot', 'prompt', 'model', 'reply', 'routine step', 'agent'],
      ['five parts', 'grounding', 'approval', 'multi-agent', 'skill'],
      ['record', 'memory', 'timesheet', 'context window', 'move-it test', 'Etyme', 'agentic'],
    ])
  })
  it('each chapter closes with one foundational term: agent in chapter 1, skill in chapter 2, agentic in chapter 3', () => {
    expect(LEVEL.chapters.map((c) => c.lessons[c.lessons.length - 1].introduces[0])).toEqual(['agent', 'skill', 'agentic'])
    expect(foundationGaps({ ...asTrack, levels: [LEVEL] })).toEqual([])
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
  it('the level builds every term the Medium level says it builds on', () => {
    for (const t of ['chatbot', 'model', 'prompt', 'reply']) expect(SIMPLE_GLOSSARY).toContain(t)
  })
})

describe('IT — Upgrade, the Simple level: try it and the exercise', () => {
  it('every try-it has a sample its rules accept and a sample they refuse', () => {
    expect(Object.keys(SIMPLE_TRY_SAMPLES).sort()).toEqual(lessons.map((l) => l.key).sort())
    for (const l of lessons) {
      const s = SIMPLE_TRY_SAMPLES[l.key]
      const right = evaluateTryIt(l, s.right)
      expect(right.passed, `${l.key}: ${JSON.stringify(right.lines)}`).toBe(true)
      expect(right.output, l.key).toBe(l.tryIt.expected)
      const wrong = evaluateTryIt(l, s.wrong)
      expect(wrong.passed, l.key).toBe(false)
      expect(wrong.lines.some((x) => !x.ok && x.text.trim() !== ''), l.key).toBe(true)
    }
  })
  it('no try-it is passed by the text it starts with, or by an empty box', () => {
    for (const l of lessons) {
      expect(evaluateTryIt(l, '').passed, l.key).toBe(false)
      if (l.tryIt.starter.trim()) expect(evaluateTryIt(l, l.tryIt.starter).passed, l.key).toBe(false)
    }
  })
  it('every exercise has one right answer, and a wrong answer gets the same one-line reason', () => {
    for (const l of lessons) {
      expect(new Set(l.exercise.choices).size, l.key).toBe(l.exercise.choices.length)
      expect(checkExercise(l, l.exercise.correctIndex).right, l.key).toBe(true)
      const wrong = checkExercise(l, (l.exercise.correctIndex + 1) % l.exercise.choices.length)
      expect(wrong.right, l.key).toBe(false)
      expect(sentences(wrong.reason).length, l.key).toBe(1)
    }
  })
})

describe('IT — Upgrade, the Simple level: the words', () => {
  it('no sentence a learner reads is longer than twenty-five words', () => {
    const long: string[] = []
    const prose = [...IT_UPGRADE_GOOD_AT, LEVEL.project.title, ...LEVEL.project.checklist, ...lessons.flatMap(proseOf)]
    for (const s of prose.flatMap(sentences)) if (s.split(/\s+/).length > 25) long.push(s)
    expect(long).toEqual([])
  })
  it('the level says no price, no real firm’s name, neither of the two words nobody uses, and no British spelling', () => {
    expect(mentionsPrice(everyWord)).toBe(false)
    expect(wordsNobodyUses(everyWord)).toEqual([])
    expect(britishSpellings(everyWord)).toEqual([])
    // The only firms named are the course's own and the product.
    const named = everyWord.match(/\b(?:Inc|LLC|Ltd|Corp)\b/g) ?? []
    expect(named).toEqual([])
  })
  it('a public page of the course never says the firm trains or places anybody, and never whose firm it is', () => {
    expect(everyWord).not.toMatch(/\bTapin (trains|places|teaches)\b|\bfounder\b|\bEtyme’s own\b/i)
  })
})

describe('IT — Upgrade, the Simple level: the locked lesson format and our own example', () => {
  it('every Simple lesson has an intro, an Example, a Try it Yourself and an exercise with a right answer its rules accept and a wrong one they refuse', () => {
    for (const l of lessons) {
      expect(l.intro.trim(), l.key).not.toBe('')
      expect(l.example.text.trim(), l.key).not.toBe('')
      expect(l.tryIt.rules.length, l.key).toBeGreaterThan(0)
      expect(evaluateTryIt(l, SIMPLE_TRY_SAMPLES[l.key].right).passed, l.key).toBe(true)
      expect(evaluateTryIt(l, SIMPLE_TRY_SAMPLES[l.key].wrong).passed, l.key).toBe(false)
      expect(checkExercise(l, l.exercise.correctIndex).right, l.key).toBe(true)
      l.exercise.choices.forEach((_, i) => { if (i !== l.exercise.correctIndex) expect(checkExercise(l, i).right, `${l.key} choice ${i}`).toBe(false) })
    }
  })
  it('Agent is taught in chapter 1, Skill in chapter 2 and Agentic in chapter 3, before any use', () => {
    const chapterOf = (t: string) => LEVEL.chapters.findIndex((c) => c.lessons.some((l) => l.introduces.includes(t)))
    expect(['agent', 'skill', 'agentic'].map(chapterOf)).toEqual([0, 1, 2])
    expect(foundationGaps(trackOf('it-upgrade')!)).toEqual([])
  })
  it('every example names Milo or Maple Mart', () => {
    for (const l of lessons) expect(l.example.text, l.key).toMatch(/\bMilo\b|Maple Mart/)
  })
  it('no Simple lesson names a source, creator, video or transcript', () => {
    for (const l of lessons) expect(allOf(l), l.key).not.toMatch(/\b(source|creator|video|transcript|segment|channel)s?\b/i)
  })
  it('every Simple lesson carries the course version stamp, Version: Dec 2026', () => {
    expect(VERSION).toBe('Version: Dec 2026')
    expect(`Version: ${COURSES.find((c) => c.tracks.some((t) => t.levels.includes(LEVEL)))!.version}`).toBe(VERSION)
  })
})

describe('IT — Upgrade, the Simple level: the pictures', () => {
  it('each picture belongs to a lesson, has words for a screen reader, and is drawn here with no outside file and no motion', () => {
    const keys = lessons.map((l) => l.key)
    for (const [key, p] of Object.entries(SIMPLE_PICTURES)) {
      expect(keys, key).toContain(key)
      expect(p.alt.trim(), key).not.toBe('')
      expect(p.svg, key).toMatch(/^<svg [^>]*viewBox="0 0 \d+ \d+"/)
      expect(p.svg, key).not.toMatch(/href=|<image|<script|<animate|url\(/)
    }
  })
  const byKey = (k: string): Lesson => lessons.find((l) => l.key === k)!
  it('the one-or-several lesson’s example is a Maple Mart job of its own: getting ready for a holiday weekend', () => {
    const l = byKey('it-1-2-4')
    expect(l.example.text).toMatch(/holiday weekend/)
    expect(l.example.text).toMatch(/stock/)
    expect(l.example.text).toMatch(/shifts/)
    expect(l.example.text).toMatch(/weather/)
    expect(allOf(l)).not.toMatch(/supplier summary|contract|complaints/i)
  })
  it('the one-or-several lesson says one agent suits a summary or a single request, and keeps its intro to about five sentences', () => {
    const l = byKey('it-1-2-4')
    expect(l.intro).toMatch(/One agent suits a summary or a single request/)
    expect(sentences(l.intro).length).toBeLessThanOrEqual(6)
    expect(l.example.text).toMatch(/one manager/)
    expect(l.example.text).toMatch(/handoff/)
  })
  it('the context-window lessons use a month of till notes with one changed delivery day in week 2, not a pile of forty sheets', () => {
    for (const k of ['it-1-3-4', 'it-1-3-5']) {
      expect(allOf(byKey(k)), k).toMatch(/till note/)
      expect(allOf(byKey(k)), k).not.toMatch(/\b40\b|sheet/)
    }
    expect(byKey('it-1-3-4').example.text).toMatch(/week 2/)
    expect(byKey('it-1-3-5').intro).toMatch(/move-it test/)
  })
  it('the memory lesson says a vector database and a knowledge graph are tools for storing memory, not the memory itself', () => {
    expect(byKey('it-1-3-2').intro).toMatch(/vector database/)
    expect(byKey('it-1-3-2').intro).toMatch(/knowledge graph/)
    expect(byKey('it-1-3-2').intro).toMatch(/not the memory itself/)
  })
  it('the bigger-window answer says newer models do better, but the middle is still riskier', () => {
    expect(byKey('it-1-3-4').exercise.reason).toBe('Newer models do better, but the middle is still riskier.')
  })
  it('what you will be good at promises what the track teaches, never a staffing firm or filing a week of hours', () => {
    const all = IT_UPGRADE_GOOD_AT.join('\n')
    expect(all).not.toMatch(/staffing firm|week of hours/)
    expect(all).toMatch(/chatbot/)
  })
})
