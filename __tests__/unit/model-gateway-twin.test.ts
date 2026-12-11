/**
 * The twin's routing (requirements pack 2026-12-10 §3, decision 210).
 */
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/db', () => ({ prisma: {} }))

import { callModel, type ModelAdapter, type ModelRequest } from '@/lib/model-gateway/call'
import { parseRegister, candidatesFor, type RegisteredModel } from '@/lib/model-gateway/register'
import {
  isExcludedProvider, laneOf, LANE_OF_TASK, TIER_OF_LANE, aiAccess, aiChargeAllowed, starterAllowanceMicros,
  STARTER_ALLOWANCE_KEY, DEFAULT_STARTER_ALLOWANCE_MICROS, STARTER_USED_SAYS, pinWorkflow, PIN_GONE_SAYS, assembleMemory,
} from '@/lib/model-gateway/twin'

const mk = (o: Partial<RegisteredModel> = {}): RegisteredModel => ({
  id: 'low-a', label: 'Low A', adapter: 'fake', tier: 'LOW', classes: ['NON_SENSITIVE', 'TENANT_BUSINESS'],
  region: 'US', dpaSignedOn: '2026-11-01', keyEnv: 'K', ...o,
})
const env = { K: 'k' }
const base: ModelRequest = {
  companyId: 'co1', personId: 'p1', skillKey: 'ask.answer', purpose: 'ASK_ETYME', prompt: 'Sort these jobs.',
  record: { recordType: 'SUBMISSION', recordId: 's1' },
}
function world(adapter: ModelAdapter, models: RegisteredModel[]) {
  const runs: any[] = []
  const deps = {
    env, models, adapters: { fake: adapter }, timeoutMs: 50, modelOn: async () => true,
    recordRun: (async (r: any) => { runs.push(r); return `run${runs.length}` }) as any,
    logPrompt: (async () => ({ ok: true, id: 'mp', withheld: false })) as any,
  }
  return { deps, runs }
}
const echo = (calls: string[] = []): ModelAdapter => ({ call: async (m) => { calls.push(m.id); return { text: 'ok', usage: null } } })
const low = mk(), high = mk({ id: 'high-a', label: 'High A', tier: 'HIGH' })

describe('ChatGPT is out of the routing entirely (decision 210)', () => {
  it('a register entry naming ChatGPT is left out and named as a problem', () => {
    const r = parseRegister(JSON.stringify([
      { id: 'gpt-5', label: 'ChatGPT', adapter: 'openai-compatible', tier: 'LOW', classes: ['NON_SENSITIVE'], region: 'US', keyEnv: 'K' },
    ]))
    expect(r.models).toHaveLength(0)
    expect(r.problems[0]).toMatch(/ChatGPT.*out of the routing/)
  })
  it('a ChatGPT entry is refused as a spare too, whatever tier it is entered on', () => {
    const r = parseRegister(JSON.stringify([
      { id: 'spare', label: 'OpenAI', adapter: 'openai-compatible', tier: 'HIGH', classes: ['NON_SENSITIVE'], region: 'US', keyEnv: 'K' },
    ]))
    expect(r.models).toHaveLength(0)
  })
  it('a hand-built ChatGPT model is never a candidate, even as a tenant route', () => {
    expect(candidatesFor('LOW', 'NON_SENSITIVE', env, { models: [mk({ id: 'gpt-4o', label: 'Own', byTenant: true })] })).toHaveLength(0)
  })
  it('the open wire adapter is a protocol, so a DeepSeek entry that uses it stays in', () => {
    expect(isExcludedProvider({ id: 'deepseek-flash', label: 'DeepSeek' })).toBe(false)
    const r = parseRegister(JSON.stringify([
      { id: 'deepseek-flash', label: 'DeepSeek', adapter: 'openai-compatible', tier: 'LOW', classes: ['NON_SENSITIVE'], region: 'NOT-STATED', keyEnv: 'K' },
    ]))
    expect(r.models).toHaveLength(1)
  })
})

