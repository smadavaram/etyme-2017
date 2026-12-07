/**
 * Course QA round 1, part C, items 10 to 15: new teaching (Pax's ruling on
 * Sharath's "fix it all", 2026-12-03). Each sentence fails if the teaching
 * is taken out.
 */
import { describe, it, expect } from 'vitest'
import { trackOf, lessonsOf } from '@/lib/training/courses/index'
import type { Lesson, AiTrackKey } from '@/lib/training/courses/types'
import { VISUALS } from '@/lib/training/courses/visuals'
import { mentionsPrice } from '@/lib/training/courses/shape'

const TRACKS: AiTrackKey[] = ['it-upgrade', 'entry', 'non-it', 'kids']
const lessonsIn = (t: AiTrackKey): Lesson[] => lessonsOf(trackOf(t)!).map((s) => s.lesson)
const building = (t: AiTrackKey, term: string): Lesson => {
  const l = lessonsIn(t).find((x) => x.introduces.includes(term))
  if (!l) throw new Error(`${t}: no lesson builds ${term}`)
  return l
}
const firstChapter = (t: AiTrackKey): Lesson[] => trackOf(t)!.levels[0].chapters[0].lessons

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

/**
 * Course QA round 1, part C, items 16 to 20 and visual 7 (Pax's ruling on
 * Sharath's "fix it all", 2026-12-03).
 */
const byKey = (t: AiTrackKey, key: string): Lesson => {
  const l = lessonsIn(t).find((x) => x.key === key)
  if (!l) throw new Error(`${t}: no lesson ${key}`)
  return l
}
const ADULT: AiTrackKey[] = ['it-upgrade', 'entry', 'non-it']
const CLOSING: Record<AiTrackKey, string> = { 'it-upgrade': 'it-3-9-7', entry: 'entry-3-9-7', 'non-it': 'nonit-3-9-7', kids: 'kids-3-9-7' }

describe('what is never sent to a model', () => {
  it('every adult track’s Medium gateway lesson names personal data, pay details and health notes as never sent, and says what to do instead', () => {
    for (const t of ADULT) {
      const l = building(t, 'AI gateway')
      expect(trackOf(t)!.levels[1].chapters.flatMap((c) => c.lessons), t).toContain(l)
      expect(l.example.text, t).toMatch(/Never (sent|put|send)/)
      expect(l.example.text, t).toMatch(/personal data/)
      expect(l.example.text, t).toMatch(/pay details/)
      expect(l.example.text, t).toMatch(/health notes/)
      expect(l.example.text, t).toMatch(/instead/)
    }
  })
  it('the kids track gives one concrete never-send example: a child’s name, a home address, a photo', () => {
    const l = building('kids', 'AI gateway')
    expect(l.example.text).toMatch(/Never send to a model/)
    expect(l.example.text).toMatch(/a child’s name, a home address, a photo of a face/)
    expect(l.example.text).toMatch(/instead/)
  })
})

describe('when a fix makes things worse', () => {
  it('every track shows which version of the instructions was live for a request, and going back to the last one that worked', () => {
    const keys: Record<AiTrackKey, string> = { 'it-upgrade': 'request ID', entry: 'request number', 'non-it': 'request tag', kids: 'job number' }
    for (const t of TRACKS) {
      const l = building(t, keys[t])
      expect(l.example.text, t).toMatch(/makes? (things |answers |it )?worse|orders get worse/)
      expect(l.example.text, t).toMatch(/was (live|used) for (every|each)/)
      expect(l.example.text, t).toMatch(/(goes|returns) back to version|returns to v6/)
      expect(l.example.text, t).toMatch(/last (version|one) that worked|the one that worked/)
    }
  })
})

