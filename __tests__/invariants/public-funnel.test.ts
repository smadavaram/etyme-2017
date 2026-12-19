/**
 * The lead funnel: one ladder, the same on every public page.
 *
 * The founder, 2026-09-27: "create a high-impact page and lead funnel."
 * Until then the site had five doors under five names, and a button in
 * the marketing thread that said "Start free" on a product nobody can
 * sign up to. The ladder is named once in `lib/public-site/funnel`,
 * drawn by one component, and read by the guard.
 *
 * Since 2026-10-14 it is two rungs — see it, ask a person — and the
 * header is the logo, Sign in and a menu icon. The founder: "Menu into
 * icon. Does anyone need the audit form? I think it's useless." The
 * tests that held the audit as the primary call, the header's audit
 * button, the band's second button and the audit's line in the menu were
 * deleted with it; what replaces them is the sentence that no public
 * page links to the audit.
 */

import { START_FREE, HERO, ROLES, ASK, GUARANTEE, PRICE } from '@/lib/public-site/home-page-words'
import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { SiteHeader } from '@/lib/public-site/frame'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import {
  check, copyFrom, priceClaims, namedCompanies, readsAsAimedAtSuppliers, offersTheProgramOffice,
  sizesAgainstIncumbents, longSentences, headlinesFrom, withoutVerb, promisesAnAccount,
} from '@/lib/positioning'
import {
  SEE_IT, ASK_A_PERSON, WAYS_FORWARD, CLOSE_BAND, closeBandCopy,
} from '@/lib/public-site/funnel'
import { HEADER, frameCopy, frameButtons, everyFrameLink } from '@/lib/public-site/nav'
import { PUBLIC_PAGES } from '@/lib/public-site/pages'
import { CONTACT, COMPANY_PAGES } from '@/lib/public-site/company'
import { OPEN_DEMO, CLIENT_SIGN_UP, DOORS, FOOTER_LINKS } from '@/lib/public-site/skeleton-words'
import { PARTY_PAGES } from '@/lib/public-site/parties'
import { MODULES } from '@/lib/public-site/modules'
import { STEPS } from '@/lib/public-site/steps'
import { TOPICS } from '@/lib/public-site/docs/topics'
import { STEP_PAGES } from '@/lib/public-site/docs/process'
import { WHO_DOES_WHAT, REFERENCE, DOCS_HOME } from '@/lib/public-site/docs/index'

const ROOT = process.cwd()
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')

/**
 * The home page as a reader meets it: its own question and category, and
 * the skeleton it shares with every product page and party door
 * (2026-10-14) — the frame, the sign-up band, the security line.
 */
const HOME = ['src/app/page.tsx', 'src/lib/public-site/skeleton-words.ts', 'src/lib/public-site/skeleton.tsx'].map(read).join('\n')
const FRAME = read('src/lib/public-site/frame.tsx')
const CLOSE = read('src/lib/public-site/close-band.tsx')
const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

/**
 * The words on everything a reader presses, read out of the source files
 * that draw the public site: the text inside an anchor, a Link, a
 * counted link or a button, and the `label` a demo door is given.
 */
