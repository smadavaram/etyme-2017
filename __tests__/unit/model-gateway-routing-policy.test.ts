import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'

vi.mock('@/lib/db', () => ({ prisma: {} }))

import { callModel, type ModelAdapter, type ModelRequest } from '@/lib/model-gateway/call'
import type { RegisteredModel } from '@/lib/model-gateway/register'
import { DEFAULT_POLICY, parsePolicy, audienceOf, tierFor } from '@/lib/model-gateway/routing-policy'
import { orderWithTenant } from '@/lib/model-gateway/tenant-routes'

const mk = (o: Partial<RegisteredModel> = {}): RegisteredModel => ({
  id: 'low-a', label: 'Low A', adapter: 'fake', tier: 'LOW', classes: ['NON_SENSITIVE', 'TENANT_BUSINESS'],
  region: 'US', dpaSignedOn: '2026-11-01', keyEnv: 'K', ...o,
})
const LOW = mk(), HIGH = mk({ id: 'high-a', label: 'High A', tier: 'HIGH' })
const base: ModelRequest = {
  companyId: 'co1', personId: 'p1', skillKey: 'skills.evidence', purpose: 'TEST',
  prompt: 'Quote support for Java.', record: { recordType: 'SUBMISSION', recordId: 's1' },
  source: 'Java for five years.',
}
function world(adapter: ModelAdapter, policyRaw?: string) {
  const runs: any[] = [], sent: string[] = []
  const deps = {
    env: { K: 'v' }, models: [LOW, HIGH], adapters: { fake: { call: async (m: any, r: any) => { sent.push(m.id); return adapter.call(m, r, {}) } } },
    timeoutMs: 50, modelOn: async () => true, policyRaw,
    recordRun: (async (r: any) => { runs.push(r); return `run${runs.length}` }) as any,
    logPrompt: (async () => ({ ok: true, id: 'mp', withheld: false })) as any,
  }
  return { deps, runs, sent }
}
const GOOD = JSON.stringify([{ skill: 'Java', quote: 'Java for five years' }])
const BAD = JSON.stringify([{ skill: 'Kafka', quote: 'ran Kafka clusters' }])
const ok: ModelAdapter = { call: async () => ({ text: GOOD, usage: null }) }
const day = (s: string) => new Date(`${s}T12:00:00Z`)
const co = (o: any = {}) => ({ edition: 'STARTER' as const, activatedAt: day('2026-11-01'), paidThrough: null, billingExempt: false, ...o })

describe('record 141: the tier follows who is asking', () => {
  it('a signed-out visitor’s question runs on the low-cost open tier', () => {
    expect(tierFor(DEFAULT_POLICY, audienceOf({ signedIn: false, now: day('2026-11-28') })!, {})).toBe('LOW')
  })
  it('a signed-in free learner runs on the low-cost open tier', () => {
    expect(audienceOf({ signedIn: true, learnerOnly: true, now: day('2026-11-28') })).toBe('FREE_LEARNER')
    expect(tierFor(DEFAULT_POLICY, 'FREE_LEARNER', {})).toBe('LOW')
  })
  it('a trial tenant’s own assistant runs on the stronger tier', () => {
    expect(audienceOf({ signedIn: true, company: co(), now: day('2026-11-28') })).toBe('TRIAL')
    expect(tierFor(DEFAULT_POLICY, 'TRIAL', {})).toBe('HIGH')
  })
  it('a bulk low-stakes step inside a trial chain may run on the low-cost tier', () => {
    expect(tierFor(DEFAULT_POLICY, 'TRIAL', { bulk: true })).toBe('LOW')
    expect(tierFor(DEFAULT_POLICY, 'PAID', { bulk: true })).toBe('HIGH')
  })
  it('a paid tenant runs on the stronger tier by default', () => {
    expect(audienceOf({ signedIn: true, company: co({ paidThrough: day('2027-03-01') }), now: day('2027-02-01') })).toBe('PAID')
    expect(tierFor(DEFAULT_POLICY, 'PAID', {})).toBe('HIGH')
  })
  it('an internal proving tenant is treated as paid', () => {
    expect(audienceOf({ signedIn: true, company: co({ billingExempt: true }), now: day('2027-06-01') })).toBe('PAID')
  })
  it('day 61 unpaid has no audience, so nothing is sent', () => {
    expect(audienceOf({ signedIn: true, company: co(), now: day('2027-01-05') })).toBeNull()
  })
  it('a tenant’s own key overrides the table for that tenant', () => {
    expect(audienceOf({ signedIn: true, hasOwnRoute: true, company: co(), now: day('2026-11-28') })).toBe('OWN_KEY')
    const own = mk({ id: 'own', byTenant: true, tier: 'HIGH' })
    const order = orderWithTenant([own], [HIGH], [{ tier: 'HIGH', modelId: 'own', label: 'Own', adapter: 'fake', region: 'US', dpaSignedOn: '2026-11-01', keyRef: 'ETYME_TM_CO1_HIGH', allowPlatformFallback: false, enabled: true }], 'HIGH')
    expect(order.map((m) => m.id)).toEqual(['own'])
  })
  it('a draft with consequences runs on the stronger tier whatever the audience', () => {
    expect(tierFor(DEFAULT_POLICY, 'SIGNED_OUT', { consequential: true })).toBe('HIGH')
  })
  it('changing the table changes the route without a code change', async () => {
    const w = world(ok, JSON.stringify({ PAID: { tier: 'LOW' } }))
    const r = await callModel({ ...base, audience: 'PAID' }, w.deps)
    expect(r.ok && r.tier).toBe('LOW')
    const w2 = world(ok)
    const r2 = await callModel({ ...base, audience: 'PAID' }, w2.deps)
    expect(r2.ok && r2.tier).toBe('HIGH')
  })
  it('a malformed routing setting is left out and named, and the default table stands', () => {
    const p = parsePolicy(JSON.stringify({ PAID: { tier: 'BIGGEST' }, NOBODY: { tier: 'LOW' } }))
    expect(p.policy.PAID.tier).toBe('HIGH')
    expect(p.problems).toHaveLength(2)
    expect(parsePolicy('{').problems).toHaveLength(1)
  })
  it('the setting may change a free audience’s tier but never opens tenant data to it', () => {
    expect(parsePolicy(JSON.stringify({ SIGNED_OUT: { tier: 'HIGH', publicOnly: false } })).policy.SIGNED_OUT.publicOnly).toBe(true)
  })
})

