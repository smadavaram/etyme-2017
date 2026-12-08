/**
 * Every Try-it and every Exercise in all four LearnAI tracks, and in the
 * founder course beside them, exercised with
 * inputs (Pax, after Sharath found a live defect on his phone, 2026-12-04).
 * Reading page text is not an audit: each rule is driven true and false on
 * its own, and the line the learner reads is checked against an answer this
 * file knows by construction, never by calling the function under test.
 *
 * Set LEARN_AUDIT_REPORT=<path> to write the per-lesson report.
 */
import { describe, it, expect } from 'vitest'
import { writeFileSync } from 'node:fs'
import { course, lessonsOf } from '@/lib/training/courses/index'
import { evaluateTryIt, checkExercise, stem, formsOf } from '@/lib/training/courses/try-it'
import { NAMED } from '@/lib/training/courses/synonyms'
import type { Lesson, TryRule } from '@/lib/training/courses/types'
import * as itS from '@/lib/training/courses/it-upgrade-simple'
import * as itM from '@/lib/training/courses/it-upgrade-medium'
import * as itC from '@/lib/training/courses/it-upgrade-complex'
import * as enS from '@/lib/training/courses/entry-level-simple'
import * as enM from '@/lib/training/courses/entry-level-medium'
import * as enC from '@/lib/training/courses/entry-level-complex'
import * as niS from '@/lib/training/courses/non-it-simple'
import * as niM from '@/lib/training/courses/non-it-medium'
import * as niC from '@/lib/training/courses/non-it-complex'
import * as kiS from '@/lib/training/courses/kids-simple'
import * as kiM from '@/lib/training/courses/kids-medium'
import * as kiC from '@/lib/training/courses/kids-complex'
import * as fo from '@/lib/training/courses/founder'

type Sample = { right: string; wrong: string }
const SAMPLES: Record<string, Sample> = {}
for (const mod of [itS, itM, itC, enS, enM, enC, niS, niM, niC, kiS, kiM, kiC, fo] as Record<string, unknown>[])
  for (const [name, v] of Object.entries(mod)) if (name.endsWith('TRY_SAMPLES')) Object.assign(SAMPLES, v as Record<string, Sample>)

/** The four AI tracks, and the founder course beside them (decision 171): every try-it is held to the same standard. */
const TRACKS = [...course().tracks, fo.FOUNDER_TRACK]

const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty']
const toNum = (w: string): number | null => (/^\d+$/.test(w) ? Number(w) : NUM.indexOf(w.toLowerCase()) >= 0 ? NUM.indexOf(w.toLowerCase()) : null)
const namesNumber = (says: string, n: number) => new RegExp(`\\b(${n}|${NUM[n] ?? '_'})\\b`, 'i').test(says)

/** Filler that holds no letter or digit any rule value is made of. */
const FILL = 'zq'
const filler = (n: number) => Array.from({ length: n }, () => FILL).join(' ')
const flipCase = (s: string) => s.split('').map((c, i) => (i % 2 ? c.toUpperCase() : c.toLowerCase())).join('')

interface Case { input: string; rule: number; expect: boolean; why: string }

