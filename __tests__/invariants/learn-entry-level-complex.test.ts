import { describe, it, expect } from 'vitest'
import { ENTRY_LEVEL_COMPLEX as LEVEL, ENTRY_COMPLEX_BUILDS_ON, ENTRY_COMPLEX_GLOSSARY, ENTRY_COMPLEX_TRY_SAMPLES, ENTRY_LEVEL_RECAP } from '@/lib/training/courses/entry-level-complex'
import { ENTRY_LEVEL_SIMPLE, ENTRY_SIMPLE_GLOSSARY, ENTRY_LEVEL_GOOD_AT } from '@/lib/training/courses/entry-level-simple'
import { ENTRY_LEVEL_MEDIUM, ENTRY_MEDIUM_GLOSSARY } from '@/lib/training/courses/entry-level-medium'
import { IT_UPGRADE_COMPLEX } from '@/lib/training/courses/it-upgrade-complex'
import { IT_UPGRADE_SIMPLE } from '@/lib/training/courses/it-upgrade-simple'
import { IT_UPGRADE_MEDIUM } from '@/lib/training/courses/it-upgrade-medium'
import { trackOf, lessonsOf, COURSES, VERSION } from '@/lib/training/courses/index'
import { lessonGaps, termGaps, foundationGaps, shapeGaps, mentionsPrice, videoSlotWords } from '@/lib/training/courses/shape'
import { OPENING_CARDS } from '@/lib/training/courses/opening'
import { evaluateTryIt, checkExercise } from '@/lib/training/courses/try-it'
import type { Lesson, Level } from '@/lib/training/courses/types'
import { britishSpellings, wordsNobodyUses } from '@/lib/positioning'

const lessons: Lesson[] = LEVEL.chapters.flatMap((c) => c.lessons)
const itLessons: Lesson[] = IT_UPGRADE_COMPLEX.chapters.flatMap((c) => c.lessons)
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

describe('Entry Level, the Complex level: its shape', () => {
  it('has three chapters, numbered seven to nine, each with at least three lessons', () => {
    expect(LEVEL.key).toBe('complex')
    expect(LEVEL.chapters.map((c) => c.key.slice(0, 9))).toEqual(['entry-ch7', 'entry-ch8', 'entry-ch9'])
    for (const c of LEVEL.chapters) expect(c.lessons.length, c.title).toBeGreaterThanOrEqual(3)
  })
  it('every lesson has an intro, an example, a try-it with checks and an exercise with at least three choices', () => {
    expect(lessonGaps({ key: 'entry', title: 'Entry Level', goodAt: [], levels: [LEVEL] })).toEqual([])
    for (const l of lessons) expect(l.exercise.choices.length, l.key).toBeGreaterThanOrEqual(3)
  })
  it('no two lessons share a key, and every key says entry level three', () => {
    const keys = lessons.map((l) => l.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const k of keys) expect(k).toMatch(/^entry-3-[789]-\d$/)
  })
  it('the level closes with one hands-on project, ticked as a checklist', () => {
    expect(LEVEL.project.checklist.length).toBeGreaterThanOrEqual(8)
    expect(new Set(LEVEL.project.checklist).size).toBe(LEVEL.project.checklist.length)
  })
  it('every lesson works without a video, and its slot reads Video coming', () => {
    for (const l of lessons) expect(videoSlotWords(l.video), l.key).toBe('Video coming')
  })
  it('the Entry Level track reads Simple, Medium, then Complex: nine chapters in three levels, no key twice, no term early', () => {
    const track = trackOf('entry')!
    expect(track.levels).toEqual([ENTRY_LEVEL_SIMPLE, ENTRY_LEVEL_MEDIUM, LEVEL])
    expect(shapeGaps(track)).toEqual([])
    expect(termGaps(track)).toEqual([])
    const keys = lessonsOf(track).map((f) => f.lesson.key)
    expect(new Set(keys).size).toBe(keys.length)
    expect(lessonsOf(track)[ENTRY_SIMPLE_GLOSSARY.length + ENTRY_MEDIUM_GLOSSARY.length].lesson.key).toBe('entry-3-7-1')
  })
  it('with all three levels written, the Entry Level card still reads Not live yet: marking it live is the architect’s call', () => {
    expect(OPENING_CARDS.find((c) => c.track === 'entry')!.live).toBe(false)
  })
  it('adding the Complex level leaves the IT — Upgrade track as it was', () => {
    const it = trackOf('it-upgrade')!
    expect(it.levels[0]).toBe(IT_UPGRADE_SIMPLE)
    expect(it.levels[1]).toBe(IT_UPGRADE_MEDIUM)
    expect(it.levels[2]).toBe(IT_UPGRADE_COMPLEX)
  })
})

