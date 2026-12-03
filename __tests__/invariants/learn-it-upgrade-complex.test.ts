import { describe, it, expect } from 'vitest'
import {
  IT_UPGRADE_COMPLEX as LEVEL, COMPLEX_BUILDS_ON, COMPLEX_GLOSSARY, COMPLEX_TRY_SAMPLES, COMPLEX_PICTURES, IT_UPGRADE_RECAP,
} from '@/lib/training/courses/it-upgrade-complex'
import { IT_UPGRADE_SIMPLE, SIMPLE_GLOSSARY, IT_UPGRADE_GOOD_AT } from '@/lib/training/courses/it-upgrade-simple'
import { IT_UPGRADE_MEDIUM, MEDIUM_GLOSSARY } from '@/lib/training/courses/it-upgrade-medium'
import { lessonGaps, termGaps, shapeGaps, mentionsPrice, videoSlotWords } from '@/lib/training/courses/shape'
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

describe('IT — Upgrade, the Complex level: its shape', () => {
  it('has three chapters, numbered seven to nine, each with lessons', () => {
    expect(LEVEL.key).toBe('complex')
    expect(LEVEL.title).toBe('Complex')
    expect(LEVEL.chapters.map((c) => c.key.slice(0, 6))).toEqual(['it-ch7', 'it-ch8', 'it-ch9'])
    for (const c of LEVEL.chapters) expect(c.lessons.length, c.title).toBeGreaterThanOrEqual(3)
  })
  it('every lesson has an intro, an example, a try-it with rules and an exercise with a one-line reason', () => {
    expect(lessonGaps(asTrack)).toEqual([])
    for (const l of lessons) {
      expect(l.exercise.choices.length, l.key).toBeGreaterThanOrEqual(3)
      expect(l.tryIt.prompt.trim(), l.key).not.toBe('')
    }
  })
  it('no two lessons share a key, and every key says level three', () => {
    const keys = lessons.map((l) => l.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const k of keys) expect(k).toMatch(/^it-3-[789]-\d$/)
  })
  it('the level closes with one hands-on project, ticked as a checklist', () => {
    expect(LEVEL.project.checklist.length).toBeGreaterThanOrEqual(6)
    expect(new Set(LEVEL.project.checklist).size).toBe(LEVEL.project.checklist.length)
  })
  it('every lesson works without a video, and its slot reads Video coming', () => {
    for (const l of lessons) expect(videoSlotWords(l.video), l.key).toBe('Video coming')
  })
  it('with the Simple and Medium levels it makes the whole track: nine chapters in three levels, no key twice, no term early', () => {
    const track: Track = { key: 'it-upgrade', title: 'IT — Upgrade', goodAt: IT_UPGRADE_GOOD_AT, levels: [IT_UPGRADE_SIMPLE, IT_UPGRADE_MEDIUM, LEVEL] }
    expect(shapeGaps(track)).toEqual([])
    expect(termGaps(track)).toEqual([])
    expect(lessonGaps(track)).toEqual([])
    const keys = track.levels.flatMap((lv) => lv.chapters.flatMap((c) => c.lessons.map((l) => l.key)))
    expect(new Set(keys).size).toBe(keys.length)
    const terms = [...SIMPLE_GLOSSARY, ...MEDIUM_GLOSSARY, ...COMPLEX_GLOSSARY]
    expect(new Set(terms.map((t) => t.toLowerCase())).size).toBe(terms.length)
  })
})

