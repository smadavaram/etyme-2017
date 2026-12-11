/**
 * The twin's routing rules (requirements pack 2026-12-10 §3, decision 210).
 * Pure: no database, no network.
 *
 * - Two engines only. The volume lane (the LOW tier, DeepSeek in the
 *   register) does mining, extraction, sorting and first drafts, and the
 *   free starter allowance. The judgment lane (the HIGH tier, Claude in the
 *   register) does customer-facing work, grading, decisions and work next
 *   to money. ChatGPT is out: not a primary, not a spare. The register
 *   refuses any entry that names it. Adding it back needs a new ruling.
 * - Etyme routes. The customer buys bundles and outcomes and never picks a
 *   model.
 * - One model is pinned per workflow run. Routing changes between runs,
 *   never inside one: a pinned run never falls back or escalates to
 *   another model.
 * - Every account gets a free starter allowance on the volume lane. Its
 *   size is a platform setting. When it runs out, AI needs a paid bundle.
 *   A paid bundle unlocks the judgment lane. Bundles are bought in the app;
 *   AI is never billed by metered use. The firm's own key (BYOK) stays.
 * - Memory lives in the record, never in a model: each call's context is
 *   assembled from one tenant's ledger, working memory and action log.
 */
import type { ModelTier } from './register'

// ── ChatGPT is out ────────────────────────────────────────────────────

/** Matches a ChatGPT model or its provider in a register entry's id or label. The wire adapter "openai-compatible" is a protocol, not a provider, and is not matched. */
const EXCLUDED = /chatgpt|openai|(^|[^a-z])gpt[-_. ]?\d/i
/** Its reasoning models, whose ids carry no "gpt": o1, o3-mini, o4-mini-high. Read on the id alone. */
const EXCLUDED_ID = /^o\d+($|[-_.])/i
/** Its provider in the NAME of a key or base-address variable, or in the base address itself. */
const EXCLUDED_AT = /openai|chatgpt/i

/**
 * Whether a register entry names a provider the pack ruled out (decision
 * 210): by its id, its label, the names of its key and base-address
 * variables, or, where the caller has it, the base address it would call.
 */
export function isExcludedProvider(
  m: { id: string; label: string; keyEnv?: string | null; baseUrlEnv?: string | null },
  baseUrl?: string | null,
): boolean {
  return EXCLUDED.test(m.id) || EXCLUDED.test(m.label) || EXCLUDED_ID.test(m.id.trim())
    || EXCLUDED_AT.test(m.keyEnv ?? '') || EXCLUDED_AT.test(m.baseUrlEnv ?? '') || EXCLUDED_AT.test(baseUrl ?? '')
}
export const EXCLUDED_PROVIDER_SAYS = 'is ChatGPT, which is out of the routing (decision 210), so it is left out. Adding it back needs a new ruling.'

// ── Lanes by task kind ────────────────────────────────────────────────

export type Lane = 'VOLUME' | 'JUDGMENT'
export type TaskKind =
  | 'MINING' | 'EXTRACTION' | 'SORTING' | 'FIRST_DRAFT'
  | 'CUSTOMER_FACING' | 'GRADING' | 'DECISION' | 'MONEY_ADJACENT'

export const LANE_OF_TASK: Record<TaskKind, Lane> = {
  MINING: 'VOLUME', EXTRACTION: 'VOLUME', SORTING: 'VOLUME', FIRST_DRAFT: 'VOLUME',
  CUSTOMER_FACING: 'JUDGMENT', GRADING: 'JUDGMENT', DECISION: 'JUDGMENT', MONEY_ADJACENT: 'JUDGMENT',
}
export const TIER_OF_LANE: Record<Lane, ModelTier> = { VOLUME: 'LOW', JUDGMENT: 'HIGH' }

export const laneOf = (kind: TaskKind): Lane => LANE_OF_TASK[kind]

// ── The starter allowance, bundles and the own key ────────────────────

/** The platform setting that holds the free starter allowance, in millionths of a dollar. */
export const STARTER_ALLOWANCE_KEY = 'AI_STARTER_ALLOWANCE_MICROS'
/** $2: the low end of the pack's "~$2–3 worth of usage". A setting; Superadmin may change it. */
export const DEFAULT_STARTER_ALLOWANCE_MICROS = 2_000_000

/** The allowance in force: the setting where it is a whole number, else the default. */
export function starterAllowanceMicros(settings: Record<string, string | undefined | null> = {}): number {
  const v = settings[STARTER_ALLOWANCE_KEY]?.trim()
  return v && /^\d+$/.test(v) ? Number(v) : DEFAULT_STARTER_ALLOWANCE_MICROS
}

