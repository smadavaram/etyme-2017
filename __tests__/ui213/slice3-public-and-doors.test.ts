import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'fs'

const read = (p: string) => readFileSync(p, 'utf8')

describe('decision 213, slice 3: public pages and tenant doors', () => {
  it('a field on a tenant door draws its edge in the muted ink, never the divider color', () => {
    expect(read('src/app/site/[slug]/door.css')).toMatch(/\.door input,\.door textarea,\.door select\{border-color:var\(--muted\)!important/)
    expect(read('src/app/site/[slug]/layouts.css')).toMatch(/\.tsite input,\.tsite textarea,\.tsite select\{border-color:var\(--k-muted\)!important/)
  })

  it('every text field in the app meets 3:1 at its edge through the shared edge token', () => {
    const css = read('src/app/globals.css')
    expect(css).toMatch(/--edge:#86827A/)
    expect(css).toMatch(/textarea:not\(:focus\) \{\s*border-color: var\(--edge\);/)
  })

  it('the second link on each start door is at least 44 pixels tall', () => {
    expect(read('src/app/(site)/get-started/page.tsx')).toMatch(/inline-flex min-h-11 items-center text-\[13\.5px\][^"]*">\{d\.secondary\.t\}/)
  })

  it('every start door asks Start free, and the page says the free line once', () => {
    const doors = read('src/lib/public-site/start-doors.ts')
    expect(doors.match(/t: 'Start free'/g)?.length).toBe(4)
    expect(doors).toMatch(/free: 'Free for 60 days\. No card, no contract\.'/)
  })

  it('the home page links to the three ways to start', () => {
    expect(read('src/app/page.tsx')).toMatch(/href="\/get-started"/)
  })

  it('a tenant address with no door says the site is not set up yet, on every door path', () => {
    for (const p of ['src/app/site/[slug]/not-found.tsx', 'src/app/portal/[slug]/not-found.tsx', 'src/app/learn/not-found.tsx', 'src/app/pods/not-found.tsx']) {
      expect(existsSync(p)).toBe(true)
      expect(read(p)).toMatch(/NOT_SET_UP_SAYS/)
    }
  })

  it('the door header with its one filled ask stays on screen after a scroll', () => {
    expect(read('src/app/site/door-kit.tsx')).toMatch(/<header className="nav sticky"/)
    expect(read('src/app/site/[slug]/door.css')).toMatch(/\.d-bar\{position:sticky;top:0/)
  })

  it('the sign-in, sign-up and demo pages name themselves in the tab', () => {
    expect(read('src/app/demo/page.tsx')).toMatch(/metadata = \{ title: 'Demo' \}/)
    expect(read('src/app/(auth)/login/layout.tsx')).toMatch(/title: 'Sign in'/)
    expect(read('src/app/(auth)/signup/page.tsx')).toMatch(/title: 'Sign up'/)
  })
})
