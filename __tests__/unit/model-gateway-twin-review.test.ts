/**
 * The twin's routing, the holes an independent review found (requirements
 * pack 2026-12-10 §3, decision 210). Each sentence failed before its fix.
 */
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/db', () => ({ prisma: {} }))

import { callModel, type ModelAdapter, type ModelRequest } from '@/lib/model-gateway/call'
import { parseRegister, candidatesFor, type RegisteredModel } from '@/lib/model-gateway/register'
import { isExcludedProvider, STARTER_USED_SAYS } from '@/lib/model-gateway/twin'
import type { RouteRow } from '@/lib/model-gateway/tenant-routes'

const mk = (o: Partial<RegisteredModel> = {}): RegisteredModel => ({
  id: 'low-a', label: 'Low A', adapter: 'fake', tier: 'LOW', classes: ['NON_SENSITIVE', 'TENANT_BUSINESS'],
  region: 'US', dpaSignedOn: '2026-11-01', keyEnv: 'K', ...o,
})
const env = { K: 'k' }
const base: ModelRequest = {
  companyId: 'co1', personId: 'p1', skillKey: 'ask.answer', purpose: 'ASK_ETYME', prompt: 'Sort these jobs.',
  record: { recordType: 'SUBMISSION', recordId: 's1' },
}
function world(adapter: ModelAdapter, models: RegisteredModel[], own?: { rows: RouteRow[]; models: RegisteredModel[] }) {
  const runs: any[] = []
  const deps = {
    env, models, adapters: { fake: adapter }, timeoutMs: 50, modelOn: async () => true,
    ...(own ? { tenantRoutes: async () => own } : {}),
    recordRun: (async (r: any) => { runs.push(r); return `run${runs.length}` }) as any,
    logPrompt: (async () => ({ ok: true, id: 'mp', withheld: false })) as any,
  }
  return { deps, runs }
}
const echo = (calls: string[] = []): ModelAdapter => ({ call: async (m) => { calls.push(m.id); return { text: 'ok', usage: null } } })
const low = mk(), high = mk({ id: 'high-a', label: 'High A', tier: 'HIGH' })
const entry = (o: Record<string, unknown>) => JSON.stringify([{ id: 'm', label: 'M', adapter: 'openai-compatible', tier: 'LOW', classes: ['NON_SENSITIVE'], region: 'US', keyEnv: 'K', ...o }])

describe('ChatGPT cannot be reached under another name (decision 210)', () => {
  it('one of its models entered under a plain label is left out and named as a problem', () => {
    for (const id of ['o3-mini', 'o1', 'o4-mini-high']) {
      const r = parseRegister(entry({ id, label: 'Reasoning' }))
      expect(r.models, id).toHaveLength(0)
      expect(r.problems[0]).toMatch(/out of the routing/)
    }
  })
  it('its name written with a space, a dot or an underscore is still its name', () => {
    expect(isExcludedProvider({ id: 'm', label: 'GPT 4o' })).toBe(true)
    expect(isExcludedProvider({ id: 'gpt_5', label: 'M' })).toBe(true)
    expect(isExcludedProvider({ id: 'gpt.5', label: 'M' })).toBe(true)
  })
  it('an entry whose key or base address is named for its provider is left out', () => {
    expect(parseRegister(entry({ keyEnv: 'OPENAI_API_KEY' })).models).toHaveLength(0)
    expect(parseRegister(entry({ baseUrlEnv: 'OPENAI_BASE_URL' })).models).toHaveLength(0)
  })
  it('an entry whose base address points at its provider is never a candidate, whatever it is called', () => {
    const m = mk({ id: 'm', label: 'M', baseUrlEnv: 'B' })
    expect(candidatesFor('LOW', 'NON_SENSITIVE', { K: 'k', B: 'https://api.openai.com/v1' }, { models: [m] })).toHaveLength(0)
    expect(candidatesFor('LOW', 'NON_SENSITIVE', { K: 'k', B: 'https://x.openai.azure.com/' }, { models: [m] })).toHaveLength(0)
    expect(candidatesFor('LOW', 'NON_SENSITIVE', { K: 'k', B: 'https://api.deepseek.com' }, { models: [m] })).toHaveLength(1)
  })
  it('the two engines and their usual entries stay in', () => {
    expect(isExcludedProvider({ id: 'deepseek-chat', label: 'DeepSeek', keyEnv: 'DEEPSEEK_API_KEY', baseUrlEnv: 'DEEPSEEK_BASE_URL' })).toBe(false)
    expect(isExcludedProvider({ id: 'claude-opus-4', label: 'Claude', keyEnv: 'ANTHROPIC_API_KEY' })).toBe(false)
    expect(isExcludedProvider({ id: 'low-a', label: 'Low A' })).toBe(false)
  })
})

