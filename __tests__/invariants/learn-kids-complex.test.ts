import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { KIDS_COMPLEX as LEVEL, KIDS_COMPLEX_BUILDS_ON, KIDS_COMPLEX_GLOSSARY, KIDS_COMPLEX_TRY_SAMPLES, KIDS_RECAP } from '@/lib/training/courses/kids-complex'
import { KIDS_SIMPLE, KIDS_SIMPLE_GLOSSARY, KIDS_GOOD_AT } from '@/lib/training/courses/kids-simple'
import { KIDS_MEDIUM, KIDS_MEDIUM_GLOSSARY } from '@/lib/training/courses/kids-medium'
import { trackOf, lessonsOf, COURSES, VERSION } from '@/lib/training/courses/index'
import { lessonGaps, termGaps, foundationGaps, shapeGaps, mentionsPrice, videoSlotWords, wordsOf } from '@/lib/training/courses/shape'
import { OPENING_CARDS, NOT_LIVE_YET } from '@/lib/training/courses/opening'
import { evaluateTryIt, checkExercise } from '@/lib/training/courses/try-it'
import type { Lesson, Level, Track } from '@/lib/training/courses/types'
import { britishSpellings, wordsNobodyUses } from '@/lib/positioning'

const lessons: Lesson[] = LEVEL.chapters.flatMap((c) => c.lessons)
const others = (['it-upgrade', 'entry', 'non-it'] as const).map((k) => trackOf(k)!)
const proseOf = (l: Lesson): string[] => [
  l.title, l.intro, ...(l.example.mono ? [] : [l.example.text]), l.tryIt.prompt, l.tryIt.expected,
  ...l.tryIt.rules.map((r) => r.says), l.exercise.question, ...l.exercise.choices, l.exercise.reason,
]
const allOf = (l: Lesson): string => [...proseOf(l), l.example.text, l.tryIt.starter].join('\n')
const sentences = (text: string): string[] => text.split(/(?<=[.?!]|[.?!]”)\s+/).map((s) => s.trim()).filter(Boolean)
const says = (term: string) => new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?\\b`, 'i')
const levelWords = (lv: Level): string => [lv.project.title, ...lv.project.checklist, ...lv.chapters.map((c) => c.title), ...lv.chapters.flatMap((c) => c.lessons).map(allOf)].join('\n')
const everyWord = [levelWords(LEVEL), ...KIDS_RECAP.map((r) => r.youDid)].join('\n')
const byTerm = (t: string) => lessons.find((l) => l.introduces[0] === t)!

describe('Kids / student, the Complex level: its shape', () => {
  it('has three chapters, numbered seven to nine, each with at least three lessons', () => {
    expect(LEVEL.key).toBe('complex')
    expect(LEVEL.chapters.map((c) => c.key.slice(0, 8))).toEqual(['kids-ch7', 'kids-ch8', 'kids-ch9'])
    for (const c of LEVEL.chapters) expect(c.lessons.length, c.title).toBeGreaterThanOrEqual(3)
  })
  it('every lesson has an intro, an example, a try-it with checks and an exercise with at least three choices', () => {
    expect(lessonGaps({ key: 'kids', title: 'Kids / student', goodAt: [], levels: [LEVEL] })).toEqual([])
    for (const l of lessons) expect(l.exercise.choices.length, l.key).toBeGreaterThanOrEqual(3)
  })
  it('no two lessons share a key, and every key says Kids level three', () => {
    const keys = lessons.map((l) => l.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const k of keys) expect(k).toMatch(/^kids-3-[789]-\d$/)
  })
  it('the level closes with one hands-on project, ticked as a checklist', () => {
    expect(LEVEL.project.checklist.length).toBeGreaterThanOrEqual(8)
    expect(new Set(LEVEL.project.checklist).size).toBe(LEVEL.project.checklist.length)
  })
  it('every lesson works without a video, and shows no video slot until one exists', () => {
    for (const l of lessons) expect(videoSlotWords(l.video), l.key).toBeNull()
  })
  it('the Kids track reads Simple, Medium, then Complex: nine chapters in three levels, no key twice, no term early', () => {
    const track = trackOf('kids')!
    expect(track.levels).toEqual([KIDS_SIMPLE, KIDS_MEDIUM, LEVEL])
    expect(shapeGaps(track)).toEqual([])
    expect(termGaps(track)).toEqual([])
    const keys = lessonsOf(track).map((f) => f.lesson.key)
    expect(new Set(keys).size).toBe(keys.length)
    // Bridge and consolidation lessons build no term, so the count is of teaching lessons (course QA item 26).
    expect(lessonsOf(track).filter((x) => !x.lesson.kind)[KIDS_SIMPLE_GLOSSARY.length + KIDS_MEDIUM_GLOSSARY.length].lesson.key).toBe('kids-3-7-1')
  })
  it('the Kids card is live, its track being complete', () => {
    const card = OPENING_CARDS.find((c) => c.track === 'kids')!
    expect(card.live).toBe(true)
    expect(card.live ? 'Live' : NOT_LIVE_YET).toBe('Live')
  })
  it('adding the Kids Complex level leaves the other three tracks with their three levels', () => {
    for (const t of others) expect(t.levels.map((l) => l.key), t.key).toEqual(['simple', 'medium', 'complex'])
  })
})

describe('Kids / student, the Complex level: one new idea a step', () => {
  it('every lesson builds exactly one term, in the glossary’s order', () => {
    for (const l of lessons) expect(l.introduces.length, l.key).toBe(1)
    expect(lessons.map((l) => l.introduces[0])).toEqual([...KIDS_COMPLEX_GLOSSARY])
  })
  it('no Kids Complex lesson says a term before the step that builds it', () => {
    const found: string[] = []
    lessons.forEach((l, i) => {
      for (const later of KIDS_COMPLEX_GLOSSARY.slice(i + 1)) if (says(later).test(allOf(l))) found.push(`${l.key} says "${later}" early`)
    })
    expect(found).toEqual([])
  })
  it('the Simple and Medium levels never say a term the Complex level builds', () => {
    const earlier = [levelWords(KIDS_SIMPLE), levelWords(KIDS_MEDIUM)].join('\n')
    expect(KIDS_COMPLEX_GLOSSARY.filter((t) => says(t).test(earlier))).toEqual([])
  })
  it('a lesson says the term it builds, and declares every earlier term of this level its words use', () => {
    const gaps: string[] = []
    lessons.forEach((l, i) => {
      if (!says(l.introduces[0]).test(l.intro)) gaps.push(`${l.key} never says "${l.introduces[0]}"`)
      for (const earlier of KIDS_COMPLEX_GLOSSARY.slice(0, i)) if (says(earlier).test(allOf(l)) && !l.uses.includes(earlier)) gaps.push(`${l.key} says "${earlier}" and does not declare it`)
    })
    expect(gaps).toEqual([])
  })
  it('Agent, Skill and Agentic stay taught in the Simple level, and this level uses them without teaching them again', () => {
    for (const t of ['agent', 'skill', 'agentic']) expect(KIDS_COMPLEX_GLOSSARY, t).not.toContain(t)
    for (const t of KIDS_COMPLEX_BUILDS_ON) expect([...KIDS_SIMPLE_GLOSSARY, ...KIDS_MEDIUM_GLOSSARY], t).toContain(t)
    for (const l of lessons) expect(l.intro, l.key).not.toMatch(/\b(an agent is|a skill is|agentic (is|means))\b/i)
    expect(foundationGaps(trackOf('kids')!)).toEqual([])
  })
  it('the level maps the same ideas as the other Complex levels: facts to stand on, how a model learns and runs, then knowing it still works', () => {
    expect(LEVEL.chapters[0].lessons.map((l) => l.introduces[0])).toEqual(['lookup', 'chunk', 'citation', 'fact map', 'MCP', 'search limit', 'check date'])
    expect(LEVEL.chapters[1].lessons.map((l) => l.introduces[0])).toEqual(['practice set', 'fine-tuning', 'student model', 'score trick', 'graphics chip', 'prompt caching', 'tokens per finished job'])
    expect(LEVEL.chapters[2].lessons.map((l) => l.introduces[0])[0]).toBe('drift')
    expect(lessons[lessons.length - 1].introduces).toEqual(['production-ready'])
  })
  it('a hard limit stays in code wherever a lesson teaches the model to look things up, to learn or to resist a trick', () => {
    expect(byTerm('search limit').intro).toMatch(/search limit in code/)
    expect(byTerm('score trick').example.text).toMatch(/Held in code/)
    expect(byTerm('prompt injection').intro).toMatch(/a rule written in code makes sure of it/)
    expect(byTerm('fine-tuning').intro).toMatch(/never in fine-tuning/)
  })
})

describe('Kids / student: MCP appears only at its introducing step, after the plain words', () => {
  const mcp = /\bMCP\b|model context protocol/i
  it('no Kids lesson, project, list or recap names MCP except the one Complex step that builds it', () => {
    const track: Track = trackOf('kids')!
    const named: string[] = []
    if (mcp.test(track.goodAt.join('\n'))) named.push('What you will be good at')
    if (mcp.test((track.recap ?? []).map((r) => r.youDid).join('\n'))) named.push('the recap')
    for (const lv of track.levels) {
      if (mcp.test([lv.project.title, ...lv.project.checklist].join('\n'))) named.push(lv.project.key)
      for (const ch of lv.chapters) {
        if (mcp.test(ch.title)) named.push(ch.key)
        for (const l of ch.lessons) if (!l.introduces.includes('MCP') && (mcp.test(allOf(l)) || l.uses.includes('MCP'))) named.push(l.key)
      }
    }
    expect(named).toEqual([])
    expect(lessons.filter((l) => l.introduces.includes('MCP')).map((l) => l.key)).toEqual(['kids-3-7-5'])
    expect(Object.entries(KIDS_COMPLEX_TRY_SAMPLES).filter(([, s]) => mcp.test(s.right + s.wrong))).toEqual([])
  })
  it('nowhere else in the level’s file is MCP written, not even in a comment', () => {
    const source = readFileSync(join(process.cwd(), 'src/lib/training/courses/kids-complex.ts'), 'utf8')
    const start = source.indexOf("key: 'kids-3-7-5'")
    const end = source.indexOf("key: 'kids-3-7-6'")
    const outside = source.slice(0, start) + source.slice(end)
    expect(outside.split('\n').filter((line) => mcp.test(line) && !/'MCP', 'search limit'/.test(line))).toEqual([])
  })
  it('the Complex step says the plain words first, the connection server you met, then gives the name', () => {
    const l = byTerm('MCP')
    expect(l.uses).toContain('connection server')
    expect(l.intro).toMatch(/Remember the connection server from chapter 5/)
    expect(l.intro).toMatch(/Its name is MCP/)
    expect(l.intro.indexOf('connection server')).toBeLessThan(l.intro.indexOf('MCP'))
  })
})

describe('Kids / student, the Complex level: try it and the exercise', () => {
  it('no exercise gives itself away: the choices all start the same way, never only the wrong ones with a stray word', () => {
    for (const l of lessons) {
      const firsts = l.exercise.choices.map((c) => c.split(' ')[0].toLowerCase())
      const right = firsts[l.exercise.correctIndex]
      const wrongs = firsts.filter((_, i) => i !== l.exercise.correctIndex)
      const shared = wrongs.every((w) => w === wrongs[0]) && wrongs[0] !== right && ['at', 'in', 'on', 'to', 'by'].includes(wrongs[0])
      expect(shared, l.key).toBe(false)
    }
  })
  it('every try-it has a sample its checks accept and a sample they refuse', () => {
    expect(Object.keys(KIDS_COMPLEX_TRY_SAMPLES).sort()).toEqual(lessons.map((l) => l.key).sort())
    for (const l of lessons) {
      const s = KIDS_COMPLEX_TRY_SAMPLES[l.key]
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
  it('no Kids Complex lesson asks the learner for a name, age, school, address or email', () => {
    const ASKS = /\b(your|you)\b[^.?!]*\b(name|age|school|address|e-?mail|phone|birthday|town|city|password)\b|\bhow old\b|\bwhere (do )?you live\b|\be-?mail\b|\baddress\b|\bpassword\b/i
    for (const l of lessons) for (const text of [l.tryIt.prompt, l.tryIt.starter, ...l.tryIt.rules.map((r) => r.says), l.exercise.question]) expect(text, l.key).not.toMatch(ASKS)
    for (const c of LEVEL.project.checklist) expect(c, c).not.toMatch(ASKS)
  })
})

describe('Kids / student, the Complex level: the words and our own examples', () => {
  it('every Kids Complex sentence a learner reads is under twenty words, and an intro is five sentences at most', () => {
    const prose = [LEVEL.project.title, ...LEVEL.project.checklist, ...LEVEL.chapters.map((c) => c.title), ...lessons.flatMap(proseOf), ...KIDS_RECAP.map((r) => r.youDid)]
    expect(prose.flatMap(sentences).filter((s) => s.split(/\s+/).length >= 20)).toEqual([])
    expect(lessons.filter((l) => sentences(l.intro).length > 5).map((l) => l.key)).toEqual([])
  })
  it('the level says no price, no real firm’s or product’s name, neither of the two words nobody uses, no British spelling, and no money advice', () => {
    expect(mentionsPrice(everyWord)).toBe(false)
    expect(wordsNobodyUses(everyWord)).toEqual([])
    expect(britishSpellings(everyWord)).toEqual([])
    expect(everyWord.match(/\b(?:Inc|LLC|Ltd|Corp)\b/g) ?? []).toEqual([])
    expect(everyWord).not.toMatch(/\b(CUDA|Nvidia|Google|OpenAI|LoRA|TPU|GPU|CPU)\b/i)
    expect(everyWord).not.toMatch(/\bTapin\b|\bfounder\b|\bEtyme’s own\b/i)
    expect(everyWord).not.toMatch(/\b(save money|savings|invest\w*|pocket money|allowance|borrow|loan|credit card|bank|paid|pay|wages?|salary)\b/i)
  })
  it('nothing in a Kids Complex lesson is meant to frighten', () => {
    expect(everyWord).not.toMatch(/\b(danger\w*|scary|afraid|hurt|injur\w*|fire|slipped|accident|die|dead|death|blood|punish\w*|attack\w*)\b/i)
  })
  it('no lesson names a source, creator, video or transcript', () => {
    for (const l of lessons) expect(allOf(l), l.key).not.toMatch(/\b(source|creator|video|transcript|segment|channel|paper)s?\b/i)
  })
  it('a Kids Complex lesson says things plainly, with no comparison and no figure of speech', () => {
    expect(everyWord.match(/\b(works like|think of|is like|just like|door|cubby|stuffed)\b/gi) ?? []).toEqual([])
    expect(everyWord.match(/\b(speaks? for|always listens|steps? in|straight through|window stays|holds? no|holding it|resting|snacks?|piles? up|crowded|sway)\b/gi) ?? []).toEqual([])
  })
  it('every example is at Maple Mart in science fair week, and Ayla, the student helping out there, is in the level’s examples', () => {
    for (const l of lessons) expect(l.example.text, l.key).toMatch(/Maple Mart/)
    expect(lessons.filter((l) => /\bAyla\b/.test(allOf(l))).length).toBeGreaterThanOrEqual(lessons.length / 2)
    expect(lessons.filter((l) => /science fair/.test(allOf(l))).length).toBeGreaterThanOrEqual(5)
  })
  it('the Kids Complex level has its own examples, not another track’s', () => {
    for (const t of others) {
      const theirLessons = lessonsOf(t).map((f) => f.lesson)
      const lines = new Set(theirLessons.flatMap((l) => l.example.text.split('\n')).map((s) => s.trim().toLowerCase()).filter((s) => s.length > 12))
      const shared = lessons.flatMap((l) => l.example.text.split('\n').map((s) => s.trim().toLowerCase()).filter((s) => lines.has(s)).map((s) => `${t.key} / ${l.key}: ${s}`))
      expect(shared).toEqual([])
      const intros = new Set(theirLessons.map((l) => l.intro)), questions = new Set(theirLessons.map((l) => l.exercise.question)), titles = new Set(theirLessons.map((l) => l.title))
      for (const l of lessons) {
        expect(intros.has(l.intro), l.key).toBe(false)
        expect(questions.has(l.exercise.question), l.key).toBe(false)
        expect(titles.has(l.title), l.key).toBe(false)
      }
    }
    // The other tracks' own people, goods and stories stay theirs.
    expect(everyWord).not.toMatch(/\b(Grace|Nia|Sam|Rosa|Ana|milk|dairy|eggs?|bread|apples?|bananas?|avocados?|corn|cilantro|peppers?|mushrooms?|basil|peaches|produce|crates?|cooler|watermelons?|shopping bags?|paper towels?|rice|flowers?|binder|care sheets?|handbook|staff guide|place_order|order_produce|send_order)\b/i)
    expect(everyWord).not.toMatch(/\b(refunds?|warranty|blender|support tickets?|supplier briefing|shipping container|train station|runbook|cookout)\b/i)
  })
  it('no run of 40 characters or more a learner reads is copied word for word from another track, or from the Kids Simple and Medium levels', () => {
    const AGREED = ['the only agent that places orders', 'and only counts']
    const flat = (s: string) => AGREED.reduce((t, a) => t.split(a).join('\u0001'), s.toLowerCase().replace(/\s+/g, ' '))
    const kidsEarlier: Track = { key: 'kids', title: '', goodAt: [], levels: [KIDS_SIMPLE, KIDS_MEDIUM] }
    const theirText = [...others, kidsEarlier].map((t) => [wordsOf(t), ...(t.recap ?? []).map((r) => r.youDid)].join('\n').split('\n').map(flat).join('\u0000')).join('\u0000')
    const mine = [wordsOf({ key: 'kids', title: '', goodAt: [], levels: [LEVEL] }), ...KIDS_RECAP.map((r) => r.youDid), ...Object.values(KIDS_COMPLEX_TRY_SAMPLES).flatMap((x) => [x.right, x.wrong])].join('\n')
    const copied: string[] = []
    for (const line of mine.split('\n').map(flat)) {
      for (let i = 0; i + 40 <= line.length; i++) {
        const piece = line.slice(i, i + 40)
        if (!piece.includes('\u0001') && theirText.includes(piece)) { copied.push(`${piece}  <in>  ${line}`); break }
      }
    }
    expect(copied).toEqual([])
  })
  it('the recap’s good-at lines are read from the Simple level’s list, never typed a second time', () => {
    const file = readFileSync(join(process.cwd(), 'src/lib/training/courses/kids-complex.ts'), 'utf8')
    for (const g of KIDS_GOOD_AT) expect(file.includes(g), g).toBe(false)
  })
  it('a try-it that asks for a short answer replies starting with an answer the rules accept, so a right learner never reads “No”', () => {
    for (const l of lessons) {
      const short = l.tryIt.rules.find((r) => r.kind === 'maxWords' && r.value <= 3)
      if (!short) continue
      const first = l.tryIt.expected.split(/(?<=\.)\s/)[0].replace(/\.$/, '')
      expect(evaluateTryIt(l, first).passed, `${l.key}: ${first}`).toBe(true)
    }
  })
  it('the recap says what the learner was shown: the clay kit mistake, followed through four steps', () => {
    expect(KIDS_RECAP[KIDS_RECAP.length - 1].youDid).toMatch(/clay kit mistake/)
    expect(allOf(byTerm('production-ready'))).toMatch(/clay kit/)
  })
  it('no Kids Complex intro sentence opens with the same six words as a sentence in another track', () => {
    const open6 = (x: string) => x.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(/\s+/).slice(0, 6).join(' ')
    const theirs = new Set(others.flatMap((t) => lessonsOf(t).flatMap((f) => sentences(f.lesson.intro))).map(open6))
    const shared = lessons.flatMap((l) => sentences(l.intro).filter((x) => x.split(/\s+/).length >= 6 && theirs.has(open6(x))).map((x) => `${l.key}: ${x}`))
    expect(shared).toEqual([])
  })
  it('the level carries the course version stamp, Version: Dec 2026', () => {
    expect(VERSION).toBe('Version: Dec 2026')
    expect(`Version: ${COURSES.find((c) => c.tracks.some((t) => t.levels.includes(LEVEL)))!.version}`).toBe(VERSION)
  })
})

describe('Kids / student: the recap that closes the track', () => {
  it('recaps every line of What you will be good at, in order, each with where the learner did it', () => {
    expect(KIDS_RECAP.map((r) => r.goodAt)).toEqual(KIDS_GOOD_AT)
    expect(trackOf('kids')!.recap).toBe(KIDS_RECAP)
    for (const r of KIDS_RECAP) {
      expect(r.youDid, r.goodAt).toMatch(/^You /)
      expect(sentences(r.youDid).length, r.goodAt).toBeLessThanOrEqual(2)
    }
  })
})

describe('Kids / student: Milo’s roles and Maple Mart’s facts hold in every lesson', () => {
  it('only the order agent places orders at Maple Mart, and the stock agent only counts, in every Kids lesson', () => {
    const every = lessonsOf(trackOf('kids')!).map((f) => f.lesson)
    for (const l of every) {
      const text = allOf(l)
      for (const line of text.split('\n')) if (/\borders?\b/i.test(line) && /\bagent\b/i.test(line)) expect(line, l.key).toMatch(/order agent/)
      expect(text, l.key).not.toMatch(/stock agent[^.\n]*\b(orders|ordered|places|buys)\b/)
      expect(text, l.key).not.toMatch(/help agent[^.\n]*\b(orders|ordered|places|buys)\b/)
    }
    expect(byTerm('prompt injection').example.text).toMatch(/the help agent may not change the hours +refused/)
  })
  it('Milo owns the shop and says yes past the 8-box limit, in every Complex lesson that buys', () => {
    expect(byTerm('score trick').example.text).toMatch(/more than 8 boxes needs Milo to say yes/i)
    expect(byTerm('production-ready').example.text).toMatch(/Milo updates the card/)
    expect(byTerm('shared setup').intro).toMatch(/Milo starts a second Maple Mart/)
    expect(everyWord).not.toMatch(/\bagent (approves|says yes)\b/i)
  })
})

describe('Kids / student: Complex speaks of machines in literal words', () => {
  it('no chip, model or code is said to see, think, want or feel in a Complex lesson', () => {
    for (const l of lessons) expect(allOf(l), l.key).not.toMatch(/\b(chip|model|code)\s+(sees|thinks|wants|feels|knows)\b/i)
  })
})