describe('each task kind has one lane (decision 210)', () => {
  it('mining, extraction, sorting and first drafts go to the volume lane, the low tier', () => {
    for (const k of ['MINING', 'EXTRACTION', 'SORTING', 'FIRST_DRAFT'] as const) expect(TIER_OF_LANE[laneOf(k)]).toBe('LOW')
  })
  it('customer-facing work, grading, decisions and money-adjacent work go to the judgment lane, the high tier', () => {
    for (const k of ['CUSTOMER_FACING', 'GRADING', 'DECISION', 'MONEY_ADJACENT'] as const) expect(TIER_OF_LANE[laneOf(k)]).toBe('HIGH')
  })
  it('every task kind is in one of the two lanes and no third lane exists', () => {
    expect(new Set(Object.values(LANE_OF_TASK))).toEqual(new Set(['VOLUME', 'JUDGMENT']))
  })
  it('a call marked as grading is answered on the judgment lane', async () => {
    const calls: string[] = []
    const w = world(echo(calls), [low, high])
    const r = await callModel({ ...base, taskKind: 'GRADING' }, w.deps)
    expect(calls).toEqual(['high-a'])
    expect(r.ok && r.tier).toBe('HIGH')
  })
  it('a call marked as sorting is answered on the volume lane', async () => {
    const calls: string[] = []
    const w = world(echo(calls), [low, high])
    await callModel({ ...base, taskKind: 'SORTING' }, w.deps)
    expect(calls).toEqual(['low-a'])
  })
})

describe('the free starter allowance, then a paid bundle (decision 210)', () => {
  const a = { ownKey: false, paidBundle: false, starterSpentMicros: 0, allowanceMicros: 2_000_000 }
  it('the allowance is a platform setting whose default is $2, the low end of the pack', () => {
    expect(DEFAULT_STARTER_ALLOWANCE_MICROS).toBe(2_000_000)
    expect(starterAllowanceMicros({})).toBe(2_000_000)
    expect(starterAllowanceMicros({ [STARTER_ALLOWANCE_KEY]: '3000000' })).toBe(3_000_000)
    expect(starterAllowanceMicros({ [STARTER_ALLOWANCE_KEY]: 'lots' })).toBe(2_000_000)
  })
  it('an account with no bundle runs on the volume lane while its allowance lasts, even for a judgment task', () => {
    expect(aiAccess({ ...a, kind: 'DECISION' })).toMatchObject({ ok: true, tier: 'LOW', lane: 'VOLUME', starter: true })
  })
  it('when the allowance runs out, AI needs a paid bundle and the sentence says where to buy one', () => {
    const r = aiAccess({ ...a, kind: 'SORTING', starterSpentMicros: 2_000_000 })
    expect(r).toMatchObject({ ok: false, says: STARTER_USED_SAYS })
  })
  it('a paid bundle unlocks the judgment lane', () => {
    expect(aiAccess({ ...a, kind: 'DECISION', paidBundle: true, starterSpentMicros: 9_999_999 })).toMatchObject({ ok: true, tier: 'HIGH' })
  })
  it('the firm\'s own key is kept and draws nothing from the allowance', () => {
    expect(aiAccess({ ...a, kind: 'DECISION', ownKey: true, starterSpentMicros: 9_999_999 })).toMatchObject({ ok: true, ownKey: true })
  })
  it('AI is paid by a bundle bought in the app or the own key, never by metered use and never inside the tier', () => {
    expect(aiChargeAllowed('BUNDLE').ok).toBe(true)
    expect(aiChargeAllowed('BYOK').ok).toBe(true)
    expect(aiChargeAllowed('METERED').ok).toBe(false)
    expect(aiChargeAllowed('IN_TIER').ok).toBe(false)
  })
  it('a call past the allowance with no bundle is refused before any model is asked', async () => {
    const calls: string[] = []
    const w = world(echo(calls), [low, high])
    const r = await callModel({ ...base, taskKind: 'SORTING', access: { ...a, starterSpentMicros: 2_000_000 } }, w.deps)
    expect(r).toMatchObject({ ok: false, says: STARTER_USED_SAYS })
    expect(calls).toEqual([])
  })
  it('a starter call for a judgment task is held on the volume lane and never escalated', async () => {
    const calls: string[] = []
    const w = world(echo(calls), [low, high])
    await callModel({ ...base, taskKind: 'GRADING', access: a }, w.deps)
    expect(calls).toEqual(['low-a'])
  })
})

