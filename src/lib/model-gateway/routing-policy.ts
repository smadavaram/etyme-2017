/**
 * Which tier serves a call, by who is asking (record 141, 2026-11-28).
 *
 * The table is data. Its default is the record's table; the setting
 * ETYME_ROUTING_POLICY (a JSON object, audience -> row) replaces any row
 * without a code change, the same way ETYME_MODEL_REGISTER names the
 * models in each tier. A row that does not parse is left out and named,
 * and the default row stands.
 *
 * Tiers are named, never models: LOW is the low-cost open tier and HIGH the
 * stronger tier; which provider serves each stays the register's setting
 * (record 125). Money, signing and decisions about a person are never a
 * model's, whatever the row says (the skills' NEVER TOUCHES).
 */
import type { ModelTier } from './register'
import { trialOf } from '@/lib/money/pricing'

export type Audience = 'SIGNED_OUT' | 'FREE_LEARNER' | 'TRIAL' | 'PAID' | 'OWN_KEY'
export const AUDIENCES: readonly Audience[] = ['SIGNED_OUT', 'FREE_LEARNER', 'TRIAL', 'PAID', 'OWN_KEY']

export interface PolicyRow {
  /** The tier the audience's calls start on. */
  tier: ModelTier
  /** The tier for a step its skill marks bulk and low-stakes; the row's tier where unset. */
  bulkTier?: ModelTier
  /** True where a call may carry only public content and the firm's public record view. */
  publicOnly: boolean
  /** Whether a low-confidence answer may go up to the stronger tier once. */
  escalate: boolean
}
export type RoutingPolicy = Record<Audience, PolicyRow>

export const DEFAULT_POLICY: RoutingPolicy = {
  SIGNED_OUT: { tier: 'LOW', publicOnly: true, escalate: true },
  FREE_LEARNER: { tier: 'LOW', publicOnly: true, escalate: true },
  TRIAL: { tier: 'HIGH', bulkTier: 'LOW', publicOnly: false, escalate: true },
  PAID: { tier: 'HIGH', publicOnly: false, escalate: true },
  // The tenant's own routes are tried first for its tier slot (tenant-routes); the row only picks the slot.
  OWN_KEY: { tier: 'HIGH', publicOnly: false, escalate: true },
}
export const ROUTING_POLICY_ENV = 'ETYME_ROUTING_POLICY'

const isTier = (v: unknown): v is ModelTier => v === 'LOW' || v === 'HIGH'

/** The setting read over the default. Never throws; every row it could not use is named. */
export function parsePolicy(raw: string | undefined | null): { policy: RoutingPolicy; problems: string[] } {
  const policy: RoutingPolicy = { ...DEFAULT_POLICY }
  const problems: string[] = []
  if (!raw || !raw.trim()) return { policy, problems }
  let data: unknown
  try { data = JSON.parse(raw) } catch { return { policy, problems: [`${ROUTING_POLICY_ENV} is not JSON, so the default table stands.`] } }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { policy, problems: [`${ROUTING_POLICY_ENV} is not an object of audiences, so the default table stands.`] }
  for (const [k, v] of Object.entries(data as Record<string, unknown>)) {
    if (!(AUDIENCES as readonly string[]).includes(k)) { problems.push(`${k} is not an audience, so it was left out.`); continue }
    const r = v as Partial<PolicyRow> | null
    if (!r || typeof r !== 'object' || !isTier(r.tier) || (r.bulkTier !== undefined && !isTier(r.bulkTier))
      || (r.publicOnly !== undefined && typeof r.publicOnly !== 'boolean') || (r.escalate !== undefined && typeof r.escalate !== 'boolean')) {
      problems.push(`The row for ${k} is not a tier of LOW or HIGH with true-or-false flags, so the default row stands.`)
      continue
    }
    const d = DEFAULT_POLICY[k as Audience]
    // A free audience stays public-only: the setting may change its tier, never open tenant data to it.
    const publicOnly = d.publicOnly ? true : r.publicOnly ?? d.publicOnly
    policy[k as Audience] = { tier: r.tier, bulkTier: r.bulkTier, publicOnly, escalate: r.escalate ?? d.escalate }
  }
  return { policy, problems }
}

/** Who is asking, from the company's own 60-day clock (trialOf), never the Ask Etyme allowance. */
export function audienceOf(t: {
  signedIn: boolean
  learnerOnly?: boolean
  hasOwnRoute?: boolean
  company?: { edition: 'USER' | 'STARTER' | 'ENTERPRISE'; activatedAt: Date | null; paidThrough: Date | null; billingExempt: boolean; lifetime?: boolean } | null
  now: Date
}): Audience | null {
  if (!t.signedIn) return 'SIGNED_OUT'
  if (t.learnerOnly || !t.company) return 'FREE_LEARNER'
  if (t.hasOwnRoute) return 'OWN_KEY'
  const s = trialOf({ ...t.company, now: t.now })
  switch (s.state) {
    case 'EXEMPT': case 'PAID': case 'LIFETIME': return 'PAID'
    case 'TRIAL': case 'NO_CLOCK': return 'TRIAL'
    case 'FREE_USER': return 'FREE_LEARNER'
    default: return null // UNPAID: read-only, agents stopped, nothing is sent
  }
}

/** The tier a step starts on. A draft with consequences goes to the stronger tier whatever the row says. */
export function tierFor(policy: RoutingPolicy, audience: Audience, step: { bulk?: boolean; consequential?: boolean }): ModelTier {
  if (step.consequential) return 'HIGH'
  const row = policy[audience]
  return step.bulk && row.bulkTier ? row.bulkTier : row.tier
}
