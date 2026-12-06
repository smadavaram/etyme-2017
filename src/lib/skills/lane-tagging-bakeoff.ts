/**
 * The lane-tagging bake-off (records 125, 159): can the low tier file a
 * consultant under a firm's own lane, accurately and cheaply?
 *
 * Dry by default. A dry run reads the labeled set, checks every item for
 * Lane C, and prints the exact prompts it would send, a token estimate and
 * a projected cost. It calls nothing and writes nothing. A real run needs
 * `--real`, a company and a person on whose authority it runs, and the id
 * of one model already in the register setting; every call goes through
 * the gateway (`tagLane` -> `callModel`), which writes the ledger row.
 *
 * Labels are a person's call, never the agent's: an item with no label is
 * still shown, and is left out of the accuracy.
 */

import type { ModelDeps } from '@/lib/model-gateway/call'
import { candidatesFor, registerFrom } from '@/lib/model-gateway/register'
import { maskForModel } from '@/lib/model-boundary'
import { assertLaneTagInput, laneTagPrompt, tagLane, NO_LANE, type LaneTagInput } from './lane-tagging'

export interface LabeledItem {
  id: string
  source: string
  title: string | null
  skills: string[]
  lanes: string[]
  label: string | null
  labeledBy: string | null
}
export interface LabeledSet { items: LabeledItem[] }

/** The price the bake-off was asked to project at, dollars per million tokens. A real run's cost is the register's. */
export const PROJECTED_PRICE = { in: 0.10, out: 0.50 }
/** What one answer is expected to take: `{"lane": "..."}` is about ten tokens; the cap is 32. */
export const EXPECTED_OUTPUT_TOKENS = 10

/** A char-based estimate: about four characters a token. No tokenizer is available offline. */
export const estimateTokens = (text: string): number => Math.ceil(text.length / 4)

export interface Args {
  real: boolean
  file: string
  company: string | null
  person: string | null
  model: string | null
}

export function parseArgs(argv: readonly string[]): Args {
  const val = (flag: string) => { const i = argv.indexOf(flag); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : null }
  return {
    real: argv.includes('--real') && !argv.includes('--dry-run'),
    file: val('--file') ?? 'scripts/bakeoff/lane-tagging.labeled.json',
    company: val('--company'), person: val('--person'), model: val('--model'),
  }
}

/** Nearest-rank percentile, in milliseconds. Null on no samples. */
export function percentile(ms: readonly number[], p: number): number | null {
  if (ms.length === 0) return null
  const s = [...ms].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1))]
}

export interface Outcome { id: string; label: string | null; answer: string; valid: boolean; ms: number; tokensIn: number; tokensOut: number; costMicros: number | null }

export interface Score {
  labeled: number
  correct: number
  /** Null where nothing is labeled: no accuracy is claimed. */
  accuracy: number | null
  invalid: number
  confusion: { label: string; answer: string; count: number }[]
}

export function score(outcomes: readonly Outcome[]): Score {
  const labeled = outcomes.filter((o) => o.label !== null)
  const correct = labeled.filter((o) => o.answer === o.label).length
  const pairs = new Map<string, number>()
  for (const o of labeled) if (o.answer !== o.label) pairs.set(`${o.label}\u0000${o.answer}`, (pairs.get(`${o.label}\u0000${o.answer}`) ?? 0) + 1)
  return {
    labeled: labeled.length, correct,
    accuracy: labeled.length ? correct / labeled.length : null,
    invalid: outcomes.filter((o) => !o.valid).length,
    confusion: [...pairs].map(([k, count]) => { const [label, answer] = k.split('\u0000'); return { label, answer, count } }).sort((a, b) => b.count - a.count),
  }
}

/** Every item checked before anything is printed or sent. Throws naming the item. */
export function readSet(raw: string): LabeledSet {
  const set = JSON.parse(raw) as LabeledSet
  if (!Array.isArray(set.items)) throw new Error('The labeled set has no items list.')
  for (const it of set.items) {
    try { assertLaneTagInput(inputOf(it)) } catch (e) { throw new Error(`${it.id}: ${(e as Error).message}`) }
    if (it.label !== null && it.label !== NO_LANE && !it.lanes.includes(it.label)) throw new Error(`${it.id}: the label "${it.label}" is not one of the firm’s lanes or none.`)
  }
  return set
}

export const inputOf = (it: LabeledItem): LaneTagInput => ({ skills: it.skills, title: it.title, lanes: it.lanes })

/** The prompt as it would leave: masked exactly as the gateway masks it. */
export function wouldSend(it: LabeledItem): { system: string; prompt: string } {
  const input = inputOf(it)
  const { system, prompt } = laneTagPrompt(input)
  const keep = [...input.skills, ...input.lanes, ...(input.title ? [input.title] : []), NO_LANE]
  return { system: maskForModel(system, { keep }).masked, prompt: maskForModel(prompt, { keep }).masked }
}

export interface DryPlan { items: number; labeled: number; tokensIn: number; tokensOut: number; projectedDollars: number }

