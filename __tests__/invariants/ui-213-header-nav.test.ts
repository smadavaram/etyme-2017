/**
 * Decision 213, header additions (2026-12-11): the one public header folds its
 * links into a menu on a phone, stays at the top on every public page (no
 * wrapper clips it), the "On this page" strip is section links that never
 * scroll sideways, and the not-found page carries the header and the footer.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { SiteHeader } from '@/lib/public-site/frame'

const read = (f: string) => readFileSync(f, 'utf8')
const hrefs = (html: string) => [...html.matchAll(/<a [^>]*href="([^"]*)"/g)].map((m) => m[1])
const plain = renderToStaticMarkup(createElement(SiteHeader))
// r3 defect 10 (decision 213 item 5): Pricing once; Price stays in the home page's own strip.
const NAV = ['/#desks', '/#ask', '/pricing', '/about', '/learnai']

describe('the public header on a phone (decision 213)', () => {
  it('a phone reads a Menu button that holds the same links as the wide header', () => {
    const menu = plain.slice(plain.indexOf('data-header-menu=""'))
    expect(menu).toContain('>Menu<')
    expect(hrefs(menu.slice(0, menu.indexOf('</details>')))).toEqual(NAV)
  })

  it('the wide row of links is hidden on a phone and the menu is hidden from 760 wide', () => {
    const row = plain.slice(plain.indexOf('data-header-links=""') - 200, plain.indexOf('data-header-links=""'))
    expect(row).toContain('max-[759px]:hidden')
    expect(plain.slice(plain.indexOf('<details'), plain.indexOf('data-header-menu=""') + 40)).toContain('min-[760px]:hidden')
  })

  it('the menu opens without JavaScript, as a details element', () => {
    expect(plain).toMatch(/<details[^>]*data-header-menu=""/)
  })
})

describe('the header stays at the top on every public page (decision 213)', () => {
  const wrappers = [
    'src/app/page.tsx', 'src/lib/public-site/module-page.tsx', 'src/lib/public-site/sub-page.tsx',
    'src/app/(site)/learnai/page.tsx', 'src/app/(site)/get-started/page.tsx', 'src/app/legal/document.tsx',
    'src/app/legal/census-document.tsx', 'src/app/(auth)/door-frame.tsx', 'src/app/demo/page.tsx',
    'src/lib/public-site/token-page-frame.tsx', 'src/app/not-found.tsx',
  ]
  it('no wrapper around the header hides overflow, which would stop it sticking', () => {
    for (const f of wrappers) {
      const src = read(f)
      const at = src.indexOf('<SiteHeader')
      expect(at, f).toBeGreaterThan(-1)
      expect(src.slice(Math.max(0, at - 300), at), f).not.toMatch(/overflow-(x-)?hidden|overflow-x-auto/)
    }
  })
})

describe('the "On this page" strip (decision 213)', () => {
  const page = read('src/app/page.tsx')
  const bar = page.slice(page.indexOf('aria-label="On this page"'), page.indexOf('</nav>', page.indexOf('aria-label="On this page"')))
  it('wraps onto a second line on a phone and never scrolls sideways', () => {
    expect(bar).not.toContain('overflow-x-auto')
    expect(bar).toContain('flex-wrap')
  })
  it('reads as section links, not as a row of buttons', () => {
    expect(bar).not.toContain('rounded-full border')
    expect(bar).toContain('underline')
  })
})

describe('the not-found page (decision 213)', () => {
  it('carries the one public header and the footer', () => {
    const src = read('src/app/not-found.tsx')
    expect(src).toContain('<SiteHeader />')
    expect(src).toContain('<FooterRow />')
  })
})
