/**
 * LearnAI course gaps from an outside AI-engineering framework review (Pax,
 * 2026-12-05): the lookup's instruments, latency found by a trace first,
 * honesty about what code checks do against prompt injection, per-person
 * permissions, and exercises that ask the learner to decide a new case.
 * Each sentence fails if the teaching is taken out or its arithmetic stops
 * adding up.
 */
import { describe, it, expect } from 'vitest'
import { course, trackOf, lessonsOf } from '@/lib/training/courses/index'
import type { Lesson, Track, AiTrackKey } from '@/lib/training/courses/types'
import { wordsOf } from '@/lib/training/courses/shape'

const TRACKS: AiTrackKey[] = ['it-upgrade', 'entry', 'non-it', 'kids']
const lessonsIn = (t: AiTrackKey): Lesson[] => lessonsOf(trackOf(t)!).map((s) => s.lesson)
const byKey = (t: AiTrackKey, k: string): Lesson => {
  const l = lessonsIn(t).find((x) => x.key === k)
  if (!l) throw new Error(`${t}: no lesson ${k}`)
  return l
}
/** Every word a learner reads on a track, its projects and its closing recap included. */
const everything = (t: Track): string => [wordsOf(t), ...(t.recap ?? []).flatMap((r) => [r.goodAt, r.youDid])].join('\n')

/** Each "a/b = n%" or "a of b = n%" in a text, with whether the share is right to the whole percent. */
function shares(text: string): { a: number; b: number; pct: number; right: boolean }[] {
  return [...text.matchAll(/(\d+)\s*(?:\/|of)\s*(\d+)\s*=\s*(\d+)%/g)].map((m) => {
    const a = Number(m[1]), b = Number(m[2]), pct = Number(m[3])
    return { a, b, pct, right: Math.round((100 * a) / b) === pct }
  })
}

