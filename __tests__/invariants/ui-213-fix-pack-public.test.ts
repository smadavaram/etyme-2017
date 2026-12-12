import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'fs'
import { join } from 'path'
import { HERO, ASK, PAIN, ROLES, PREVIEW } from '@/lib/public-site/home-page-words'
import { homeSample } from '@/lib/public-site/home-sample'
import { START_DOORS, START_WORDS } from '@/lib/public-site/start-doors'
import { showsSteps } from '@/lib/setup-steps'
import { NOT_SET_UP_SAYS } from '@/lib/public-site/not-set-up'
import { PUBLIC_SITE_HOME } from '@/lib/public-site/public-site-url'
import { contrastRatio } from '@/lib/public-site/contrast'

const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

/** Decision 213, the fix pack of 2026-12-12: each defect the audit named, as the sentence it fixes. */
describe('decision 213 fix pack: public pages, sign-in and tenant doors', () => {
  it('an Owner with setup unfinished signs in to the work; the steps open only from the greeting line', () => {
    const base = { startedAt: new Date(), finishedAt: null, mayRun: true, owed: 4 }
    expect(showsSteps({ ...base, followedLinkBack: false })).toBe(false)
    expect(showsSteps({ ...base, followedLinkBack: true })).toBe(true)
  })

  it('the Ask section says demo once, on its badge: the panel line names the company only and the CFO view does not repeat it', () => {
    const s = homeSample()
    expect(s.context).toBe(s.company)
    expect(ASK.cfoNote).not.toMatch(/not a customer/i)
  })

  it('the Ask and Proof sections lead with badges, and the proof figure says what it measures', () => {
    const page = src('src/app/page.tsx')
    expect(page).not.toContain('lead={ASK.lead}')
    expect(page).not.toContain('lead={GUARANTEE.sub}')
    expect(page.indexOf('ASK.cues.map')).toBeLessThan(page.indexOf('{ASK.lead}'))
    expect(page).toContain('{PREVIEW.spendLabel}')
    expect(PREVIEW.spendLabel).toMatch(/this month/)
  })

  it('the three price cards carry one border and each its own Start free', () => {
    const plans = src('src/lib/public-site/home-plans.tsx')
    expect(plans).not.toContain('border-2 border-etyme-ink')
    expect(plans).toMatch(/data-plan-ask="".*>Start free</)
  })

  it('/get-started is linked from the home page, each door asks Start free, and the free line is said', () => {
    expect(src('src/app/page.tsx')).toContain('href="/get-started"')
    expect(START_DOORS.every((d) => d.primary.t === 'Start free')).toBe(true)
    expect(START_WORDS.free).toBe(HERO.offer)
  })

  it('/pricing opens on a filled Start free, and /about and /security end on one', () => {
    const view = src('src/lib/public-site/company-page.tsx')
    expect(view).toContain("primary={p.route === '/pricing' ? START_FREE : undefined}")
    expect(view).toContain("['/about', '/security']")
  })

  it('a demo supplier row opens by a 44-pixel button, and a refusal is announced', () => {
    const picker = src('src/app/demo/desk-picker.tsx')
    expect(picker).toContain('<p role="alert"')
    expect(picker).not.toContain("'Open →'")
    expect(picker).not.toMatch(/className="text-\[13px\] font-medium text-etyme-action transition-opacity/)
  })

  it('a text field edge meets 3:1 on the canvas, the surface and a card, and the course search placeholder is the muted token', () => {
    const css = src('src/app/globals.css')
    const edge = /--edge:(#[0-9A-Fa-f]{6})/.exec(css)![1]
    for (const bg of ['#F0EEE6', '#FBFAF7', '#FFFFFF']) expect(contrastRatio(edge, bg)!).toBeGreaterThanOrEqual(3)
    expect(css).toContain('border-color: var(--edge)')
    expect(src('src/lib/public-site/learn-directory.module.css')).toContain('.search input::placeholder { color: #6B6862; }')
  })

  it('stand-alone links on the step pages, docs, door panels and sign-in are 44-pixel targets', () => {
    expect(src('src/app/globals.css')).toMatch(/\.tap, a\[data-powered-by\] \{\s*display: inline-flex;\s*min-height: 44px;/)
    for (const f of ['src/lib/public-site/module-page.tsx', 'src/lib/public-site/docs-page.tsx', 'src/lib/public-site/corvane-map-view.tsx', 'src/lib/public-site/sub-page.tsx', 'src/app/(auth)/login/page.tsx']) {
      expect(src(f)).toMatch(/className=["{`]+tap /)
    }
  })

  it('the header row shrinks under 340 pixels so a 320-pixel screen never scrolls sideways', () => {
    expect(src('src/lib/public-site/frame.tsx')).toContain('max-[339px]:px-2')
  })

  it('the hero subhead says what the headline does not, the record line is said once, and the idioms are gone', () => {
    expect(HERO.sub).not.toMatch(/one record/i)
    expect(PAIN.fix).toBe('Etyme is one record for every contractor, supplier, timesheet and invoice.')
    const words = [ROLES.lead, ...ROLES.cards.map((c) => c.p), ASK.lead].join(' ')
    for (const idiom of ['feel the mess', 'off the side', 'hallway']) expect(words).not.toContain(idiom)
  })

  it('the email chip breaks after the @, and Back to etyme.com stays on the build being tested', () => {
    expect(src('src/app/(auth)/door-frame.tsx')).toContain('<wbr />')
    expect(PUBLIC_SITE_HOME).toBe('/')
    expect(src('src/app/(auth)/login/page.tsx')).toContain('href={PUBLIC_SITE_HOME} data-back-to-site')
  })

  it('the demo, sign-in, sign-up, reset and company sign-in pages each name themselves in the title', () => {
    expect(src('src/app/demo/page.tsx')).toContain("export const metadata = { title: 'Demo' }")
    expect(src('src/app/(auth)/login/layout.tsx')).toContain("title: 'Sign in'")
    expect(src('src/app/(auth)/signup/page.tsx')).toContain("title: 'Sign up'")
    expect(src('src/app/(auth)/reset/page.tsx')).toMatch(/export const metadata = \{ title: '.+' \}/)
    expect(src('src/app/(auth)/sso/page.tsx')).toMatch(/export const metadata = \{ title: '.+' \}/)
  })

  it("a tenant door's header stays on screen with its one ask, and an empty shelf is one line", () => {
    expect(src('src/app/site/[slug]/door.css')).toMatch(/\.d-bar\{position:sticky;top:0/)
    expect(src('src/app/site/[slug]/door-view.tsx')).toContain('data-bar-ask=""')
    expect(src('src/app/site/door-kit.tsx')).toContain('className="nav sticky"')
    expect(src('src/app/site/[slug]/site-view.tsx')).not.toContain('max-w-xl text-[14px] leading-relaxed text-etyme-muted">{line}')
  })

  it("a door address with no door answers 'This site is not set up yet.' on /site, /portal, /learn and /pods", () => {
    for (const d of ['src/app/site', 'src/app/portal', 'src/app/learn', 'src/app/pods']) {
      expect(existsSync(join(process.cwd(), d, 'not-found.tsx'))).toBe(true)
      expect(src(`${d}/not-found.tsx`)).toContain('NOT_SET_UP_SAYS')
    }
    expect(NOT_SET_UP_SAYS).toBe('This site is not set up yet.')
  })
})