export const BUNDLE_PATH = '/dashboard/settings/billing#credits'
/** Said where a starter account's workflow is pinned to a judgment model. */
export const PIN_NEEDS_BUNDLE_SAYS = 'This work runs on a model that needs a paid bundle. Buy a bundle in Settings to carry on, or use your own AI key.'
export const STARTER_USED_SAYS = 'Your free AI allowance is used up. Buy a bundle in Settings to carry on, or use your own AI key.'

export type AiAccess =
  | { ok: true; tier: ModelTier | null; lane: Lane | null; ownKey: boolean; starter: boolean }
  | { ok: false; says: string; buy: string }

/**
 * Which lane a task may use for this account. The own key: its own route,
 * no allowance drawn. A paid bundle: the task's own lane. No bundle: the
 * volume lane only, while the starter allowance lasts.
 */
export function aiAccess(i: {
  kind: TaskKind
  ownKey: boolean
  paidBundle: boolean
  starterSpentMicros: number
  allowanceMicros: number
}): AiAccess {
  if (i.ownKey) return { ok: true, tier: null, lane: null, ownKey: true, starter: false }
  const lane = laneOf(i.kind)
  if (i.paidBundle) return { ok: true, tier: TIER_OF_LANE[lane], lane, ownKey: false, starter: false }
  if (i.starterSpentMicros >= i.allowanceMicros) return { ok: false, says: STARTER_USED_SAYS, buy: BUNDLE_PATH }
  return { ok: true, tier: TIER_OF_LANE.VOLUME, lane: 'VOLUME', ownKey: false, starter: true }
}

export type AiChargeShape = 'BUNDLE' | 'BYOK' | 'METERED' | 'IN_TIER'
/** How AI may be paid for: a bundle bought in the app, or the firm's own key. Never metered, never inside the tier price. */
export function aiChargeAllowed(shape: AiChargeShape): { ok: true } | { ok: false; says: string } {
  if (shape === 'BUNDLE' || shape === 'BYOK') return { ok: true }
  return { ok: false, says: shape === 'METERED' ? 'AI is never billed by metered use. It is sold as bundles bought in the app.' : 'AI is never inside the tier price. It is sold as bundles bought in the app.' }
}

// ── One model per workflow run ────────────────────────────────────────

export interface WorkflowPin { runId: string; modelId: string }
export const PIN_GONE_SAYS = 'The model pinned for this workflow is not available, so nothing was sent. A workflow never switches models part way.'

/** Pin a run to the first candidate. Null where there is none. */
export function pinWorkflow(runId: string, candidates: readonly { id: string }[]): WorkflowPin | null {
  return candidates[0] ? { runId, modelId: candidates[0].id } : null
}

/** Inside a pinned run only the pinned model may answer. */
export function pinnedOnly<M extends { id: string }>(modelId: string, candidates: readonly M[]): M[] {
  return candidates.filter((m) => m.id === modelId)
}

// ── Memory from the record ────────────────────────────────────────────

export type MemoryKind = 'LEDGER' | 'WORKING' | 'ACTION'
export interface MemoryEntry { companyId: string; kind: MemoryKind; at: Date; text: string; source: string }
export interface MemorySummary { companyId: string; kind: MemoryKind; through: Date; text: string }

/**
 * A call's context, assembled from one tenant's record: its ledger, its
 * working memory and its action log, each with where it came from. Another
 * tenant's entry is never included. Where a maintained summary exists for a
 * kind, it stands for every entry up to its date, and only later entries
 * follow it.
 */
export function assembleMemory(companyId: string, entries: readonly MemoryEntry[], summaries: readonly MemorySummary[] = []): {
  companyId: string; parts: { kind: MemoryKind; text: string; source: string }[]
} {
  const kinds: MemoryKind[] = ['LEDGER', 'WORKING', 'ACTION']
  const parts: { kind: MemoryKind; text: string; source: string }[] = []
  for (const kind of kinds) {
    const sum = summaries
      .filter((s) => s.companyId === companyId && s.kind === kind)
      .sort((a, b) => b.through.getTime() - a.through.getTime())[0]
    if (sum) parts.push({ kind, text: sum.text, source: `summary through ${sum.through.toISOString().slice(0, 10)}` })
    entries
      .filter((e) => e.companyId === companyId && e.kind === kind && (!sum || e.at > sum.through))
      .sort((a, b) => a.at.getTime() - b.at.getTime())
      .forEach((e) => parts.push({ kind, text: e.text, source: e.source }))
  }
  return { companyId, parts }
}