describe('IT — Upgrade, the Complex level: one new idea a step, in glossary order', () => {
  it('every lesson builds exactly one term, and the terms are built in the glossary’s order', () => {
    for (const l of lessons) expect(l.introduces.length, l.key).toBe(1)
    expect(lessons.map((l) => l.introduces[0])).toEqual([...COMPLEX_GLOSSARY])
  })
  it('what this level builds on was built by the Simple and Medium levels', () => {
    const earlier = [...SIMPLE_GLOSSARY, ...MEDIUM_GLOSSARY]
    for (const t of COMPLEX_BUILDS_ON) expect(earlier, t).toContain(t)
  })
  it('no lesson declares a term before the step that builds it, counting what the earlier levels built', () => {
    const before: Lesson = { ...lessons[0], key: 'earlier-levels-stand-in', introduces: [...COMPLEX_BUILDS_ON], uses: [] }
    const track: Track = { ...asTrack, levels: [{ ...LEVEL, chapters: [{ key: 'earlier', title: 'Earlier', lessons: [before] }, ...LEVEL.chapters] }] }
    expect(termGaps(track)).toEqual([])
  })
  it('no lesson’s words say a glossary term before the lesson that builds it', () => {
    const found: string[] = []
    lessons.forEach((l, i) => {
      for (const later of COMPLEX_GLOSSARY.slice(i + 1)) if (says(later).test(allOf(l))) found.push(`${l.key} says "${later}" early`)
    })
    expect(found).toEqual([])
  })
  it('a lesson says the term it builds, and declares every earlier term its words use', () => {
    const gaps: string[] = []
    lessons.forEach((l, i) => {
      if (!says(l.introduces[0]).test(l.intro)) gaps.push(`${l.key} never says "${l.introduces[0]}"`)
      for (const earlier of [...COMPLEX_BUILDS_ON, ...COMPLEX_GLOSSARY.slice(0, i)]) {
        if (says(earlier).test(allOf(l)) && !l.uses.includes(earlier)) gaps.push(`${l.key} says "${earlier}" and does not declare it`)
      }
    })
    expect(gaps).toEqual([])
  })
  it('the level maps the remaining arc onto three chapters: what an agent stands on, where behavior comes from and what it takes to run, then how you know it works', () => {
    const built = LEVEL.chapters.map((c) => c.lessons.map((l) => l.introduces[0]))
    expect(built[0]).toEqual(['retrieval', 'chunk', 'hybrid search', 'knowledge graph', 'MCP', 'search cap', 'effective date'])
    expect(built[1]).toEqual(['dataset version', 'fine-tuning', 'adapter', 'student model', 'reward hacking', 'GPU', 'prompt caching', 'spend per order'])
    expect(built[2]).toEqual(['drift', 'request ID', 'golden set', 'shared definition', 'prompt injection', 'paved road', 'production-ready'])
  })
  it('this level goes deeper into agents and skills and does not build them: the Simple level already did', () => {
    for (const t of ['agent', 'skill', 'agentic']) {
      expect(SIMPLE_GLOSSARY, t).toContain(t)
      expect(COMPLEX_GLOSSARY, t).not.toContain(t)
    }
    for (const t of ['agent', 'skill']) expect(COMPLEX_BUILDS_ON, t).toContain(t)
  })
})

