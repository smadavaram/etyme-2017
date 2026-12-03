import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { NextRequest } from 'next/server'
import {
  switchAccount, cookiesToClear, isSessionCookie, SWITCH_FAILED, SWITCH_ACCOUNT_ROUTE, AFTER_ANOTHER_ACCOUNT,
} from '@/lib/login-doors'

/**
 * D-008 (owner, photo proof): "Use another account" on Welcome back
 * signed out and landed on the same Welcome back. The switch now clears
 * every spelling of the session, asks the server again, and opens the
 * full sign-in form only when nobody is signed in.
 */
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

function deps(over: Partial<Parameters<typeof switchAccount>[0]> = {}) {
  return {
    signOut: vi.fn(async () => undefined),
    clear: vi.fn(async () => true),
    whoIsSignedIn: vi.fn(async () => null as string | null),
    forget: vi.fn(),
    ...over,
  }
}

describe('Use another account signs the browser out for real (D-008)', () => {
  it('a switch that clears the session lands on the full sign-in form saying pick another account', async () => {
    const d = deps()
    expect(await switchAccount(d)).toEqual({ ok: true, next: '/login?another=1' })
    expect(AFTER_ANOTHER_ACCOUNT).toBe('/login?another=1')
    expect(d.signOut).toHaveBeenCalled()
    expect(d.clear).toHaveBeenCalled()
    expect(d.forget).toHaveBeenCalled()
  })

  it('a browser the server still reads as signed in after the switch is told so in one sentence, and never sent back to Welcome back', async () => {
    const r = await switchAccount(deps({ whoIsSignedIn: async () => 'a@one.example' }))
    expect(r).toEqual({ ok: false, says: SWITCH_FAILED })
    expect(SWITCH_FAILED.split('. ').length).toBeLessThanOrEqual(2)
    expect(SWITCH_FAILED).toMatch(/sign in with the other account/)
  })

  it('a sign-out that fails or cannot be checked is said on screen, never silent', async () => {
    expect((await switchAccount(deps({ clear: async () => false }))).ok).toBe(false)
    expect((await switchAccount(deps({ clear: async () => { throw new Error('offline') } }))).ok).toBe(false)
    expect((await switchAccount(deps({ whoIsSignedIn: async () => { throw new Error('offline') } }))).ok).toBe(false)
    // NextAuth's own sign-out failing alone does not stop the switch: the clearing route does the work.
    expect((await switchAccount(deps({ signOut: async () => { throw new Error('csrf') } }))).ok).toBe(true)
  })

  it('the switch clears every spelling of the session cookie and the remembered seat, never the CSRF token', () => {
    const names = cookiesToClear(['__Secure-next-auth.session-token.3', 'next-auth.csrf-token', 'other'])
    for (const n of ['next-auth.session-token', '__Secure-next-auth.session-token', 'next-auth.session-token.0',
      '__Secure-next-auth.session-token.3', 'etyme_hat', 'etyme_demo']) expect(names).toContain(n)
    expect(names).not.toContain('next-auth.csrf-token')
    expect(names).not.toContain('other')
    expect(isSessionCookie('__Host-next-auth.session-token')).toBe(true)
    expect(isSessionCookie('next-auth.callback-url')).toBe(false)
  })

  it('the clearing route expires the session host-only and on the shared domain, and refuses another site', async () => {
    const saved = { u: process.env.NEXTAUTH_URL, h: process.env.NEXT_PUBLIC_PLATFORM_HOST }
    process.env.NEXTAUTH_URL = 'https://etyme.com'
    process.env.NEXT_PUBLIC_PLATFORM_HOST = 'etyme.com'
    try {
      const { POST } = await import('@/app/api/auth/switch-account/route')
      const res = await POST(new NextRequest('https://etyme.com' + SWITCH_ACCOUNT_ROUTE, {
        method: 'POST', headers: { origin: 'https://etyme.com', cookie: '__Secure-next-auth.session-token=x' },
      }))
      expect(res.status).toBe(200)
      const set = res.headers.getSetCookie().filter((c) => c.startsWith('__Secure-next-auth.session-token='))
      expect(set.some((c) => /Max-Age=0/.test(c) && !/Domain=/.test(c))).toBe(true)
      expect(set.some((c) => /Max-Age=0/.test(c) && /Domain=\.etyme\.com/.test(c))).toBe(true)
      expect(set.every((c) => /Secure/.test(c))).toBe(true)
      const away = await POST(new NextRequest('https://etyme.com' + SWITCH_ACCOUNT_ROUTE, { method: 'POST', headers: { origin: 'https://evil.example' } }))
      expect(away.status).toBe(403)
    } finally {
      process.env.NEXTAUTH_URL = saved.u
      process.env.NEXT_PUBLIC_PLATFORM_HOST = saved.h
    }
  })

  it('both screens that offer another account call the one switch, and the sign-in form reads pick another account after it', () => {
    const page = read('src/app/(auth)/login/page.tsx')
    const line = read('src/app/(auth)/another-account.tsx')
    expect(page).toContain('useSwitchAccount()')
    expect(page).toContain('{switching.failed && <p role="alert"')
    expect(page).not.toContain('signOut({ callbackUrl')
    expect(line).toContain('{sw.failed && <span role="alert"')
    expect(line).toContain('window.location.assign(r.next)')
    expect(page).toContain('{another && !signedIn && <p data-pick-another')
  })
})