function buttonLabels(src: string): string[] {
  const out: string[] = []
  for (const m of src.matchAll(/<(?:a|Link|button|CountedLink)\b([^>]*)>\s*([^<]+?)\s*</g)) {
    // A link to the sign-up door may say so: the door exists since
    // 2026-10-08 (the password door), and the home page's "Sign up" is the
    // founder's own button (2026-10-14). Every other label is read.
    if (/href="\/signup"/.test(m[1])) continue
    const t = m[2].replace(/^\{['`]|['`]\}$/g, '').trim()
    if (/[A-Za-z]/.test(t)) out.push(t)
  }
  for (const m of src.matchAll(/\blabel="([^"]+)"/g)) out.push(m[1])
  return out
}

const SITE_SOURCES = [
  'src/app/page.tsx',
  'src/lib/public-site/frame.tsx',
  'src/lib/public-site/close-band.tsx',
  'src/lib/public-site/module-page.tsx',
  'src/lib/public-site/party-page.tsx',
  'src/lib/public-site/sub-page.tsx',
  'src/lib/public-site/skeleton.tsx',
  'src/lib/public-site/docs-page.tsx',
  'src/lib/public-site/company-page.tsx',
]

describe('One ladder, named once', () => {

  it('the ways forward are see it, then ask a person, in that order', () => {
    expect(WAYS_FORWARD).toEqual([SEE_IT, ASK_A_PERSON])
    // The founder's words for the demo button, from the menu he approved
    // on 2026-10-15; they replaced "Explore the Live Demo".
    expect(SEE_IT).toMatchObject({ t: 'See it working, no account', href: '/demo' })
    // The top of the contact page, never a section in its middle (2026-09-30).
    expect(ASK_A_PERSON).toMatchObject({ t: 'Ask a person', href: '/contact' })
    // The form the second rung leads to is really on the contact page.
    expect(CONTACT.blocks.find((b) => b.id === 'ask')).toBeDefined()
    expect(read('src/lib/public-site/company-page.tsx')).toContain("b.id === 'ask'")
  })

  it('no public page links to the audit, and the header is the logo, the Learn AI tab and Sign in, with Start free on the home page alone', () => {
    // The header: the logo and Sign in at every width since 2026-10-19,
    // when the menu icon and its sheet left (founder: "Even the menu has
    // very [little] value, it can be on the footer"). Sharath's ruling of
    // 2026-12-02 (ruling 2, record 152) supersedes "nothing else": one tab,
    // Learn AI, on every page. Still no menu, and no filled button but the
    // one a page passes: the home page passes Start free, no other page does.
    const whole = FRAME.slice(FRAME.indexOf('export function SiteHeader'), FRAME.indexOf('</header>'))
    // The home page's Start free is drawn only from what it passes; read the header without it.
    const header = whole.replace(/\{button && \([\s\S]*?\n {10}\)\}/, '')
    expect(whole).toContain('{button && (')
    expect(header).not.toContain('{button.t}')
    expect(header).toContain('<EtymeLogo')
    expect(header).toContain('href={HEADER.signIn.href}')
    // Decision 213 (item 5): Pricing and About joined the header on every page.
    expect(HEADER).toEqual({ signIn: { t: 'Sign in', href: '/login' }, learnAi: { t: 'Learn AI', href: '/learnai' }, pricing: { t: 'Pricing', href: '/pricing' }, about: { t: 'About', href: '/about' } })
    // Decision 213 (header additions): the one details element is the phone Menu, hidden from 760 wide.
    expect(header).not.toMatch(/aria-label=\{HEADER\.menu\}/)
    expect(header.match(/<details/g)).toHaveLength(1)
    expect(header).not.toContain('CountedLink')
    expect(header).not.toContain('bg-etyme-action')
    // One 44-pixel tap target for Sign in, at every width, and one shared
    // treatment for the tabs: no breakpoint hides Sign in or Learn AI.
    expect(FRAME).toMatch(/const TAP = '[^']*\bh-11\b/)
    expect(header.match(/\$\{TAP\}/g)).toHaveLength(1)
    expect(header).not.toMatch(/\b(?:sm|md|lg|xl):(?:hidden|flex|inline)\b/)
    expect(header).not.toContain('onHome')
    expect(frameButtons()).toEqual(['Sign in'])
    // What the sheet carried is on the footer: the demo, and About.
    expect(FOOTER_LINKS).toContainEqual({ t: 'Demo', href: SEE_IT.href })
    expect(FOOTER_LINKS).toContainEqual({ t: 'About', href: '/about' })

    // No link to the audit anywhere a public page draws: the header, the
    // sheet, the footer, the bands, and the data every page is built from.
    const audit = /\/census\b|GET_THE_AUDIT|SPEND_AUDIT|spend audit|free audit/i
    expect(everyFrameLink().filter((h) => h.startsWith('/census'))).toEqual([])
    expect([...frameCopy(), ...closeBandCopy()].filter((t) => audit.test(t))).toEqual([])
    const drawers = SITE_SOURCES
      .concat(['src/lib/public-site/nav.ts', 'src/lib/public-site/skeleton-words.ts', 'src/lib/public-site/sub-page.tsx'])
    // Code only: a comment that records why the audit left is history, not a link.
    for (const f of drawers) expect(code(read(f)), f).not.toMatch(audit)
    const data = JSON.stringify([MODULES, PARTY_PAGES, STEPS, TOPICS, STEP_PAGES, WHO_DOES_WHAT, REFERENCE, DOCS_HOME, COMPANY_PAGES, DOORS, FOOTER_LINKS])
    expect(data).not.toMatch(audit)

    // The sign-up band has one button, Sign up — a door's own sign-up on a
    // door, the candidate's on the contractors' door.
    const band = HOME.slice(HOME.indexOf('export function SignUpBand'), HOME.indexOf('export function SecurityLine'))
    expect(band.match(/<a\b[^>]*className=\{PRIMARY_BUTTON\}/g)).toHaveLength(1)
    expect(band).not.toContain('CountedLink')
    // Decision 213 (round-4 audit item 3): the kind is filled from the door.
    expect(CLIENT_SIGN_UP).toEqual({ t: 'Sign up', href: '/signup?type=client' })
    // Since Item 0 (2026-12-03) the band's button is the grid's one filled pill.
    expect(HOME).toContain('export const PRIMARY_BUTTON = `${CTA_PRIMARY}')
    expect(read('src/lib/public-site/grid.ts')).toMatch(/export const CTA_PRIMARY =\s*'[^']*bg-etyme-action/)

    // /demo dropped the last link to it on 2026-10-14.
    expect(read('src/app/demo/page.tsx')).not.toMatch(/GET_THE_AUDIT|\/census/)
  })


  it('the header shows Learn AI linking to /learnai on every public page, signed out and signed in', () => {
    // The header reads no session: the same tab is drawn whoever reads it.
    const whole = FRAME.slice(FRAME.indexOf('export function SiteHeader'), FRAME.indexOf('</header>'))
    expect(whole).not.toMatch(/getServerSession|useSession|session/i)
    for (const props of [{}, { links: [{ t: 'Price', href: '#price' }] }, { button: { t: 'Start free', href: '/signup' } }]) {
      const html = renderToStaticMarkup(SiteHeader(props))
      expect(html).toMatch(/<a[^>]*href="\/learnai"[^>]*>Learn AI<\/a>/)
    }
    expect(everyFrameLink()).toContain('/learnai')
    expect(frameCopy()).toContain('Learn AI')
  })

  it('Learn AI in the header is drawn with the same treatment as the other header tabs, and stays on phones where the in-page links fold away', () => {
    const html = renderToStaticMarkup(SiteHeader({ links: [{ t: 'Price', href: '#price' }] }))
    const cls = (href: string) => (html.match(new RegExp(`<a[^>]*href="${href}"[^>]*class="([^"]*)"`)) ?? html.match(new RegExp(`<a[^>]*class="([^"]*)"[^>]*href="${href}"`)))![1]
    const tab = cls('#price').replace(/\s*max-\[759px\]:hidden/, '').trim()
    expect(cls('/learnai').trim()).toBe(tab)
    // Decision 213: on a phone the whole row folds into the Menu, Learn AI included, and the Menu holds it.
    expect(html).toMatch(/class="ml-auto flex items-center gap-x-1 max-\[759px\]:hidden" data-header-links=""/)
    const menu = html.slice(html.indexOf('data-header-menu=""'), html.indexOf('</details>'))
    expect(menu).toContain('href="/learnai"')
    expect(menu).toContain('href="#price"')
  })

  it('Learn AI is a tab, not a button: the header’s only button is still Sign in', () => {
    expect(frameButtons()).toEqual(['Sign in'])
    const html = renderToStaticMarkup(SiteHeader({}))
    const learn = html.match(/<a[^>]*href="\/learnai"[^>]*>/)![0]
    expect(learn).not.toMatch(/bg-etyme-action|data-header-button/)
  })
  it('every public page ends in the same ways forward: see it, ask a person; the home page in its own last call, Start free or an email to a person', () => {
    // The frame draws the close before the footer, with no switch to
    // leave it off, and every documentation and company page is drawn in
    // the frame.
    const frame = FRAME.slice(FRAME.indexOf('export function SiteFrame'))
    expect(frame.indexOf('<main>')).toBeLessThan(frame.indexOf('<CloseBand />'))
    expect(frame.indexOf('<CloseBand />')).toBeLessThan(frame.indexOf('<SiteFooter />'))
    expect(frame).not.toMatch(/close\??:\s*boolean/)
    for (const f of ['docs-page.tsx', 'company-page.tsx']) {
      const src = read(`src/lib/public-site/${f}`)
      // Decision 213 (item 6): the frame may carry a setting (/pricing drops the second ask band).
      expect(src, f).toMatch(/<SiteFrame[ >]/)
    }
    const framed = PUBLIC_PAGES.filter((p) => ['DOCS', 'COMPANY'].includes(p.kind))
    // Since 2026-10-15: the documentation home, five step pages, who does
    // what, two references and six record and recruiting pages, and the
    // three company pages.
    expect(framed.length).toBeGreaterThanOrEqual(18)
    // The home page, the four step pages and the four party doors end in
    // the sign-up band instead (2026-10-14): the demo under the product,
    // Sign up, and a person through Contact in the footer.
    expect(HOME).not.toContain('<CloseBand')
    for (const f of ['src/lib/public-site/sub-page.tsx', 'src/lib/public-site/module-page.tsx']) {
      expect(read(f), f).not.toContain('<CloseBand')
      expect(read(f), f).toContain('<SignUpBand')
    }
    // The home page ends since the founder's brief of 2026-11-13 in its
    // own last call: Start free to the sign-up, and a person by email.
    expect(HOME).toContain('href={START_FREE.href}')
    expect(HOME).toContain('{START_FREE.t}</a>')
    expect(HOME).toContain('{ t: START.talk, href: `mailto:${START.address}` }')
    expect(HOME).toContain("{ t: 'Contact', href: '/contact' }")
    // And the component draws the two rungs, in order, from the funnel.
    const see = CLOSE.indexOf('{`${SEE_IT.t} →`}')
    const ask = CLOSE.indexOf('{ask.t}')
    expect(see).toBeGreaterThan(-1)
    expect(see).toBeLessThan(ask)
    // Decision 213 (item 1): no filled button in the close; the violet fill is the primary buy button's alone.
    expect(CLOSE).not.toMatch(/bg-etyme-action\b(?!\/)/)
  })

  it('the census page is deleted with its form: no file draws the census address, and no public page registers it', () => {
    // Kept reachable for thirty days so a link already sent did not land
    // on a missing page (CLAUDE.md, 2026-10-14); it closed on November 13,
    // 2026 and its files are gone, so the address shows the ordinary
    // not-found page.
    expect(existsSync(join(process.cwd(), 'src/app/census'))).toBe(false)
    expect(existsSync(join(process.cwd(), 'src/lib/census-copy.ts'))).toBe(false)
    expect(PUBLIC_PAGES.find((p) => p.route === '/census')).toBeUndefined()
    // The funnel no longer carries the audit's constant for anybody to draw.
    expect(code(read('src/lib/public-site/funnel.ts'))).not.toMatch(/GET_THE_AUDIT|\/census/)
  })
})

