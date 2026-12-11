/**
 * `callModel`: the one door every model call goes through (records 125,
 * 123; plan 9c). Never throws, and never gates a release.
 *
 * In order: the skill's registered class and tier; the company's switch and
 * allowance; Lane C refused by paper type then by pattern; the text masked;
 * the models admitted for this tier and class, in register order; each
 * tried with a timeout, the next on failure with the switch recorded; the
 * masked prompt and answer logged; one ledger row per attempt. With no
 * model admitted and keyed the answer is "Not configured": nothing is sent,
 * nothing falls through to a cheaper model, and nothing is blocked.
 *
 * A skill that may escalate has an inline key (lib/skills/inline-keys). An
 * answer that fails it is asked once more on the high tier, among models
 * admitted for the same data class, and recorded with where it came from; a
 * second failure is never passed on: it is a FAIL row and a card for a person.
 *
 * The cost on a row is Etyme's own, from the register's price, and null
 * where none is set. No charge appears here.
 */

import { record, type RecordType, type Usage } from '@/lib/agent-run'
import { modelOnFor, recordModelPrompt, recordPublicModelPrompt, maskForModel, type MaskVocab } from '@/lib/model-boundary'
import { skillOf, type DataClass } from '@/lib/skills/registry'
import { candidatesFor, costMicrosFromPrice, registerFrom, type ModelTier, type RegisteredModel } from './register'
import { laneCRefusal } from './lane-c'
import { sdkAdapter } from './adapters/sdk'
import { openAiCompatibleAdapter } from './adapters/openai-compatible'
import { aiAccess, laneOf, TIER_OF_LANE, pinnedOnly, PIN_GONE_SAYS, PIN_NEEDS_BUNDLE_SAYS, type TaskKind } from './twin'
import { inlineKeyFor } from '@/lib/skills/inline-keys'
import { orderWithTenant, type RouteRow } from './tenant-routes'
import { readTenantRoutes } from './tenant-routes-db'
import { etymeTenantId } from '@/lib/money/etyme-tenant'
import { prisma } from '@/lib/db'
import { parsePolicy, tierFor, ROUTING_POLICY_ENV, type Audience } from './routing-policy'

type Env = Record<string, string | undefined>

export interface AdapterRequest { system?: string; prompt: string; maxTokens: number }
export interface ModelAdapter {
  call(model: RegisteredModel, req: AdapterRequest, env: Env): Promise<{ text: string; usage: Usage | null }>
}

export interface ModelRequest {
  /** Null only for audience SIGNED_OUT with no company behind it: the row is written against tenant #0 (record 141). */
  companyId: string | null
  /** The person on whose authority the call is made; the prompt log hangs on her. Null only when signed out. */
  personId: string | null
  skillKey: string
  /** Why it was sent, for the prompt log. */
  purpose: string
  prompt: string
  system?: string
  /** For a paper: its type, so a Lane C paper is refused before its text is looked at. */
  documentType?: string | null
  /** Names the record knows, masked before anything leaves. */
  vocab?: MaskVocab
  record: { recordType: RecordType; recordId: string }
  agentKey?: string | null
  maxTokens?: number
  /** The text the answer's quotes must come from, for a skill whose key checks quotes. */
  source?: string
  /** Who is asking (record 141). Unset, the skill's own tier stands, as before the table. */
  audience?: Audience
  /** The caller's word that the prompt holds only public content and the firm's public record view. */
  publicInput?: boolean
  /** Decision 175 (§13): the action's credit class. Named, the call is checked against the day, week, firm and chain caps first. */
  actionClass?: 'QUICK' | 'WORK' | 'DEEP'
  /** Credits this task chain has drawn so far, and whether a person approved going past the breaker. */
  chainSoFar?: number
  chainApproved?: boolean
  /** Decision 210: the task's kind picks its lane (volume LOW, judgment HIGH). A consequential skill stays HIGH. */
  taskKind?: TaskKind
  /** Decision 210: the model this workflow run is pinned to. Only it may answer: no fallback, no escalation. */
  workflowPin?: string
  /** Decision 210: the account's AI standing. Given, the starter allowance and bundles decide the lane first. `ownKey` is not trusted: the route that would answer decides it. */
  access?: { ownKey: boolean; paidBundle: boolean; starterSpentMicros: number; allowanceMicros: number }
}

