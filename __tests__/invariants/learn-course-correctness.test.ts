/**
 * Course QA round 1, part B: the professors' corrections (Pax's ruling on
 * Sharath's "fix it all", 2026-12-03). Each sentence fails on the old wording.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'

const DIR = join(__dirname, '../../src/lib/training/courses')
const FILES = readdirSync(DIR).filter((f) => f.endsWith('.ts'))
const ALL = FILES.map((f) => readFileSync(join(DIR, f), 'utf8')).join('\n')
const file = (f: string) => readFileSync(join(DIR, f), 'utf8')
const SIMPLE = ['it-upgrade-simple.ts', 'entry-level-simple.ts', 'non-it-simple.ts', 'kids-simple.ts']

describe('the five parts around an agent', () => {
  it('no track calls note-keeping learning in the five parts', () => {
    expect(ALL).not.toMatch(/Learning: it (keeps|writes) a? ?notes?/)
    expect(ALL).not.toMatch(/acting, learning/)
    expect(ALL).not.toMatch(/'  [Ll]earning  /)
    expect(ALL).not.toMatch(/'This is what learning means here/)
  })
  it('every track names remembering as the fourth of the five parts', () => {
    for (const f of SIMPLE) expect(file(f), f).toMatch(/Acting:[^']*' \+\s*'?[^']*Remembering:|Acting:[^']*Remembering:/)
  })
  it('the order agent that games its score is not said to learn, because nothing is trained', () => {
    expect(file('kids-complex.ts')).not.toMatch(/order agent learns? to plan/)
  })
  it('the diagram parts line up with the five parts, with limits across all of them', () => {
    const s = file('it-upgrade-simple.ts')
    expect(s).not.toMatch(/saved notes, a loop that runs it, and what it is allowed to do/)
    expect(s).toMatch(/the model does the reading and deciding, its tools do the acting, and saved notes are the remembering/)
    expect(s).toMatch(/they sit across all five/)
  })
})

describe('context rot', () => {
  it('context rot is described as performance falling as context grows, with too many tools one cause', () => {
    for (const f of ['it-upgrade-medium.ts', 'entry-level-medium.ts', 'non-it-medium.ts', 'kids-medium.ts']) {
      const s = file(f)
      expect(s, f).not.toMatch(/That slow (decline|loss of sharpness) is (called )?context rot[.,]/)
      expect(s, f).not.toMatch(/People call this context rot/)
      expect(s, f).toMatch(/one (cause|way)/)
    }
  })
})

describe('claims said only as strongly as they are known', () => {
  it('wrong answers before the model reads anything are many, not most', () => {
    expect(ALL).not.toMatch(/Most (wrong answers|of these failures|wrong replies)/)
  })
  it('the stalled-pilot line is practitioner experience, not a statistic', () => {
    expect(file('it-upgrade-complex.ts')).toMatch(/in practitioners’ experience the model is rarely why/)
  })
  it('fine-tuning memory is the weights, the changes and the optimizer’s notes, several times what running needs', () => {
    const s = file('it-upgrade-complex.ts')
    expect(s).not.toMatch(/needs many copies of it held at once/)
    expect(s).toMatch(/optimizer’s notes, several times the memory needed to run it/)
  })
  it('a looked-up answer is in the model’s own words, not the care sheet word for word', () => {
    expect(ALL).not.toMatch(/repeats the care sheet, word for word/)
  })
  it('a fact map holds facts and the links between them, never only the links', () => {
    expect(ALL).not.toMatch(/only holds the links/)
    expect(ALL).not.toMatch(/reason: 'It holds the links,/)
  })
  it('only a judgment is a model call, and a check in code decides without one', () => {
    const s = file('entry-level-medium.ts')
    expect(s).not.toMatch(/Every agent decision is a call to a model/)
    expect(s).toMatch(/A check written in code decides without one/)
  })
  it('the trick-message lesson says code stops a harmful act, not a harmful reply', () => {
    expect(file('entry-level-complex.ts')).toMatch(/code stops a harmful act, not a harmful reply/)
  })
})

describe('the kids track says exactly what happens', () => {
  const kc = file('kids-complex.ts')
  const km = file('kids-medium.ts')
  it('the fact map answer says the order must be in before Monday’s delivery', () => {
    expect(kc).toMatch(/if the order is in before Monday’s delivery/)
  })
  it('the retry example says the maker’s answer was lost, so the second send is a real repeat', () => {
    expect(km).toMatch(/its answer was lost on the way back/)
  })
  it('a graphics chip runs billions of small sums for each word, not millions', () => {
    expect(kc).not.toMatch(/millions of small sums/)
    expect(kc).toMatch(/billions of small sums for each word/)
  })
  it('the gateway names a concrete thing it never sends to a model', () => {
    expect(km).toMatch(/like the children’s names, so no model ever sees them/)
  })
})

describe('LearnAI step 1 content fixes (decision 168, gap map 2026-12-06)', () => {
  it('every beginner level names a made-up answer a hallucination and asks the learner to recognize one', () => {
    for (const f of SIMPLE) {
      const s = file(f)
      expect(s, f).toMatch(/A made-up answer like (this|that) is called a hallucination\./)
      expect(s, f).toMatch(/question: '[^']*(What is the model’s answer called|What do we call the model’s answer)\?',\s*choices: \['A prompt', 'A hallucination'/)
    }
  })
  it('the walk-in thermometer gives one reading per track, so no two lessons disagree', () => {
    for (const f of FILES.filter((x) => x.endsWith('.ts'))) {
      const s = file(f)
      const readings = new Set<string>()
      for (const m of s.matchAll(/thermometer(?: list)?(?: says| shows| reads|:)[^0-9\n]{0,12}(\d+)°F/g)) readings.add(m[1])
      expect([...readings].length, `${f} gives the thermometer readings ${[...readings].join(', ')}`).toBeLessThanOrEqual(1)
    }
  })
  it('the five-parts flowchart labels the fourth part Remembering, never Learning', () => {
    const v = file('visuals.ts')
    expect(v).toMatch(/\['Reading', 'Deciding', 'Acting', 'Remembering', 'Passing on'\]/)
    expect(v).not.toMatch(/'Acting', 'Learning'/)
  })
})