describe('IT — Upgrade, the Complex level: try it and the exercise', () => {
  it('every try-it has a sample its rules accept and a wrong answer they refuse', () => {
    expect(Object.keys(COMPLEX_TRY_SAMPLES).sort()).toEqual(lessons.map((l) => l.key).sort())
    for (const l of lessons) {
      const s = COMPLEX_TRY_SAMPLES[l.key]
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

describe('IT — Upgrade, the Complex level: the words', () => {
  const closing = [LEVEL.project.title, ...LEVEL.project.checklist, ...LEVEL.chapters.map((c) => c.title), ...IT_UPGRADE_RECAP.flatMap((r) => [r.goodAt, r.youDid])]
  it('no sentence a learner reads is longer than twenty-five words', () => {
    const long: string[] = []
    for (const text of [...lessons.flatMap(proseOf), ...closing]) {
      for (const s of sentences(text)) if (s.split(/\s+/).length > 25) long.push(s)
    }
    expect(long).toEqual([])
  })
  it('an intro is short: five sentences at most', () => {
    expect(lessons.filter((l) => sentences(l.intro).length > 5).map((l) => l.key)).toEqual([])
  })
  it('nothing says a price, and nothing uses the two words nobody uses or a British spelling', () => {
    const all = [...lessons.map(allOf), ...closing, ...Object.values(COMPLEX_PICTURES).flatMap((p) => [p.alt, p.svg])].join('\n')
    expect(mentionsPrice(all)).toBe(false)
    expect(all).not.toMatch(/\b(desk|program office)\b/i)
    expect(all).not.toMatch(/\b(programme|authoris|colour|centre|organis|recognis|licence)\w*/i)
  })
  it('a picture is original inline SVG with a sentence for a reader who cannot see it, and belongs to a lesson', () => {
    expect(Object.keys(COMPLEX_PICTURES).length).toBeGreaterThanOrEqual(2)
    for (const [key, p] of Object.entries(COMPLEX_PICTURES)) {
      expect(lessons.some((l) => l.key === key), key).toBe(true)
      expect(p.svg).toMatch(/^<svg [^>]*role="img"/)
      expect(p.svg).not.toMatch(/<image|href=|<script|animate/i)
      expect(p.alt.trim().split(/\s+/).length).toBeGreaterThan(5)
    }
  })
})

describe('IT — Upgrade, the Complex level: the locked lesson format and our own example', () => {
  it('every Complex lesson has an intro, an Example, a Try it Yourself and an exercise with a right answer its rules accept and a wrong one they refuse', () => {
    for (const l of lessons) {
      expect(l.intro.trim(), l.key).not.toBe('')
      expect(l.example.text.trim(), l.key).not.toBe('')
      expect(l.tryIt.rules.length, l.key).toBeGreaterThan(0)
      expect(evaluateTryIt(l, COMPLEX_TRY_SAMPLES[l.key].right).passed, l.key).toBe(true)
      expect(evaluateTryIt(l, COMPLEX_TRY_SAMPLES[l.key].wrong).passed, l.key).toBe(false)
      expect(checkExercise(l, l.exercise.correctIndex).right, l.key).toBe(true)
    }
  })
  it('every example names Milo or Maple Mart', () => {
    for (const l of lessons) expect(l.example.text, l.key).toMatch(/\bMilo\b|Maple Mart/)
  })
  it('no Complex lesson names a source, creator, video or transcript', () => {
    for (const l of lessons) expect(allOf(l), l.key).not.toMatch(/\b(source|creator|video|transcript|segment|channel)s?\b/i)
  })
  it('no Complex lesson names a real company or product', () => {
    const all = [...lessons.map(allOf), ...LEVEL.project.checklist].join('\n')
    expect(all.match(/\b(?:Inc|LLC|Ltd|Corp)\b/g) ?? []).toEqual([])
    expect(all).not.toMatch(/\b(CUDA|Nvidia|Google|OpenAI|LoRA|TPU)\b/i)
  })
  it('every Complex lesson carries the course version stamp, Version: Dec 2026', () => {
    expect(VERSION).toBe('Version: Dec 2026')
    expect(`Version: ${COURSES.find((c) => c.tracks.some((t) => t.levels.includes(LEVEL)))!.version}`).toBe(VERSION)
  })
  it('only the order agent places orders, and the stock agent only counts, as in the Simple and Medium levels', () => {
    for (const l of lessons) {
      const text = allOf(l)
      expect(text, l.key).not.toMatch(/stock agent[^.\n]*(orders|place_order)/)
      expect(text, l.key).not.toMatch(/\b(staff helper|till helper|report helper)\b[^.\n]*\b(places?|placed) /)
    }
    for (const k of ['it-3-7-6', 'it-3-9-7']) expect(allOf(lessons.find((l) => l.key === k)!)).toMatch(/order agent/)
  })
  it('a hard limit stays in code wherever a lesson teaches the model to learn or to look things up', () => {
    expect(lessons.find((l) => l.key === 'it-3-8-5')!.example.text).toMatch(/Never more than 40 cases: still a rule in code/)
    expect(lessons.find((l) => l.key === 'it-3-7-6')!.intro).toMatch(/code sets a search cap/)
    expect(lessons.find((l) => l.key === 'it-3-9-5')!.intro).toMatch(/the model only proposes, and code checks every act/)
  })
})

describe('IT — Upgrade: MCP is named only at its Complex step', () => {
  const mcp = /\bMCP\b/
  const track: Track = { key: 'it-upgrade', title: 'IT — Upgrade', goodAt: IT_UPGRADE_GOOD_AT, levels: [IT_UPGRADE_SIMPLE, IT_UPGRADE_MEDIUM, LEVEL] }
  it('no lesson before its Complex step names MCP', () => {
    const early: string[] = []
    if (mcp.test(track.goodAt.join('\n'))) early.push('What you will be good at')
    for (const lv of track.levels) {
      if (lv.key !== 'complex' && mcp.test([lv.project.title, ...lv.project.checklist].join('\n'))) early.push(lv.project.key)
      for (const ch of lv.chapters) {
        if (lv.key !== 'complex' && mcp.test(ch.title)) early.push(ch.key)
        for (const l of ch.lessons) {
          if (l.introduces.includes('MCP')) { expect(early).toEqual([]); return }
          if (mcp.test(allOf(l)) || l.uses.includes('MCP')) early.push(l.key)
        }
      }
    }
    throw new Error('no lesson builds MCP')
  })
  it('the Complex step says the idea in plain words first, then gives the name', () => {
    const l = lessons.find((x) => x.introduces.includes('MCP'))!
    expect(l.key.startsWith('it-3-')).toBe(true)
    expect(l.intro).toMatch(/its name is MCP/)
    expect(l.intro.indexOf('shared connection standard')).toBeGreaterThanOrEqual(0)
    expect(l.intro.indexOf('shared connection standard')).toBeLessThan(l.intro.indexOf('MCP'))
  })
  it('the Medium level keeps the idea in plain words: one shared connection standard, and a connection server', () => {
    const medium = IT_UPGRADE_MEDIUM.chapters.flatMap((c) => c.lessons)
    expect(medium.map((l) => l.introduces[0])).toContain('connection server')
    expect(medium.map(allOf).join('\n')).toMatch(/shared connection standard/)
  })
})

describe('IT — Upgrade: the recap that closes the track', () => {
  it('recaps every line of What you will be good at, in order, each with where the learner did it', () => {
    expect(IT_UPGRADE_RECAP.map((r) => r.goodAt)).toEqual(IT_UPGRADE_GOOD_AT)
    for (const r of IT_UPGRADE_RECAP) {
      expect(r.youDid, r.goodAt).toMatch(/^You /)
      expect(sentences(r.youDid).length, r.goodAt).toBeLessThanOrEqual(2)
    }
  })
  it('every line starts with a plain verb', () => {
    for (const r of IT_UPGRADE_RECAP) expect(r.goodAt).toMatch(/^(Explain|File|Write|Find|Say)\b/)
  })
})

describe('the Complex level tells its own stories, not the source’s', () => {
  const find = (k: string) => lessons.find((l) => l.key === k)!
  it('the request-ID lesson’s cause is a Maple Mart fault of its own, not an old page', () => {
    const text = allOf(find('it-3-9-2'))
    expect(text).toMatch(/Maple Mart/)
    expect(text).toMatch(/handoff dropped/)
    expect(text).not.toMatch(/replaced|old page|card number/i)
  })
  it('no Complex lesson repeats the old-page diagnosis', () => {
    for (const l of lessons) {
      expect(allOf(l), l.key).not.toMatch(/old page was not marked|lookup read an old page|not a model problem/i)
    }
  })
  it('the capstone fix is our own shape', () => {
    const text = find('it-3-9-7').example.text
    expect(text).not.toMatch(/in five places|^\s*[1-5]\s{2}/m)
    expect(text).toMatch(/Today:/)
    expect(text).toMatch(/From now:/)
  })
})