export interface ModelDeps {
  env?: Env
  /** The routing table's raw setting, for a test; else ETYME_ROUTING_POLICY. */
  policyRaw?: string
  adapters?: Record<string, ModelAdapter>
  models?: readonly RegisteredModel[]
  /** The company's own routes (Enterprise only). Read from the database where not given; none where `models` is given. */
  tenantRoutes?: (companyId: string) => Promise<{ rows: RouteRow[]; models: RegisteredModel[] }>
  modelOn?: (companyId: string) => Promise<boolean>
  recordRun?: typeof record
  logPrompt?: typeof recordModelPrompt
  /** The signed-out prompt log (PublicModelPrompt), for a test. */
  logPublicPrompt?: typeof recordPublicModelPrompt
  timeoutMs?: number
  /** Opens a card for a person when an answer fails its key twice. The caller's agent supplies it. */
  /** Tenant #0's id, for a signed-out call; else read by its reserved slug. Never makes it. */
  etymeTenant?: () => Promise<string | null>
  openCard?: (c: { companyId: string; skillKey: string; question: string; proof: string; record: { recordType: RecordType; recordId: string } }) => Promise<void>
  /** Decision 175: the cap check, for a test; else read from the record. */
  capGate?: (i: { companyId: string; personId: string; actionClass: 'QUICK' | 'WORK' | 'DEEP'; ownKey: boolean; chainSoFar?: number; chainApproved?: boolean }) => Promise<{ ok: true } | { ok: false; says: string }>
}

export type ModelStatus = 'NOT_CONFIGURED' | 'OFF' | 'LANE_C' | 'REFUSED' | 'FAILED' | 'KEY_FAILED' | 'CAPPED'

export type ModelResult =
  | {
      ok: true
      /** Unmasked, for the caller. */
      text: string
      model: string
      tier: ModelTier
      usage: Usage | null
      /** Etyme's own cost in millionths of a dollar; null where no price is set. */
      costMicros: number | null
      fallbackFrom: string | null
      escalatedFrom: ModelTier | null
      runId: string | null
      promptLogged: boolean
      /** True where the firm's own key answered (decision 169: an own-key call draws no credits). */
      byTenantModel?: boolean
    }
  | { ok: false; status: ModelStatus; says: string }

export const NOT_CONFIGURED_SAYS =
  'Not configured: no model is set up for this kind of data, so nothing was sent. The rules answer.'

/** The adapters the register may name. */
const defaultAdapters = (): Record<string, ModelAdapter> => ({ sdk: sdkAdapter(), 'openai-compatible': openAiCompatibleAdapter() })

/** Said where a signed-out question holds something the mask would change: it goes to no model. */
export const SIGNED_OUT_MASKED_SAYS =
  'This question holds a name, a figure or an address, so it was sent to no model. The rules answer.'

const DEFAULT_TIMEOUT_MS = 30_000
const DEFAULT_MAX_TOKENS = 1024

const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`No answer within ${Math.round(ms / 1000)} seconds.`)), ms)
    p.then((v) => { clearTimeout(t); resolve(v) }, (e) => { clearTimeout(t); reject(e) })
  })

/**
 * A signed-out call (record 141, Pax 2026-11-29; record 148, 2026-12-02):
 * no company and no person. Its ledger row is written against tenant #0,
 * Etyme's own tenant, and its prompt log is PublicModelPrompt there. It is
 * public-only: the data class is NON_SENSITIVE whatever the caller says,
 * so only a model entered for non-sensitive data can answer it. Lane C is
 * refused as for anybody. And a text the mask would change at all is sent
 * to NO model: nothing a visitor types that looks like a name, a figure or
 * an address leaves, masked or not. The rules answer instead.
 */
