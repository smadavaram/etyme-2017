import { describe, it, expect } from 'vitest'
import { KIDS_MEDIUM as LEVEL, KIDS_MEDIUM_BUILDS_ON, KIDS_MEDIUM_GLOSSARY, KIDS_MEDIUM_TRY_SAMPLES } from '@/lib/training/courses/kids-medium'
import { KIDS_SIMPLE, KIDS_SIMPLE_GLOSSARY } from '@/lib/training/courses/kids-simple'
import { KIDS_COMPLEX } from '@/lib/training/courses/kids-complex'
import { trackOf, lessonsOf, COURSES, VERSION } from '@/lib/training/courses/index'
import { lessonGaps, termGaps, foundationGaps, mentionsPrice, videoSlotWords, wordsOf } from '@/lib/training/courses/shape'
import { OPENING_CARDS, NOT_LIVE_YET } from '@/lib/training/courses/opening'
import { evaluateTryIt, checkExercise } from '@/lib/training/courses/try-it'
import type { Lesson, Track } from '@/lib/training/courses/types'
import { britishSpellings, wordsNobodyUses } from '@/lib/positioning'

const lessons: Lesson[] = LEVEL.chapters.flatMap((c) => c.lessons)
// The lessons that build a term. A bridge or a consolidation lesson (course QA item 26) builds none.
const teaching: Lesson[] = lessons.filter((l) => !l.kind)
/** How many of this level's terms are built before a lesson, so a bridge or consolidation is held to the same order. */
const builtBefore = (l: Lesson): number => teaching.filter((t) => lessons.indexOf(t) < lessons.indexOf(l)).length
const asTrack: Track = { key: 'kids', title: 'Kids / student', goodAt: [], levels: [LEVEL] }
const others = (['it-upgrade', 'entry', 'non-it'] as const).map((k) => trackOf(k)!)