describe('Entry Level, the Complex level: one new idea a step', () => {
  it('every lesson builds exactly one term, in the glossary’s order', () => {
    for (const l of lessons) expect(l.introduces.length, l.key).toBe(1)
    expect(lessons.map((l) => l.introduces[0])).toEqual([...ENTRY_COMPLEX_GLOSSARY])
  })
  it('no Entry Level Complex lesson says a term before the step that builds it', () => {
    const found: string[] = []
    lessons.forEach((l, i) => {
      for (const later of ENTRY_COMPLEX_GLOSSARY.slice(i + 1)) if (says(later).test(allOf(l))) found.push(`${l.key} says "${later}" early`)
    })
    expect(found).toEqual([])
  })
  it('the Simple and Medium levels never say a term the Complex level builds', () => {
    const earlier = [levelWords(ENTRY_LEVEL_SIMPLE), levelWords(ENTRY_LEVEL_MEDIUM)].join('\n')
    expect(ENTRY_COMPLEX_GLOSSARY.filter((t) => says(t).test(earlier))).toEqual([])
  })
  it('a lesson says the term it builds, and declares every earlier term of this level its words use', () => {
    const gaps: string[] = []
    lessons.forEach((l, i) => {
      if (!says(l.introduces[0]).test(l.intro)) gaps.push(`${l.key} never says "${l.introduces[0]}"`)
      for (const earlier of ENTRY_COMPLEX_GLOSSARY.slice(0, i)) if (says(earlier).test(allOf(l)) && !l.uses.includes(earlier)) gaps.push(`${l.key} says "${earlier}" and does not declare it`)
    })
    expect(gaps).toEqual([])
  })
  it('Agent, Skill and Agentic are not re-taught in the Entry Level Complex level', () => {
    for (const t of ['agent', 'skill', 'agentic']) expect(ENTRY_COMPLEX_GLOSSARY, t).not.toContain(t)
    for (const l of lessons) {
      expect(l.introduces.map((t) => t.toLowerCase()), l.key).not.toEqual(expect.arrayContaining(['agent']))
      expect(l.intro, l.key).not.toMatch(/\b(an agent|a skill|agentic)\b[^.]*\bis\b/i)
    }
    for (const t of ENTRY_COMPLEX_BUILDS_ON) expect([...ENTRY_SIMPLE_GLOSSARY, ...ENTRY_MEDIUM_GLOSSARY], t).toContain(t)
    expect(foundationGaps(trackOf('entry')!)).toEqual([])
  })
  it('the level maps content modules three to six onto three chapters: what a helper stands on, where its habits come from and what running it takes, then knowing it works', () => {
    expect(LEVEL.chapters[0].lessons.map((l) => l.introduces[0])).toEqual(['lookup', 'chunk', 'fact map', 'MCP', 'search limit', 'page owner'])
    expect(LEVEL.chapters[1].lessons.map((l) => l.introduces[0])).toContain('graphics chip')
    expect(LEVEL.chapters[2].lessons.map((l) => l.introduces[0])[0]).toBe('drift')
    expect(lessons[lessons.length - 1].introduces).toEqual(['production-ready'])
  })
  it('a hard limit stays in code wherever a lesson teaches the model to learn, to look things up or to resist a trick', () => {
    expect(byKey('entry-3-7-5').intro).toMatch(/code sets a search limit/)
    expect(byKey('entry-3-8-4').example.text).toMatch(/still a rule in code/)
    expect(byKey('entry-3-9-5').intro).toMatch(/the model only proposes, and code checks every act/)
    expect(byKey('entry-3-8-2').intro).toMatch(/never in fine-tuning/)
  })
})

