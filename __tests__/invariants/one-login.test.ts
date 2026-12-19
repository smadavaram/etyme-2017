import { describe, it, expect, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { NextRequest } from 'next/server'
import { middleware } from '@/middleware'
import { chooserFor, seatAt, tenantFromLink, chooserHref, afterSignInHref, learnReturnPath, type SeatBrand } from '@/lib/one-login'
import { doorBrandOf } from '@/lib/one-login/brand'
import { brandingFingerprint } from '@/lib/site-settings'
import { roleWords } from '@/lib/access-grant'

/** Decision 161 and its Amendment 1: one login on several firms. */

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const saved = process.env.NEXTAUTH_URL
afterEach(() => { if (saved === undefined) delete process.env.NEXTAUTH_URL; else process.env.NEXTAUTH_URL = saved })

const LOGO = 'https://cdn.example/northwind.png'
function approved(name: string, logoRef: string | null) {
  const b = { logoRef, primaryColor: null, secondaryColor: null, fontPairing: null }
  return { name, siteLogoRef: logoRef, siteBrandingApprovedAt: new Date('2026-12-01'), siteBrandingApprovedHash: brandingFingerprint(b) }
}
const seat = (over: Partial<SeatBrand>): SeatBrand => ({
  contextId: 'c', type: 'EMPLOYEE', companyName: 'Tapin', companySlug: 'tapin', companyKind: 'VENDOR', roleName: 'Owner', logoUrl: null, ...over,
})
const twoFirms = [
  seat({ contextId: 'a', companyName: 'Tapin', companySlug: 'tapin', logoUrl: 'https://cdn.example/tapin.png' }),
  seat({ contextId: 'b', companyName: 'Northwind Demo', companySlug: 'northwind-demo', logoUrl: LOGO }),
]

describe('the sign-in page wears the firm it was reached from, look only', () => {
  it('the sign-in page from a tenant’s address shows that company’s logo and name', async () => {
    expect(doorBrandOf(approved('Northwind Demo', LOGO))).toEqual({ name: 'Northwind Demo', logoUrl: LOGO })
    // The firm's address carries it to the sign-in page as `from`.
    process.env.NEXTAUTH_URL = 'https://etyme2040.vercel.app'
    const res = await middleware(new NextRequest(new URL('https://northwind-demo.etyme.com/login'), { headers: { host: 'northwind-demo.etyme.com' } }))
    expect(res.headers.get('location')).toBe('https://etyme2040.vercel.app/login?from=northwind-demo')
    // And the page draws it above the heading.
    const page = read('src/app/(auth)/login/page.tsx')
    expect(page).toContain('/api/auth/doors?from=')
    expect(page).toContain('data-door-brand')
  })

  it('a branded firm whose yes covers no drawable logo is shown by its name and initial', () => {
    expect(doorBrandOf(approved('Northwind Demo', 'file_123'))).toEqual({ name: 'Northwind Demo', logoUrl: null })
  })

  it('an unbranded or unknown tenant gets the plain Etyme sign-in', () => {
    expect(doorBrandOf(null)).toBeNull()
    expect(doorBrandOf({ name: 'Northwind Demo', siteLogoRef: LOGO })).toBeNull()
    // Branding changed after the Owner's yes: the yes no longer covers it.
    expect(doorBrandOf({ ...approved('Northwind Demo', LOGO), siteLogoRef: 'https://cdn.example/other.png' })).toBeNull()
    expect(tenantFromLink('../etc')).toBeNull()
    expect(tenantFromLink('')).toBeNull()
  })

  it('the branded sign-in never says whether an address has an account', () => {
    const brand = read('src/lib/one-login/brand.ts')
    const reader = brand.slice(brand.indexOf('export async function doorBrandFor'), brand.indexOf('export interface SeatBrands'))
    // The look is asked by the firm's address alone: no email, no person.
    expect(reader.split('{').slice(1).join('{')).not.toMatch(/email|person|getSession/i)
    const route = read('src/app/api/auth/doors/route.ts')
    expect(route).toContain("data: { brand: await doorBrandFor(q.get('from')) }")
    const page = read('src/app/(auth)/login/page.tsx')
    expect(page).toMatch(/doors\?from=\$\{encodeURIComponent\(firm\)\}`\)/)
  })
})

describe('after sign-in, a person with several companies chooses one', () => {
  it('a person with seats at two companies is asked which to open', () => {
    const c = chooserFor(twoFirms, null, roleWords)
    expect(c.ask).toBe(true)
    if (c.ask) expect(c.lines.map((l) => [l.name, l.logoUrl])).toEqual([['Tapin', 'https://cdn.example/tapin.png'], ['Northwind Demo', LOGO]])
    expect(chooserHref(null)).toBe('/choose')
  })

  it('a person with one seat goes straight in', () => {
    const c = chooserFor([twoFirms[0]], null, roleWords)
    expect(c).toMatchObject({ ask: false, open: { contextId: 'a' } })
  })

  it('a worker with a firm seat and her own seat is offered the firm and You', () => {
    const c = chooserFor([twoFirms[0], seat({ contextId: 'own', type: 'CONSULTANT', companyName: 'Tapin' })], null, roleWords)
    expect(c.ask && c.lines.map((l) => l.name)).toEqual(['Tapin', 'You'])
  })

  it('arriving from a firm’s address lists that firm first and preselects it, opening nothing until she picks', () => {
    const c = chooserFor(twoFirms, 'northwind-demo', roleWords)
    expect(c.ask && c.preselected).toBe('b')
    expect(c.ask && c.lines[0].name).toBe('Northwind Demo')
    expect(chooserHref('northwind-demo')).toBe('/choose?from=northwind-demo')
    // The chooser opens only on Open (record 78).
    const page = read('src/app/(auth)/choose/page.tsx')
    expect(page).toMatch(/onClick=\{open\}/)
    expect(page).not.toMatch(/useEffect\([^]*putOnHat[^]*\}, \[loaded/)
  })

  it('every sign-in door on the page lands on the chooser', () => {
    const page = read('src/app/(auth)/login/page.tsx')
    expect(page).not.toMatch(/callbackUrl="\/setup"|router\.push\('\/setup'\)|href="\/setup"/)
    // Decision 168: each door lands on the chooser, or back on the LearnAI lesson she was sent from.
    expect((page.match(/afterSignInHref\(from, next\)/g) ?? []).length).toBeGreaterThanOrEqual(4)
    expect(afterSignInHref('northwind-demo', null)).toBe(chooserHref('northwind-demo'))
  })
})

describe('the account menu switches between companies by logo and name', () => {
  it('the switcher lists each company with its logo and switching opens that company’s own home', () => {
    const list = read('src/components/shell/hat-list.tsx')
    expect(list).toContain('<FirmMark')
    expect(list).toContain('useSeatBrands()')
    // One switch for the menu and the chooser: it pins the seat and opens the workspace, which reads the firm's own home.
    // Decision 213: a switch never detours through /setup.
    const provider = read('src/components/session-provider.tsx')
    expect(provider).toMatch(/void putOnHat\(line/)
    expect(provider).toMatch(/window\.location\.assign\(switchLandsOn\(line\)\)/)
    expect(provider).toMatch(/line\.hat === 'firm' \? FIRM_SWITCH_HREF : ASK_ETYME_HREF/)
    expect(read('src/app/(auth)/choose/page.tsx')).toContain('putOnHat(')
  })

  it('a staff address can reach the Superadmin page from the menu', () => {
    expect(read('src/components/shell/header.tsx')).toContain('<SuperadminLine')
    expect(read('src/components/shell/mobile-nav.tsx')).toContain('<SuperadminLine')
    expect(read('src/app/(auth)/choose/page.tsx')).toMatch(/staff && [^]*SUPERADMIN_HREF/)
    expect(read('src/lib/one-login/brand.ts')).toContain('isStaffAddress(email)')
  })
})

describe('a firm’s own address knows its own people', () => {
  it('a firm’s own address recognises its signed-in Owner', () => {
    expect(seatAt(twoFirms, 'northwind-demo')?.contextId).toBe('b')
    expect(seatAt(twoFirms, 'someone-else')).toBeNull()
    // Her own worker seat is not a seat at the firm.
    expect(seatAt([seat({ type: 'CONSULTANT', companySlug: 'tapin' })], 'tapin')).toBeNull()
  })
})

describe('a LearnAI lesson sends a signed-out learner to sign in and back (decision 168)', () => {
  it('after sign-in she lands on the lesson she asked for, and only a /learn/ lesson address is taken', () => {
    expect(afterSignInHref('tapin', '/learn/tapin/non-it/nonit-1-1-2')).toBe('/learn/tapin/non-it/nonit-1-1-2')
    expect(learnReturnPath('https://elsewhere.example/learn/a/b/c')).toBeNull()
    expect(learnReturnPath('//elsewhere.example/learn/a/b/c')).toBeNull()
    expect(learnReturnPath('/dashboard/settings')).toBeNull()
    expect(afterSignInHref('tapin', '/dashboard')).toBe('/choose?from=tapin')
  })
})