const proseOf = (l: Lesson): string[] => [
  l.title, l.intro, ...(l.example.mono ? [] : [l.example.text]), l.tryIt.prompt, l.tryIt.expected,
  ...l.tryIt.rules.map((r) => r.says), l.exercise.question, ...l.exercise.choices, l.exercise.reason,
]
const allOf = (l: Lesson): string => [...proseOf(l), l.example.text, l.tryIt.starter].join('\n')
const sentences = (text: string): string[] => text.split(/(?<=[.?!]|[.?!]”)\s+/).map((s) => s.trim()).filter(Boolean)
const says = (term: string) => new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?\\b`, 'i')
const everyWord = [LEVEL.project.title, ...LEVEL.project.checklist, ...LEVEL.chapters.map((c) => c.title), ...lessons.map(allOf)].join('\n')
const BUILT_LATER = ['lookup', 'chunk', 'citation', 'ledger', 'placeholder']

describe('Kids / student, the Medium level: its shape', () => {
  it('has three chapters, numbered four to six, each with at least three lessons', () => {
    expect(LEVEL.key).toBe('medium')
    expect(LEVEL.chapters.map((c) => c.key.slice(0, 8))).toEqual(['kids-ch4', 'kids-ch5', 'kids-ch6'])
    for (const c of LEVEL.chapters) expect(c.lessons.length, c.title).toBeGreaterThanOrEqual(3)
  })
  it('every lesson has an intro, an example, a try-it with checks and an exercise with at least three choices', () => {
    expect(lessonGaps(asTrack)).toEqual([])
    for (const l of lessons) expect(l.exercise.choices.length, l.key).toBeGreaterThanOrEqual(3)
  })
  it('no two lessons share a key, and every key says Kids level two', () => {
    const keys = lessons.map((l) => l.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const k of keys) expect(k).toMatch(/^kids-2-[456]-\d$/)
  })
  it('the level closes with one hands-on project, ticked as a checklist', () => {
    expect(LEVEL.project.checklist.length).toBeGreaterThanOrEqual(6)
    expect(new Set(LEVEL.project.checklist).size).toBe(LEVEL.project.checklist.length)
    expect(LEVEL.project.checklist.join('\n')).toMatch(/tool, skill, or plain work/)
  })
  it('every lesson works without a video, and shows no video slot until one exists', () => {
    for (const l of lessons) expect(videoSlotWords(l.video), l.key).toBeNull()
  })
  it('the Kids track reads Simple, Medium, then Complex, and the Kids card is live', () => {
    const track = trackOf('kids')!
    expect(track.levels).toEqual([KIDS_SIMPLE, LEVEL, KIDS_COMPLEX])
    expect(lessonsOf(track)[0].lesson.key).toBe('kids-1-1-1')
    expect(lessonsOf(track)[KIDS_SIMPLE_GLOSSARY.length].lesson.key).toBe('kids-2-4-0')
    expect(lessonsOf(track)[KIDS_SIMPLE_GLOSSARY.length + 1].lesson.key).toBe('kids-2-4-1')
    const card = OPENING_CARDS.find((c) => c.track === 'kids')!
    expect(card.live).toBe(true)
    expect(card.live ? 'Live' : NOT_LIVE_YET).toBe('Live')
  })
  it('adding the Kids Medium level leaves the other three tracks with their three levels', () => {
    for (const t of others) expect(t.levels.map((l) => l.key), t.key).toEqual(['simple', 'medium', 'complex'])
  })
})

describe('Kids / student, the Medium level: one new idea a step', () => {
  it('every teaching lesson builds exactly one term, in the glossary’s order, and a bridge or consolidation lesson builds none', () => {
    for (const l of teaching) expect(l.introduces.length, l.key).toBe(1)
    for (const l of lessons.filter((x) => x.kind)) expect(l.introduces, l.key).toEqual([])
    expect(teaching.map((l) => l.introduces[0])).toEqual([...KIDS_MEDIUM_GLOSSARY])
  })
  it('no Kids Medium lesson uses a term before the step that builds it', () => {
    expect(termGaps(trackOf('kids')!)).toEqual([])
    const found: string[] = []
    lessons.forEach((l) => {
      for (const later of KIDS_MEDIUM_GLOSSARY.slice(builtBefore(l) + l.introduces.length)) if (says(later).test(allOf(l))) found.push(`${l.key} says "${later}" early`)
    })
    expect(found).toEqual([])
  })
  it('a lesson says the term it builds, and declares every earlier term of this level its words use', () => {
    const gaps: string[] = []
    lessons.forEach((l) => {
      if (l.introduces.length && !says(l.introduces[0]).test(l.intro)) gaps.push(`${l.key} never says "${l.introduces[0]}"`)
      for (const earlier of KIDS_MEDIUM_GLOSSARY.slice(0, builtBefore(l))) if (says(earlier).test(allOf(l)) && !l.uses.includes(earlier)) gaps.push(`${l.key} says "${earlier}" and does not declare it`)
    })
    expect(gaps).toEqual([])
  })
  it('Agent, Skill and Agentic stay taught in the Simple level, and this level uses them without teaching them again', () => {
    for (const t of ['agent', 'skill', 'agentic']) expect(KIDS_MEDIUM_GLOSSARY, t).not.toContain(t)
    for (const t of KIDS_MEDIUM_BUILDS_ON) expect(KIDS_SIMPLE_GLOSSARY, t).toContain(t)
    for (const t of KIDS_MEDIUM_GLOSSARY) expect(KIDS_SIMPLE_GLOSSARY, t).not.toContain(t)
    expect(foundationGaps(trackOf('kids')!)).toEqual([])
    for (const l of lessons) expect(l.intro, l.key).not.toMatch(/\b(an agent is|a skill is|agentic (is|means))\b/i)
  })
  it('the level goes from one agent to a system: the tool call first, then connecting and know-how, then who does what and the gateway, with the token last', () => {
    expect(teaching[0].introduces).toEqual(['tool call'])
    expect(LEVEL.chapters[1].lessons.map((l) => l.introduces[0])).toContain('connection server')
    expect(LEVEL.chapters[2].lessons.map((l) => l.introduces[0])).toContain('AI gateway')
    expect(lessons[lessons.length - 1].introduces).toEqual(['token'])
  })
  it('the level teaches the second module’s ideas: three parts of a label, three checks, a same-ticket retry, a skill opened when needed, a fixed rule comes first, set boxes, and five places to look', () => {
    const intro = (t: string) => lessons.find((x) => x.introduces[0] === t)!
    expect(intro('tool description').intro).toMatch(/the tool’s name, its job, the right time for it, and its blanks/)
    expect(intro('rule').intro).toMatch(/right shape.*allowed.*sensible/)
    expect(intro('retry key').intro).toMatch(/keeps the same ticket number/)
    expect(intro('retry key').intro).toMatch(/after three sends, a person takes over/)
    expect(intro('permission').intro).toMatch(/Reaching a server is one thing, and being allowed to use its tools is another/)
    expect(intro('progressive disclosure').intro).toMatch(/lost box every Friday, so those steps become a skill/)
    expect(intro('must-not list').intro).toMatch(/the fixed rule comes first/)
    expect(intro('system map').intro).toMatch(/not by people’s job names/)
    expect(intro('handoff').intro).toMatch(/is sent back, so nobody makes something up/)
    expect(intro('token').exercise.question).toMatch(/the model’s pick, the checks, the server and the maker/)
    expect(intro('token').exercise.choices[1]).toMatch(/The AI gateway, which every ask passes through/)
  })
  it('the level never says a term a later level builds', () => {
    expect(BUILT_LATER.filter((t) => says(t).test(everyWord))).toEqual([])
  })
})

describe('Kids / student, the Medium level: try it and the exercise', () => {
  it('every try-it has a sample its checks accept and a sample they refuse', () => {
    expect(Object.keys(KIDS_MEDIUM_TRY_SAMPLES).sort()).toEqual(lessons.map((l) => l.key).sort())
    for (const l of lessons) {
      const s = KIDS_MEDIUM_TRY_SAMPLES[l.key]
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
  it('no Kids Medium lesson asks the learner for a name, age, school, address or email', () => {
    const ASKS = /\b(your|you)\b[^.?!]*\b(name|age|school|address|e-?mail|phone|birthday|town|city|password)\b|\bhow old\b|\bwhere (do )?you live\b|\be-?mail\b|\baddress\b|\bpassword\b/i
    for (const l of lessons) for (const text of [l.tryIt.prompt, l.tryIt.starter, ...l.tryIt.rules.map((r) => r.says), l.exercise.question]) expect(text, l.key).not.toMatch(ASKS)
    for (const c of LEVEL.project.checklist) expect(c, c).not.toMatch(ASKS)
  })
})

describe('Kids / student, the Medium level: the words and our own examples', () => {
  it('every Kids Medium sentence a learner reads is under twenty words, and an intro is five sentences at most', () => {
    const prose = [LEVEL.project.title, ...LEVEL.project.checklist, ...LEVEL.chapters.map((c) => c.title), ...lessons.flatMap(proseOf)]
    expect(prose.flatMap(sentences).filter((s) => s.split(/\s+/).length >= 20)).toEqual([])
    expect(lessons.filter((l) => sentences(l.intro).length > 5).map((l) => l.key)).toEqual([])
  })
  it('the level says no price, no real firm’s name, neither of the two words nobody uses, no British spelling, and no money advice', () => {
    expect(mentionsPrice(everyWord)).toBe(false)
    expect(wordsNobodyUses(everyWord)).toEqual([])
    expect(britishSpellings(everyWord)).toEqual([])
    expect(everyWord.match(/\b(?:Inc|LLC|Ltd|Corp)\b/g) ?? []).toEqual([])
    expect(everyWord).not.toMatch(/\bTapin\b|\bfounder\b|\bEtyme’s own\b/i)
    expect(everyWord).not.toMatch(/\b(save money|savings|invest\w*|pocket money|allowance|borrow|loan|credit card|bank|paid|pay|wages?|salary)\b/i)
  })
  it('nothing in a Kids Medium lesson is meant to frighten', () => {
    expect(everyWord).not.toMatch(/\b(danger\w*|scary|afraid|hurt|injur\w*|fire|slipped|accident|die|dead|death|blood|punish\w*)\b/i)
  })
  it('no lesson names a source, creator, video or transcript', () => {
    for (const l of lessons) expect(allOf(l), l.key).not.toMatch(/\b(source|creator|video|transcript|segment|channel)s?\b/i)
  })
  it('every example is at Maple Mart, and Ayla, the student helping out there, is in the level’s examples', () => {
    for (const l of lessons) expect(l.example.text, l.key).toMatch(/Maple Mart/)
    expect(lessons.filter((l) => /\bAyla\b/.test(allOf(l))).length).toBeGreaterThanOrEqual(lessons.length / 2)
  })
  it('the Kids Medium level has its own examples, not another track’s', () => {
    for (const t of others) {
      const theirLessons = lessonsOf(t).map((f) => f.lesson)
      const lines = new Set(theirLessons.flatMap((l) => l.example.text.split('\n')).map((s) => s.trim().toLowerCase()).filter((s) => s.length > 12))
      const shared = lessons.flatMap((l) => l.example.text.split('\n').map((s) => s.trim().toLowerCase()).filter((s) => lines.has(s)).map((s) => `${t.key} / ${l.key}: ${s}`))
      expect(shared).toEqual([])
    }
    // The other tracks' own people and goods stay theirs.
    expect(everyWord).not.toMatch(/\b(Grace|Nia|Sam|Rosa|Ana|milk|dairy|eggs?|bread|apples?|bananas?|avocados?|corn|cilantro|peppers?|mushrooms?|basil|peaches|produce|crates?|cooler|shopping bags?|paper towels?|rice|flowers?|place_order|order_produce|send_order)\b/i)
    // Never the scenarios the course was drawn from.
    expect(everyWord).not.toMatch(/\b(refunds?|warranty|support tickets?|supplier briefing|shipping container|train station|runbook)\b/i)
  })
  it('no run of 40 characters or more a learner reads is copied word for word from another track', () => {
    const AGREED = ['the only agent that places orders', 'and only counts']
    const flat = (s: string) => AGREED.reduce((t, a) => t.split(a).join('\u0001'), s.toLowerCase().replace(/\s+/g, ' '))
    const theirText = others.map((t) => wordsOf(t).split('\n').map(flat).join('\u0000')).join('\u0000')
    const mine = [wordsOf({ ...asTrack, title: '', levels: [LEVEL] }), ...Object.values(KIDS_MEDIUM_TRY_SAMPLES).flatMap((x) => [x.right, x.wrong])].join('\n')
    const copied: string[] = []
    for (const line of mine.split('\n').map(flat)) {
      for (let i = 0; i + 40 <= line.length; i++) {
        const piece = line.slice(i, i + 40)
        if (!piece.includes('\u0001') && theirText.includes(piece)) { copied.push(`${piece}  <in>  ${line}`); break }
      }
    }
    expect(copied).toEqual([])
  })
  it('no Kids Medium intro sentence opens with the same six words as a sentence in another track', () => {
    const open6 = (x: string) => x.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(/\s+/).slice(0, 6).join(' ')
    const theirs = new Set(others.flatMap((t) => t.levels.flatMap((lv) => lv.chapters.flatMap((c) => c.lessons.flatMap((l) => sentences(l.intro))))).map(open6))
    const shared = lessons.flatMap((l) => sentences(l.intro).filter((x) => x.split(/\s+/).length >= 6 && theirs.has(open6(x))).map((x) => `${l.key}: ${x}`))
    expect(shared).toEqual([])
  })
  it('the system map says who gets each agent\u2019s work next, and no exercise counts places on a trace the learner never saw', () => {
    const map = lessons.find((l) => l.key === 'kids-2-6-2')!.example.text
    expect(map).toMatch(/stock agent[^\n]*order agent/)
    expect(everyWord).not.toMatch(/\b(fifth|sixth) place\b/i)
    expect(everyWord).not.toMatch(/\b(tally|stays silent|shut until)\b/i)
  })
  it('the level carries the course version stamp, Version: Dec 2026', () => {
    expect(VERSION).toBe('Version: Dec 2026')
    expect(`Version: ${COURSES.find((c) => c.tracks.some((t) => t.levels.includes(LEVEL)))!.version}`).toBe(VERSION)
  })
})

describe('Kids / student, the Medium level: the agreed limits', () => {
  it('a Kids Medium lesson says things plainly, with no comparison such as works like, think of, or a door for a program', () => {
    expect(everyWord.match(/\b(works like|think of|is like|just like|door|cubby|stuffed)\b/gi) ?? []).toEqual([])
  })
  it('a Kids Medium lesson never gives a program a person’s act or uses a figure of speech such as steps in or goes straight through', () => {
    expect(everyWord.match(/\b(speaks? for|always listens|steps? in|straight through|window stays|holds? no|holding it|holds? (only|make_|count_|order_)|resting|snacks?|piles? up|crowded)\b/gi) ?? []).toEqual([])
  })
  it('every Kids Medium example is set in back-to-school week, and names no agent the shop does not have', () => {
    expect(everyWord).not.toMatch(/\b(art|sports|spring|summer) week\b|noon bell/i)
  })
  it('no Kids Medium lesson names MCP, in any form', () => {
    expect(everyWord).not.toMatch(/MCP|model context protocol/i)
    expect(Object.values(KIDS_MEDIUM_TRY_SAMPLES).flatMap((x) => [x.right, x.wrong]).join('\n')).not.toMatch(/MCP/i)
  })
  it('only the order agent places orders at Maple Mart, and the stock agent only counts', () => {
    for (const l of lessons) {
      const text = allOf(l)
      for (const line of text.split('\n')) if (/\borders?\b/i.test(line) && /\bagent\b/i.test(line)) expect(line, l.key).toMatch(/order agent/)
      expect(text, l.key).not.toMatch(/stock agent[^.\n]*\b(orders|places|buys)\b/)
    }
    const byTerm = (t: string) => lessons.find((l) => l.introduces[0] === t)!
    expect(byTerm('permission').example.text).toMatch(/order agent +order_supplies\n/)
    expect(byTerm('permission').example.text).toMatch(/stock agent +count_boxes\n/)
    expect(byTerm('system map').example.text).toMatch(/order agent +the only agent that places orders/)
    expect(byTerm('system map').example.text).toMatch(/stock agent +counts the boxes, and only counts/)
  })
  it('spending past Milo’s limit waits for Milo’s yes', () => {
    const l = lessons.find((x) => x.introduces[0] === 'propose and decide')!
    expect(l.example.text).toMatch(/more than 8 boxes waits for Milo’s yes/)
    expect(l.intro).toMatch(/past Milo’s limit waits for his yes/)
    expect(l.exercise.reason).toMatch(/waits for Milo’s yes/)
    expect(lessons.find((x) => x.introduces[0] === 'system map')!.example.text).toMatch(/spending past Milo’s limit waits for his yes/)
  })
})
