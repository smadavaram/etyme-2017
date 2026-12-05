import { describe, it, expect, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { NextRequest } from 'next/server'
import {
  pluginLabels, pluginSiteOfHost, pluginSitePath, pluginSiteUrl,
  sessionCookieDomain, subdomainsShareSession, courseEntryHref,
  tenantLearnPath, legacyLearnRedirect, tenantLearnHref, COURSE_TENANT,
} from '@/lib/plugin-host'
import { COURSE_TENANT_SLUG } from '@/lib/public-site/course-door-page'
import { execSync } from 'node:child_process'
import { sessionMicroSites } from '@/lib/plugin-registry'
import { RESERVED_SUBDOMAINS } from '@/lib/domains-owned'
import { learnOpen } from '@/lib/training/learn-gate'
import { middleware } from '@/middleware'

/** Record 137: plugin sites live on subdomains, with one session across the seam. */

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const HOST = 'etyme.com'
const saved = process.env.NEXTAUTH_URL
afterEach(() => { if (saved === undefined) delete process.env.NEXTAUTH_URL; else process.env.NEXTAUTH_URL = saved })

function at(host: string, path: string) {
  return new NextRequest(new URL(`https://${host}${path}`), { headers: { host } })
}

describe('a plugin subdomain names a plugin site and a tenant, and back', () => {
  it('the labels are the registry’s own micro-site roots: learn, pods and proposals', () => {
    expect(pluginLabels().map((p) => p.root).sort()).toEqual([...sessionMicroSites()].sort())
    expect(pluginLabels().map((p) => p.label).sort()).toEqual(['learn', 'pods', 'proposals'])
  })

  it('learn.tapin.etyme.com is Tapin’s training site, served from /learn/tapin', () => {
    const site = pluginSiteOfHost('learn.tapin.etyme.com', HOST)!
    expect(site.key).toBe('TRAIN_TO_BENCH')
    expect(site.tenant).toEqual({ kind: 'SUBDOMAIN', slug: 'tapin' })
    expect(pluginSitePath(site, '/')).toBe('/learn/tapin')
    expect(pluginSitePath(site, '/home')).toBe('/learn/tapin/home')
  })

  it('a link that already names the site is kept as it is, never doubled', () => {
    const site = pluginSiteOfHost('learn.tapin.etyme.com', HOST)!
    expect(pluginSitePath(site, '/learn/tapin/home')).toBe('/learn/tapin/home')
  })

  it('learn.etyme.com is Etyme’s own training subdomain, served from /learn', () => {
    const site = pluginSiteOfHost('learn.etyme.com', HOST)!
    expect(site.tenant).toEqual({ kind: 'PLATFORM' })
    expect(pluginSitePath(site, '/tapin/home')).toBe('/learn/tapin/home')
  })

  it('pods and proposals subdomains name their own micro-sites', () => {
    expect(pluginSitePath(pluginSiteOfHost('pods.tapin.etyme.com', HOST)!, '/x')).toBe('/pods/tapin/x')
    expect(pluginSitePath(pluginSiteOfHost('proposals.tapin.etyme.com', HOST)!, '/')).toBe('/proposals/tapin')
  })

  it('the same label under a tenant’s own domain names that domain, and the edge does not guess its slug', () => {
    const site = pluginSiteOfHost('learn.talent.firm.example', HOST)!
    expect(site.tenant).toEqual({ kind: 'CUSTOM', domain: 'talent.firm.example' })
    expect(pluginSitePath(site, '/')).toBeNull()
  })

  it('a firm’s own address, the platform and a hosting address are no plugin site', () => {
    expect(pluginSiteOfHost('tapin.etyme.com', HOST)).toBeNull()
    expect(pluginSiteOfHost('etyme.com', HOST)).toBeNull()
    expect(pluginSiteOfHost('learn.etyme2040.vercel.app', HOST)).toBeNull()
    expect(pluginSiteOfHost('learn.a.b.etyme.com', HOST)).toBeNull()
  })

  it('a tenant’s plugin site address is built under its own domain where it has one, else under the platform', () => {
    expect(pluginSiteUrl('TRAIN_TO_BENCH', { slug: 'tapin' }, HOST)).toBe('https://tapin.etyme.com/learn')
    expect(pluginSiteUrl('PODS', { slug: 'tapin', customDomain: 'talent.firm.example' }, HOST)).toBe('https://pods.talent.firm.example')
    expect(pluginSiteUrl('TRAIN_TO_BENCH', null, HOST)).toBe('https://etyme.com/learnai')
    expect(pluginSiteUrl('OUTREACH', { slug: 'tapin' }, HOST)).toBeNull()
  })
})

describe('plugin labels are never a tenant’s address', () => {
  it('every plugin label is kept back from the address form', () => {
    for (const p of pluginLabels()) expect(RESERVED_SUBDOMAINS.has(p.label), p.label).toBe(true)
  })

  it('every plugin label is in the middleware’s list of names that are ours', () => {
    const block = read('src/middleware.ts').match(/PLATFORM_SUBDOMAINS = new Set\(\[([\s\S]*?)\]\)/)![1]
    for (const p of pluginLabels()) expect(block, p.label).toContain(`'${p.label}'`)
  })
})

describe('one session across the seam', () => {
  it('the cookie is widened to .etyme.com when the app lives on etyme.com', () => {
    expect(sessionCookieDomain('https://etyme.com', HOST)).toBe('.etyme.com')
    expect(sessionCookieDomain('https://www.etyme.com', HOST)).toBe('.etyme.com')
  })

  it('the cookie stays host-only on the hosting address and on localhost, as production runs today', () => {
    expect(sessionCookieDomain('https://etyme2040.vercel.app', HOST)).toBeUndefined()
    expect(sessionCookieDomain('http://localhost:3000', HOST)).toBeUndefined()
    expect(sessionCookieDomain('', HOST)).toBeUndefined()
    expect(sessionCookieDomain('https://notetyme.com', HOST)).toBeUndefined()
  })

  it('sign-in sets the cookie domain from the one reader and builds no token door', () => {
    const src = read('src/lib/auth.ts')
    expect(src).toContain('sessionCookieDomain(')
    expect(read('src/lib/plugin-host.ts')).not.toMatch(/token=|callbackUrl/)
  })
})

describe('the middleware serves a plugin subdomain from its existing path', () => {
  it('on etyme.com, pods.tapin.etyme.com/x is rewritten to /pods/tapin/x and the address bar is kept', async () => {
    process.env.NEXTAUTH_URL = 'https://etyme.com'
    const res = await middleware(at('pods.tapin.etyme.com', '/x'))
    expect(res.headers.get('x-middleware-rewrite')).toBe('https://pods.tapin.etyme.com/pods/tapin/x')
    expect(res.headers.get('location')).toBeNull()
  })

  it('where the session cannot reach the subdomain, the visitor is sent to the same path on the app’s own address', async () => {
    process.env.NEXTAUTH_URL = 'https://etyme2040.vercel.app'
    const res = await middleware(at('pods.tapin.etyme.com', '/x'))
    expect(res.headers.get('location')).toBe('https://etyme2040.vercel.app/pods/tapin/x')
  })

  it('the API and signing in on a plugin subdomain are never rewritten into the micro-site', async () => {
    process.env.NEXTAUTH_URL = 'https://etyme.com'
    const api = await middleware(at('pods.tapin.etyme.com', '/api/pods/tapin'))
    expect(api.headers.get('x-middleware-rewrite')).toBeNull()
    const login = await middleware(at('pods.tapin.etyme.com', '/login'))
    expect(login.headers.get('location')).toBe('https://etyme.com/login')
  })

  it('with the training plugin off, /learn reached by subdomain still answers not found, because the same layout gate decides', () => {
    // The rewrite lands on /learn/<slug>, whose layout calls notFound() when learnTenant reads no firm,
    // and learnTenant reads no firm while the plugin is off.
    expect(read('src/app/learn/[tenant]/layout.tsx')).toMatch(/if \(!t\) notFound\(\)/)
    expect(learnOpen({ pluginsOn: [] })).toBe(false)
    expect(learnOpen({ pluginsOn: null })).toBe(false)
    expect(read('src/middleware.ts')).not.toMatch(/learnOpen|pluginsOn/)
  })
})

describe('the /learnai door’s link into the course', () => {
  it('points at the course firm’s own learning site once the app lives on etyme.com', () => {
    expect(courseEntryHref('https://etyme.com', HOST)).toBe('https://tapin.etyme.com/learn')
  })

  it('keeps the path on the app’s own address on etyme2040.vercel.app, so nothing breaks on production', () => {
    expect(subdomainsShareSession('https://etyme2040.vercel.app', HOST)).toBe(false)
    expect(courseEntryHref('https://etyme2040.vercel.app', HOST)).toBe('/learn/tapin')
  })

  it('the course firm is the same firm the door names', () => {
    expect(COURSE_TENANT).toBe(COURSE_TENANT_SLUG)
  })
})

describe('training lives in the tenant’s own space (record 137 correction, 2026-12-05)', () => {
  it('tapin.etyme.com/learn opens Tapin’s own course', async () => {
    process.env.NEXTAUTH_URL = 'https://etyme.com'
    const root = await middleware(at('tapin.etyme.com', '/learn'))
    expect(root.headers.get('x-middleware-rewrite')).toBe('https://tapin.etyme.com/learn/tapin')
    const lesson = await middleware(at('tapin.etyme.com', '/learn/entry/x'))
    expect(lesson.headers.get('x-middleware-rewrite')).toBe('https://tapin.etyme.com/learn/tapin/entry/x')
    expect(lesson.headers.get('location')).toBeNull()
    expect(tenantLearnPath('tapin', '/learn/tapin/home')).toBe('/learn/tapin/home')
    expect(tenantLearnPath('tapin', '/learnai')).toBeNull()
  })

  it('where the session cannot reach the firm’s address, its /learn opens the same page on the app’s address', async () => {
    process.env.NEXTAUTH_URL = 'https://etyme2040.vercel.app'
    const res = await middleware(at('tapin.etyme.com', '/learn/entry'))
    expect(res.headers.get('location')).toBe('https://etyme2040.vercel.app/learn/tapin/entry')
  })

  it('a firm’s own domain opens its learning site by the same rule', async () => {
    process.env.NEXTAUTH_URL = 'https://etyme.com'
    const res = await middleware(at('talent.firm.example', '/learn/entry'))
    expect(res.headers.get('location')).toBe('https://etyme.com/learn/talent.firm.example/entry')
    expect(read('src/lib/training/learn-read.ts')).toMatch(/customDomains: \{ some: \{ domain: slug, state: 'VERIFIED' \} \}/)
  })

  it('learn.etyme.com/tapin/x moves permanently to tapin.etyme.com/learn/x', async () => {
    const res = await middleware(at('learn.etyme.com', '/tapin/x'))
    expect(res.status).toBe(301)
    expect(res.headers.get('location')).toBe('https://tapin.etyme.com/learn/x')
    const cred = await middleware(at('learn.etyme.com', '/tapin/credential/ABC123'))
    expect(cred.headers.get('location')).toBe('https://tapin.etyme.com/learn/credential/ABC123')
  })

  it('bare learn.etyme.com goes to the sales door', async () => {
    for (const p of ['/', '']) {
      const res = await middleware(at('learn.etyme.com', p || '/'))
      expect(res.status).toBe(301)
      expect(res.headers.get('location')).toBe('https://etyme.com/learnai')
    }
    expect(legacyLearnRedirect('/', HOST)).toBe('https://etyme.com/learnai')
  })

  it('the two-level learn.tapin.etyme.com form is never served and moves to tapin.etyme.com/learn', async () => {
    const res = await middleware(at('learn.tapin.etyme.com', '/home'))
    expect(res.status).toBe(301)
    expect(res.headers.get('location')).toBe('https://tapin.etyme.com/learn/home')
  })

  it('a tenant’s learning link is its own address plus /learn, or the path on the app’s address', () => {
    expect(tenantLearnHref('tapin', 'entry/x', 'https://etyme.com', HOST)).toBe('https://tapin.etyme.com/learn/entry/x')
    expect(tenantLearnHref('tapin', '', 'https://etyme2040.vercel.app', HOST)).toBe('/learn/tapin')
  })

  it('no course link points at learn.etyme.com', () => {
    const hits = execSync(`grep -rln "learn\\.etyme\\.com" src || true`, { cwd: process.cwd() }).toString().split('\n').filter(Boolean)
    // Only the redirect itself (and the reader that recognises the old host) may name it.
    expect(hits.sort()).toEqual(['src/lib/plugin-host.ts', 'src/middleware.ts'])
  })
})