describe('the lookup’s instruments: embeddings, precision, recall and top-k', () => {
  const it371 = byKey('it-upgrade', 'it-3-7-1')
  const it373 = byKey('it-upgrade', 'it-3-7-3')

  it('the IT lookup chapter names embeddings: meaning turned into a list of numbers, close lists for close meaning', () => {
    expect(it371.example.text).toMatch(/an embedding is one piece’s meaning turned into a list of numbers/)
    expect(it371.example.text).toMatch(/close lists mean close meaning/)
  })

  it('the IT lookup chapter computes context precision and recall in a worked example, and the numbers add up', () => {
    const x = it373.example.text
    expect(x).toMatch(/context precision: of the pieces returned, the share that are relevant/)
    expect(x).toMatch(/context recall: of the relevant pieces that exist, the share found/)
    const top = Number(x.match(/top-k = (\d+)/)![1])
    const precision = x.match(/(\d+) of the (\d+) are relevant: (\d+)\/(\d+) = (\d+)%/)!
    const recall = x.match(/(\d+) relevant pieces exist, (\d+) were found: (\d+)\/(\d+) = (\d+)%/)!
    // Precision: relevant returned over everything returned, and everything returned is k.
    expect(Number(precision[2])).toBe(top)
    expect([Number(precision[3]), Number(precision[4])]).toEqual([Number(precision[1]), top])
    expect(Math.round((100 * Number(precision[1])) / top)).toBe(Number(precision[5]))
    // Recall: relevant found over relevant that exist; the relevant found are the same pieces precision counted.
    expect(Number(recall[2])).toBe(Number(precision[1]))
    expect([Number(recall[3]), Number(recall[4])]).toEqual([Number(recall[2]), Number(recall[1])])
    expect(Math.round((100 * Number(recall[2])) / Number(recall[1]))).toBe(Number(recall[5]))
    expect(Number(recall[2])).toBeLessThanOrEqual(Number(recall[1]))
  })

  it('the IT lookup chapter says the top-k trade: more pieces raise recall and add noise, fewer pieces can miss the fact', () => {
    expect(it373.example.text).toMatch(/The top-k trade/)
    expect(it373.example.text).toMatch(/more pieces: recall rises, but more noise and more tokens/)
    expect(it373.example.text).toMatch(/fewer pieces: less noise, but the one piece with the fact can be missed/)
  })

  it('the IT lookup chapter debugs by the numbers: low recall fixes the lookup, low precision reranks or lowers k, both good points at the model', () => {
    const x = it373.example.text
    expect(x).toMatch(/low recall: fix the lookup first; the cut, the search, or a larger k/)
    expect(x).toMatch(/low precision: rerank, or lower k/)
    expect(x).toMatch(/both good, answer still wrong: the model and its grounding, not the lookup/)
  })

  it('the IT lookup exercise gives the learner numbers and asks what to fix, and the right answer follows from recall', () => {
    const e = it373.exercise
    expect(e.question).toMatch(/top-k is 5, one returned piece is relevant, and 3 relevant pieces exist/)
    // One of five returned is relevant (precision 20%), one of three found (recall 33%): the lookup is fixed first.
    expect(e.choices[e.correctIndex]).toMatch(/The lookup, since recall is only 1 of 3/)
  })

  it('the Entry Level and Non-IT lookup lessons carry the short version: embeddings, precision and recall with numbers that add up, and the top-k trade', () => {
    for (const [t, k] of [['entry', 'entry-3-7-2'], ['non-it', 'nonit-3-7-2']] as [AiTrackKey, string][]) {
      const x = byKey(t, k).example.text
      expect(x, t).toMatch(/embedding/)
      expect(x, t).toMatch(/list of numbers/)
      expect(x, t).toMatch(/context precision/)
      expect(x, t).toMatch(/context recall/)
      expect(x, t).toMatch(/top-k = 5/)
      const s = shares(x)
      expect(s.map((v) => `${v.a}/${v.b}=${v.pct}`), t).toEqual(['3/5=60', '3/4=75'])
      expect(s.every((v) => v.right), t).toBe(true)
      expect(x, t).toMatch(/more chunks/i)
      expect(x, t).toMatch(/low recall|recall low/)
      expect(x, t).toMatch(/low precision|precision low/)
    }
  })

  it('the Entry Level and Non-IT lookup exercises are worked from numbers, and the right answer names recall', () => {
    for (const [t, k] of [['entry', 'entry-3-7-2'], ['non-it', 'nonit-3-7-2']] as [AiTrackKey, string][]) {
      const e = byKey(t, k).exercise
      expect(e.question, t).toMatch(/4 chunks/)
      expect(e.question, t).toMatch(/8 chunks/)
      expect(e.choices[e.correctIndex], t).toMatch(/recall is (only )?half/)
    }
  })

  it('the Kids lookup lesson says each idea in one short line, and its counts agree', () => {
    const x = byKey('kids', 'kids-3-7-2').example.text
    expect(x).toMatch(/each chunk becomes a list of numbers, an embedding\./)
    expect(x).toMatch(/Precision: 5 chunks came back and 3 helped, so 3 of 5\./)
    expect(x).toMatch(/Recall: 4 chunks were needed and 3 came back, so 3 of 4\./)
    expect(x).toMatch(/More chunks find more, but bring more noise\./)
    expect(x).toMatch(/Low recall: fix the cut\. Low precision: bring back fewer\./)
  })
})

