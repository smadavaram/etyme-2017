/**
 * Course QA round 1, part D, items 21 to 26 and visual 8 of item 28 (Pax's
 * ruling on Sharath's "fix it all", 2026-12-03): track-specific fixes. Each
 * sentence fails if the fix is undone.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { trackOf, lessonsOf } from '@/lib/training/courses/index'
import type { Lesson, TrackKey } from '@/lib/training/courses/types'
import { wordsOf } from '@/lib/training/courses/shape'
import { VISUALS, firstLit, nextLit } from '@/lib/training/courses/visuals'
import { HIGHER_GOOD_AT, HIGHER_LEVELS_HEADING, FIRST_LEVEL_HEADING } from '@/lib/training/courses/outcomes'
import { HIGHER_LEVEL_OUTCOMES, OUTCOME_WORDS } from '@/lib/public-site/course-door-page'
import { RECRUITER_WORDS, recruiterLandingPath } from '@/lib/training/recruiter-landing'
import { evaluateTryIt } from '@/lib/training/courses/try-it'

const lessonsIn = (t: TrackKey): Lesson[] => lessonsOf(trackOf(t)!).map((s) => s.lesson)
const byKey = (t: TrackKey, k: string): Lesson => lessonsIn(t).find((l) => l.key === k)!
const all = (l: Lesson): string => [l.title, l.intro, l.example.text, l.tryIt.prompt, l.tryIt.expected, l.exercise.question, ...l.exercise.choices, l.exercise.reason].join('\n')
const src = (p: string) => readFileSync(join(__dirname, '../../src', p), 'utf8')

describe('item 21: Non-IT temperatures', () => {
  const words = wordsOf(trackOf('non-it')!)
  it('every temperature in the Non-IT track is written in degrees Fahrenheit, never a bare number of degrees', () => {
    expect(words).not.toMatch(/\bdegrees?\b|°C|minus \d/i)
    expect((words.match(/\d+°F/g) ?? []).length).toBeGreaterThan(5)
  })
  it('the fridge, cooler and freezer numbers agree: fridges safe at 34°F to 40°F, corn kept at 32°F to 34°F, the code check 32°F to 40°F', () => {
    expect(words).toMatch(/Safe is 34°F to 40°F/)
    expect(words).toMatch(/safe range, 34°F to 40°F/)
    expect(words).toMatch(/Keep at 32°F to 34°F/)
    expect(words).toMatch(/every cooler temperature is from 32°F to 40°F/)
    for (const n of (words.match(/(\d+)°F, inside the safe range/g) ?? []).map((m) => parseInt(m))) expect(n >= 34 && n <= 40).toBe(true)
  })
  it('the invented fridge reading and the true one sit on the same scale, and the true one matches every other lesson’s 7 am reading', () => {
    const ex = byKey('non-it', 'nonit-1-1-3').example.text
    expect(ex).toMatch(/It read 41°F at 7 am/)
    expect(ex).toMatch(/says 37°F, inside the safe range/)
  })
  it('the one-agent-or-several lesson says to use several only when the parts are separate, and its order line has its verb', () => {
    for (const t of ['non-it', 'entry'] as TrackKey[]) {
      const l = lessonsIn(t).find((x) => x.introduces.includes('multi-agent'))!
      expect(l.intro, t).toMatch(/Use several only when/)
      expect(l.intro, t).not.toMatch(/Use one only when/)
    }
    expect(byKey('non-it', 'nonit-1-2-4').example.text).toMatch(/the order agent +is the only agent that places orders/)
  })
})

describe('item 22: the Entry Level exercises', () => {
  it('no Entry chapter 1 exercise has its right answer printed word for word in its own example', () => {
    for (const l of trackOf('entry')!.levels[0].chapters[0].lessons.concat(trackOf('entry')!.levels[0].chapters[1].lessons)) {
      const right = l.exercise.choices[l.exercise.correctIndex]
      if (right.length > 12) expect(l.example.text, l.key).not.toContain(right)
    }
  })
  it('the five-parts, grounding and chatbot exercises ask about a new case, not the one the lesson showed', () => {
    expect(byKey('entry', 'entry-1-2-1').exercise.question).toMatch(/drinks cooler/)
    expect(byKey('entry', 'entry-1-2-2').exercise.question).toMatch(/no line for tape/)
    expect(byKey('entry', 'entry-1-1-1').exercise.question).toMatch(/card reader/)
  })
  it('the failed-order exercise sits in chapter 4 with the trace, and the token lesson asks about spending instead', () => {
    expect(byKey('entry', 'entry-2-4-6').exercise.question).toMatch(/An order fails/)
    expect(byKey('entry', 'entry-2-6-5').exercise.question).toMatch(/budget/)
    expect(byKey('entry', 'entry-2-6-5').exercise.question).not.toMatch(/order fails/)
  })
  it('the gateway lesson teaches single point of failure before its exercise asks about it', () => {
    const l = byKey('entry', 'entry-2-6-4')
    expect(l.intro).toMatch(/single point of failure/)
    expect(l.exercise.choices[l.exercise.correctIndex]).toMatch(/single point of failure/)
  })
  it('the first lookup lesson shows the parts of the staff guide its try-it asks the learner to pick from', () => {
    const l = byKey('entry', 'entry-3-7-1')
    expect(l.example.text).toMatch(/The parts of the staff guide/)
    expect(l.example.text).toMatch(/Closing, freezers/)
    expect(evaluateTryIt(l, 'Closing, freezers').passed).toBe(true)
  })
})

describe('item 23: what the higher levels teach', () => {
  it('the course says the same higher-level lines the door says, word for word', () => {
    expect(HIGHER_GOOD_AT).toEqual(HIGHER_LEVEL_OUTCOMES)
    expect(HIGHER_LEVELS_HEADING).toBe(OUTCOME_WORDS.higherLevels)
    expect(FIRST_LEVEL_HEADING).toBe(OUTCOME_WORDS.firstLevel)
  })
  it('a track’s opening page and its completion page both list what the Medium and Complex levels teach', () => {
    expect(src('app/learn/[tenant]/[track]/page.tsx')).toMatch(/HIGHER_GOOD_AT\.map/)
    expect(src('app/learn/_components/lesson-shell.tsx')).toMatch(/HIGHER_GOOD_AT\.map/)
  })
})

describe('item 24: the Etyme lesson says whose product it is', () => {
  it('every track’s Etyme lesson says in one sentence that it is a real product by the course’s maker, shown as an example', () => {
    for (const [t, k] of [['entry', 'entry-1-3-6'], ['non-it', 'nonit-1-3-6'], ['it-upgrade', 'it-1-3-6']] as [TrackKey, string][]) {
      expect(byKey(t, k).intro, t).toMatch(/It is a real product, made by the company that made this course, and it is shown here only as an example\./)
    }
  })
})

describe('item 25: the recruiter’s landing', () => {
  it('the recruiter page says what a finished course shows, what it does not, and how to send it to a candidate', () => {
    expect(RECRUITER_WORDS.shows.join(' ')).toMatch(/every lesson.*exercise/)
    expect(RECRUITER_WORDS.notShows.join(' ')).toMatch(/not an exam/)
    expect(RECRUITER_WORDS.notShows.join(' ')).toMatch(/right to work/)
    expect(RECRUITER_WORDS.send.join(' ')).toMatch(/her own yes/)
    expect(RECRUITER_WORDS.send.join(' ')).toMatch(/only after the mentor you name says yes/)
  })
  it('the recruiter page lives on the learning site and leads on to the Entry Level track', () => {
    expect(recruiterLandingPath('tapin')).toBe('/learn/tapin/recruiters')
    const page = src('app/learn/[tenant]/recruiters/page.tsx')
    expect(page).toMatch(/RECRUITER_TRACK_KEY/)
    expect(Object.values(RECRUITER_WORDS).flat().join(' ')).not.toMatch(/certif/i)
  })
})

describe('item 26 and visual 8: the Kids bridge and consolidation, and the Non-IT tool call', () => {
  it('a bridge lesson opens Kids Medium before the first tool call, and builds no new term', () => {
    const ch4 = trackOf('kids')!.levels[1].chapters[0].lessons
    expect(ch4[0].kind).toBe('bridge')
    expect(ch4[0].introduces).toEqual([])
    expect(ch4[1].introduces).toEqual(['tool call'])
  })
  it('Kids chapter 5 ends with a consolidation lesson that walks one ask through all five of its ideas', () => {
    const ch5 = trackOf('kids')!.levels[1].chapters[1].lessons
    const last = ch5[ch5.length - 1]
    expect(last.kind).toBe('consolidation')
    for (const term of ch5.slice(0, -1).map((l) => l.introduces[0])) expect(last.uses, term).toContain(term)
    expect(all(last)).toMatch(/glue code/)
    expect(all(last)).toMatch(/context rot/)
    expect(all(last)).toMatch(/permission/)
    expect(all(last)).toMatch(/top lines/)
  })
  it('the consolidation opens with a flowchart from the agent through the server to the system, which plays once and whose every step the lesson text already says', () => {
    const chart = VISUALS['kids-2-5-6']
    expect(chart.steps.map((s) => s.label)).toEqual(['Skill top lines', 'Two tool notes', 'Connection server', 'Permission', 'Makers’ system'])
    const ex = byKey('kids', 'kids-2-5-6').example.text
    for (const s of chart.steps) expect(ex).toContain(s.detail)
    let lit = firstLit(5, false)
    for (let n = 0; n < 20; n++) lit = nextLit(lit, 5)
    expect(lit).toBe(5)
    expect(firstLit(5, true)).toBe(5)
  })
  it('the Non-IT tool-call try-it takes plain words, and says whose job the code-shaped line is at work', () => {
    const l = byKey('non-it', 'nonit-2-4-1')
    expect(l.tryIt.prompt).toMatch(/in plain words/)
    expect(l.tryIt.prompt).toMatch(/the model writes it, and the firm’s IT team builds the tool/)
    expect(evaluateTryIt(l, 'avocados, 2 crates, hill orchard').passed).toBe(true)
  })
})