export function dryPlan(set: LabeledSet): DryPlan {
  let tokensIn = 0
  for (const it of set.items) { const w = wouldSend(it); tokensIn += estimateTokens(w.system) + estimateTokens(w.prompt) }
  const tokensOut = set.items.length * EXPECTED_OUTPUT_TOKENS
  return {
    items: set.items.length, labeled: set.items.filter((i) => i.label !== null).length, tokensIn, tokensOut,
    projectedDollars: (tokensIn * PROJECTED_PRICE.in + tokensOut * PROJECTED_PRICE.out) / 1_000_000,
  }
}

export interface RunDeps extends Omit<ModelDeps, 'models'> {
  readFile: (path: string) => string
  out: (line: string) => void
  now?: () => number
}

type Env = Record<string, string | undefined>

/** Whether the register admits a keyed low-tier model for this step's data. A yes or a no; never an id or a key. */
export const stepConfigured = (env: Env): boolean => candidatesFor('LOW', 'TENANT_BUSINESS', env).length > 0

export async function runBakeoff(argv: readonly string[], deps: RunDeps): Promise<{ mode: 'DRY' | 'REAL' | 'REFUSED'; plan?: DryPlan; outcomes?: Outcome[]; score?: Score }> {
  const args = parseArgs(argv)
  const set = readSet(deps.readFile(args.file))
  const env = deps.env ?? process.env
  const plan = dryPlan(set)

  if (!args.real) {
    for (const it of set.items) {
      const w = wouldSend(it)
      deps.out(`--- ${it.id} (${it.source}) label=${it.label ?? 'unlabeled'}\n[system] ${w.system}\n[prompt] ${w.prompt}`)
    }
    deps.out(`DRY RUN: nothing was sent. ${plan.items} items, ${plan.labeled} labeled.`)
    deps.out(`Estimated tokens (about 4 characters a token): ${plan.tokensIn} in, ${plan.tokensOut} out.`)
    deps.out(`Projected cost at $${PROJECTED_PRICE.in.toFixed(2)} in and $${PROJECTED_PRICE.out.toFixed(2)} out per million: $${plan.projectedDollars.toFixed(6)}.`)
    deps.out(`The register has a keyed low-tier model for this step: ${stepConfigured(env) ? 'yes' : 'no'}.`)
    return { mode: 'DRY', plan }
  }

  const refuse = (why: string) => { deps.out(`NOT RUN: ${why}`); return { mode: 'REFUSED' as const, plan } }
  if (!args.company || !args.person) return refuse('a real run needs --company and --person: the ledger row hangs on them.')
  if (!args.model) return refuse('a real run needs --model, the id of one model already in the register setting.')
  if (plan.labeled === 0) return refuse('nobody has labeled the set yet, so there is nothing to measure against.')
  const models = registerFrom(env).models.filter((m) => m.id === args.model)
  if (models.length === 0) return refuse('that model is not in the register setting, so nothing was sent.')

  const now = deps.now ?? Date.now
  const outcomes: Outcome[] = []
  for (const it of set.items) {
    const t0 = now()
    const r = await tagLane(inputOf(it), { companyId: args.company, personId: args.person, recordId: it.id }, { ...deps, env, models })
    const ms = now() - t0
    if (!r.ok) { deps.out(`${it.id}: ${r.says}`); outcomes.push({ id: it.id, label: it.label, answer: NO_LANE, valid: false, ms, tokensIn: 0, tokensOut: 0, costMicros: null }); continue }
    outcomes.push({
      id: it.id, label: it.label, answer: r.answer.lane, valid: r.answer.valid, ms,
      tokensIn: r.call.usage?.input_tokens ?? 0, tokensOut: r.call.usage?.output_tokens ?? 0, costMicros: r.call.costMicros,
    })
  }
  const s = score(outcomes)
  const lat = outcomes.map((o) => o.ms)
  const unpriced = outcomes.filter((o) => o.costMicros === null).length
  const micros = outcomes.reduce((a, o) => a + (o.costMicros ?? 0), 0)
  deps.out(`REAL RUN: ${outcomes.length} calls through the gateway, each on the ledger.`)
  deps.out(s.accuracy === null ? 'Accuracy: no labeled items.' : `Accuracy: ${s.correct} of ${s.labeled} labeled (${(s.accuracy * 100).toFixed(1)}%). Answers outside the lanes: ${s.invalid}.`)
  for (const c of s.confusion) deps.out(`  labeled ${c.label} -> answered ${c.answer}: ${c.count}`)
  deps.out(`Latency p50 ${percentile(lat, 50)} ms, p95 ${percentile(lat, 95)} ms.`)
  deps.out(`Tokens: ${outcomes.reduce((a, o) => a + o.tokensIn, 0)} in, ${outcomes.reduce((a, o) => a + o.tokensOut, 0)} out.`)
  deps.out(unpriced ? `Cost: $${(micros / 1e6).toFixed(6)} for priced calls; ${unpriced} calls had no register price or failed.` : `Cost: $${(micros / 1e6).toFixed(6)}.`)
  return { mode: 'REAL', plan, outcomes, score: s }
}
