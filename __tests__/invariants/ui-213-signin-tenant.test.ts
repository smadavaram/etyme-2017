/**
 * Decision 213 (2026-12-11), the sign-in and tenant-door items: /login is
 * never an empty card and always shows a worded way back to etyme.com; the
 * doors it offers match Terms section 3; the app shell links back to the
 * public site; every tenant door and /c page says Powered by Etyme with a
 * link to etyme.com; a tenant's logo opens its own home; the portal's
 * "Your book" link always lands on a section.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { TERMS_SOURCE as TERMS_TEXT } from '@/lib/legal/terms-text'
import { PUBLIC_SITE_URL, PUBLIC_SITE_LABEL } from '@/lib/public-site/public-site-url'

const read = (f: string) => readFileSync(f, 'utf8')
const login = read('src/app/(auth)/login/page.tsx')
const header = read('src/components/shell/header.tsx')
const mobile = read('src/components/shell/mobile-nav.tsx')
const kit = read('src/app/site/door-kit.tsx')
const portal = read('src/app/portal/[slug]/page.tsx')
const book = read('src/app/portal/[slug]/book-view.tsx')
const siteView = read('src/app/site/[slug]/site-view.tsx')
const resume = read('src/app/c/[slug]/page.tsx')

describe('signing in (decision 213)', () => {
  it('the public site is etyme.com, said and linked the same way everywhere', () => {
    expect(PUBLIC_SITE_URL).toBe('https://etyme.com')
    expect(PUBLIC_SITE_LABEL).toBe('Back to etyme.com')
  })

  it('the sign-in page shows a worded link back to etyme.com under the card', () => {
    expect(login).toContain('data-back-to-site')
    // Decision 213 fix pack: the link goes to the main host's own home, so a preview or local build is never left.
    expect(login).toContain('PUBLIC_SITE_HOME')
    expect(login).toContain('PUBLIC_SITE_LABEL')
  })

  it('the email box is drawn on the first paint, never behind the session or the provider list', () => {
    // The first screen is the else branch; nothing wraps it in a wait.
    expect(login).not.toMatch(/signedIn === undefined\s*\?\s*null/)
    expect(login).not.toMatch(/available === null\s*\?\s*null/)
    expect(login).toContain('id="email"')
  })

  it('Terms section 3 names only the doors the sign-in page offers: no email link for a business user', () => {
    const para = TERMS_TEXT.split('\n').find((l) => l.startsWith('**Business Users.**')) ?? ''
    expect(para).toContain('Microsoft or Google')
    expect(para).toContain('email address and password')
    expect(para).not.toContain('email link')
    expect(login).not.toMatch(/Email me a sign-in link/)
  })

  it('the app shell links back to etyme.com from the account menu and from the phone menu', () => {
    expect(header).toContain('data-public-site-link')
    expect(mobile).toContain('data-public-site-link')
  })
})

describe('tenant doors (decision 213, item 5)', () => {
  // Sharath's ruling (2026-12-12, Websites module) replaces decision 213 item 5:
  // a firm's door names Etyme only where the firm opted in, as "Runs on Etyme".
  it('a door names Etyme only where the firm opted in, never by default', () => {
    expect(kit).not.toContain('>Powered by Etyme<')
    expect(resume).toContain('<DoorShell')
  })

  it('the storefront footer says Runs on Etyme only on the firm\'s own opt-in', () => {
    expect(siteView).not.toMatch(/data-powered-by/)
    expect(siteView).toMatch(/site\.runsOnEtyme === true && <p[^>]*><a href="https:\/\/etyme\.com" data-runs-on=""/)
  })

  it("a tenant's logo opens the tenant's own home, never Etyme's", () => {
    expect(kit).toMatch(/<a className="brand" href=\{home\}>/)
    expect(resume).toMatch(/className="brand" href=\{`\/c\/\$\{r\.slug\}`\}/)
  })

  it('the portal offers Become a supplier once in the header, never as a menu link beside the button', () => {
    const doorView = read('src/app/site/[slug]/door-view.tsx')
    const portalDoor = doorView.slice(doorView.indexOf('export function PortalDoorView'), doorView.indexOf('export function DoorPageView'))
    const menu = portalDoor.match(/nav=\{\[([\s\S]*?)\]\}/)?.[1] ?? ''
    expect(menu).not.toContain('Become a supplier')
  })

  it('the portal Your book link always lands: signed out, the book section asks her to sign in', () => {
    expect(book).toMatch(/if \(!book\) return \(\s*<section id="book"/)
    expect(book).toContain('Sign in to your book')
  })

  it('a visitor sends no refused request and reads no empty Your book at the top (UI defect R5, 2026-12-13)', () => {
    expect(book).toMatch(/const load = useCallback\(async \(\) => \{[\s\S]{0,200}if \(!signedIn\) return\s+const r = await fetch/)
    expect(portal).toContain("const signedIn = Boolean(await getSessionIdentity().catch(() => null))")
    // Signed in, the book leads the open jobs; signed out, its one line sits after the ask, at the foot.
    expect(portal).toContain('book: signedIn ? <PortalBookView slug={slug} firm={name} signedIn /> : null,')
    expect(portal.indexOf('{!signedIn && <PortalBookView')).toBeGreaterThan(portal.indexOf('<Ask source="GENERATED_SITE"'))
    // No heading over the signed-out line.
    const out = book.slice(book.indexOf('if (!book) return ('), book.indexOf('const missing ='))
    expect(out).not.toContain('<h2')
  })

  it('an insurance date on a storefront prints as a date a person reads, never 2027-06-30', () => {
    expect(siteView).toContain('formatDayLong(c.until)')
  })
})
