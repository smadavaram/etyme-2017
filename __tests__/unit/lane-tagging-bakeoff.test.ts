import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'

vi.mock('@/lib/db', () => ({ prisma: {} }))

import { skillOf } from '@/lib/skills/registry'
import { checkLaneTagInput, readLaneAnswer, tagLane, laneTagPrompt, NO_LANE } from '@/lib/skills/lane-tagging'
import { runBakeoff, readSet, score, percentile, wouldSend, inputOf } from '@/lib/skills/lane-tagging-bakeoff'
import type { ModelAdapter } from '@/lib/model-gateway/call'

const LANES = ['Data Engineering', 'BI & Analytics (Tableau-led)', 'AI Data Readiness', 'Trainee-to-bench']
const SET_PATH = 'scripts/bakeoff/lane-tagging.labeled.json'
const register = (id = 'registered-low') => JSON.stringify([{ id, label: 'Low', adapter: 'fake', tier: 'LOW', classes: ['TENANT_BUSINESS'], region: 'US', dpaSignedOn: '2026-11-01', keyEnv: 'K', price: { in: 0.1, out: 0.5 } }])

function fakes(answer = '{"lane": "Data Engineering"}') {
  const sent: { model: string; prompt: string }[] = []
  const runs: any[] = []
  const adapter: ModelAdapter = { call: async (m, r) => { sent.push({ model: m.id, prompt: r.prompt }); return { text: answer, usage: { input_tokens: 100, output_tokens: 8 } } } }
  return {
    sent, runs,
    deps: {
      adapters: { fake: adapter }, timeoutMs: 50, modelOn: async () => true,
      recordRun: (async (r: any) => { runs.push(r); return `run${runs.length}` }) as any,
      logPrompt: (async () => ({ ok: true, id: 'mp', withheld: false })) as any,
    },
  }
}

