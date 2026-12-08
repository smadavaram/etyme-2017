/**
 * Course QA round 1, item 28, visuals 1, 2, 4, 5 and 6 (Pax, on Sharath's
 * ruling, 2026-12-03). Each flowchart sits on every track that teaches its
 * idea, plays once, has Replay, is still under reduced motion, and says
 * nothing the lesson has not already taught.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { trackOf, lessonsOf } from '@/lib/training/courses/index'
import type { Lesson, TrackKey } from '@/lib/training/courses/types'
import { VISUALS, firstLit, nextLit } from '@/lib/training/courses/visuals'

const byKey = (t: TrackKey, k: string): Lesson | undefined => lessonsOf(trackOf(t)!).map((s) => s.lesson).find((l) => l.key === k)
const trackFor = (k: string): TrackKey => (k.startsWith('it-') ? 'it-upgrade' : k.startsWith('entry-') ? 'entry' : k.startsWith('nonit-') ? 'non-it' : 'kids')
const text = (l: Lesson) => [l.title, l.intro, l.example.text].join('\n').toLowerCase()

const PLACES: Record<string, Partial<Record<TrackKey, string>>> = {
  'the five parts around an agent': { 'it-upgrade': 'it-1-2-1', entry: 'entry-1-2-1', 'non-it': 'nonit-1-2-1', kids: 'kids-1-2-1' },
  'one request from the agent through the connection server to the system': { 'it-upgrade': 'it-2-5-2', entry: 'entry-2-5-2', 'non-it': 'nonit-2-5-2', kids: 'kids-2-5-6' },
  'a handoff in set fields between two agents': { 'it-upgrade': 'it-2-6-3', entry: 'entry-2-6-3', 'non-it': 'nonit-2-6-3', kids: 'kids-2-6-3' },
  'one request through the AI gateway': { 'it-upgrade': 'it-2-6-4', entry: 'entry-2-6-4', 'non-it': 'nonit-2-6-4', kids: 'kids-2-6-4' },
  'looking it up before answering': { 'it-upgrade': 'it-3-7-1', entry: 'entry-3-7-1', 'non-it': 'nonit-3-7-1', kids: 'kids-3-7-1' },
}

describe('item 28: the remaining flowcharts', () => {
  for (const [idea, where] of Object.entries(PLACES)) {
    it(`a flowchart of ${idea} opens the lesson that teaches it, on all four tracks`, () => {
      for (const [t, k] of Object.entries(where) as [TrackKey, string][]) {
        expect(byKey(t, k), `${t} ${k}`).toBeDefined()
        expect(VISUALS[k], `${t} ${k}`).toBeDefined()
      }
    })
    it(`every step of the ${idea} flowchart is a word the lesson already teaches`, () => {
      for (const k of Object.values(where)) for (const s of VISUALS[k!].steps) expect(text(byKey(trackFor(k!), k!)!), `${k} ${s.label}`).toContain(s.label.toLowerCase())
    })
  }
  it('the five parts flowchart lights reading, deciding, acting, remembering, passing on, in that order', () => {
    for (const k of Object.values(PLACES['the five parts around an agent'])) expect(VISUALS[k!].steps.map((s) => s.label)).toEqual(['Reading', 'Deciding', 'Acting', 'Remembering', 'Passing on'])
  })
  it('the gateway flowchart checks who is asking and the budget before it picks a model, and keeps a receipt last', () => {
    for (const k of Object.values(PLACES['one request through the AI gateway'])) {
      const l = VISUALS[k!].steps.map((s) => s.label)
      expect(l).toHaveLength(4)
      expect(l[2]).toMatch(/model/i)
      expect(l[3]).toBe('Receipt')
    }
  })
  it('every flowchart plays once and stops on its last step, never looping', () => {
    for (const c of Object.values(VISUALS)) {
      let lit = firstLit(c.steps.length, false)
      expect(lit).toBe(0)
      for (let n = 0; n < 30; n++) lit = nextLit(lit, c.steps.length)
      expect(lit).toBe(c.steps.length)
    }
  })
  it('under reduced motion every flowchart is its final frame, still, and otherwise it offers Replay', () => {
    for (const c of Object.values(VISUALS)) expect(firstLit(c.steps.length, true)).toBe(c.steps.length)
    const comp = readFileSync(join(__dirname, '../../src/app/learn/_components/flowchart.tsx'), 'utf8')
    expect(comp).toMatch(/Replay/)
    const shell = readFileSync(join(__dirname, '../../src/app/learn/_components/lesson-shell.tsx'), 'utf8')
    expect(shell).toMatch(/VISUALS\[l\.key\] && <Flowchart/)
  })
  it('no lesson carries two flowcharts: each new one sits on a lesson that had none', () => {
    const keys = Object.keys(VISUALS)
    expect(new Set(keys).size).toBe(keys.length)
    // Decision 158, item 9, adds three: the Kids server path and tool, skill or neither on Entry Level and Non-IT.
    // Decision 178 adds 51, one for each lesson the picture rule marked needed (Sharath, 2026-12-07: "yes to all").
    // The founder course adds 2 by the same rule, its two choices whose example shows one side (Sharath, 2026-12-08).
    expect(keys.length).toBe(6 + 19 + 3 + 51 + 2)
  })
})