/** Inputs that make rule i true and false, each answer known by how the input was built. */
function casesFor(r: TryRule, i: number): Case[] {
  const c = (input: string, expect: boolean, why: string): Case => ({ input, rule: i, expect, why })
  switch (r.kind) {
    case 'contains': return [
      c(`${FILL} ${r.value} ${FILL}`, true, `holds "${r.value}"`),
      c(`${FILL} ${flipCase(r.value)} ${FILL}`, true, `holds "${r.value}" in another case`),
      c(filler(3), false, `lacks "${r.value}"`),
    ]
    case 'containsAny': return [
      ...r.values.map((v) => c(`${FILL} ${flipCase(v)}`, true, `holds "${v}"`)),
      c(filler(3), false, 'holds none of the values'),
    ]
    case 'equals': return [
      c(r.value, true, 'is the value exactly'),
      c(`  ${r.value.toUpperCase()}  `, true, 'is the value, padded and upper case'),
      c(`${r.value}x`, false, 'is a near miss'),
      c(`${FILL} ${r.value}`, false, 'holds the value among other words'),
    ]
    case 'isQuestion': return [
      c('where is the shop', true, 'opens with a question word and has no mark'),
      c('Milo, can you help today', true, 'is a question addressed to a name'),
      c('the shop is open today', false, 'is a statement with no mark'),
      c('the shop is open today?', true, 'is a statement ending in a mark'),
    ]
    case 'minWords': return [
      ...(r.value > 1 ? [c(filler(r.value - 1), false, `has ${r.value - 1} words`)] : []),
      c(filler(r.value), true, `has ${r.value} words`),
      c(`  ${filler(r.value).replace(/ /g, '   ')}  `, true, `has ${r.value} words, loosely spaced`),
      c(filler(r.value + 1), true, `has ${r.value + 1} words`),
    ]
    case 'maxWords': return [
      ...(r.value > 1 ? [c(filler(r.value - 1), true, `has ${r.value - 1} words`)] : []),
      c(filler(r.value), true, `has ${r.value} words`),
      c(filler(r.value + 1), false, `has ${r.value + 1} words`),
    ]
  }
}

/** Does the line the learner reads describe what the rule checks? Null when it does. */
function saysProblem(r: TryRule): string | null {
  const s = r.says
  if (!s.trim()) return 'the line is empty'
  if (r.kind === 'minWords') {
    if (!namesNumber(s, r.value) || !/\bwords?\b/i.test(s)) return `checks at least ${r.value} words but says "${s}"`
    if (/\b(at most|or fewer|no more than)\b/i.test(s)) return `checks a floor but says a ceiling: "${s}"`
  }
  if (r.kind === 'maxWords') {
    if (!namesNumber(s, r.value) || !/\bwords?\b/i.test(s)) return `checks at most ${r.value} words but says "${s}"`
    if (/\b(at least|or more)\b/i.test(s)) return `checks a ceiling but says a floor: "${s}"`
  }
  if (r.kind === 'isQuestion' && !/question/i.test(s)) return `checks for a question but says "${s}"`
  if (r.kind === 'contains' || r.kind === 'containsAny' || r.kind === 'equals') {
    const vals = (r.kind === 'containsAny' ? r.values : [r.value]).join(' ')
    for (const d of s.match(/\d+/g) ?? []) if (!vals.includes(d)) return `says the number ${d}, which the rule does not check: "${s}"`
  }
  return null
}

/** Does the prompt ask for something the rules refuse? */
function promptProblems(l: Lesson): string[] {
  const out: string[] = []
  const p = l.tryIt.prompt
  const rules = l.tryIt.rules
  for (const m of p.matchAll(/\bat least (\w+) words?\b/gi)) {
    const n = toNum(m[1])
    if (n !== null && !rules.some((r) => r.kind === 'minWords' && r.value === n)) out.push(`prompt asks for at least ${n} words, no rule checks that`)
  }
  for (const m of p.matchAll(/\b(?:at most|no more than) (\w+) words?\b|\b(\w+) words? or (?:fewer|less)\b/gi)) {
    const n = toNum(m[1] ?? m[2])
    if (n !== null && !rules.some((r) => r.kind === 'maxWords' && r.value === n)) out.push(`prompt allows at most ${n} words, no rule checks that`)
  }
  const mins = rules.filter((r) => r.kind === 'minWords').map((r) => (r as { value: number }).value)
  const maxs = rules.filter((r) => r.kind === 'maxWords').map((r) => (r as { value: number }).value)
  if (mins.length && maxs.length && Math.max(...mins) > Math.min(...maxs)) out.push('no answer can pass: the word floor is above the ceiling')
  if (/\b(type|write|ask)\s+(a|one|your|the)\s+([a-z]+\s+)?question\b/i.test(p) && rules.some((r) => r.kind === 'equals')) out.push('prompt asks for a question but a rule wants one exact answer')
  return out
}