describe('the lane-tagging bake-off', () => {
  it('the lane-tagging step names a tier and reads its model from settings, never from the call site', async () => {
    const s = skillOf('lane.tag')
    expect(s?.tier).toBe('LOW')
    expect(s?.dataClass).toBe('TENANT_BUSINESS')
    for (const f of ['src/lib/skills/lane-tagging.ts', 'src/lib/skills/lane-tagging-bakeoff.ts', 'scripts/bakeoff/lane-tagging.ts']) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/claude-|haiku|sonnet|opus|gpt-|model:\s*['"]/i)
    }
    const f = fakes()
    await tagLane({ skills: ['Snowflake', 'dbt'], title: null, lanes: LANES }, { companyId: 'c', personId: 'p', recordId: 'r' }, { ...f.deps, env: { ETYME_MODEL_REGISTER: register('whatever-the-setting-says'), K: 'k' } })
    expect(f.sent[0].model).toBe('whatever-the-setting-says')
  })

  it('no Lane C field ever reaches the lane-tagging step', async () => {
    expect(checkLaneTagInput({ skills: ['Python'], title: null, lanes: LANES, payRate: 9000 }).ok).toBe(false)
    expect(checkLaneTagInput({ skills: ['Python'], title: null, lanes: LANES, bankAccount: 'x' }).ok).toBe(false)
    expect(checkLaneTagInput({ skills: ['SSN 123-45-6789'], title: null, lanes: LANES }).ok).toBe(false)
    const f = fakes()
    const r = await tagLane({ skills: ['Python'], title: 'routing 021000021 account 12345678', lanes: LANES }, { companyId: 'c', personId: 'p', recordId: 'r' }, { ...f.deps, env: { ETYME_MODEL_REGISTER: register(), K: 'k' } })
    expect(r.ok).toBe(false)
    expect(f.sent).toHaveLength(0)
    // The set on disk carries skills, a title and lanes only, and every item passes the check.
    const set = readSet(readFileSync(SET_PATH, 'utf8'))
    for (const it of set.items) {
      expect(Object.keys(it).sort()).toEqual(['id', 'label', 'labeledBy', 'lanes', 'skills', 'source', 'title'])
      expect(checkLaneTagInput({ skills: it.skills, title: it.title, lanes: it.lanes }).ok, it.id).toBe(true)
    }
  })

  it('the bake-off runs dry by default and calls nothing', async () => {
    const f = fakes()
    const lines: string[] = []
    const r = await runBakeoff([], { ...f.deps, env: { ETYME_MODEL_REGISTER: register(), K: 'k' }, readFile: (p) => readFileSync(p, 'utf8'), out: (l) => lines.push(l) })
    expect(r.mode).toBe('DRY')
    expect(f.sent).toHaveLength(0)
    expect(f.runs).toHaveLength(0)
    expect(lines.join('\n')).toMatch(/DRY RUN: nothing was sent/)
    expect(r.plan!.items).toBeGreaterThan(0)
  })

  it('the answer is always one of the firm’s own lanes or none', () => {
    expect(readLaneAnswer('{"lane": "AI Data Readiness"}', LANES)).toEqual({ lane: 'AI Data Readiness', valid: true })
    expect(readLaneAnswer('{"lane": "none"}', LANES)).toEqual({ lane: NO_LANE, valid: true })
    for (const bad of ['{"lane": "SAP"}', 'Data Engineering', '{"lane": "data engineering"}', '', '{"lane": 3}']) {
      const a = readLaneAnswer(bad, LANES)
      expect(a, bad).toEqual({ lane: NO_LANE, valid: false })
    }
    const { system } = laneTagPrompt({ skills: ['dbt'], title: null, lanes: LANES })
    for (const l of [...LANES, NO_LANE]) expect(system).toContain(JSON.stringify(l))
  })

  it('a real run writes each call to the cost ledger', async () => {
    const f = fakes()
    const raw = JSON.stringify({ items: [
      { id: 'a', source: 't', title: null, skills: ['Snowflake'], lanes: LANES, label: 'Data Engineering', labeledBy: 'tester' },
      { id: 'b', source: 't', title: null, skills: ['Tableau'], lanes: LANES, label: 'BI & Analytics (Tableau-led)', labeledBy: 'tester' },
      { id: 'c', source: 't', title: null, skills: ['PLC'], lanes: LANES, label: null, labeledBy: null },
    ] })
    const r = await runBakeoff(['--real', '--company', 'co', '--person', 'pe', '--model', 'registered-low'], {
      ...f.deps, env: { ETYME_MODEL_REGISTER: register(), K: 'k' }, readFile: () => raw, out: () => {},
    })
    expect(r.mode).toBe('REAL')
    const passes = f.runs.filter((x) => x.verdict === 'PASS')
    expect(passes).toHaveLength(3)
    for (const row of passes) expect(row).toMatchObject({ skillKey: 'lane.tag', model: 'registered-low', companyId: 'co', usage: { input_tokens: 100, output_tokens: 8 } })
    expect(r.score).toMatchObject({ labeled: 2, correct: 1, accuracy: 0.5 })
  })

  it('a real run is refused until a person has labeled the set and named a registered model', async () => {
    const f = fakes()
    const raw = JSON.stringify({ items: [{ id: 'a', source: 't', title: null, skills: ['dbt'], lanes: LANES, label: null, labeledBy: null }] })
    const go = (argv: string[]) => runBakeoff(argv, { ...f.deps, env: { ETYME_MODEL_REGISTER: register(), K: 'k' }, readFile: () => raw, out: () => {} })
    expect((await go(['--real', '--company', 'co', '--person', 'pe', '--model', 'registered-low'])).mode).toBe('REFUSED')
    expect(f.sent).toHaveLength(0)
  })

  it('the gateway\u2019s mask leaves every seeded title and skill whole, so the model reads what a person labeled', () => {
    for (const it of readSet(readFileSync(SET_PATH, 'utf8')).items) expect(wouldSend(it).prompt, it.id).toBe(laneTagPrompt(inputOf(it)).prompt)
  })

  it('accuracy counts only labeled items and latency percentiles read nearest rank', () => {
    const s = score([
      { id: '1', label: 'X', answer: 'X', valid: true, ms: 1, tokensIn: 0, tokensOut: 0, costMicros: 0 },
      { id: '2', label: 'X', answer: 'none', valid: false, ms: 1, tokensIn: 0, tokensOut: 0, costMicros: 0 },
      { id: '3', label: null, answer: 'X', valid: true, ms: 1, tokensIn: 0, tokensOut: 0, costMicros: 0 },
    ])
    expect(s).toMatchObject({ labeled: 2, correct: 1, accuracy: 0.5, invalid: 1, confusion: [{ label: 'X', answer: 'none', count: 1 }] })
    expect(percentile([10, 20, 30, 40, 50, 60, 70, 80, 90, 100], 50)).toBe(50)
    expect(percentile([10, 20, 30, 40, 50, 60, 70, 80, 90, 100], 95)).toBe(100)
    expect(percentile([], 50)).toBeNull()
  })

  it('every item comes from the seeded world and every label names the person who gave it', () => {
    const set = readSet(readFileSync(SET_PATH, 'utf8'))
    for (const it of set.items) {
      const [file, line] = it.source.split(':')
      expect(readFileSync(file, 'utf8').split('\n')[Number(line) - 1], it.id).toContain(`'${it.skills[0]}'`)
      if (it.label !== null) expect(it.labeledBy, it.id).toBeTruthy()
      expect(it.lanes).not.toContain('SAP')
    }
  })
})
