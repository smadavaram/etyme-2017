import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { callModel, type ModelRequest } from '@/lib/model-gateway/call'

/** Record 141, Pax 2026-11-29: a signed-out call is ledgered against tenant #0. */
const req: ModelRequest = {
  companyId: null, personId: null, audience: 'SIGNED_OUT', skillKey: 'site.voice', purpose: 'STOREFRONT',
  prompt: 'What does this firm do?', publicInput: true, record: { recordType: 'LEAD', recordId: 'visit1' },
}
function world() {
  const runs: any[] = [], prompts: any[] = [], sent: any[] = [], publicPrompts: any[] = []
  const deps = {
    env: { K: 'k' }, timeoutMs: 50,
    models: [{ id: 'low-a', label: 'Low A', adapter: 'fake', tier: 'LOW', classes: ['NON_SENSITIVE', 'TENANT_BUSINESS'], region: 'US', dpaSignedOn: '2026-11-01', keyEnv: 'K' }] as any,
    adapters: { fake: { call: async (_m: any, r: any) => { sent.push(r); return { text: 'ok', usage: null } } } },
    modelOn: async () => true,
    etymeTenant: async () => 'tenant0',
    recordRun: (async (r: any) => { runs.push(r); return 'run1' }) as any,
    logPrompt: (async (p: any) => { prompts.push(p); return { ok: true, id: 'mp', withheld: false } }) as any,
  }
  return { deps, runs, prompts, sent, publicPrompts }
}

describe('a signed-out call to the gateway', () => {
  it("a signed-out call is ledgered against Etyme's own tenant", async () => {
    const w = world()
    await callModel(req, w.deps)
    expect(w.runs).toHaveLength(1)
    expect(w.runs[0].companyId).toBe('tenant0')
  })
  it('a signed-out call carries no person, and its prompt is logged on the public log, not the seat log', async () => {
    const w = world()
    const r = await callModel(req, { ...w.deps, logPublicPrompt: (async (p: any) => { w.publicPrompts.push(p); return { ok: true, id: 'pmp', withheld: false } }) as any })
    expect(w.runs[0]).not.toHaveProperty('personId')
    expect(w.prompts).toEqual([])
    expect(w.publicPrompts).toHaveLength(1)
    expect(w.publicPrompts[0]).not.toHaveProperty('personId')
    expect(w.sent).toHaveLength(1)
    expect(r.ok).toBe(true)
  })
  it('a signed-out call is public-only and refuses tenant data', async () => {
    const w = world()
    const r = await callModel({ ...req, publicInput: false }, w.deps)
    expect(r.ok === false && r.status).toBe('REFUSED')
    const lane = await callModel({ ...req, prompt: 'SSN 123-45-6789', documentType: 'I9' }, w.deps)
    expect(lane.ok === false && lane.status).toBe('LANE_C')
    expect(w.sent).toEqual([])
    expect(w.runs.every((x) => x.companyId === 'tenant0')).toBe(true)
  })
  it('a call with no company is refused unless it is signed out', async () => {
    const w = world()
    const r = await callModel({ ...req, audience: 'PAID' }, w.deps)
    expect(r.ok === false && r.status).toBe('REFUSED')
    expect(w.runs).toEqual([])
  })
})

/** Reader's risk R1: the files that may say their input is public. Today none; each added on purpose. */
const MAY_MARK_PUBLIC: string[] = []
function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? filesUnder(p) : /\.(ts|tsx)$/.test(n) ? [p] : []
  })
}
describe('who may mark a prompt as public', () => {
  it('only the callers on the list may mark their input as public', () => {
    const root = process.cwd()
    const found = filesUnder(join(root, 'src')).map((p) => relative(root, p))
      .filter((p) => !p.startsWith('src/lib/model-gateway/'))
      .filter((p) => /publicInput\s*:\s*(?!boolean)/.test(readFileSync(join(root, p), 'utf8')))
      .sort()
    expect(found).toEqual([...MAY_MARK_PUBLIC].sort())
  })
})