async function signedOut(req: ModelRequest, deps: ModelDeps, recordRun: typeof record, started: number): Promise<ModelResult> {
  const env = deps.env ?? process.env
  const skill = skillOf(req.skillKey)
  if (!skill) return { ok: false, status: 'REFUSED', says: `${req.skillKey} is not a registered skill, so no model was asked.` }
  if (skill.tier === 'RULES') return { ok: false, status: 'REFUSED', says: `${skill.name} is a rules skill and may not call a model.` }
  const tenant = await (deps.etymeTenant ?? (() => etymeTenantId(prisma)))().catch(() => null)
  if (!tenant) return { ok: false, status: 'NOT_CONFIGURED', says: 'Etyme’s own record is not set up yet, so a signed-out question has nowhere to be ledgered and nothing was sent.' }
  const tier: ModelTier = parsePolicy(deps.policyRaw ?? env[ROUTING_POLICY_ENV]).policy.SIGNED_OUT.tier
  const row = (extra: Partial<Parameters<typeof record>[0]>) => recordRun({
    companyId: tenant, agent: skill.key, skillKey: skill.key, agentKey: req.agentKey ?? null,
    recordType: req.record.recordType, recordId: req.record.recordId, ms: Date.now() - started,
    verdict: 'ERROR', tier, ...extra,
  })
  if (skill.dataClass !== 'NON_SENSITIVE' && req.publicInput !== true) {
    const says = `${skill.name} reads a firm's own records, and a signed-out call may carry only public content, so nothing was sent.`
    await row({ failReason: `Signed out · not sent. ${says}` })
    return { ok: false, status: 'REFUSED', says }
  }
  const refusal = laneCRefusal({ documentType: req.documentType, texts: [req.prompt, req.system ?? ''] })
  if (refusal.refused) {
    await row({ failReason: `Lane C · not sent. ${refusal.says}` })
    return { ok: false, status: 'LANE_C', says: refusal.says }
  }
  const changed = (t: string | undefined) => !!t && maskForModel(t, req.vocab).masked !== t
  if (changed(req.prompt) || changed(req.system)) {
    await row({ failReason: `Signed out · masked · not sent. ${SIGNED_OUT_MASKED_SAYS}` })
    return { ok: false, status: 'REFUSED', says: SIGNED_OUT_MASKED_SAYS }
  }
  const models = deps.models ? [...deps.models] : registerFrom(env).models
  const candidates = candidatesFor(tier, 'NON_SENSITIVE', env, { models })
  if (candidates.length === 0) {
    await row({ failReason: 'Not configured: no admitted model with a key for a signed-out question.' })
    return { ok: false, status: 'NOT_CONFIGURED', says: NOT_CONFIGURED_SAYS }
  }
  const adapters = deps.adapters ?? defaultAdapters()
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS
  let firstFailed: string | null = null
  let why = ''
  for (const m of candidates) {
    const t0 = Date.now()
    try {
      const adapter = adapters[m.adapter]
      if (!adapter) throw new Error(`No adapter named ${m.adapter}.`)
      const out = await withTimeout(adapter.call(m, { system: req.system, prompt: req.prompt, maxTokens: req.maxTokens ?? DEFAULT_MAX_TOKENS }, env), timeoutMs)
      const logged = await (deps.logPublicPrompt ?? recordPublicModelPrompt)({
        companyId: tenant, provider: m.label, model: m.id, maskedPrompt: req.prompt, maskedAnswer: out.text,
        tokensIn: out.usage?.input_tokens ?? null, tokensOut: out.usage?.output_tokens ?? null, purpose: req.purpose,
      })
      const costMicros = costMicrosFromPrice(m.price, out.usage ?? {})
      const runId = await row({
        verdict: 'PASS', tier: m.tier, model: m.id, usage: out.usage ?? null, ms: Date.now() - t0, fallbackFrom: firstFailed,
        failReason: firstFailed ? `Answered by ${m.label} after ${firstFailed} failed.` : costMicros === null ? 'Price not set.' : null,
      })
      return {
        ok: true, text: out.text, model: m.id, tier: m.tier, usage: out.usage ?? null, costMicros,
        fallbackFrom: firstFailed, escalatedFrom: null, runId, promptLogged: logged.ok,
      }
    } catch (e) {
      why = String((e as Error)?.message ?? e).slice(0, 200)
      await row({ model: m.id, tier: m.tier, ms: Date.now() - t0, fallbackFrom: firstFailed, failReason: `${m.label} failed: ${why}` })
      firstFailed ??= m.id
    }
  }
  return { ok: false, status: 'FAILED', says: `Every model for this step failed (${why}). Nothing was sent on.` }
}

