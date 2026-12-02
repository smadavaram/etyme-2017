import { describe, it, expect } from 'vitest'
import { NON_IT_COMPLEX as LEVEL, NON_IT_COMPLEX_BUILDS_ON, NON_IT_COMPLEX_GLOSSARY, NON_IT_COMPLEX_TRY_SAMPLES, NON_IT_RECAP } from '@/lib/training/courses/non-it-complex'
import { NON_IT_SIMPLE, NON_IT_SIMPLE_GLOSSARY, NON_IT_GOOD_AT } from '@/lib/training/courses/non-it-simple'
import { NON_IT_MEDIUM, NON_IT_MEDIUM_GLOSSARY } from '@/lib/training/courses/non-it-medium'
import { IT_UPGRADE_COMPLEX } from '@/lib/training/courses/it-upgrade-complex'
import { IT_UPGRADE_SIMPLE } from '@/lib/training/courses/it-upgrade-simple'
import { IT_UPGRADE_MEDIUM } from '@/lib/training/courses/it-upgrade-medium'
import { ENTRY_LEVEL_COMPLEX } from '@/lib/training/courses/entry-level-complex'
import { ENTRY_LEVEL_SIMPLE } from '@/lib/training/courses/entry-level-simple'
import { ENTRY_LEVEL_MEDIUM } from '@/lib/training/courses/entry-level-medium'
import { trackOf, lessonsOf, COURSES, VERSION } from '@/lib/training/courses/index'
import { lessonGaps, termGaps, foundationGaps, shapeGaps, mentionsPrice, videoSlotWords } from '@/lib/training/courses/shape'
import { OPENING_CARDS, NOT_LIVE_YET } from '@/lib/training/courses/opening'
import { evaluateTryIt, checkExercise } from '@/lib/training/courses/try-it'
import type { Lesson, Level } from '@/lib/training/courses/types'
import { britishSpellings, wordsNobodyUses } from '@/lib/positioning'