describe('one model is pinned per workflow run (decision 210)', () => {
  it('a run is pinned to the first candidate', () => {
    expect(pinWorkflow('wf1', [low, high])).toEqual({ runId: 'wf1', modelId: 'low-a' })
    expect(pinWorkflow('wf1', [])).toBeNull()
  })
  it('inside a pinned run only the pinned model answers, whatever the task kind', async () => {
    const calls: string[] = []
    const w = world(echo(calls), [low, high])
    const r = await callModel({ ...base, taskKind: 'GRADING', workflowPin: 'low-a' }, w.deps)
    expect(calls).toEqual(['low-a'])
    expect(r.ok && r.model).toBe('low-a')
  })
  it('a pinned model that fails is not replaced by another model part way through the run', async () => {
    const calls: string[] = []
    const w = world({ call: async (m) => { calls.push(m.id); throw new Error('down') } }, [low, mk({ id: 'low-b' })])
    const r = await callModel({ ...base, workflowPin: 'low-a' }, w.deps)
    expect(calls).toEqual(['low-a'])
    expect(r.ok).toBe(false)
  })
  it('a pinned model that is no longer registered sends nothing and says why', async () => {
    const w = world(echo(), [low])
    const r = await callModel({ ...base, workflowPin: 'gone' }, w.deps)
    expect(r).toMatchObject({ ok: false, says: PIN_GONE_SAYS })
  })
})

describe('the serving model is recorded on every action (decision 210)', () => {
  it('the ledger row of an answered call names the model that served it', async () => {
    const w = world(echo(), [low])
    await callModel({ ...base, taskKind: 'SORTING' }, w.deps)
    expect(w.runs.at(-1)).toMatchObject({ verdict: 'PASS', model: 'low-a' })
  })
  it('the ledger row of a failed call names the model that failed', async () => {
    const w = world({ call: async () => { throw new Error('down') } }, [low])
    await callModel(base, w.deps)
    expect(w.runs[0]).toMatchObject({ verdict: 'ERROR', model: 'low-a' })
  })
})

describe('memory is assembled per tenant from the record (decision 210)', () => {
  const d = (s: string) => new Date(`${s}T00:00:00Z`)
  const entries = [
    { companyId: 'a', kind: 'LEDGER' as const, at: d('2026-12-01'), text: 'Invoice 1 paid', source: 'Invoice:1' },
    { companyId: 'b', kind: 'LEDGER' as const, at: d('2026-12-01'), text: 'Other firm invoice', source: 'Invoice:9' },
    { companyId: 'a', kind: 'ACTION' as const, at: d('2026-12-02'), text: 'Drafted a bill', source: 'AgentRun:4' },
    { companyId: 'a', kind: 'WORKING' as const, at: d('2026-11-01'), text: 'Old note', source: 'Note:1' },
    { companyId: 'a', kind: 'WORKING' as const, at: d('2026-12-05'), text: 'New note', source: 'Note:2' },
  ]
  it('a firm\'s context never holds another firm\'s record', () => {
    const m = assembleMemory('a', entries)
    expect(m.parts.map((p) => p.text)).not.toContain('Other firm invoice')
    expect(m.parts.every((p) => p.source)).toBe(true)
  })
  it('a maintained summary stands for the history before its date, and later entries follow it', () => {
    const m = assembleMemory('a', entries, [{ companyId: 'a', kind: 'WORKING', through: d('2026-11-30'), text: 'Summary' }])
    const working = m.parts.filter((p) => p.kind === 'WORKING').map((p) => p.text)
    expect(working).toEqual(['Summary', 'New note'])
  })
  it('another firm\'s summary is never used', () => {
    const m = assembleMemory('a', entries, [{ companyId: 'b', kind: 'LEDGER', through: d('2026-12-31'), text: 'B summary' }])
    expect(m.parts.map((p) => p.text)).not.toContain('B summary')
  })
})
