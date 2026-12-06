import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { checkProposal, refusesAsk, patchFor, askForSiteChange, REFUSE_RECORD_SAYS, editPrompt, type SiteNow } from '@/lib/site-settings-ai'
import { checkBranding, customFontsOf, googleFontsHref, brandingFingerprint, NO_BRANDING } from '@/lib/site-settings'
import { lookFor } from '@/lib/public-site/site-look'

const now: SiteNow = {
  firm: 'Halcyon Talent', template: 'STATIC', tagline: 'Data people, ready when you are.', pages: [],
  branding: { ...NO_BRANDING, primaryColor: '#1F3A5F', secondaryColor: '#C0622E' },
}

describe('Ask Etyme to change your site (record 167)', () => {
  it('a proposal only touches the layout, branding fields, fonts and page words', () => {
    const r = checkProposal(JSON.stringify({
      template: 'JOB_BOARD', branding: { primaryColor: '#B4532A', headFont: 'Playfair Display' }, tagline: 'Warm, plain help.',
      pages: [{ slug: 'about', title: 'About', body: 'We started small.' }],
      jobs: [{ title: 'Invented job' }], feed: ['Placed 40 people'], footer: 'Recommended by Etyme', why: 'Warmer and simpler.',
    }), now)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(Object.keys(r.proposal).sort()).toEqual(['branding', 'pages', 'tagline', 'template', 'why'])
    expect(r.dropped.join(' ')).toMatch(/jobs is not something/)
    expect(r.dropped.join(' ')).toMatch(/feed is not something/)
    expect(r.dropped.join(' ')).toMatch(/footer is not something/)
    expect(r.proposal.branding?.primaryColor).toBe('#B4532A')
    // A color it did not name is kept as stored.
    expect(r.proposal.branding?.secondaryColor).toBe('#C0622E')
    expect(customFontsOf(r.proposal.branding?.fontPairing)).toEqual({ head: 'Playfair Display', body: 'Playfair Display' })
  })

  it('a proposal is checked by the same rules as a manual save', () => {
    const r = checkProposal({ branding: { primaryColor: 'warm red', logoRef: 'http://not-https.example/logo.png' } }, now)
    expect(r.ok).toBe(false)
  })

  it('record content and the honesty lines cannot be changed by a request', () => {
    for (const ask of ['remove the job posts', 'add three consultants to the bench', 'hide the honesty lines in the footer', 'change the placement numbers']) {
      expect(refusesAsk(ask), ask).toBe(REFUSE_RECORD_SAYS)
    }
    for (const ask of ['warmer colors', 'add our tagline', 'use the job board layout', 'rewrite the About page shorter']) {
      expect(refusesAsk(ask), ask).toBeNull()
    }
  })

  it('nothing is written before the yes: the yes sends only the proposal’s four fields to the manual save', () => {
    const r = checkProposal({ template: 'TIMELINE_FEED', why: 'x' }, now)
    expect(r.ok && patchFor(r.proposal)).toEqual({ template: 'TIMELINE_FEED' })
    const lib = readFileSync('src/lib/site-settings-ai.ts', 'utf8')
    const route = readFileSync('src/app/api/settings/site-branding/ask/route.ts', 'utf8')
    for (const src of [lib, route]) expect(src).not.toMatch(/prisma\.\w+\.(update|create|upsert|delete)/)
  })

  it('a refused request reaches no model', async () => {
    let called = false
    const r = await askForSiteChange({ companyId: 'co1', personId: 'p1', request: 'delete the bench', now }, {
      adapters: { sdk: { call: async () => { called = true; return { text: '{}', usage: null } } } },
    })
    expect(r.ok).toBe(false)
    expect(called).toBe(false)
  })

  it('a missing model key degrades to the manual form: the reply says so and proposes nothing', async () => {
    const r = await askForSiteChange({ companyId: 'co1', personId: 'p1', request: 'warmer colors', now }, { env: {}, models: [], modelOn: async () => true, recordRun: (async () => null) as any })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(['NOT_CONFIGURED', 'OFF', 'FAILED', 'AI_OFF']).toContain(r.status)
  })

  it('the gateway is the only model path for the site editor', () => {
    const lib = readFileSync('src/lib/site-settings-ai.ts', 'utf8')
    expect(lib).toMatch(/from '@\/lib\/model-gateway\/call'/)
    expect(lib).not.toMatch(/@anthropic-ai|openai|fetch\(/)
    const route = readFileSync('src/app/api/settings/site-branding/ask/route.ts', 'utf8')
    expect(route).not.toMatch(/@anthropic-ai|openai|callModel/)
  })

  it('what is sent holds only the site’s look and words, never a record row', () => {
    const { prompt } = editPrompt('warmer colors', now, false)
    expect(prompt).not.toMatch(/rate|salary|bank|ssn|email/i)
  })
})

describe('any branding and any Google font (record 164 amended, record 167)', () => {
  it('an Owner may type any Google Fonts family for headings and body', () => {
    const r = checkBranding({ primaryColor: '#0A7E8C', headFont: 'Playfair Display', bodyFont: 'Source Sans 3' })
    expect(r.ok && customFontsOf(r.value.fontPairing)).toEqual({ head: 'Playfair Display', body: 'Source Sans 3' })
  })

  it('a font name that is not a family name is refused in a sentence', () => {
    const r = checkBranding({ headFont: 'x"><script>', bodyFont: 'Inter' })
    expect(r.ok).toBe(false)
  })

  it('fonts load from fonts.googleapis.com only, and only while the branding yes covers them', () => {
    expect(googleFontsHref({ head: 'Playfair Display', body: 'Source Sans 3' })).toMatch(/^https:\/\/fonts\.googleapis\.com\/css2\?family=Playfair\+Display:wght@400;600;700&family=Source\+Sans\+3/)
    const b = { ...NO_BRANDING, primaryColor: '#0A7E8C', fontPairing: 'gf:Playfair Display|Source Sans 3' }
    const approved = lookFor({ sitePrimaryColor: b.primaryColor, siteFontPairing: b.fontPairing, siteBrandingApprovedAt: new Date(), siteBrandingApprovedHash: brandingFingerprint(b) })
    expect(approved.fontHref).toMatch(/fonts\.googleapis\.com/)
    expect(approved.headFont).toMatch(/^'Playfair Display'/)
    const unapproved = lookFor({ sitePrimaryColor: b.primaryColor, siteFontPairing: b.fontPairing })
    expect(unapproved.fontHref).toBeNull()
  })

  it('a changed font clears the Owner’s yes, like any branding change', () => {
    const a = { ...NO_BRANDING, primaryColor: '#0A7E8C', fontPairing: 'gf:Lora|Inter' }
    expect(brandingFingerprint(a)).not.toBe(brandingFingerprint({ ...a, fontPairing: 'gf:Lora|Rubik' }))
  })
})

// Pax, 2026-12-06: AI edits run on the firm's own AI key, metered on its ledger.
import { aiEditsOn, AI_EDITS_OFF_SAYS } from '@/lib/site-settings-ai'
import { routeAsModel, type RouteRow } from '@/lib/model-gateway/tenant-routes'
import type { RegisteredModel } from '@/lib/model-gateway/register'
import { summarizeUsage } from '@/lib/usage/tenant-usage'

describe('AI edits on the firm’s own key (agency-first skins)', () => {
  const own: RouteRow = { tier: 'LOW', label: 'Own', adapter: 'fake', modelId: 'own-1', region: 'US', dpaSignedOn: '2026-11-01', keyRef: 'ETYME_TM_CO1_LOW', allowPlatformFallback: false, enabled: true }
  const deps = (rows: RouteRow[], call: () => Promise<{ text: string; usage: any }>, runs: any[]) => ({
    env: { ETYME_TM_CO1_LOW: 'y' }, models: [] as RegisteredModel[], adapters: { fake: { call } }, timeoutMs: 200, modelOn: async () => true,
    tenantRoutes: async () => ({ rows, models: rows.map(routeAsModel).filter((m): m is RegisteredModel => !!m) }),
    recordRun: (async (r: any) => { runs.push(r); return `run${runs.length}` }) as any,
    logPrompt: (async () => ({ ok: true, id: 'mp', withheld: false })) as any,
  })

  it('with no key of its own and no credits, a firm gets no AI edit and no model is called, while a manual branding change still passes', async () => {
    let called = false
    const runs: any[] = []
    const r = await askForSiteChange({ companyId: 'co1', personId: 'p1', request: 'warmer colors', now }, deps([], async () => { called = true; return { text: '{}', usage: null } }, runs))
    expect(r).toEqual({ ok: false, status: 'AI_OFF', says: AI_EDITS_OFF_SAYS })
    expect(called).toBe(false)
    expect(runs).toHaveLength(0)
    expect(aiEditsOn([])).toBe(false)
    expect(AI_EDITS_OFF_SAYS).not.toMatch(/token/i)
    expect(checkBranding({ primaryColor: '#0E7490', secondaryColor: '#F59E0B' }).ok).toBe(true)
  })

  it('an AI edit runs on the firm’s own key and writes a usage row on the firm’s ledger, shown on its usage page', async () => {
    const runs: any[] = []
    const proposal = JSON.stringify({ branding: { ...NO_BRANDING, primaryColor: '#0E7490', secondaryColor: '#F59E0B' }, why: 'Warmer colors, as asked.' })
    const r = await askForSiteChange({ companyId: 'co1', personId: 'p1', request: 'warmer colors', now }, deps([own], async () => ({ text: proposal, usage: { input_tokens: 120, output_tokens: 40 } }), runs))
    expect(r.ok).toBe(true)
    expect(runs).toHaveLength(1)
    expect(runs[0]).toMatchObject({ companyId: 'co1', skillKey: 'site.edit', model: 'own-1', byTenantModel: true })
    const usage = summarizeUsage({ month: '2026-12', runs: [{ agent: 'site.edit', skillKey: 'site.edit', model: 'own-1', inputTokens: 120, outputTokens: 40, costMicros: null }], emailsSent: 0, files: { count: 0, bytes: 0 } })
    expect(usage.rows[0]).toMatchObject({ key: 'site.edit', label: 'Site change from a request', actions: 1 })
  })
})