export async function callModel(req: ModelRequest, deps: ModelDeps = {}): Promise<ModelResult> {
  if (req.companyId === null || req.personId === null) {
    if (req.audience !== 'SIGNED_OUT') return { ok: false, status: 'REFUSED', says: 'A call with no company or no person is allowed only signed out, so nothing was sent.' }
    return signedOut(req, deps, deps.recordRun ?? record, Date.now())
  }
  return signedIn({ ...req, companyId: req.companyId, personId: req.personId }, deps)
}

async function signedIn(req: ModelRequest & { companyId: string; personId: string }, deps: ModelDeps): Promise<ModelResult> {
  const env = deps.env ?? process.env
  const recordRun = deps.recordRun ?? record
  const adapters = deps.adapters ?? defaultAdapters()
  const started = Date.now()
  const skill = skillOf(req.skillKey)
  if (!skill) return { ok: false, status: 'REFUSED', says: `${req.skillKey} is not a registered skill, so no model was asked.` }
  if (skill.tier === 'RULES') return { ok: false, status: 'REFUSED', says: `${skill.name} is a rules skill and may not call a model.` }
  const policy = req.audience ? parsePolicy(deps.policyRaw ?? env[ROUTING_POLICY_ENV]).policy : null
  if (policy && req.audience && policy[req.audience].publicOnly && skill.dataClass !== 'NON_SENSITIVE' && req.publicInput !== true) {
    return { ok: false, status: 'REFUSED', says: `${skill.name} reads a firm's own records, and a free call may carry only public content, so nothing was sent.` }
  }
  let startTier: ModelTier = policy && req.audience ? tierFor(policy, req.audience, { bulk: skill.bulk, consequential: skill.consequential }) : skill.tier
  if (req.taskKind) startTier = skill.consequential ? 'HIGH' : TIER_OF_LANE[laneOf(req.taskKind)]
  const dataClass: DataClass = skill.dataClass
  const row = (extra: Parameters<typeof record>[0] extends infer R ? Partial<R> : never) => ({
    companyId: req.companyId, agent: skill.key, skillKey: skill.key, agentKey: req.agentKey ?? null,
    recordType: req.record.recordType, recordId: req.record.recordId, ms: Date.now() - started,
    verdict: 'ERROR' as const, tier: startTier, ...extra,
  })

  const on = await (deps.modelOn ?? modelOnFor)(req.companyId).catch(() => false)
  if (!on) return { ok: false, status: 'OFF', says: 'The model is not on for this company, so nothing was sent.' }

  const refusal = laneCRefusal({ documentType: req.documentType, texts: [req.prompt, req.system ?? ''] })
  if (refusal.refused) {
    await recordRun(row({ failReason: `Lane C · not sent. ${refusal.says}` }))
    return { ok: false, status: 'LANE_C', says: refusal.says }
  }

  const mask = maskForModel(req.prompt, req.vocab)
  const sysMask = req.system ? maskForModel(req.system, req.vocab) : null
  const maskedPrompt = mask.masked
  const system = sysMask?.masked

  const register = deps.models ? { models: [...deps.models] } : registerFrom(env)
  const own = deps.tenantRoutes
    ? await deps.tenantRoutes(req.companyId).catch(() => ({ rows: [], models: [] }))
    : deps.models ? { rows: [], models: [] } : await readTenantRoutes(req.companyId).catch(() => ({ rows: [] as RouteRow[], models: [] as RegisteredModel[] }))
  /** A company's own routes first, the platform's only where the company allowed it; each admitted by the same data-class rules. */
  const pick = (tier: ModelTier): RegisteredModel[] => orderWithTenant(
    candidatesFor(tier, dataClass, env, { models: own.models }),
    candidatesFor(tier, dataClass, env, { models: register.models }),
    own.rows, tier,
  )
  // Decision 210: the allowance and the bundle decide the lane before any model is asked. The own key
  // is the route that would answer, never the caller's word. A paid bundle leaves the tier already
  // chosen (a consequential skill stays HIGH). With no bundle the own key is never replaced by
  // Etyme's model, a starter call stays on the volume lane, and a pin cannot lift it off that lane.
  let starterOnly = false
  let ownOnly = false
  if (req.access) {
    const ownTier: ModelTier | null = pick(startTier)[0]?.byTenant === true ? startTier
      : !req.access.paidBundle && pick('LOW')[0]?.byTenant === true ? 'LOW' : null
    const a = aiAccess({ ...req.access, kind: req.taskKind ?? 'FIRST_DRAFT', ownKey: ownTier !== null })
    if (!a.ok) return { ok: false, status: 'CAPPED', says: a.says }
    if (ownTier) startTier = ownTier
    ownOnly = a.ownKey && !req.access.paidBundle
    starterOnly = a.starter
    if (starterOnly) startTier = 'LOW'
  }
  const mayEscalate = !req.workflowPin && !starterOnly && skill.mayEscalate && (!policy || !req.audience || policy[req.audience].escalate)
  const lanes = (): RegisteredModel[] => (starterOnly ? pick('LOW') : [...pick('LOW'), ...pick('HIGH')])
  const candidates = (req.workflowPin ? pinnedOnly(req.workflowPin, lanes()).slice(0, 1) : pick(startTier))
    .filter((m) => !ownOnly || m.byTenant === true)
  if (req.workflowPin && starterOnly && candidates.length === 0 && pinnedOnly(req.workflowPin, pick('HIGH')).length > 0) {
    await recordRun(row({ failReason: `Pinned to ${req.workflowPin} · not sent. ${PIN_NEEDS_BUNDLE_SAYS}` }))
    return { ok: false, status: 'CAPPED', says: PIN_NEEDS_BUNDLE_SAYS }
  }
  if (req.workflowPin && candidates.length === 0) {
    await recordRun(row({ failReason: `Pinned to ${req.workflowPin} · not sent. ${PIN_GONE_SAYS}` }))
    return { ok: false, status: 'NOT_CONFIGURED', says: PIN_GONE_SAYS }
  }
  if (candidates.length === 0) {
    await recordRun(row({ failReason: 'Not configured: no admitted model with a key for this tier and kind of data.' }))
    return { ok: false, status: 'NOT_CONFIGURED', says: NOT_CONFIGURED_SAYS }
  }

  // Decision 175 (§13): a named action is checked against the caps before any model is asked.
  // The firm's own key draws nothing and is never capped. At a cap the call pauses with a sentence.
  if (req.actionClass) {
    const ownKey = candidates[0]?.byTenant === true
    const gate = deps.capGate
      ? await deps.capGate({ companyId: req.companyId, personId: req.personId, actionClass: req.actionClass, ownKey, chainSoFar: req.chainSoFar, chainApproved: req.chainApproved })
      : await (await import('@/lib/money/ai-caps-db')).capGate({ companyId: req.companyId, personId: req.personId, actionClass: req.actionClass, ownKey, chainSoFar: req.chainSoFar, chainApproved: req.chainApproved })
    if (!gate.ok) {
      await recordRun(row({ failReason: `Paused at a cap: ${gate.says}` }))
      return { ok: false, status: 'CAPPED', says: gate.says }
    }
  }

  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const key = mayEscalate ? inlineKeyFor(skill.key) : null

  type Got = { m: RegisteredModel; text: string; usage: Usage | null; ms: number; fallbackFrom: string | null; logged: boolean }
  /** Ask each admitted model of one tier in order; the first answer wins. Every failure is a ledger row. */
  async function askTier(models: RegisteredModel[], escalatedFrom: ModelTier | null): Promise<{ got: Got } | { why: string }> {
    let firstFailed: string | null = null
    let why = ''
    for (const m of models) {
      const adapter = adapters[m.adapter]
      const t0 = Date.now()
      try {
        if (!adapter) throw new Error(`No adapter named ${m.adapter}.`)
        const out = await withTimeout(adapter.call(m, { system, prompt: maskedPrompt, maxTokens: req.maxTokens ?? DEFAULT_MAX_TOKENS }, env), timeoutMs)
        const logged = await (deps.logPrompt ?? recordModelPrompt)({
          companyId: req.companyId, personId: req.personId, provider: m.label, model: m.id,
          maskedPrompt, maskedAnswer: out.text, tokensIn: out.usage?.input_tokens ?? null, tokensOut: out.usage?.output_tokens ?? null,
          purpose: req.purpose, realValues: mask.realValues(),
        })
        return { got: { m, text: mask.unmask(out.text), usage: out.usage ?? null, ms: Date.now() - t0, fallbackFrom: firstFailed, logged: logged.ok } }
      } catch (e) {
        why = String((e as Error)?.message ?? e).slice(0, 200)
        await recordRun(row({
          model: m.id, tier: m.tier, ms: Date.now() - t0, byTenantModel: m.byTenant === true,
          fallbackFrom: firstFailed, escalatedFrom, failReason: `${m.label} failed: ${why}`,
        }))
        firstFailed ??= m.id
      }
    }
    return { why }
  }

  /** The row for an answer that came back, graded by the inline key where there is one. */
  async function settle(g: Got, escalatedFrom: ModelTier | null): Promise<{ result: ModelResult & { ok: true }; keyFailed: string | null }> {
    const verdict = key ? key(g.text, { source: req.source, prompt: req.prompt }) : null
    const costMicros = costMicrosFromPrice(g.m.price, g.usage ?? {})
    const runId = await recordRun(row({
      verdict: verdict && !verdict.ok ? 'FAIL' : 'PASS', tier: g.m.tier, model: g.m.id, usage: g.usage, ms: g.ms,
      byTenantModel: g.m.byTenant === true, fallbackFrom: g.fallbackFrom, escalatedFrom,
      failReason: verdict && !verdict.ok ? `Failed its check: ${verdict.reason}` : g.fallbackFrom ? `Answered by ${g.m.label} after ${g.fallbackFrom} failed.` : costMicros === null ? 'Price not set.' : null,
    }))
    return {
      keyFailed: verdict && !verdict.ok ? verdict.reason : null,
      result: {
        ok: true, text: g.text, model: g.m.id, tier: g.m.tier, usage: g.usage, costMicros,
        fallbackFrom: g.fallbackFrom, escalatedFrom, runId, promptLogged: g.logged, byTenantModel: g.m.byTenant === true,
      },
    }
  }

  const first = await askTier(candidates, null)
  if (!('got' in first)) {
    return { ok: false, status: 'FAILED', says: `Every model for this step failed (${first.why}). Nothing was sent on.` }
  }
  const a = await settle(first.got, null)
  if (a.keyFailed === null) return a.result

  // The answer failed its key. Once, on the high tier, only where the skill allows it and only to a
  // model admitted for the same data class; a second failure goes to a person and never passes.
  const needsPerson = async (why: string): Promise<ModelResult> => {
    const says = `${why} A person needs to look at this.`
    await deps.openCard?.({ companyId: req.companyId, skillKey: skill.key, question: `${skill.name}: a person needs to look at this answer.`, proof: says, record: req.record })
    return { ok: false, status: 'KEY_FAILED', says }
  }
  if (!(mayEscalate && startTier === 'LOW')) return needsPerson(`The answer failed its check (${a.keyFailed}).`)
  const high = pick('HIGH').filter((m) => !ownOnly || m.byTenant === true)
  if (high.length === 0) return needsPerson(`The answer failed its check (${a.keyFailed}) and no high-tier model is set up for this kind of data.`)
  const second = await askTier(high, 'LOW')
  if (!('got' in second)) return needsPerson(`The answer failed its check (${a.keyFailed}) and the high tier did not answer (${second.why}).`)
  const b = await settle(second.got, 'LOW')
  return b.keyFailed === null ? b.result : needsPerson(`The answer failed its check on both tiers (${b.keyFailed}).`)
}