describe('a workflow pin never opens the judgment lane without a bundle (decision 210)', () => {
  const starter = { ownKey: false, paidBundle: false, starterSpentMicros: 0, allowanceMicros: 2_000_000 }
  it('a starter account pinned to a judgment model is asked to buy a bundle and no model is asked', async () => {
    const calls: string[] = []
    const w = world(echo(calls), [low, high])
    const r = await callModel({ ...base, workflowPin: 'high-a', access: starter }, w.deps)
    expect(calls).toEqual([])
    expect(r.ok).toBe(false)
    expect(!r.ok && r.says).toMatch(/bundle/)
  })
  it('a starter account pinned to a volume model is answered by it', async () => {
    const calls: string[] = []
    const w = world(echo(calls), [low, high])
    await callModel({ ...base, workflowPin: 'low-a', access: starter }, w.deps)
    expect(calls).toEqual(['low-a'])
  })
})

describe('a paid bundle never moves consequential work off the judgment lane (decision 210)', () => {
  it('a consequential skill marked as a first draft is still answered on the high tier', async () => {
    const calls: string[] = []
    const w = world(echo(calls), [low, high])
    await callModel({ ...base, skillKey: 'proposal.draft', taskKind: 'FIRST_DRAFT', access: { ownKey: false, paidBundle: true, starterSpentMicros: 0, allowanceMicros: 2_000_000 } }, w.deps)
    expect(calls).toEqual(['high-a'])
  })
})

describe('the own key is the route that answers, never the caller\'s word (decision 210)', () => {
  const spent = { paidBundle: false, starterSpentMicros: 2_000_000, allowanceMicros: 2_000_000 }
  const ownLow = mk({ id: 'own-low', label: 'Own Low', byTenant: true })
  const route = (allowPlatformFallback: boolean): RouteRow => ({
    tier: 'LOW', label: 'Own Low', adapter: 'fake', modelId: 'own-low', region: 'US', dpaSignedOn: '2026-11-01',
    keyRef: 'ETYME_TM_CO1_LOW', allowPlatformFallback, enabled: true,
  })
  it('a call that says it has its own key, at a firm with no route of its own, is not answered on Etyme\'s key past the allowance', async () => {
    const calls: string[] = []
    const w = world(echo(calls), [low, high], { rows: [], models: [] })
    const r = await callModel({ ...base, access: { ...spent, ownKey: true } }, w.deps)
    expect(calls).toEqual([])
    expect(r).toMatchObject({ ok: false, says: STARTER_USED_SAYS })
  })
  it('a firm with its own route is answered on it past the allowance, with no bundle', async () => {
    const calls: string[] = []
    const w = world(echo(calls), [low, high], { rows: [route(false)], models: [ownLow] })
    const r = await callModel({ ...base, access: { ...spent, ownKey: false } }, w.deps)
    expect(calls).toEqual(['own-low'])
    expect(r.ok && r.byTenantModel).toBe(true)
  })
  it('with no bundle, an own route that fails is never replaced by Etyme\'s model', async () => {
    const calls: string[] = []
    const w = world({ call: async (m) => { calls.push(m.id); if (m.byTenant) throw new Error('down'); return { text: 'ok', usage: null } } }, [low, high], { rows: [route(true)], models: [ownLow] })
    const r = await callModel({ ...base, access: { ...spent, ownKey: true } }, w.deps)
    expect(calls).toEqual(['own-low'])
    expect(r.ok).toBe(false)
  })
})
