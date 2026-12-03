import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { COMPLETION_PAGE_TITLE, SHARE_KINDS, mayShowCredential, sharePostUrl } from '@/lib/training/credential'

/**
 * The public course completion page (Pax ruling, Sharath's order of
 * 2026-12-02, phase 3). One page per finished course, on the record, shown
 * only on her yes, read by anyone holding the link, every view logged.
 */
const root = join(__dirname, '..', '..')
const src = (f: string) => readFileSync(join(root, f), 'utf8')
const PAGE = 'src/app/learn/[tenant]/credential/[id]/page.tsx'
const PANEL = 'src/app/learn/_components/credential-panel.tsx'
const SHARE = 'src/app/api/learn/[tenant]/credential/share/route.ts'
const SHOW = 'src/app/api/learn/[tenant]/credential/route.ts'
const LIB = 'src/lib/training/credential.ts'

describe('the course completion page', () => {
  it('is titled Course completion, on the page and in its browser title', () => {
    expect(COMPLETION_PAGE_TITLE).toBe('Course completion')
    const page = src(PAGE)
    expect(page).toContain('{COMPLETION_PAGE_TITLE}</h1>')
    expect(page).toContain('title: COMPLETION_PAGE_TITLE')
  })

  it('never says certification: not on the page, its share, the panel that offers it, or the link it builds', () => {
    for (const f of [PAGE, PANEL, SHARE, SHOW, LIB]) expect(src(f), f).not.toMatch(/certif/i)
    expect(sharePostUrl('https://x.example/learn/a/credential/abc')).not.toMatch(/certif/i)
  })

  it('has no page without her yes: a completion she has not said yes to is not shown', () => {
    const row = { companyId: 'c1', shownAt: null, revokedAt: null }
    expect(mayShowCredential({ pluginOn: true, row, tenantId: 'c1', enrollmentStatus: 'COMPLETED' })).toEqual({ ok: false, reason: 'NOT_SHOWN' })
    // The row is made only by her own "show" press; nothing else writes one.
    expect(src(SHOW)).toContain("action === 'revoke'")
    expect(src(SHOW)).toMatch(/learnCredential\.create\(\{ data: \{[^}]*shownAt: now/)
  })

  it('shows only the five fields: her name, the course, the issuing firm, the date and what she is now good at', () => {
    const page = src(PAGE)
    const used = new Set([...page.matchAll(/\bv\.(\w+)/g)].map((m) => m[1]))
    expect([...used].sort()).toEqual(['completedAt', 'courseTitle', 'issuer', 'learnerName', 'skills', 'trackTitle'])
  })

  it('is read through the reader that logs every view, never the bare reader', () => {
    const page = src(PAGE)
    expect(page).toContain('viewCredential(')
    expect(page).not.toMatch(/\breadCredential\(/)
    const lib = src('src/lib/training/learn-read.ts')
    expect(lib).toMatch(/export async function viewCredential[\s\S]*logAccess\(/)
    expect(lib).toMatch(/export async function viewCredential[\s\S]*await recordRefusal\(/)
  })

  it('resolves signed out: the page asks for no session', () => {
    expect(src(PAGE)).not.toMatch(/getServerSession|getCallerContext|redirect\(/)
  })

  it('a withdrawn link shows a plain not shown page and nothing of her', () => {
    const page = src(PAGE)
    const refused = page.slice(page.indexOf('if (!r.ok)'), page.indexOf('const v = r.view'))
    expect(refused).toContain('This page is not shown.')
    expect(refused).not.toMatch(/\bv\.|r\.view/)
  })

  it('the share link carries only the page address, to LinkedIn’s plain share door, and is her only share', () => {
    expect([...SHARE_KINDS]).toEqual(['post'])
    const url = new URL(sharePostUrl('https://x.example/learn/a/credential/abc'))
    expect(url.origin + url.pathname).toBe('https://www.linkedin.com/sharing/share-offsite/')
    expect([...url.searchParams.keys()]).toEqual(['url'])
    expect(url.searchParams.get('url')).toBe('https://x.example/learn/a/credential/abc')
    expect(src(SHARE)).not.toMatch(/\bfetch\(|axios/)
  })

  it('she can share and withdraw from the completion screen and from her own learning home', () => {
    expect(src('src/app/learn/_components/lesson-shell.tsx')).toContain('<CredentialPanel')
    expect(src('src/app/learn/_components/micro-home.tsx')).toContain('<CredentialPanel')
    const panel = src(PANEL)
    expect(panel).toContain("act('show')")
    expect(panel).toContain("act('revoke')")
  })
})