function exerciseProblems(l: Lesson): string[] {
  const e = l.exercise
  const out: string[] = []
  if (!Number.isInteger(e.correctIndex) || e.correctIndex < 0 || e.correctIndex >= e.choices.length) out.push(`correctIndex ${e.correctIndex} is outside ${e.choices.length} choices`)
  const norm = e.choices.map((c) => c.trim().toLowerCase())
  if (new Set(norm).size !== norm.length) out.push('two choices read the same, so more than one is right')
  if (e.choices.length < 2) out.push('fewer than two choices')
  if (e.reason.trim().split(/\s+/).length < 5) out.push(`the reason does not say why: "${e.reason}"`)
  const right = (norm[e.correctIndex] ?? '').replace(/[.!?]+$/, '')
  if (right.split(/\s+/).length >= 4 && l.example.text.toLowerCase().includes(right)) out.push(`the right answer is printed word for word in the example: "${e.choices[e.correctIndex]}"`)
  return out
}

interface Row { track: string; key: string; tested: number; failures: string[] }
const rows: Row[] = []

function audit(l: Lesson): Row['failures'] {
  const f: string[] = []
  const rules = l.tryIt.rules
  if (!rules.length) f.push('the try-it has no rules, so anything passes')
  rules.forEach((r, i) => {
    const sp = saysProblem(r)
    if (sp) f.push(`rule ${i + 1} (${r.kind}): ${sp}`)
    for (const c of casesFor(r, i)) {
      const res = evaluateTryIt(l, c.input)
      const line = res.lines[c.rule]
      if (!line || line.ok !== c.expect) f.push(`rule ${i + 1} (${r.kind}): input that ${c.why} reads ${line?.ok ? 'Yes' : 'Not yet'}`)
      if (line && line.text !== r.says) f.push(`rule ${i + 1}: the line shown is not the rule's own words`)
      if (res.passed !== res.lines.every((x) => x.ok)) f.push('passed disagrees with its lines')
    }
  })
  for (const blank of ['', '   ', '\n\t']) {
    const res = evaluateTryIt(l, blank)
    if (res.passed || res.lines.length !== 1 || res.lines[0].ok) f.push('empty input is not refused with one line')
  }
  const s = SAMPLES[l.key]
  if (!s) f.push('no right and wrong sample is recorded')
  else {
    const right = evaluateTryIt(l, s.right)
    if (!right.passed || right.output !== l.tryIt.expected) f.push(`the right sample fails: ${right.lines.filter((x) => !x.ok).map((x) => x.text).join(' / ')}`)
    if (evaluateTryIt(l, s.wrong).passed) f.push(`the wrong sample passes: "${s.wrong}"`)
  }
  f.push(...promptProblems(l))
  f.push(...exerciseProblems(l))
  for (let k = 0; k < l.exercise.choices.length; k++) {
    if (checkExercise(l, k).right !== (k === l.exercise.correctIndex)) f.push(`choice ${k + 1} is marked wrongly`)
    if (checkExercise(l, k).reason !== l.exercise.reason) f.push('the reason shown is not the lesson\'s own')
  }
  return f
}

for (const track of TRACKS) {
  describe(`every try-it and exercise in the ${track.title} track tells the truth for what was typed`, () => {
    for (const { lesson } of lessonsOf(track)) {
      it(`${lesson.key}: each check reads Yes exactly when its rule holds, the samples land right, and the exercise has one right answer`, () => {
        const failures = audit(lesson)
        rows.push({ track: track.title, key: lesson.key, tested: 2, failures })
        expect(failures).toEqual([])
      })
    }
  })
}

