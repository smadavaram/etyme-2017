import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { globSync } from 'glob'

vi.mock('@/lib/db', () => ({ prisma: {} }))

import { callModel, type ModelAdapter, type ModelRequest } from '@/lib/model-gateway/call'
import type { RegisteredModel } from '@/lib/model-gateway/register'
import { summarizeUsage, monthBounds, costWords } from '@/lib/usage/tenant-usage'

/**
 * Record 160: every cost a tenant causes is tagged to that tenant, and its
 * Owner reads its usage from the ledger, with no price and no charge.
 */

const mk = (o: Partial<RegisteredModel> = {}): RegisteredModel => ({
  id: 'low-a', label: 'Low A', adapter: 'fake', tier: 'LOW', classes: ['NON_SENSITIVE', 'TENANT_BUSINESS'],
  region: 'US', dpaSignedOn: '2026-11-01', keyEnv: 'K', ...o,
})
const base: ModelRequest = {
  companyId: 'firm-a', personId: 'p1', skillKey: 'ask.answer', purpose: 'ASK_ETYME',
  prompt: 'Who matches the Java job?', record: { recordType: 'REQUIREMENT', recordId: 'r1' },
}
function world(adapter: ModelAdapter, models: RegisteredModel[]) {
  const runs: any[] = []
  const deps = {
    env: { K: 'v' }, models, adapters: { fake: adapter }, timeoutMs: 50,
    modelOn: async () => true,
    etymeTenant: async () => 'tenant-zero',
    recordRun: (async (r: any) => { runs.push(r); return `run${runs.length}` }) as any,
    logPrompt: (async () => ({ ok: true, id: 'mp', withheld: false })) as any,
    logPublicPrompt: (async () => ({ ok: true, id: 'pp' })) as any,
  }
  return { deps, runs }
}
const ok: ModelAdapter = { call: async () => ({ text: 'fine', usage: { input_tokens: 10, output_tokens: 5 } }) }
const down: ModelAdapter = { call: async () => { throw new Error('down') } }

describe('every model call is tagged to the tenant that caused it', () => {
  it('every model call’s cost row names the tenant that caused it', async () => {
    const paths: [ModelAdapter, RegisteredModel[], Partial<ModelRequest>][] = [
      [ok, [mk()], {}],                                     // answered
      [down, [mk(), mk({ id: 'low-b' })], {}],              // every model failed
      [ok, [], {}],                                         // not configured
      [ok, [mk()], { documentType: 'I9' }],                 // Lane C, refused before it leaves
    ]
    let rows = 0
    for (const [a, models, extra] of paths) {
      const w = world(a, models)
      await callModel({ ...base, ...extra }, w.deps)
      for (const r of w.runs) expect(r.companyId).toBe('firm-a')
      rows += w.runs.length
    }
    expect(rows).toBeGreaterThanOrEqual(4)
  })

  it('a signed-out call’s cost row is written against Etyme’s own tenant, never against nobody', async () => {
    const w = world(ok, [mk()])
    await callModel({ ...base, companyId: null, personId: null, skillKey: 'site.voice', audience: 'SIGNED_OUT', prompt: 'What does a supplier do?' }, w.deps)
    expect(w.runs.length).toBeGreaterThan(0)
    for (const r of w.runs) expect(r.companyId).toBe('tenant-zero')
  })

  it('a signed-in call with no company is refused and writes no cost row nobody could be billed for', async () => {
    const w = world(ok, [mk()])
    const r = await callModel({ ...base, companyId: null }, w.deps)
    expect(r.ok).toBe(false)
    expect(w.runs).toEqual([])
  })

  it('every place that calls the gateway names the company it calls for', () => {
    const missing: string[] = []
    let seen = 0
    for (const f of globSync('src/**/*.{ts,tsx}')) {
      if (f.endsWith('model-gateway/call.ts')) continue
      const src = readFileSync(join(process.cwd(), f), 'utf8')
      let at = src.indexOf('callModel({')
      while (at !== -1) {
        // The request object: up to its closing brace at depth zero.
        let depth = 0, end = at + 'callModel('.length
        for (; end < src.length; end++) {
          if (src[end] === '{') depth++
          else if (src[end] === '}' && --depth === 0) break
        }
        seen++
        if (!/\bcompanyId\b/.test(src.slice(at, end))) missing.push(`${f}:${src.slice(0, at).split('\n').length}`)
        at = src.indexOf('callModel({', end)
      }
    }
    expect(seen, 'the scan found the gateway’s callers').toBeGreaterThanOrEqual(5)
    expect(missing, `these model calls name no company:\n  ${missing.join('\n  ')}`).toEqual([])
  })
})