describe('Entry Level: MCP is named only at its Complex step', () => {
  const mcp = /\bMCP\b|model context protocol/i
  it('no Entry Level lesson before its Complex step names MCP', () => {
    const track = trackOf('entry')!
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

describe('Entry Level, the Complex level: try it and the exercise', () => {
  it('every try-it has a sample its checks accept and a sample they refuse', () => {
    expect(Object.keys(ENTRY_COMPLEX_TRY_SAMPLES).sort()).toEqual(lessons.map((l) => l.key).sort())
    for (const l of lessons) {
      const s = ENTRY_COMPLEX_TRY_SAMPLES[l.key]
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

describe('Entry Level, the Complex level: the words and our own examples', () => {
  it('no sentence a learner reads is longer than twenty-five words, and an intro is five sentences at most', () => {
    const prose = [LEVEL.project.title, ...LEVEL.project.checklist, ...LEVEL.chapters.map((c) => c.title), ...lessons.flatMap(proseOf), ...ENTRY_LEVEL_RECAP.map((r) => r.youDid)]
    expect(prose.flatMap(sentences).filter((s) => s.split(/\s+/).length > 25)).toEqual([])
    expect(lessons.filter((l) => sentences(l.intro).length > 5).map((l) => l.key)).toEqual([])
  })
  it('the level says no price, no real firm’s or product’s name, neither of the two words nobody uses, and no British spelling', () => {
    expect(mentionsPrice(everyWord)).toBe(false)
    expect(wordsNobodyUses(everyWord)).toEqual([])
    expect(britishSpellings(everyWord)).toEqual([])
    expect(everyWord.match(/\b(?:Inc|LLC|Ltd|Corp)\b/g) ?? []).toEqual([])
    expect(everyWord).not.toMatch(/\b(CUDA|Nvidia|Google|OpenAI|LoRA|TPU|GPU)\b/i)
    expect(everyWord).not.toMatch(/\bTapin (trains|places|teaches)\b|\bfounder\b|\bEtyme’s own\b/i)
  })
  it('no lesson names a source, creator, video or transcript', () => {
    for (const l of lessons) expect(allOf(l), l.key).not.toMatch(/\b(source|creator|video|transcript|segment|channel|paper)s?\b/i)
  })
  it('every example is at Maple Mart, and Nia, the newcomer, is in the level’s examples', () => {
    for (const l of lessons) expect(l.example.text, l.key).toMatch(/Maple Mart/)
    expect(lessons.filter((l) => /\bNia\b/.test(allOf(l))).length).toBeGreaterThanOrEqual(5)
  })
  it('the Entry Level Complex level has its own examples, not the IT track’s', () => {
    const itLines = new Set(itLessons.flatMap((l) => l.example.text.split('\n')).map((s) => s.trim().toLowerCase()).filter((s) => s.length > 12))
    const shared = lessons.flatMap((l) => l.example.text.split('\n').map((s) => s.trim().toLowerCase()).filter((s) => itLines.has(s)).map((s) => `${l.key}: ${s}`))
    expect(shared).toEqual([])
    const itIntros = new Set(itLessons.map((l) => l.intro)), itQuestions = new Set(itLessons.map((l) => l.exercise.question)), itTitles = new Set(itLessons.map((l) => l.title))
    for (const l of lessons) {
      expect(itIntros.has(l.intro), l.key).toBe(false)
      expect(itQuestions.has(l.exercise.question), l.key).toBe(false)
      expect(itTitles.has(l.title), l.key).toBe(false)
    }
    expect(everyWord).not.toMatch(/\b(milk|dairy|eggs?|cartons?|bread|bakery|farm shop|till notes?|holiday weekend|place_order|handbook|MM-R-2291)\b/i)
  })
  it('the level tells its own stories, not the source’s: no refund, no old-page diagnosis, no dropped handoff', () => {
    expect(everyWord).not.toMatch(/\brefunds?\b|\bwarranty\b|\bblender\b|\bpolicy v[34]\b/i)
    expect(everyWord).not.toMatch(/old page|not a model problem|handoff dropped|dropped (a |the )?unit/i)
    expect(allOf(byKey('entry-3-9-2'))).toMatch(/writes the day first/)
    expect(byKey('entry-3-9-7').example.text).toMatch(/see it[\s\S]*find it[\s\S]*fix it[\s\S]*keep it/)
  })
  it('the level carries the course version stamp, Version: Dec 2026', () => {
    expect(VERSION).toBe('Version: Dec 2026')
    expect(`Version: ${COURSES.find((c) => c.tracks.some((t) => t.levels.includes(LEVEL)))!.version}`).toBe(VERSION)
  })
})

describe('Entry Level: the recap that closes the track', () => {
  it('recaps every line of What you will be good at, in order, each with where the learner did it', () => {
    expect(ENTRY_LEVEL_RECAP.map((r) => r.goodAt)).toEqual(ENTRY_LEVEL_GOOD_AT)
    expect(trackOf('entry')!.recap).toBe(ENTRY_LEVEL_RECAP)
    for (const r of ENTRY_LEVEL_RECAP) {
      expect(r.youDid, r.goodAt).toMatch(/^You /)
      expect(sentences(r.youDid).length, r.goodAt).toBeLessThanOrEqual(2)
    }
  })
})

describe('Entry Level: Maple Mart’s facts hold in every lesson', () => {
  const everyEntryLesson = lessonsOf(trackOf('entry')!).map((f) => f.lesson)
  it('only one Maple Mart agent places orders, in every Entry Level lesson', () => {
    expect(everyEntryLesson.filter((l) => l.key.startsWith('entry-3-')).length).toBe(lessons.length)
    for (const l of everyEntryLesson) {
      const text = allOf(l)
      expect(text, l.key).not.toMatch(/stock agent[^.\n]*(\borders\b|\bordered\b|send_order \(|may call send_order|holds send_order)/)
      expect(text, l.key).not.toMatch(/\bagent \d +orders\b/)
      expect(text, l.key).not.toMatch(/(stock|notice|news|shift|staff)[^.\n]*\b(holds?|may call)\b[^.\n]*send_order/)
      expect(text, l.key).not.toMatch(/staff helper[^.\n]*\b(orders|ordered|places)\b/)
    }
    expect(byKey('entry-3-9-7').example.text).toMatch(/the order agent asks Milo to approve/)
    expect(byKey('entry-3-9-7').example.text).toMatch(/the stock agent counted 0/)
  })
})
