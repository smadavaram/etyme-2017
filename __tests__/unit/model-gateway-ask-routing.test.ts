import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/db', () => ({ prisma: {} }))

import { callModel, NOT_CONFIGURED_SAYS, SIGNED_OUT_MASKED_SAYS, type ModelRequest } from '@/lib/model-gateway/call'
import { parseRegister, costMicrosFromPrice, type RegisteredModel } from '@/lib/model-gateway/register'
import { openAiCompatibleAdapter } from '@/lib/model-gateway/adapters/openai-compatible'
import { sdkAdapter } from '@/lib/model-gateway/adapters/sdk'

/**
 * Ask Etyme's routing (record 148, Pax via the owner, 2026-12-02), with the
 * register as production will hold it: the open low-cost provider for
 * signed-out questions only, on non-sensitive data; the US-hosted provider
 * under an agreement for tenant questions, low and high. Stand-in
 * providers only: every fetch and every SDK client here is a fake.
 */
const REGISTER = JSON.stringify([
  { id: 'deepseek-flash', label: 'DeepSeek', adapter: 'openai-compatible', tier: 'LOW', classes: ['NON_SENSITIVE'], region: 'UNSTATED', dpaSignedOn: null, keyEnv: 'DEEPSEEK_API_KEY', baseUrlEnv: 'DEEPSEEK_BASE_URL', price: { in: 0.30, out: 1.20, cacheRead: 0.006 } },
  { id: 'claude-haiku-5-5', label: 'Anthropic', adapter: 'sdk', tier: 'LOW', classes: ['TENANT_BUSINESS'], region: 'US', dpaSignedOn: '2026-12-01', keyEnv: 'ANTHROPIC_API_KEY', price: { in: 0.11, out: 0.55, cacheRead: 0.011, over: { inputTokens: 100000, in: 0.55, out: 2.75 } } },
  { id: 'claude-sonnet-5-5', label: 'Anthropic', adapter: 'sdk', tier: 'HIGH', classes: ['TENANT_BUSINESS'], region: 'US', dpaSignedOn: '2026-12-01', keyEnv: 'ANTHROPIC_API_KEY', price: { in: 2.20, out: 11.00, cacheRead: 0.11 } },
])
const ENV = { ETYME_MODEL_REGISTER: REGISTER, DEEPSEEK_API_KEY: 'stand-in', DEEPSEEK_BASE_URL: 'https://stand-in.invalid', ANTHROPIC_API_KEY: 'stand-in' }

function world(env: Record<string, string | undefined> = ENV, answers: { deepseek?: string; low?: string; high?: string } = {}) {
  const runs: any[] = [], prompts: any[] = [], publicPrompts: any[] = []
  const toDeepSeek: any[] = [], toAnthropic: any[] = []
  const fetchFn = vi.fn(async (_url: string, init: any) => {
    toDeepSeek.push(JSON.parse(init.body))
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: answers.deepseek ?? 'We place data engineers.' } }], usage: { prompt_tokens: 1000, completion_tokens: 100 } }) }
  })
  const client = { messages: { create: async (a: any) => {
    toAnthropic.push(a)
    const text = a.model === 'claude-sonnet-5-5' ? answers.high ?? 'Three people are on the bench.' : answers.low ?? 'Three people are on the bench.'
    return { content: [{ type: 'text', text }], usage: { input_tokens: 1000, output_tokens: 100 } }
  } } }
  const deps = {
    env, timeoutMs: 200,
    adapters: { sdk: sdkAdapter(async () => client), 'openai-compatible': openAiCompatibleAdapter(fetchFn as any) },
    modelOn: async () => true,
    tenantRoutes: async (): Promise<{ rows: any[]; models: RegisteredModel[] }> => ({ rows: [], models: [] }),
    etymeTenant: async () => 'tenant0',
    recordRun: (async (r: any) => { runs.push(r); return `run${runs.length}` }) as any,
    logPrompt: (async (p: any) => { prompts.push(p); return { ok: true, id: 'mp', withheld: false } }) as any,
    logPublicPrompt: (async (p: any) => { publicPrompts.push(p); return { ok: true, id: 'pmp', withheld: false } }) as any,
  }
  return { deps, runs, prompts, publicPrompts, toDeepSeek, toAnthropic, fetchFn }
}

