import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { NextRequest } from 'next/server'
import { middleware } from '@/middleware'
import { NOT_SET_UP_SAYS } from '@/lib/public-site/not-set-up'

/**
 * Decision 174: a tenant's address never serves Etyme's home page. The edge
 * used to ask /api/site/:slug with a 1.5-second limit and served the home
 * page on a slow answer; on a cold start the second live tenant's address
 * showed the main site while Tapin's, answering in time, showed its door.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const at = (host: string, path = '/') => new NextRequest(new URL(`https://${host}${path}`), { headers: { host } })

afterEach(() => vi.unstubAllGlobals())

describe('a tenant address is its own door (decision 174)', () => {
  it('a tenant subdomain always opens its own door route, without asking anything first', async () => {
    const fetchSpy = vi.fn(() => Promise.reject(new Error('the edge should not ask')))
    vi.stubGlobal('fetch', fetchSpy)
    const res = await middleware(at('tapin.etyme.com'))
    expect(res.headers.get('x-middleware-rewrite')).toBe('https://tapin.etyme.com/site/tapin')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('a slow or failing site reader can no longer put the home page on a tenant address', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    const res = await middleware(at('any-firm.etyme.com'))
    expect(res.headers.get('x-middleware-rewrite')).toBe('https://any-firm.etyme.com/site/any-firm')
  })

  it('a firm’s own domain opens its door the same way', async () => {
    const res = await middleware(at('talent.firm.example'))
    expect(res.headers.get('x-middleware-rewrite')).toBe('https://talent.firm.example/site/talent.firm.example')
  })

  it('www, the bare address and a name that is ours keep Etyme’s own pages', async () => {
    for (const host of ['www.etyme.com', 'etyme.com', 'app.etyme.com']) {
      expect((await middleware(at(host))).headers.get('x-middleware-rewrite'), host).toBeNull()
    }
  })

  it('the middleware has no branch that serves the home page for a tenant address', () => {
    const src = read('src/middleware.ts')
    expect(src).not.toMatch(/firmHasPage|SITE_ASK_MS/)
    expect(src).not.toMatch(/names no firm with a page opens the home page/)
  })

  it('the door route answers an address with no door with the not-set-up page, in one plain sentence and a 404', () => {
    expect(read('src/app/site/[slug]/page.tsx')).toMatch(/if \(!site\) notFound\(\)/)
    const nf = read('src/app/site/[slug]/not-found.tsx')
    expect(nf).toMatch(/NOT_SET_UP_SAYS/)
    expect(nf).not.toMatch(/EtymeLogo|href="\/"/)
    expect(NOT_SET_UP_SAYS).toBe('This site is not set up yet.')
  })

  it('every build gives each firm somebody runs its site on its record, and leaves a written-down firm alone', () => {
    const sql = read('prisma/sql/provision-sites.sql')
    expect(sql).toMatch(/WHERE c\."siteLiveAt" IS NULL/)
    expect(sql).toMatch(/"claimedAt" IS NOT NULL/)
    expect(sql).toMatch(/"roleId" IS NOT NULL/)
    expect(sql).not.toMatch(/DELETE|DROP|pluginsOn/i)
    const sync = read('scripts/db-sync.mjs')
    expect(sync.match(/provisionSites\(\)/g)?.length).toBeGreaterThanOrEqual(2)
  })
})

describe('every path on a firm’s address stays on its door (Websites module, 2026-12-12)', () => {
  it('an Etyme page asked for on a firm’s address is looked up among the firm’s own pages, never served as Etyme’s', async () => {
    const res = await middleware(at('sample-firm.etyme.com', '/pricing'))
    expect(res.headers.get('x-middleware-rewrite')).toBe('https://sample-firm.etyme.com/site/sample-firm/p/pricing')
    const own = await middleware(at('talent.firm.example', '/about'))
    expect(own.headers.get('x-middleware-rewrite')).toBe('https://talent.firm.example/site/talent.firm.example/p/about')
  })

  it('/portal on a firm’s address is that firm’s own vendor portal, and another firm’s door is never served there', async () => {
    expect((await middleware(at('sample-firm.etyme.com', '/portal'))).headers.get('x-middleware-rewrite')).toBe('https://sample-firm.etyme.com/portal/sample-firm')
    expect((await middleware(at('sample-firm.etyme.com', '/site/other-firm'))).headers.get('x-middleware-rewrite')).toBe('https://sample-firm.etyme.com/site/sample-firm')
  })

  it('Etyme’s own address keeps its own pages', async () => {
    const res = await middleware(at('etyme.com', '/pricing'))
    expect(res.headers.get('x-middleware-rewrite')).toBeNull()
  })
})