describe('No button promises what the site cannot give', () => {

  it('no button promises an account the site cannot open, and the ones that may — Sign up, each door’s own, and the home page’s Start free — all open the sign-up door', () => {
    // Until 2026-10-08 the only way in was the demo, so no button anywhere
    // could promise a start, a trial, a sign-up or an account. The password
    // door opened that day, so one button may: the home page's "Sign up",
    // which goes to that door and nowhere else. Every other label is held
    // to the old rule.
    const labels = [
      ...frameButtons(),
      ...FOOTER_LINKS.map((l) => l.t),
      ...WAYS_FORWARD.map((w) => w.t),
      ...SITE_SOURCES.flatMap((f) => buttonLabels(read(f))),
      // The buttons the shared skeleton draws from data (2026-10-14): the
      // demo under the frame, which every door and tab draws too since
      // 2026-10-20, in place of its own label of 2026-10-19.
      OPEN_DEMO,
      // The home page's own buttons, constants since 2026-11-13, but Start
      // free, which goes to the sign-up door and is set aside below.
      // ASK.cta reads Start free since decision 213 (one ask in the same words) and is checked below with the others.
      HERO.seeRole, ROLES.link, ASK.cfoShow,
    ]
    expect(labels.length, 'the guard reads real buttons').toBeGreaterThan(20)
    expect(labels).toContain('See it working, no account')
    expect(labels).toContain('Open the demo, no account')
    const promised = promisesAnAccount(labels)
    expect(promised, promised.join('\n')).toEqual([])
    // The ones that may, and the door they open, which is real: the
    // client's "Sign up" and each door's own sign-up, a tab's own included
    // (the Solopreneur tab's, 2026-10-16), every one to /signup.
    // Since the founder's brief of 2026-11-13 the home page's Start free
    // is one of them: in the header, the hero and the last call, to /signup,
    // the page "Create your account" opens.
    expect(promisesAnAccount([START_FREE.t])).toHaveLength(1)
    // The home page's other sign-up buttons are Start free's own kind: each one is a link to the same /signup (home-page.test.ts).
    expect([ROLES.cta, ASK.cta, GUARANTEE.cta, PRICE.button].every((t) => promisesAnAccount([t]).length <= 1)).toBe(true)
    expect(HOME).toContain('<SiteHeader button={START_FREE} links={HOME_NAV} />')
    for (const s of [CLIENT_SIGN_UP, START_FREE, ...PARTY_PAGES.flatMap((p) => [p.signUp, ...(p.tabs ?? []).flatMap((t) => (t.signUp ? [t.signUp] : []))])]) expect(s.href.startsWith('/signup'), s.t).toBe(true)
    expect(existsSync(join(ROOT, 'src/app/(auth)/signup/page.tsx'))).toBe(true)
    expect(existsSync(join(ROOT, 'src/app/api/auth/password'))).toBe(true)
  })

  it('catches the button the marketing thread shipped, and the ways it would come back', () => {
    for (const label of ['Start free', 'Start free →', 'Sign up', 'Create your account', 'Get started',
      'Start your free trial', 'Try Etyme free', 'Register', 'Join now']) {
      expect(promisesAnAccount([label]), label).toHaveLength(1)
    }
  })

  it('lets a door say what it leads to, and lets a page say nobody needs an account', () => {
    expect(promisesAnAccount([
      'See it working, no account', 'Explore the Live Demo', 'Get a Free Contractor Spend Audit', 'Free audit', 'Ask a person', 'Sign in',
      'Open the example program', 'No card. No sign-up.', 'No card and no sign-up.', 'Ask for your census',
    ])).toEqual([])
  })

  it('says no card and no sign-up as two short sentences, the same way everywhere it is said', () => {
    // A buyer-side review, 2026-09-27: "No card and no sign-up." became
    // "No card. No sign-up." everywhere. Every page's close says it; the
    // home page says it on its one demo button, "Open the demo, no
    // account", since 2026-10-14.
    expect(SEE_IT.d).toContain('No card. No sign-up.')
    expect(CLOSE_BAND.cards.see).toContain('No card. No sign-up.')
    expect(HOME).toContain('Open the demo, no account')
    const said = [...SITE_SOURCES.map(read), read('src/lib/public-site/funnel.ts'), read('src/lib/public-site/leads.ts')]
      .map((src) => copyFrom(src).join(' ')).join(' ')
    expect(said).not.toMatch(/no card and no sign-up/i)
  })

  it('the line about the price says free for 60 days and names no edition (decision 210), with no other number, and the menu leads to what is settled', () => {
    // "What is settled →" read as a riddle, and "None set yet. Free for
    // the first five firms →" was a row of the home page's close until
    // 2026-10-14. The founder's page says it in four words in the sign-up
    // band; the paragraph on About that says what is settled was on every
    // menu sheet's small row from 2026-10-15, and is on every footer since
    // the sheet left on 2026-10-19.
    expect(HOME).toContain('Free for 60 days.')
    expect(HOME).not.toContain('What is settled →')
    expect(priceClaims(copyFrom(HOME).join(' '))).toEqual([])
    expect(FOOTER_LINKS).toContainEqual({ t: 'About', href: '/about' })
    expect(FRAME).toContain('links.map')
  })

  it('nothing on the site promises an answer faster than a person can give it', () => {
    // The header said "Your numbers back in 24 hours" for a day while the
    // census page promised five working days. The census is gone, and no
    // promise of speed came back in its place.
    const everywhere = [...frameCopy(), ...closeBandCopy(), ...WAYS_FORWARD.map((w) => w.d)].join(' ')
    expect(everywhere).not.toMatch(/24 hours|ten minutes|same day|within an hour|five working days/i)
  })
})