const signedOut: ModelRequest = {
  companyId: null, personId: null, audience: 'SIGNED_OUT', skillKey: 'ask.answer', purpose: 'ASK_ETYME_PUBLIC',
  prompt: 'What does a supplier do on Etyme?', publicInput: true, record: { recordType: 'LEAD', recordId: 'visit1' },
}
const tenant: ModelRequest = {
  companyId: 'co1', personId: 'p1', skillKey: 'ask.answer', purpose: 'ASK_ETYME',
  prompt: 'Ledger lines:\nOn the bench: 3 people\n\nQuestion: Who is on the bench?',
  record: { recordType: 'TWIN_LEDGER', recordId: 'co1' },
}

describe("Ask Etyme's questions go to the provider the ruling names", () => {
  it('a signed-out query is served by DeepSeek and ledgered with its model', async () => {
    const w = world()
    const r = await callModel(signedOut, w.deps)
    expect(r.ok && r.model).toBe('deepseek-flash')
    expect(w.toDeepSeek).toHaveLength(1)
    expect(w.toAnthropic).toEqual([])
    expect(w.fetchFn.mock.calls[0][0]).toBe('https://stand-in.invalid/chat/completions')
    expect(w.runs).toHaveLength(1)
    expect(w.runs[0]).toMatchObject({ companyId: 'tenant0', model: 'deepseek-flash', verdict: 'PASS', tier: 'LOW' })
    expect(r.ok && r.costMicros).toBe(Math.ceil(1000 * 0.30 + 100 * 1.20))
    expect(w.publicPrompts[0]).toMatchObject({ companyId: 'tenant0', model: 'deepseek-flash', provider: 'DeepSeek' })
  })

  it('a tenant query is served by Anthropic', async () => {
    const w = world()
    const r = await callModel(tenant, w.deps)
    expect(r.ok && r.model).toBe('claude-haiku-5-5')
    expect(w.toDeepSeek).toEqual([])
    expect(w.runs.at(-1)).toMatchObject({ companyId: 'co1', model: 'claude-haiku-5-5', verdict: 'PASS' })
  })

  it('every call to Anthropic asks for the answer to be worked out in the US', async () => {
    const w = world()
    await callModel(tenant, w.deps)
    expect(w.toAnthropic[0].inference_geo).toBe('us')
  })

  it('low confidence escalates to Anthropic HIGH', async () => {
    const w = world(ENV, { low: 'Seven people are on the bench: 7.' })
    const r = await callModel(tenant, w.deps)
    expect(r.ok && r.model).toBe('claude-sonnet-5-5')
    expect(r.ok && r.escalatedFrom).toBe('LOW')
    expect(w.toAnthropic.map((a) => a.model)).toEqual(['claude-haiku-5-5', 'claude-sonnet-5-5'])
    expect(w.toAnthropic[1].inference_geo).toBe('us')
    expect(w.toDeepSeek).toEqual([])
  })

  it('text the masker would mask never reaches DeepSeek or Anthropic on the signed-out path', async () => {
    const w = world()
    for (const prompt of ['Can you place Ada Reyes at $95 an hour?', 'Email me at ada@example.com']) {
      const r = await callModel({ ...signedOut, prompt, vocab: { people: ['Ada Reyes'] } }, w.deps)
      expect(r).toEqual({ ok: false, status: 'REFUSED', says: SIGNED_OUT_MASKED_SAYS })
    }
    expect(w.toDeepSeek).toEqual([])
    expect(w.toAnthropic).toEqual([])
    expect(w.publicPrompts).toEqual([])
    expect(w.runs.every((x) => x.companyId === 'tenant0' && /masked · not sent/.test(x.failReason))).toBe(true)
  })

  it('tenant data never reaches DeepSeek, even with Anthropic not set up', async () => {
    const w = world({ ...ENV, ANTHROPIC_API_KEY: undefined })
    const r = await callModel(tenant, w.deps)
    expect(r).toEqual({ ok: false, status: 'NOT_CONFIGURED', says: NOT_CONFIGURED_SAYS })
    expect(w.toDeepSeek).toEqual([])
  })

  it('the register leaves out an entry that offers the open provider tenant data', () => {
    const p = parseRegister(JSON.stringify([{ id: 'deepseek-flash', adapter: 'openai-compatible', tier: 'LOW', classes: ['TENANT_BUSINESS'], region: 'UNSTATED', dpaSignedOn: null, keyEnv: 'DEEPSEEK_API_KEY' }]))
    expect(p.models).toEqual([])
    expect(p.problems[0]).toMatch(/not hosted in the US/)
  })

  it('Lane C reaches no model, signed out or signed in', async () => {
    const w = world()
    const a = await callModel({ ...signedOut, prompt: 'My SSN is 123-45-6789' }, w.deps)
    const b = await callModel({ ...tenant, prompt: 'SSN 123-45-6789', documentType: 'I9' }, w.deps)
    expect(a.ok === false && a.status).toBe('LANE_C')
    expect(b.ok === false && b.status).toBe('LANE_C')
    expect(w.toDeepSeek).toEqual([])
    expect(w.toAnthropic).toEqual([])
  })

  it('no keys → "Not configured" and the rules answer, signed out and signed in, with nothing thrown', async () => {
    const w = world({ ETYME_MODEL_REGISTER: REGISTER })
    for (const q of [signedOut, tenant]) {
      const r = await callModel(q, w.deps)
      expect(r).toEqual({ ok: false, status: 'NOT_CONFIGURED', says: NOT_CONFIGURED_SAYS })
    }
    const none = world({})
    expect((await callModel(signedOut, none.deps)).ok).toBe(false)
    expect(w.toDeepSeek).toEqual([])
    expect(w.toAnthropic).toEqual([])
  })

  it("BYOK still overrides: a tenant's own route answers before the platform's", async () => {
    const w = world()
    const own: RegisteredModel = { id: 'own-model', label: 'Own', adapter: 'sdk', tier: 'LOW', classes: ['TENANT_BUSINESS'], region: 'US', dpaSignedOn: '2026-11-01', keyEnv: 'ANTHROPIC_API_KEY', byTenant: true }
    w.deps.tenantRoutes = async () => ({ rows: [{ tier: 'LOW', label: 'Own', adapter: 'sdk', modelId: 'own-model', region: 'US', dpaSignedOn: '2026-11-01', keyRef: 'ANTHROPIC_API_KEY', allowPlatformFallback: false, enabled: true }], models: [own] })
    const r = await callModel(tenant, w.deps)
    expect(r.ok && r.model).toBe('own-model')
  })
})