describe('the IT track goes deeper where an engineer will be asked', () => {
  it('the tool chapter shows two tool calls run side by side, and a tool result kept short and plain, failure included', () => {
    const l = building('it-upgrade', 'tool call')
    expect(l.example.text).toMatch(/Two tool calls at once/)
    expect(l.example.text).toMatch(/both run side by side/)
    expect(l.example.text).toMatch(/What comes back is short and plain/)
    expect(l.example.text).toMatch(/if it fails: /)
  })
  it('the gateway lesson keeps answers by exact match and by meaning, only where the answer stays true', () => {
    const l = building('it-upgrade', 'AI gateway')
    expect(l.example.text).toMatch(/exact match .*no model call/)
    expect(l.example.text).toMatch(/by meaning .*one saved answer/)
    expect(l.example.text).toMatch(/only for answers that stay true/)
  })
  it('the lookup chapter adds reranking as one more fix, and measures finding apart from answering', () => {
    const l = building('it-upgrade', 'hybrid search')
    expect(l.example.text).toMatch(/reranking/)
    expect(l.example.text).toMatch(/Two scores, kept apart/)
    expect(l.example.text).toMatch(/finding .*right page/)
    expect(l.example.text).toMatch(/answering .*reply right/)
  })
  it('the chips lesson splits time to first token from time per token, and teaches quantization with its trade', () => {
    const l = building('it-upgrade', 'GPU')
    expect(l.example.text).toMatch(/time to first token/)
    expect(l.example.text).toMatch(/time per token/)
    expect(l.example.text).toMatch(/Quantization: .*fewer digits/)
    expect(l.example.text).toMatch(/a little less exact/)
  })
  it('the attack lesson says some risk from prompt injection always stays, and how to keep it small', () => {
    const l = building('it-upgrade', 'prompt injection')
    expect(l.example.text).toMatch(/no filter catches every trick, so some risk always stays/)
    expect(l.example.text).toMatch(/a person says yes to the big ones/)
  })
  it('the paved road ships a change in shadow, then to a canary share, then to everyone, with a way back', () => {
    const l = building('it-upgrade', 'paved road')
    expect(l.example.text).toMatch(/shadow .*only the old one acts/)
    expect(l.example.text).toMatch(/canary .*small share/)
    expect(l.example.text).toMatch(/go back to the old version/)
  })
})

describe('the pipeline, drawn once', () => {
  it('every track’s closing lesson assembles pre-training, then fine-tuning, then learning from scores, in that order', () => {
    for (const t of TRACKS) {
      const x = byKey(t, CLOSING[t]).example.text
      const a = x.indexOf('pre-training'), b = x.indexOf('fine-tuning', a), c = x.indexOf('learning from scores', b)
      expect(a, t).toBeGreaterThan(-1)
      expect(b, t).toBeGreaterThan(a)
      expect(c, t).toBeGreaterThan(b)
    }
  })
  it('every closing lesson opens with an animated flowchart of the same three steps, whose words the lesson text already holds', () => {
    for (const t of TRACKS) {
      const chart = VISUALS[CLOSING[t]]
      expect(chart, t).toBeDefined()
      expect(chart.steps.map((s) => s.label), t).toEqual(['Pre-training', 'Fine-tuning', 'Learning from scores'])
      for (const s of chart.steps) {
        expect(s.detail, t).toMatch(/, so /)
        expect(byKey(t, CLOSING[t]).example.text.toLowerCase(), t).toContain(s.label.toLowerCase())
      }
    }
  })
})

describe('what a model costs, in money', () => {
  it('the IT spend lesson prices input and output tokens apart, at clearly labeled example prices', () => {
    const x = building('it-upgrade', 'spend per order').example.text
    expect(x).toMatch(/at an example price of \$\d+ per million input tokens/)
    expect(x).toMatch(/at an example price of \$\d+ per million output tokens/)
    expect(x).toMatch(/These are example prices, to show how the arithmetic works\. Real prices change\./)
  })
  it('the worked example turns one order’s tokens into dollars, and the arithmetic adds up', () => {
    const x = building('it-upgrade', 'spend per order').example.text
    // 5,000 input at $4 a million is $0.020; 100 output at $20 a million is $0.002.
    expect(5000 * 4 / 1e6).toBeCloseTo(0.02)
    expect(100 * 20 / 1e6).toBeCloseTo(0.002)
    expect(x).toMatch(/5,000 tokens at an example price of \$4 per million input tokens = \$0\.020/)
    expect(x).toMatch(/100 tokens at an example price of \$20 per million output tokens = \$0\.002/)
    expect(x).toMatch(/one order at these example prices: \$0\.022; 1,000 orders a day: about \$22/)
  })
  it('a price that is not labeled as an example is still caught by the price guard', () => {
    expect(mentionsPrice('This course costs $50 a seat')).toBe(true)
    expect(mentionsPrice('at an example price of $4 per million input tokens')).toBe(false)
    expect(mentionsPrice('at an example price of $4 per million input tokens\nthe course is $50')).toBe(true)
  })
})