describe('The close band and the header are held to the same rules as every page', () => {

  const said = [...closeBandCopy(), ...WAYS_FORWARD.map((w) => w.d), ...frameCopy()]
  const text = said.join(' ')

  it('the close band names the category, sells nobody’s people, says nothing about a bench either way, and does not lead with AI', () => {
    const rules = check({ hero: [CLOSE_BAND.heading, CLOSE_BAND.cards.see], body: said }).map((f) => f.rule)
    expect(rules).not.toContain('neutrality')
    expect(rules).not.toContain('claims-no-stake')
    expect(rules).not.toContain('never-lead-with-ai')
    expect(rules).not.toContain('horizontal-not-vertical')
    expect(rules).not.toContain('names-a-real-company')
  })

  it('the close band and the header carry no price, no company, no comparison and nothing aimed at a supplier', () => {
    expect(priceClaims(text)).toEqual([])
    expect(namedCompanies(text)).toEqual([])
    expect(sizesAgainstIncumbents(text)).toEqual([])
    expect(readsAsAimedAtSuppliers(text)).toEqual([])
    // The program office is offered on a page, once, by the page itself;
    // a band on every page never offers it, or every page would.
    expect(offersTheProgramOffice(text)).toEqual([])
  })

  it('the close band’s headline is a sentence with a verb, and every line in it is short enough to read once', () => {
    expect(withoutVerb([CLOSE_BAND.heading])).toEqual([])
    expect(said.flatMap((t) => longSentences(t, 30))).toEqual([])
    expect(headlinesFrom(CLOSE)).toEqual([])
  })
})