describe('the audit covers the whole course', () => {
  it('every lesson of all four tracks and of the founder course was exercised, and the report is written when asked for', () => {
    const total = TRACKS.reduce((n, t) => n + lessonsOf(t).length, 0)
    expect(rows.length).toBe(total)
    const path = process.env.LEARN_AUDIT_REPORT
    if (!path) return
    const lines = ['| Track | Lesson | Interactives tested | Failures |', '|---|---|---|---|']
    for (const r of rows) lines.push(`| ${r.track} | ${r.key} | ${r.tested} | ${r.failures.length ? r.failures.join('; ').replace(/\|/g, '\\|') : 'none'} |`)
    const per = TRACKS.map((t) => {
      const mine = rows.filter((r) => r.track === t.title)
      return `| ${t.title} | ${mine.length} | ${mine.length * 2} | ${mine.reduce((n, r) => n + r.failures.length, 0)} |`
    })
    writeFileSync(path, [
      '## Totals', '', '| Track | Lessons | Interactives tested | Failures now |', '|---|---|---|---|', ...per,
      `| All | ${rows.length} | ${rows.length * 2} | ${rows.reduce((n, r) => n + r.failures.length, 0)} |`,
      '', '## Per lesson', '', ...lines, '',
    ].join('\n'))
  })
})

/**
 * Paraphrases (decision 158, item 15). Canonical-only clearance is not
 * enough: for every try-it, two right answers that use none of the
 * canonical sample's keywords must pass, and a wrong one must fail.
 *
 * How the paraphrases are made, said plainly: each keyword the canonical
 * right sample uses is swapped for a different plain word of the same
 * meaning (the first and the second such word give paraphrase one and two),
 * and nothing else changes. The wrong answer swaps every keyword for
 * "thing", so the sentence keeps its length and loses its meaning. A
 * try-it is exempt only for a reason this file computes: it wants one exact
 * answer, or a code or symbol typed as written, or it checks no keyword at
 * all. A few lessons also carry hand-written paraphrases in plain words.
 */
const HAND: Record<string, { right: string[]; wrong: string }> = {
  'it-1-1-6': { right: ['An agent carries out the tasks of a small chore for you, not only a reply.', 'Unlike a reply, an agent takes action after action until the errand is finished.'], wrong: 'An agent gives you a nicer answer.' },
  'entry-1-1-6': { right: ['An agent carries out the tasks of a small chore for you, not only a reply.', 'Unlike a reply, an agent takes action after action until the errand is finished.'], wrong: 'An agent gives you a nicer answer.' },
  'nonit-1-1-6': { right: ['An agent carries out the tasks of a small chore for you, not only a reply.', 'Unlike a reply, an agent takes action after action until the errand is finished.'], wrong: 'An agent gives you a nicer answer.' },
  'it-1-1-5': { right: ['Each night Milo counts the cash in the till.', 'Routinely, at closing, Milo tallies the till.'], wrong: 'Milo talks to customers.' },
}

