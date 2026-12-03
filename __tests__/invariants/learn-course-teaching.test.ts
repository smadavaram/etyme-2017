/**
 * Course QA round 1, part C, items 10 to 15: new teaching (Pax's ruling on
 * Sharath's "fix it all", 2026-12-03). Each sentence fails if the teaching
 * is taken out.
 */
import { describe, it, expect } from 'vitest'
import { trackOf, lessonsOf } from '@/lib/training/courses/index'
import type { Lesson, TrackKey } from '@/lib/training/courses/types'

const TRACKS: TrackKey[] = ['it-upgrade', 'entry', 'non-it', 'kids']
const lessonsIn = (t: TrackKey): Lesson[] => lessonsOf(trackOf(t)!).map((s) => s.lesson)
const building = (t: TrackKey, term: string): Lesson => {
  const l = lessonsIn(t).find((x) => x.introduces.includes(term))
  if (!l) throw new Error(`${t}: no lesson builds ${term}`)
  return l
}
const firstChapter = (t: TrackKey): Lesson[] => trackOf(t)!.levels[0].chapters[0].lessons

describe('a model invents what it does not know', () => {
  it('every track’s first chapter teaches that a model invents confidently, with a worked example and the checking habit', () => {
    for (const t of TRACKS) {
      const l = firstChapter(t).find((x) => x.introduces.includes('model'))!
      expect(l, t).toBeDefined()
      expect(l.intro, t).toMatch(/sure voice|confident voice|sure of itself/)
      expect(l.intro, t).toMatch(/make the answer up|make up a number/)
      expect(l.intro, t).toMatch(/check/i)
      expect(l.example.text, t).toMatch(/It sounds sure\./)
      expect(l.example.text, t).toMatch(/The model made the (number|name) up\./)
    }
  })
})

describe('how a lookup finds the closest piece', () => {
  it('every track teaches that a lookup turns meaning into numbers, so closest means closest in meaning', () => {
    for (const t of TRACKS) {
      const text = lessonsIn(t).filter((l) => l.introduces.some((i) => ['retrieval', 'lookup', 'chunk'].includes(i))).map((l) => l.intro).join('\n')
      expect(text, t).toMatch(/numbers/)
      expect(text, t).toMatch(/(closest|nearest)[^.]* in meaning/)
    }
  })
  it('the IT track says training changes the weights, the numbers that hold what a model learned, and a lookup changes none', () => {
    const l = building('it-upgrade', 'fine-tuning')
    expect(l.intro).toMatch(/changing its weights: the billions of numbers that hold what it learned/)
    expect(l.example.text).toMatch(/Retrieval changes no weights/)
  })
})

describe('memory that outgrows the window, and memory that goes stale', () => {
  it('every track’s memory chapter teaches swapping the oldest part of a long chat for a summary that keeps the key facts', () => {
    for (const t of TRACKS) {
      const l = building(t, 'move-it test')
      expect(l.intro, t).toMatch(/(outgrows|too long for) the window/)
      expect(l.intro, t).toMatch(/summary/)
      expect(l.intro, t).toMatch(/key facts/)
    }
  })
  it('every track teaches that a stored fact can be wrong or out of date, and is updated or corrected', () => {
    for (const t of TRACKS) {
      const l = building(t, 'memory')
      expect(l.intro, t).toMatch(/wrong or go out of date/)
      expect(l.intro, t).toMatch(/updat|correct|fixes/)
      expect(l.example.text, t).toMatch(/out of date/i)
    }
  })
})

describe('the grounding habit', () => {
  it('every track says to answer from what was found, and to say so when the lookup finds nothing, with the failure shown', () => {
    for (const t of TRACKS) {
      const l = building(t, 'grounding')
      expect(l.intro, t).toMatch(/Answer (only )?from (what was|the facts you) found\./)
      expect(l.intro, t).toMatch(/say so (instead of guessing|instead of answering from the model|and do not guess)/)
      expect(l.example.text, t).toMatch(/Nothing found/)
      expect(l.example.text, t).toMatch(/Wrong: /)
      expect(l.example.text, t).toMatch(/Right: /)
    }
  })
})

describe('the word token', () => {
  it('every track first says token where the context window budget is taught, and no earlier lesson says it', () => {
    for (const t of TRACKS) {
      const all = lessonsIn(t)
      const at = all.findIndex((l) => l.introduces.includes('context window'))
      expect(all[at].title + all[at].intro, t).toMatch(/budget/)
      expect(all[at].intro, t).toMatch(/\btokens\b/)
      for (const l of all.slice(0, at)) expect(JSON.stringify(l), `${t} ${l.key}`).not.toMatch(/\btokens?\b/i)
    }
  })
  it('the later token lesson recalls the word instead of defining it a second time', () => {
    for (const t of TRACKS) {
      const l = building(t, 'token')
      expect(l.intro, t).toMatch(/You met tokens (in|with the budget in) the Simple level|Remember tokens from the Simple level/)
      expect(l.intro, t).not.toMatch(/each piece is a token|called tokens/i)
    }
  })
})