const lessons: Lesson[] = LEVEL.chapters.flatMap((c) => c.lessons)
const proseOf = (l: Lesson): string[] => [
  l.title, l.intro, ...(l.example.mono ? [] : [l.example.text]), l.tryIt.prompt, l.tryIt.expected,
  ...l.tryIt.rules.map((r) => r.says), l.exercise.question, ...l.exercise.choices, l.exercise.reason,
]
const allOf = (l: Lesson): string => [...proseOf(l), l.example.text, l.tryIt.starter].join('\n')
const sentences = (text: string): string[] => text.split(/(?<=[.?!]|[.?!]”)\s+/).map((s) => s.trim()).filter(Boolean)
const says = (term: string) => new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?\\b`, 'i')
const levelWords = (lv: Level): string => [lv.project.title, ...lv.project.checklist, ...lv.chapters.map((c) => c.title), ...lv.chapters.flatMap((c) => c.lessons).map(allOf)].join('\n')
const everyWord = levelWords(LEVEL)
const byKey = (k: string) => lessons.find((l) => l.key === k)!

describe('Non-IT, the Complex level: its shape', () => {
  it('has three chapters, numbered seven to nine, each with at least three lessons', () => {
    expect(LEVEL.key).toBe('complex')
    expect(LEVEL.chapters.map((c) => c.key.slice(0, 9))).toEqual(['nonit-ch7', 'nonit-ch8', 'nonit-ch9'])
    for (const c of LEVEL.chapters) expect(c.lessons.length, c.title).toBeGreaterThanOrEqual(3)
  })
  it('every lesson has an intro, an example, a try-it with checks and an exercise with at least three choices', () => {
    expect(lessonGaps({ key: 'non-it', title: 'Non-IT', goodAt: [], levels: [LEVEL] })).toEqual([])
    for (const l of lessons) expect(l.exercise.choices.length, l.key).toBeGreaterThanOrEqual(3)
  })
  it('no two lessons share a key, and every key says Non-IT level three', () => {
    const keys = lessons.map((l) => l.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const k of keys) expect(k).toMatch(/^nonit-3-[789]-\d$/)
  })
  it('the level closes with one hands-on project, ticked as a checklist', () => {
    expect(LEVEL.project.checklist.length).toBeGreaterThanOrEqual(8)
    expect(new Set(LEVEL.project.checklist).size).toBe(LEVEL.project.checklist.length)
  })
  it('every lesson works without a video, and its slot reads Video coming', () => {
    for (const l of lessons) expect(videoSlotWords(l.video), l.key).toBe('Video coming')
  })
  it('the Non-IT track reads Simple, Medium, then Complex: nine chapters in three levels, no key twice, no term early', () => {
    const track = trackOf('non-it')!
    expect(track.levels).toEqual([NON_IT_SIMPLE, NON_IT_MEDIUM, LEVEL])
    expect(shapeGaps(track)).toEqual([])
    expect(termGaps(track)).toEqual([])
    const keys = lessonsOf(track).map((f) => f.lesson.key)
    expect(new Set(keys).size).toBe(keys.length)
    expect(lessonsOf(track)[NON_IT_SIMPLE_GLOSSARY.length + NON_IT_MEDIUM_GLOSSARY.length].lesson.key).toBe('nonit-3-7-1')
  })
  it('the Non-IT card is live, its track being complete', () => {
    const card = OPENING_CARDS.find((c) => c.track === 'non-it')!
    expect(card.live).toBe(true)
    expect(NOT_LIVE_YET).toBe('Not live yet')
  })
  it('adding the Complex level leaves the IT — Upgrade and Entry Level tracks as they were', () => {
    expect(trackOf('it-upgrade')!.levels).toEqual([IT_UPGRADE_SIMPLE, IT_UPGRADE_MEDIUM, IT_UPGRADE_COMPLEX])
    expect(trackOf('entry')!.levels).toEqual([ENTRY_LEVEL_SIMPLE, ENTRY_LEVEL_MEDIUM, ENTRY_LEVEL_COMPLEX])
  })
})

describe('Non-IT, the Complex level: one new idea a step', () => {
  it('every lesson builds exactly one term, in the glossary’s order', () => {
    for (const l of lessons) expect(l.introduces.length, l.key).toBe(1)
    expect(lessons.map((l) => l.introduces[0])).toEqual([...NON_IT_COMPLEX_GLOSSARY])
  })
  it('no Non-IT Complex lesson says a term before the step that builds it', () => {
    const found: string[] = []
    lessons.forEach((l, i) => {
      for (const later of NON_IT_COMPLEX_GLOSSARY.slice(i + 1)) if (says(later).test(allOf(l))) found.push(`${l.key} says "${later}" early`)
    })
    expect(found).toEqual([])
  })
  it('the Simple and Medium levels never say a term the Complex level builds', () => {
    const earlier = [levelWords(NON_IT_SIMPLE), levelWords(NON_IT_MEDIUM)].join('\n')
    expect(NON_IT_COMPLEX_GLOSSARY.filter((t) => says(t).test(earlier))).toEqual([])
  })
  it('a lesson says the term it builds, and declares every earlier term of this level its words use', () => {
    const gaps: string[] = []
    lessons.forEach((l, i) => {
      if (!says(l.introduces[0]).test(l.intro)) gaps.push(`${l.key} never says "${l.introduces[0]}"`)
      for (const earlier of NON_IT_COMPLEX_GLOSSARY.slice(0, i)) if (says(earlier).test(allOf(l)) && !l.uses.includes(earlier)) gaps.push(`${l.key} says "${earlier}" and does not declare it`)
    })
    expect(gaps).toEqual([])
  })
  it('Agent, Skill and Agentic are not re-taught in the Non-IT Complex level', () => {
    for (const t of ['agent', 'skill', 'agentic']) expect(NON_IT_COMPLEX_GLOSSARY, t).not.toContain(t)
    for (const l of lessons) {
      expect(l.introduces.map((t) => t.toLowerCase()), l.key).not.toEqual(expect.arrayContaining(['agent']))
      expect(l.intro, l.key).not.toMatch(/\b(an agent|a skill|agentic)\b[^.]*\bis\b/i)
    }
    for (const t of NON_IT_COMPLEX_BUILDS_ON) expect([...NON_IT_SIMPLE_GLOSSARY, ...NON_IT_MEDIUM_GLOSSARY], t).toContain(t)
    expect(foundationGaps(trackOf('non-it')!)).toEqual([])
  })
  it('the level maps content modules three to six onto three chapters: what the agents stand on, where habits come from and what running it takes, then knowing it works', () => {
    expect(LEVEL.chapters[0].lessons.map((l) => l.introduces[0])).toEqual(['lookup', 'chunk', 'citation', 'fact map', 'MCP', 'search limit', 'review date'])
    expect(LEVEL.chapters[1].lessons.map((l) => l.introduces[0])).toEqual(['training data', 'fine-tuning', 'add-on', 'student model', 'score gaming', 'graphics chip', 'prompt caching', 'spend per finished order'])
    expect(LEVEL.chapters[2].lessons.map((l) => l.introduces[0])[0]).toBe('drift')
    expect(lessons[lessons.length - 1].introduces).toEqual(['production-ready'])
  })
  it('a hard limit stays in code wherever a lesson teaches the model to learn, to look things up or to resist a trick', () => {
    expect(byKey('nonit-3-7-6').intro).toMatch(/code sets the search limit/)
    expect(byKey('nonit-3-8-5').example.text).toMatch(/still enforced in code/)
    expect(byKey('nonit-3-9-5').intro).toMatch(/the model only suggests, and code checks every act/)
    expect(byKey('nonit-3-8-2').intro).toMatch(/never in fine-tuning/)
  })
})

describe('Non-IT: MCP is named only at its Complex step', () => {
  const mcp = /\bMCP\b|model context protocol/i
  it('no Non-IT lesson before its Complex step names MCP', () => {
    const track = trackOf('non-it')!
    const early: string[] = []
    if (mcp.test(track.goodAt.join('\n'))) early.push('What you will be good at')
    for (const lv of track.levels) {
      if (lv.key !== 'complex' && mcp.test([lv.project.title, ...lv.project.checklist].join('\n'))) early.push(lv.project.key)
      for (const ch of lv.chapters) {
        if (mcp.test(ch.title) && lv.key !== 'complex') early.push(ch.key)
        for (const l of ch.lessons) {
          if (l.introduces.includes('MCP')) { expect(early).toEqual([]); expect(lv.key).toBe('complex'); return }
          if (mcp.test(allOf(l)) || l.uses.includes('MCP')) early.push(l.key)
        }
      }
    }
    throw new Error('no lesson builds MCP')
  })
  it('the Complex step says the plain words first, the connection server you met, then gives the name', () => {
    const l = lessons.find((x) => x.introduces.includes('MCP'))!
    expect(l.uses).toContain('connection server')
    expect(l.intro).toMatch(/you met the connection server/)
    expect(l.intro).toMatch(/Its name is MCP/)
    expect(l.intro.indexOf('connection server')).toBeLessThan(l.intro.indexOf('MCP'))
  })
})

describe('Non-IT, the Complex level: try it and the exercise', () => {
  it('every try-it has a sample its checks accept and a sample they refuse', () => {
    expect(Object.keys(NON_IT_COMPLEX_TRY_SAMPLES).sort()).toEqual(lessons.map((l) => l.key).sort())
    for (const l of lessons) {
      const s = NON_IT_COMPLEX_TRY_SAMPLES[l.key]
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

describe('Non-IT, the Complex level: the words and our own examples', () => {
  it('no sentence a learner reads is longer than twenty-five words, and an intro is five sentences at most', () => {
    const prose = [LEVEL.project.title, ...LEVEL.project.checklist, ...LEVEL.chapters.map((c) => c.title), ...lessons.flatMap(proseOf), ...NON_IT_RECAP.map((r) => r.youDid)]
    expect(prose.flatMap(sentences).filter((s) => s.split(/\s+/).length > 25)).toEqual([])
    expect(lessons.filter((l) => sentences(l.intro).length > 5).map((l) => l.key)).toEqual([])
  })
  it('the level says no price, no real firm’s or product’s name, neither of the two words nobody uses, and no British spelling', () => {
    expect(mentionsPrice(everyWord)).toBe(false)
    expect(wordsNobodyUses(everyWord)).toEqual([])
    expect(britishSpellings(everyWord)).toEqual([])
    expect(everyWord.match(/\b(?:Inc|LLC|Ltd|Corp)\b/g) ?? []).toEqual([])
    expect(everyWord).not.toMatch(/\b(CUDA|Nvidia|Google|OpenAI|LoRA|TPU|GPU|CPU)\b/i)
    expect(everyWord).not.toMatch(/\bTapin (trains|places|teaches)\b|\bfounder\b|\bEtyme’s own\b/i)
  })
  it('no lesson names a source, creator, video or transcript', () => {
    for (const l of lessons) expect(allOf(l), l.key).not.toMatch(/\b(source|creator|video|transcript|segment|channel|paper)s?\b/i)
  })
  it('every example is at Maple Mart, and Grace, twelve years in fresh produce, is in the level’s examples', () => {
    for (const l of lessons) expect(l.example.text, l.key).toMatch(/Maple Mart/)
    expect(lessons.filter((l) => /\bGrace\b/.test(allOf(l))).length).toBeGreaterThanOrEqual(5)
  })
  it('the Non-IT Complex level has its own examples, not the IT or Entry Level tracks’', () => {
    for (const other of [IT_UPGRADE_COMPLEX, ENTRY_LEVEL_COMPLEX]) {
      const theirs = other.chapters.flatMap((c) => c.lessons)
      const lines = new Set(theirs.flatMap((l) => l.example.text.split('\n')).map((s) => s.trim().toLowerCase()).filter((s) => s.length > 12))
      const shared = lessons.flatMap((l) => l.example.text.split('\n').map((s) => s.trim().toLowerCase()).filter((s) => lines.has(s)).map((s) => `${l.key}: ${s}`))
      expect(shared).toEqual([])
      const intros = new Set(theirs.map((l) => l.intro)), questions = new Set(theirs.map((l) => l.exercise.question)), titles = new Set(theirs.map((l) => l.title))
      for (const l of lessons) {
        expect(intros.has(l.intro), l.key).toBe(false)
        expect(questions.has(l.exercise.question), l.key).toBe(false)
        expect(titles.has(l.title), l.key).toBe(false)
      }
    }
    // The IT track's own scenarios stay the IT track's.
    expect(everyWord).not.toMatch(/\b(milk|dairy|eggs?|cartons?|bread|bakery|farm shop|till notes?|holiday weekend|place_order|handbook|MM-R-2291|MM-0412)\b/i)
    // The Entry Level track's own scenarios stay the Entry Level track's.
    expect(everyWord).not.toMatch(/\b(Nia|shopping bags?|paper towels?|rice|apples?|flowers?|send_order|staff guide|staff helper|oat drink|coffee|soap|bananas?|candles?|MM-Q-5240|MM-B207)\b/i)
  })
  it('the level tells its own stories, not the source’s: no refund, no old-page diagnosis, no dropped-unit handoff, no day-first date, no shelf-label capstone', () => {
    expect(everyWord).not.toMatch(/\brefunds?\b|\bwarranty\b|\bblender\b|\bpolicy v[34]\b|\bsupport tickets?\b/i)
    expect(everyWord).not.toMatch(/old page|not a model problem|handoff dropped|dropped (a |the )?unit|day first|shelf label/i)
    expect(byKey('nonit-3-9-7').example.text).toMatch(/see it[\s\S]*find it[\s\S]*fix it[\s\S]*keep it/)
    expect(byKey('nonit-3-9-7').example.text).toMatch(/watermelon/)
  })
  it('no Non-IT Complex lesson copies a long line from another track', () => {
    const piecesOf = (l: Lesson): string[] => [
      l.title, ...sentences(l.intro), ...l.example.text.split('\n'), l.tryIt.prompt, ...sentences(l.tryIt.expected),
      ...l.tryIt.rules.map((r) => r.says), l.exercise.question, ...l.exercise.choices, l.exercise.reason,
    ]
    const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')
    const mine = [LEVEL.project.title, ...LEVEL.project.checklist, ...LEVEL.chapters.map((c) => c.title), ...lessons.flatMap(piecesOf), ...NON_IT_RECAP.map((r) => r.youDid)]
      .map(norm).filter((s) => s.length >= 40)
    for (const course of COURSES) for (const track of course.tracks) {
      if (track.key === 'non-it') continue
      const theirs = norm([...track.levels.flatMap((lv) => [lv.project.title, ...lv.project.checklist, ...lv.chapters.map((c) => c.title),
        ...lv.chapters.flatMap((c) => c.lessons).flatMap(piecesOf)]), ...(track.recap ?? []).map((r) => r.youDid)].join('\n'))
      expect(mine.filter((s) => theirs.includes(s)), track.key).toEqual([])
    }
  })
  it('the level carries the course version stamp, Version: Dec 2026', () => {
    expect(VERSION).toBe('Version: Dec 2026')
    expect(`Version: ${COURSES.find((c) => c.tracks.some((t) => t.levels.includes(LEVEL)))!.version}`).toBe(VERSION)
  })
})

describe('Non-IT: the recap that closes the track', () => {
  it('recaps every line of What you will be good at, in order, each with where the learner did it', () => {
    expect(NON_IT_RECAP.map((r) => r.goodAt)).toEqual(NON_IT_GOOD_AT)
    expect(trackOf('non-it')!.recap).toBe(NON_IT_RECAP)
    for (const r of NON_IT_RECAP) {
      expect(r.youDid, r.goodAt).toMatch(/^You /)
      expect(sentences(r.youDid).length, r.goodAt).toBeLessThanOrEqual(2)
    }
  })
})

describe('Non-IT: Maple Mart’s facts hold in every lesson', () => {
  it('only one Maple Mart agent places orders, in every Non-IT lesson', () => {
    const every = lessonsOf(trackOf('non-it')!).map((f) => f.lesson)
    expect(every.filter((l) => l.key.startsWith('nonit-3-')).length).toBe(lessons.length)
    for (const l of every) {
      const text = allOf(l)
      for (const line of text.split('\n')) if (/\borders?\b/i.test(line) && /\bagent\b/i.test(line)) expect(line, l.key).toMatch(/order agent/)
      expect(text, l.key).not.toMatch(/stock agent[^.\n]*\b(orders|ordered|places)\b/)
      expect(text, l.key).not.toMatch(/(stock|label|binder)[^.\n]*\b(holds?|may call)\b[^.\n]*order_produce/)
      expect(text, l.key).not.toMatch(/binder agent[^.\n]*\b(orders|ordered|places|buys)\b/)
    }
    expect(byKey('nonit-3-9-7').example.text).toMatch(/the order agent asks Milo to approve/)
    expect(byKey('nonit-3-9-7').example.text).toMatch(/the stock agent counted 4/)
  })
  it('spending past the limit waits for Milo’s yes, in every Complex lesson that spends', () => {
    expect(byKey('nonit-3-9-5').example.text).toMatch(/more than 10 crates waits for Milo/)
    expect(byKey('nonit-3-8-5').example.text).toMatch(/More than 10 crates still waits for Milo’s yes/)
    expect(byKey('nonit-3-9-7').example.text).toMatch(/asks Milo to approve 34 crates/)
  })
})