describe('latency: trace first, then fix the slowest step', () => {
  const gpu = byKey('it-upgrade', 'it-3-8-6')

  it('the IT chips lesson says to trace one request before changing anything, and its example times make the model the slowest step', () => {
    const x = gpu.example.text
    expect(x).toMatch(/Trace one request before changing anything \(example times\)/)
    const line = x.split('\n').find((l) => /gateway \d+ ms/.test(l))!
    const steps = [...line.matchAll(/([a-z]+) ([\d,]+) ms/g)].map((m) => ({ step: m[1], ms: Number(m[2].replace(/,/g, '')) }))
    expect(steps.length).toBe(5)
    const slowest = steps.reduce((a, b) => (b.ms > a.ms ? b : a))
    expect(slowest.step).toBe('model')
    expect(x).toMatch(/the model is the slowest step, so fix it first/)
    expect(x).toMatch(/change one thing at a time/)
  })

  it('the IT chips lesson names TTFT and tokens per second, beside the two waits it already split', () => {
    expect(gpu.example.text).toMatch(/time to first token +TTFT/)
    expect(gpu.example.text).toMatch(/tokens per second/)
  })

  it('quantization stays in the chips lesson and is said to be a model choice, made where the model is picked', () => {
    expect(gpu.example.text).toMatch(/Quantization: .*fewer digits/)
    expect(gpu.example.text).toMatch(/a choice made where the model is picked, at the gateway, like any model change/)
  })

  it('the IT chips exercise asks what to do first about a slow request, and the answer is to trace it', () => {
    expect(gpu.exercise.choices[gpu.exercise.correctIndex]).toMatch(/Trace each step of one request, then fix the slowest/)
  })

  it('the IT gateway lesson works out the wait an example gateway adds, labeled as an example and never as a measured number, and the arithmetic adds up', () => {
    const l = byKey('it-upgrade', 'it-2-6-4')
    const x = l.example.text
    expect(x).toMatch(/example figures, not a measured number/)
    const per = Number(x.match(/an example gateway adds (\d+) ms to each call/)![1])
    const m = x.match(/one task that makes (\d+) calls: (\d+) x (\d+) ms = (\d+) ms added/)!
    expect(Number(m[2])).toBe(Number(m[1]))
    expect(Number(m[3])).toBe(per)
    expect(Number(m[1]) * per).toBe(Number(m[4]))
    const e = l.exercise
    const q = e.question.match(/adds (\d+) ms to each call, and a task makes (\d+) calls/)!
    expect(e.choices[e.correctIndex]).toBe(`${Number(q[1]) * Number(q[2])} ms`)
    expect(e.question).toMatch(/An example gateway/)
  })
})

describe('what code checks do, and do not do, against prompt injection', () => {
  const STOPS = /\b(stops?|stopped|solves?|solved|prevents?|defeats?|blocks?|keeps? it stopped)\b/i
  const INJECTION = /\b(prompt injection|injection|trick|hidden line|attacks?)\b/i
  const CHECK = /\b(checks?|code|rules?)\b/i

  it('no lesson says a code check stops prompt injection', () => {
    const found: string[] = []
    for (const t of course().tracks) {
      for (const s of everything(t).split(/(?<=[.?!])\s+|\n/)) if (STOPS.test(s) && INJECTION.test(s) && CHECK.test(s)) found.push(`${t.key}: ${s.trim()}`)
    }
    expect(found).toEqual([])
  })

  it('every adult track shows an injection inside the allowed range passing every check, and says some risk always stays', () => {
    const x = (k: string, t: AiTrackKey) => byKey(t, k).example.text
    expect(x('it-3-9-5', 'it-upgrade')).toMatch(/an injection inside the allowed range/)
    expect(x('it-3-9-5', 'it-upgrade')).toMatch(/shape, allowed and values all pass, so the order goes through/)
    expect(x('it-3-9-5', 'it-upgrade')).toMatch(/checks govern tool calls and their values, never the words of a reply/)
    expect(x('it-3-9-5', 'it-upgrade')).toMatch(/checks reduce the risk, never remove it/)
    expect(x('entry-3-9-5', 'entry')).toMatch(/every check passes, so the order goes through/)
    expect(x('entry-3-9-5', 'entry')).toMatch(/so some risk always stays/)
    expect(x('nonit-3-9-5', 'non-it')).toMatch(/shape, allowed and numbers all pass/)
    expect(x('nonit-3-9-5', 'non-it')).toMatch(/so some risk stays/)
  })

  it('the in-range example’s numbers really sit inside the limit each track states', () => {
    expect(byKey('it-upgrade', 'it-3-9-5').example.text).toMatch(/order 36 cases of oat milk”; 36 is within 1 to 40/)
    expect(36 >= 1 && 36 <= 40).toBe(true)
    expect(byKey('entry', 'entry-3-9-5').example.text).toMatch(/order 15 boxes of candles; 15 is inside 1 to 20/)
    expect(15 >= 1 && 15 <= 20).toBe(true)
    expect(byKey('non-it', 'nonit-3-9-5').example.text).toMatch(/buy 8 crates of plums; up to 10 needs no yes/)
    expect(8 <= 10).toBe(true)
  })

  it('the Kids track says rules check acts, not every word, and a small allowed trick can still slip through', () => {
    const x = byKey('kids', 'kids-3-9-5').example.text
    expect(x).toMatch(/Rules check acts, not every word the agent says\./)
    expect(x).toMatch(/can still slip through/)
  })

  it('every track’s injection exercise is a new case inside the limits, where the checks pass', () => {
    for (const [t, k] of [['it-upgrade', 'it-3-9-5'], ['entry', 'entry-3-9-5'], ['non-it', 'nonit-3-9-5'], ['kids', 'kids-3-9-5']] as [AiTrackKey, string][]) {
      const e = byKey(t, k).exercise
      expect(e.question, t).toMatch(/every check passes|No rule stops/i)
      expect(e.choices[e.correctIndex], t).not.toMatch(/stops? it/)
    }
  })
})