describe('record 141: what a call may carry', () => {
  it('a free-tier call never carries tenant-private data', async () => {
    const w = world(ok)
    const r = await callModel({ ...base, audience: 'SIGNED_OUT' }, w.deps)
    expect(r).toMatchObject({ ok: false, status: 'REFUSED' })
    expect(w.sent).toEqual([])
  })
  it('a free-tier call marked as public content is sent on the low-cost tier', async () => {
    const w = world(ok)
    const r = await callModel({ ...base, audience: 'SIGNED_OUT', publicInput: true }, w.deps)
    expect(r.ok && r.tier).toBe('LOW')
  })
  it('no model call ever carries a Lane C field, at every audience', async () => {
    for (const audience of ['SIGNED_OUT', 'FREE_LEARNER', 'TRIAL', 'PAID', 'OWN_KEY'] as const) {
      const w = world(ok)
      const r = await callModel({ ...base, audience, publicInput: true, prompt: 'SSN 123-45-6789' }, w.deps)
      expect(r).toMatchObject({ ok: false, status: 'LANE_C' })
      expect(w.sent).toEqual([])
    }
  })
  it('a low-confidence answer is sent up to the stronger tier and recorded as escalated', async () => {
    const w2 = world({ call: async (m: any) => ({ text: m.tier === 'LOW' ? BAD : GOOD, usage: null }) })
    const r2 = await callModel({ ...base, audience: 'FREE_LEARNER', publicInput: true }, w2.deps)
    expect(r2.ok && r2.tier).toBe('HIGH')
    expect(w2.runs.some((x) => x.escalatedFrom === 'LOW')).toBe(true)
  })
  it('every call’s ledger row records the model that served it', async () => {
    const w = world(ok)
    await callModel({ ...base, audience: 'PAID' }, w.deps)
    expect(w.runs.at(-1)).toMatchObject({ model: 'high-a', tier: 'HIGH' })
  })
  it('a call with no audience keeps its skill’s own tier, as before the table', async () => {
    const w = world(ok)
    const r = await callModel(base, w.deps)
    expect(r.ok && r.tier).toBe('LOW')
  })
  it('no file of the routing table names a model or provider', () => {
    const src = readFileSync('src/lib/model-gateway/routing-policy.ts', 'utf8').toLowerCase()
    for (const w of ['claude', 'anthropic', 'openai', 'gpt', 'deepseek', 'gemini', 'llama', 'mistral', 'sonnet', 'haiku', 'opus']) expect(src).not.toContain(w)
  })
})