describe('a firm’s usage is read from the ledger and is never a price', () => {
  const runs = [
    { agent: 'lane.tag', skillKey: 'lane.tag', model: 'low-a', inputTokens: 100, outputTokens: 20, costMicros: 300 },
    { agent: 'lane.tag', skillKey: 'lane.tag', model: 'low-a', inputTokens: 50, outputTokens: 10, costMicros: 200 },
    { agent: 'site.voice', skillKey: 'site.voice', model: 'low-b', inputTokens: 40, outputTokens: 40, costMicros: null },
    { agent: 'weekly.summary', skillKey: 'weekly.summary', model: null, inputTokens: null, outputTokens: null, costMicros: 0 },
  ]
  const u = summarizeUsage({ month: '2026-12', runs, emailsSent: 7, files: { count: 2, bytes: 4096 } })

  it('the usage is grouped by kind of work, with its actions, tokens and recorded cost', () => {
    const lane = u.rows.find((r) => r.key === 'lane.tag')!
    expect(lane).toMatchObject({ label: 'Specialization lane tag', actions: 2, tokens: 180, costMicros: 500, unpriced: 0 })
    expect(u.totalMicros).toBe(500)
  })

  it('a model call with no price set is counted as unpriced and never given a guessed cost', () => {
    const voice = u.rows.find((r) => r.key === 'site.voice')!
    expect(voice.costMicros).toBe(0)
    expect(voice.unpriced).toBe(1)
    expect(u.unpriced).toBe(1)
  })

  it('emails and files are counted and their cost reads not recorded yet, because no ledger holds one', () => {
    const email = u.rows.find((r) => r.key === 'email')!, files = u.rows.find((r) => r.key === 'files')!
    expect(email).toMatchObject({ actions: 7, tokens: null, costMicros: null })
    expect(files).toMatchObject({ actions: 2, bytes: 4096, costMicros: null })
    expect(costWords(email.costMicros)).toBe('Not recorded yet')
  })

  it('a month is read whole, in UTC, and anything not written like 2026-12 is refused', () => {
    expect(monthBounds('2026-12')).toEqual({ from: new Date('2026-12-01T00:00:00Z'), to: new Date('2027-01-01T00:00:00Z') })
    expect(monthBounds('2026-13')).toBeNull()
    expect(monthBounds('december')).toBeNull()
  })

  it('the usage page names no price and charges nothing', () => {
    expect(u.billed).toBe(false)
    const files = ['src/app/dashboard/settings/usage/page.tsx', 'src/app/api/settings/usage/route.ts', 'src/lib/usage/tenant-usage.ts', 'src/lib/usage/tenant-usage-db.ts']
    const page = readFileSync(join(process.cwd(), files[0]), 'utf8')
    expect(page).toContain('Not billed')
    for (const f of files) {
      const src = readFileSync(join(process.cwd(), f), 'utf8')
      // No rate, no charge, no write: the page and its reader only read the ledgers.
      expect(src, f).not.toMatch(/\bper (action|call|email|file)\b|\bcharge[sd]? (the|a) /i)
      expect(src, f).not.toMatch(/\.(create|update|upsert|delete)(Many)?\(/)
      // No dollar figure is written into the page or its route: every figure comes from the ledger.
      if (!f.startsWith('src/lib/')) expect(src, f).not.toMatch(/\$\d/)
    }
  })
})

describe('a rule run is counted and reads no tokens', () => {
  it('a kind of work that called no model shows its actions and a dash for tokens, never a zero', () => {
    const u = summarizeUsage({ month: '2026-12', runs: [{ agent: 'weekly.summary', skillKey: 'weekly.summary', model: null, inputTokens: null, outputTokens: null, costMicros: 0 }], emailsSent: 0, files: { count: 0, bytes: 0 } })
    expect(u.rows[0]).toMatchObject({ actions: 1, tokens: null, costMicros: 0 })
  })
})