describe('an agent acts with the permissions of the person it acts for', () => {
  const RULE = /acts only with the permissions of the person it acts for|may do only what the person it helps may do/
  const PLACE: Record<AiTrackKey, string> = { 'it-upgrade': 'it-2-5-3', entry: 'entry-2-5-3', 'non-it': 'nonit-2-5-3', kids: 'kids-2-5-3' }

  it('every track says an agent acts only with the permissions of the person it acts for', () => {
    for (const t of TRACKS) expect(byKey(t, PLACE[t]).example.text, t).toMatch(RULE)
  })

  it('every track works one case: a person asks for somebody else’s data, the agent refuses, and never borrows a wider access to answer', () => {
    for (const t of TRACKS) {
      const x = byKey(t, PLACE[t]).example.text
      expect(x, t).toMatch(/asks (the [a-z ]+ )?for [A-Z]?[a-z’ ]+’s (pay slip|pay|quiz score)|asks for another clerk’s pay/)
      expect(x, t).toMatch(/refuses|says no/)
      expect(x, t).toMatch(/never (uses|borrows) [A-Za-z’ ,]*wider access/)
    }
  })

  it('the rule sits in the lesson that teaches permission, so it is read where permission is first taught', () => {
    for (const t of TRACKS) expect(byKey(t, PLACE[t]).introduces, t).toEqual(['permission'])
  })
})

describe('exercises ask the learner to decide a new case', () => {
  const RECALL = [
    /^What (does|is|do) (a|an|the)?\s*[\w’ -]+\??$/i,
    /^Why (does|do|is) /i,
    /^Where (should|does) /i,
    /^Who (sets|decides|sends) /i,
    /^Which part of /i,
    /^What (makes|causes) /i,
    /^How does /i,
  ]
  it('no Medium or Complex exercise on any track asks only for a definition the lesson just stated', () => {
    const found: string[] = []
    for (const t of TRACKS) {
      for (const lv of trackOf(t)!.levels.slice(1)) for (const ch of lv.chapters) for (const l of ch.lessons) {
        if (RECALL.some((r) => r.test(l.exercise.question))) found.push(`${l.key}: ${l.exercise.question}`)
      }
    }
    expect(found).toEqual([])
  })
  it('a rewritten exercise reads a new case: its right answer is not a sentence printed in its own lesson', () => {
    const found: string[] = []
    for (const t of TRACKS) {
      for (const lv of trackOf(t)!.levels.slice(1)) for (const ch of lv.chapters) for (const l of ch.lessons) {
        const right = l.exercise.choices[l.exercise.correctIndex].replace(/[.!?]+$/, '').toLowerCase()
        if (right.split(/\s+/).length >= 4 && [l.intro, l.example.text].join('\n').toLowerCase().includes(right)) found.push(`${l.key}: ${right}`)
      }
    }
    expect(found).toEqual([])
  })
})
