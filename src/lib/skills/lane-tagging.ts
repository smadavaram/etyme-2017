/**
 * The lane-tagging step (`lane.tag`): which of a firm's own specialization
 * lanes a consultant's skills belong to, or none (records 157, 159).
 *
 * Lanes are each firm's own, read from its record, never one list for every
 * tenant (record 159, correction to (f)). The step reads three things and
 * nothing else: the skills as recorded, the title if there is one, and the
 * firm's lane names. Pay, rates, bank details and identity are Lane C or
 * money; neither reaches this step (`assertLaneTagInput`), and the gateway
 * refuses Lane C again at its own door.
 *
 * The step names a tier (LOW, in the skill registry) and never a model. The
 * model is whatever the register setting (`ETYME_MODEL_REGISTER`) admits for
 * that tier and tenant business data; a bake-off may pin one registered id
 * by passing the register's own entry, never by writing an id here.
 *
 * The answer is constrained twice: the prompt lists the only allowed
 * values, and `readLaneAnswer` accepts exactly one of the firm's lanes or
 * "none". Anything else is read as "none" and marked invalid, never coerced
 * to the nearest lane. The SDK adapter has no schema-constrained output
 * mode today, so the parser is the constraint that holds.
 */

import { callModel, type ModelDeps, type ModelResult } from '@/lib/model-gateway/call'
import { laneCIn } from '@/lib/model-gateway/lane-c'

export const LANE_TAG_SKILL = 'lane.tag'
export const NO_LANE = 'none'

export interface LaneTagInput {
  /** The skills as recorded on the consultant, in recorded order. */
  skills: readonly string[]
  /** The title or headline as recorded; null where there is none. */
  title: string | null
  /** The firm's own lane names, in its order. */
  lanes: readonly string[]
}

const ALLOWED_KEYS = new Set(['skills', 'title', 'lanes'])
/** A key that names pay, money or identity is never an input, whatever its value. */
const FORBIDDEN_KEY = /pay|rate|salary|wage|bill|bank|account|routing|iban|swift|ssn|social|tax|ein|tin|passport|licen[cs]e|birth|dob|email|phone|address/i

export type InputCheck = { ok: true } | { ok: false; says: string }

/** Whether this input may reach the step: only skills, title and lanes, and no Lane C shape in any of them. */
export function checkLaneTagInput(input: unknown): InputCheck {
  if (!input || typeof input !== 'object') return { ok: false, says: 'The input is not a consultant’s skills and a firm’s lanes.' }
  const keys = Object.keys(input as object)
  const extra = keys.filter((k) => !ALLOWED_KEYS.has(k))
  if (extra.length) {
    const lane = extra.some((k) => FORBIDDEN_KEY.test(k))
    return { ok: false, says: lane ? 'The input carries pay, bank or identity fields, so it was not sent.' : `The input carries fields this step does not read (${extra.join(', ')}), so it was not sent.` }
  }
  const i = input as LaneTagInput
  if (!Array.isArray(i.skills) || !Array.isArray(i.lanes) || i.lanes.length === 0) return { ok: false, says: 'The input needs a list of skills and at least one lane.' }
  const texts = [...i.skills, ...i.lanes, i.title ?? ''].map(String)
  if (texts.some((t) => laneCIn(t).length > 0)) return { ok: false, says: 'The input holds a tax ID, bank details or a social security number, so it was not sent.' }
  return { ok: true }
}

/** Throws where `checkLaneTagInput` refuses. For the bake-off file, read before anything is printed or sent. */
export function assertLaneTagInput(input: unknown): asserts input is LaneTagInput {
  const c = checkLaneTagInput(input)
  if (!c.ok) throw new Error(c.says)
}

/** The exact words the step sends. Deterministic: the same input is the same prompt. */
export function laneTagPrompt(input: LaneTagInput): { system: string; prompt: string } {
  const allowed = [...input.lanes, NO_LANE]
  const system =
    'You file a consultant under one of a staffing firm’s own specialization lanes. ' +
    'Answer with JSON only, one object: {"lane": "<value>"}. ' +
    `The value is exactly one of: ${allowed.map((l) => JSON.stringify(l)).join(', ')}. ` +
    `Use "${NO_LANE}" where no lane fits the skills. No other text.`
  const prompt =
    `lanes: ${input.lanes.map((l) => JSON.stringify(l)).join(', ')}\n` +
    `title: ${input.title ?? '(none recorded)'}\n` +
    `skills: ${input.skills.join(', ')}`
  return { system, prompt }
}

export interface LaneAnswer {
  /** One of the firm's lanes, or "none". */
  lane: string
  /** False where the model's words were not exactly one allowed value; the lane then reads "none". */
  valid: boolean
}

/** One of the firm's own lanes or "none", always. An answer outside the list is "none", invalid. */
export function readLaneAnswer(text: string, lanes: readonly string[]): LaneAnswer {
  const t = text.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')
  let value: unknown
  try { value = (JSON.parse(t) as { lane?: unknown })?.lane } catch { return { lane: NO_LANE, valid: false } }
  if (typeof value !== 'string') return { lane: NO_LANE, valid: false }
  if (value === NO_LANE) return { lane: NO_LANE, valid: true }
  return lanes.includes(value) ? { lane: value, valid: true } : { lane: NO_LANE, valid: false }
}

export interface LaneTagContext {
  companyId: string
  personId: string
  /** The record the ledger row hangs on. */
  recordId: string
}

export type LaneTagResult =
  | { ok: true; answer: LaneAnswer; call: ModelResult & { ok: true } }
  | { ok: false; says: string; status: string }

/** Ask the gateway, as the `lane.tag` skill. Every call writes its ledger row there. */
export async function tagLane(input: LaneTagInput, ctx: LaneTagContext, deps: ModelDeps = {}): Promise<LaneTagResult> {
  const check = checkLaneTagInput(input)
  if (!check.ok) return { ok: false, says: check.says, status: 'LANE_C' }
  const { system, prompt } = laneTagPrompt(input)
  const res = await callModel({
    companyId: ctx.companyId, personId: ctx.personId, skillKey: LANE_TAG_SKILL, purpose: 'LANE_TAG',
    system, prompt, maxTokens: 32,
    vocab: { keep: [...input.skills, ...input.lanes, ...(input.title ? [input.title] : []), NO_LANE] },
    record: { recordType: 'CONSULTANT', recordId: ctx.recordId },
  }, deps)
  if (!res.ok) return { ok: false, says: res.says, status: res.status }
  return { ok: true, answer: readLaneAnswer(res.text, input.lanes), call: res }
}
