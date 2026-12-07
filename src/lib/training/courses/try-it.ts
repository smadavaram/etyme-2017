import type { Lesson, TryRule } from './types'
import { SYNONYMS } from './synonyms'

/** One check, read against what she typed: the rule's own words, and on a miss what in her text missed. */
export interface TryLine { ok: boolean; text: string; mine?: string }
export interface TryResult { passed: boolean; lines: TryLine[]; output: string }

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length

/** Words that open a question in English, plain or inverted ("Where is…", "Is the…", "Can we…"). */
const QUESTION_OPENERS = /^(who|whom|whose|what|which|when|where|why|how|is|are|am|was|were|do|does|did|can|could|will|would|shall|should|may|might|must|have|has|had)\b/i

/**
 * True for a real question: it has a question mark, or a sentence opens the
 * way a question opens, after any name it is addressed to ("Milo, may I…").
 */
export const isQuestion = (s: string) =>
  s.includes('?') ||
  s.split(/[.!]\s+/).some((part) => QUESTION_OPENERS.test(part.trim().replace(/^[A-Z][\w'-]*,\s*/, '')))

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty']

/** A word's plain stem, so step, steps, stepped and stepping read as one word. Simple English endings only. */
export function stem(word: string): string {
  let w = word.toLowerCase().replace(/[’']s$/, '')
  if (w.length > 4 && w.endsWith('ies')) w = w.slice(0, -3) + 'y'
  else if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3)
  else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2)
  else if (w.length > 4 && /(ss|x|ch|sh)es$/.test(w)) w = w.slice(0, -2)
  else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1)
  if (w.length > 3 && w.endsWith('e')) w = w.slice(0, -1)
  if (w.length > 3 && /([b-df-hj-np-tv-z])\1$/.test(w) && !/(ll|ss)$/.test(w)) w = w.slice(0, -1)
  return w
}

/** Her text as word stems, in order; a digit and its number word read as one ("1" and "one"). */
const tokens = (s: string): string[] =>
  s.toLowerCase().split(/[^\p{L}\p{N}_:-]+/u).map((t) => t.replace(/^[-:]+|[-:]+$/g, '')).filter(Boolean).map((t) => {
    const n = NUMBER_WORDS.indexOf(t)
    return n >= 0 ? String(n) : stem(t)
  })

/** True when the phrase's words appear in her text in order, each by its stem. */
function hasPhrase(text: string[], phrase: string): boolean {
  const p = tokens(phrase)
  if (!p.length) return false
  for (let i = 0; i + p.length <= text.length; i++) if (p.every((w, j) => text[i + j] === w)) return true
  return false
}

/** A value is a word or phrase the checker may read by meaning: letters, or a whole number. Codes and symbols are read as typed. */
const wordLike = (v: string) => /^[\p{L}' -]+$/u.test(v.trim()) || /^\d+$/.test(v.trim())

/** Every form a value is accepted in: the value itself, the lesson's own extra words, and the shared synonyms. */
export const formsOf = (value: string, also: readonly string[] = []): string[] =>
  [value, ...also, ...(SYNONYMS[value.toLowerCase().trim()] ?? [])]

/** Does her text hold this value, by meaning as far as plain rules can tell? */
export function holds(input: string, value: string, also: readonly string[] = []): boolean {
  const t = input.toLowerCase()
  const toks = tokens(input)
  return formsOf(value, also).some((f) => t.includes(f.toLowerCase()) || (wordLike(f) && hasPhrase(toks, f)))
}

/** An exact answer read fairly: case, spaces, a leading "the", "a" or "an", a closing full stop or quotes, an ending, and "1" for "one" are forgiven. */
export function sameAnswer(input: string, value: string): boolean {
  const norm = (s: string) => tokens(s.trim().replace(/^["“'‘]+|["”'’.!]+$/g, '')).filter((w, i) => !(i === 0 && ['the', 'a', 'an'].includes(w))).join(' ')
  return input.toLowerCase().trim() === value.toLowerCase().trim() || (norm(input) !== '' && norm(input) === norm(value))
}

function oneRule(r: TryRule, input: string): boolean {
  switch (r.kind) {
    case 'contains': return holds(input, r.value, r.also)
    case 'isQuestion': return isQuestion(input)
    case 'containsAny': return r.values.some((v) => holds(input, v, r.also))
    case 'minWords': return words(input) >= r.value
    case 'maxWords': return words(input) <= r.value
    case 'equals': return sameAnswer(input, r.value)
  }
}

const quoteList = (vs: string[]): string => {
  const q = vs.map((v) => `"${v.trim()}"`)
  return q.length <= 1 ? q.join('') : `${q.slice(0, -1).join(', ')} or ${q[q.length - 1]}`
}

/**
 * What in HER text missed this rule (decision 158, item 16): her own count,
 * or the word her text lacks, or what she typed against the one answer.
 */
export function missedIn(r: TryRule, input: string): string {
  const n = words(input)
  const w = (k: number) => `${k} ${k === 1 ? 'word' : 'words'}`
  switch (r.kind) {
    case 'minWords': return `Your text has ${w(n)}; it needs at least ${r.value}.`
    case 'maxWords': return `Your text has ${w(n)}; it can have at most ${r.value}.`
    case 'isQuestion': return 'Your text reads as a statement. Ask it as a question, or end it with a question mark.'
    case 'contains': return wordLike(r.value) ? `Your text does not use "${r.value.trim()}" or a word that means the same.` : `Your text does not have "${r.value}" in it, written just like that.`
    case 'containsAny': {
      if (r.missed) return r.missed
      if (r.values.every((v) => /^\d+$/.test(v.trim()))) return 'Your text has no number in it.'
      const shown = r.values.filter((v) => v.trim()).slice(0, 5)
      return `Your text uses none of ${quoteList(shown)}${r.values.length > shown.length ? ' (or the other words this check knows)' : ''}, and no word that means the same.`
    }
    case 'equals': {
      const typed = input.trim().slice(0, 60)
      return n > 3 ? `You typed ${w(n)}. This one wants a short exact answer, not a sentence.` : `You typed "${typed}". That is not the answer this one wants.`
    }
  }
}

/** The cue under a failed run. */
export const TRY_AGAIN = 'Change your answer and press Run again.'
/** The cue under a wrong exercise pick. */
export const PICK_AGAIN = 'Try another answer.'

/**
 * Pure. Reads what the learner typed against the lesson's rules and answers
 * in words. No code is run and no model is called: a visitor never reaches one.
 */
export function evaluateTryIt(lesson: Pick<Lesson, 'tryIt'>, input: string): TryResult {
  if (!input.trim()) return { passed: false, lines: [{ ok: false, text: 'Type something first, then press Run.' }], output: 'Nothing to run yet.' }
  const lines: TryLine[] = lesson.tryIt.rules.map((r) => {
    const ok = oneRule(r, input)
    return ok ? { ok, text: r.says } : { ok, text: r.says, mine: missedIn(r, input) }
  })
  const passed = lines.every((l) => l.ok)
  return { passed, lines, output: passed ? lesson.tryIt.expected : `Not yet. Fix what is marked ✗ below. ${TRY_AGAIN}` }
}

/**
 * Pure. Instant right or wrong, with the one-line reason. A wrong pick also
 * reads `says`: why THAT choice is wrong (the choice's own reason where the
 * lesson has one, else the lesson's reason framed as a correction), then the
 * cue to pick again (decision 158, item 16).
 */
export function checkExercise(lesson: Pick<Lesson, 'exercise'>, choice: number): { right: boolean; reason: string; says: string } {
  const e = lesson.exercise
  const right = choice === e.correctIndex
  if (right) return { right, reason: e.reason, says: `Right. ${e.reason}` }
  const own = e.whyNot?.[choice]
  const picked = e.choices[choice] ?? ''
  const says = own
    ? `Not quite. ${own} ${PICK_AGAIN}`
    : `Not quite: "${picked}" is not the answer. Think again about this: ${e.reason} ${PICK_AGAIN}`
  return { right, reason: e.reason, says }
}