type Para = { key: string; track: string; state: 'accepts' | 'exempt' | 'fails'; why: string; inputs: string[] }
const paras: Para[] = []

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const wordLikeV = (v: string) => /^[\p{L}' -]+$/u.test(v.trim()) && /\p{L}/u.test(v)
const named = (v: string) => NAMED.has(v.trim().toLowerCase()) || NUM.includes(v.trim().toLowerCase())

/** Swap every surface form of `value` in `text` (any ending) for `to`. Null when the text does not use the value as a word. */
function swap(text: string, value: string, to: string): string | null {
  const v = value.trim()
  if (v.includes(' ')) {
    const re = new RegExp(`\\b${escapeRe(v)}\\b`, 'gi')
    return re.test(text) ? text.replace(re, to) : null
  }
  let hit = false
  const out = text.replace(/[\p{L}'’-]+/gu, (w) => (stem(w) === stem(v) ? ((hit = true), to) : w))
  return hit ? out : null
}

function paraphrasesOf(l: Lesson, sample: string): Omit<Para, 'key' | 'track'> {
  const rules = l.tryIt.rules
  if (rules.some((r) => r.kind === 'equals')) return { state: 'exempt', why: 'it wants one exact answer', inputs: [] }
  const kw = rules.filter((r): r is Extract<TryRule, { kind: 'contains' | 'containsAny' }> => r.kind === 'contains' || r.kind === 'containsAny')
  if (!kw.length) return { state: 'exempt', why: 'it checks no keyword, so any wording passes', inputs: [] }
  const values = kw.flatMap((r) => (r.kind === 'contains' ? [r.value] : r.values))
  const hits: { v: string; also: string[] }[] = []
  for (const r of kw) for (const v of r.kind === 'contains' ? [r.value] : r.values) if (swap(sample, v, '') !== null && wordLikeV(v)) hits.push({ v, also: r.also ?? [] })
  const codeOnly = kw.every((r) => (r.kind === 'contains' ? [r.value] : r.values).every((v) => !wordLikeV(v) || NUM.includes(v.trim().toLowerCase())))
  if (codeOnly) return { state: 'exempt', why: `it asks for ${values.slice(0, 3).map((v) => `"${v}"`).join(', ')} typed as written (a number, code or symbol)`, inputs: [] }
  const plain = hits.filter((h) => !named(h.v))
  if (hits.length && !plain.length) return { state: 'exempt', why: `it asks for ${hits.map((h) => `"${h.v}"`).join(', ')} by name: a person, a day, a thing or the term the lesson teaches`, inputs: [] }
  if (!hits.length) return { state: 'fails', why: 'the canonical sample uses no keyword as a word', inputs: [] }
  const usesWord = (t: string) => values.some((v) => wordLikeV(v) && !named(v) && swap(t, v, '') !== null)
  const make = (k: number): string | null => {
    let t = sample
    for (const h of plain) {
      const alts = formsOf(h.v, h.also).slice(1).filter((a) => !values.some((v) => wordLikeV(v) && !named(v) && swap(a, v, '') !== null))
      const a = alts[k]
      if (!a) return null
      t = swap(t, h.v, a) ?? t
    }
    return t
  }
  const inputs = [make(0), make(1)].filter((x): x is string => !!x)
  if (inputs.length < 2 || new Set(inputs).size < 2) return { state: 'fails', why: `no second plain word is listed for ${plain.map((h) => `"${h.v}"`).join(', ') || 'its keyword'}`, inputs }
  if (inputs.some(usesWord)) return { state: 'fails', why: 'a paraphrase still uses a canonical keyword', inputs }
  const bad = inputs.filter((x) => !evaluateTryIt(l, x).passed)
  if (bad.length) return { state: 'fails', why: `a fair paraphrase is refused: "${bad[0]}"`, inputs }
  return { state: 'accepts', why: '', inputs }
}

for (const track of TRACKS) {
  describe(`every try-it in the ${track.title} track accepts a right answer said in other words, and still refuses a wrong one`, () => {
    for (const { lesson } of lessonsOf(track)) {
      const s = SAMPLES[lesson.key]
      it(`${lesson.key}: two paraphrases with none of the sample's keywords pass, and a wrong answer fails`, () => {
        const p = paraphrasesOf(lesson, s.right)
        paras.push({ key: lesson.key, track: track.title, ...p })
        expect(p.state === 'fails' ? `${lesson.key}: ${p.why} | ${p.inputs.join(' | ')}` : '').toBe('')
        const hand = HAND[lesson.key]
        if (hand) {
          for (const r of hand.right) expect(evaluateTryIt(lesson, r).passed, r).toBe(true)
          expect(evaluateTryIt(lesson, hand.wrong).passed).toBe(false)
        }
        // The wrong answer: the canonical sentence with every keyword swapped for "thing".
        const kw = lesson.tryIt.rules.flatMap((r) => (r.kind === 'contains' ? [r.value] : r.kind === 'containsAny' ? r.values : []))
        if (p.state === 'accepts') {
          let wrong = s.right
          for (const v of kw) for (const f of formsOf(v)) wrong = wrong.replace(new RegExp(wordLikeV(f) ? `[\\p{L}'’-]*${escapeRe(f)}[\\p{L}'’-]*` : escapeRe(f), 'giu'), 'thing')
          expect(evaluateTryIt(lesson, wrong).passed, `${lesson.key}: ${wrong}`).toBe(false)
        }
        expect(evaluateTryIt(lesson, s.wrong).passed).toBe(false)
      })
    }
  })
}

describe('the paraphrase count is reported per track', () => {
  it('every lesson was read for paraphrases, and the count is written when asked for', () => {
    expect(paras.length).toBe(TRACKS.reduce((n, t) => n + lessonsOf(t).length, 0))
    const path = process.env.LEARN_PARAPHRASE_REPORT
    if (!path) return
    const per = TRACKS.map((t) => {
      const m = paras.filter((p) => p.track === t.title)
      return `| ${t.title} | ${m.length} | ${m.filter((p) => p.state === 'accepts').length} | ${m.filter((p) => p.state === 'exempt').length} | ${m.filter((p) => p.state === 'fails').length} |`
    })
    const ex = paras.filter((p) => p.state !== 'accepts').map((p) => `| ${p.key} | ${p.state} | ${p.why.replace(/\|/g, '/')} |`)
    writeFileSync(path, ['| Track | Try-its | Accept paraphrases | Exempt | Fail |', '|---|---|---|---|---|', ...per, '', '| Lesson | State | Why |', '|---|---|---|', ...ex, ''].join('\n'))
  })
})

/**
 * No repeats inside a track (P-005, decision 159 (d)). A learner who meets
 * the same question, the same right answer or the same try-it prompt twice
 * learns nothing the second time. Compared word for word, ignoring case,
 * spacing and punctuation. The same words in two different tracks are
 * allowed: a learner reads one track.
 */
const sameWords = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim()

function repeatsIn(lessons: Lesson[]): string[] {
  const out: string[] = []
  const seen = { question: new Map<string, string>(), 'right answer': new Map<string, string>(), 'try-it prompt': new Map<string, string>() }
  for (const l of lessons) {
    const parts: [keyof typeof seen, string][] = [['question', l.exercise.question], ['right answer', l.exercise.choices[l.exercise.correctIndex] ?? ''], ['try-it prompt', l.tryIt.prompt]]
    for (const [what, text] of parts) {
      const k = sameWords(text)
      if (!k) continue
      const first = seen[what].get(k)
      if (first) out.push(`${l.key} repeats the ${what} of ${first}: "${text}"`)
      else seen[what].set(k, l.key)
    }
  }
  return out
}

describe('no two exercises in a track share a question or the same right answer word for word, and no two try-its share a prompt', () => {
  for (const track of TRACKS) {
    it(`the ${track.title} track has no repeated exercise question, right answer or try-it prompt`, () => {
      expect(repeatsIn(lessonsOf(track).map((x) => x.lesson))).toEqual([])
    })
  }
  it('the check itself catches a later lesson that copies an earlier one word for word', () => {
    const [a, b] = lessonsOf(course().tracks[0]).map((x) => x.lesson)
    const copy: Lesson = { ...b, exercise: { ...a.exercise, question: `  ${a.exercise.question.toUpperCase()} ` }, tryIt: { ...b.tryIt, prompt: a.tryIt.prompt } }
    const found = repeatsIn([a, copy])
    expect(found.some((x) => x.includes('question'))).toBe(true)
    expect(found.some((x) => x.includes('right answer'))).toBe(true)
    expect(found.some((x) => x.includes('try-it prompt'))).toBe(true)
  })
})