describe('the open provider adapter and the price steps', () => {
  it('the open provider adapter reads its address and key only from the variables the register names', async () => {
    const f = vi.fn(async (..._a: any[]) => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'hi' } }], usage: { prompt_tokens: 10, completion_tokens: 2, prompt_cache_hit_tokens: 4 } }) }))
    const m: RegisteredModel = { id: 'm', label: 'Open', adapter: 'openai-compatible', tier: 'LOW', classes: ['NON_SENSITIVE'], region: 'UNSTATED', dpaSignedOn: null, keyEnv: 'K', baseUrlEnv: 'B' }
    const out = await openAiCompatibleAdapter(f as any).call(m, { prompt: 'p', maxTokens: 5 }, { K: 'key', B: 'https://x.invalid/' })
    expect(f.mock.calls[0][0]).toBe('https://x.invalid/chat/completions')
    expect((f.mock.calls[0] as any)[1].headers.authorization).toBe('Bearer key')
    expect(out).toEqual({ text: 'hi', usage: { input_tokens: 6, output_tokens: 2, cache_read_input_tokens: 4 } })
    await expect(openAiCompatibleAdapter(f as any).call(m, { prompt: 'p', maxTokens: 5 }, { K: 'key' })).rejects.toThrow(/no base address/)
  })

  it('a prompt longer than the price step is charged at the long-prompt rate', () => {
    const price = { in: 0.11, out: 0.55, over: { inputTokens: 100000, in: 0.55, out: 2.75 } }
    expect(costMicrosFromPrice(price, { input_tokens: 100000, output_tokens: 10 })).toBe(Math.ceil(100000 * 0.11 + 10 * 0.55))
    expect(costMicrosFromPrice(price, { input_tokens: 100001, output_tokens: 10 })).toBe(Math.ceil(100001 * 0.55 + 10 * 2.75))
  })
})
