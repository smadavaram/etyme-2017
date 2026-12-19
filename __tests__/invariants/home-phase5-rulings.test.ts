/**
 * Pax's Phase 5 rulings of 2026-12-02 on the home page and /learnai:
 * one filled action per section, text that reads at 4.5:1 in brand
 * colors, footer links tall enough to tap, headings in order for a
 * screen reader, and no firm's name on the public course title.
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import LandingPage from '@/app/page'
import { LearnSection } from '@/lib/public-site/learn-section'
import { HomeFooter } from '@/lib/public-site/frame'
import { FOOTER_LINKS } from '@/lib/public-site/skeleton-words'
import { contrastRatio, MIN_TEXT_CONTRAST } from '@/lib/public-site/contrast'
import { publicCourseTitle, syllabusOf, syllabusText } from '@/lib/public-site/syllabus'
import { course } from '@/lib/training/courses/index'
import { GET as syllabus } from '@/app/(site)/learnai/syllabus/route'
import { ROLES, ASK, GUARANTEE } from '@/lib/public-site/home-page-words'

vi.mock('@/lib/public-site/home-learnai-live', async () => {
  const { HomeLearnAI } = await import('@/lib/public-site/home-learnai')
  const { createElement: h } = await import('react')
  return { LiveHomeLearnAI: () => h(HomeLearnAI, { entry: null }) }
})
vi.mock('@vercel/analytics/react', () => ({ Analytics: () => null }))

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const HTML = renderToStaticMarkup(createElement(LandingPage))
const anchorFor = (label: string) => HTML.match(new RegExp(`<a[^>]*>${label}</a>`))?.[0] ?? ''
const CSS = read('src/lib/public-site/learn-section.module.css')

describe('One filled action per section on the home page', () => {
  it('every mid-page ask reads "Start free", the one ask in the same words (decision 213), and is a plain link, never a filled button', () => {
    for (const label of [ROLES.cta, ASK.cta, GUARANTEE.cta]) expect(label).toBe('Start free')
    const plain = HTML.match(/<a[^>]*underline[^>]*>Start free<\/a>/g) ?? []
    expect(plain.length).toBeGreaterThanOrEqual(3)
    for (const a of plain) expect(a).not.toMatch(/bg-etyme-action|rounded-full/)
  })

  it('every link to /signup on the home page reads "Start free" (decision 213)', () => {
    const toSignup = [...HTML.matchAll(/<a[^>]*href="\/signup"[^>]*>([^<]*)<\/a>/g)].map((m) => m[1])
    expect(toSignup.length).toBeGreaterThan(0)
    for (const t of toSignup) expect(t).toBe('Start free')
  })

  it('the compliance-check form sends with an outline button, not a text link (decision 213)', () => {
    const form = read('src/lib/public-site/compliance-check-form.tsx')
    expect(form).toMatch(/type="submit"[^>]*className=\{OUTLINE\}/)
  })

  it('"Start free" stays filled in the hero and the closing panel, where it is the section’s one primary', () => {
    const filled = HTML.match(/<a[^>]*bg-etyme-action [^>]*>Start free<\/a>/g) ?? []
    expect(filled.length).toBeGreaterThanOrEqual(2)
  })
})

describe('Text on the home page and /learnai reads at 4.5:1 in brand colors', () => {
  it('the footer’s address and support line is muted, not faint, and reads at 4.5:1 on the canvas', () => {
    const f = renderToStaticMarkup(createElement(HomeFooter, { links: FOOTER_LINKS }))
    const line = f.match(/<p class="[^"]*font-mono[^"]*"/)![0]
    expect(line).toContain('text-etyme-muted')
    expect(line).not.toContain('text-etyme-faint')
    expect(contrastRatio('#6B6862', '#F0EEE6')!).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
  })

  it('the "Learn AI" eyebrow is muted, not faint, and reads at 4.5:1', () => {
    expect(CSS).toMatch(/\.eyebrow \{[^}]*color: var\(--muted\)/)
    expect(contrastRatio('#6B6862', '#F0EEE6')!).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
  })

  it('"Course complete" is the brand’s verified green, which reads at 4.5:1 on its card', () => {
    expect(CSS).toMatch(/--verified: #4F6F52/)
    expect(CSS).toMatch(/\.badge \.done \{[^}]*color: var\(--verified\)/)
    expect(contrastRatio('#4F6F52', '#EDF1ED')!).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
  })
})

describe('Tile numbers read at 4.5:1 once the path reaches them', () => {
  it('a lit tile’s number is violet on the violet wash, and every tile number is at least muted, never faint', () => {
    expect(CSS).toMatch(/\.on \.n \{ color: var\(--violet-p\); \}/)
    expect(contrastRatio('#4421D6', '#EDE9FF')!).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
    expect(CSS).toMatch(/\.n \{[^}]*color: var\(--muted\)/)
    expect(contrastRatio('#6B6862', '#FFFFFF')!).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
  })
})

describe('Footer links are tall enough to tap', () => {
  it('every footer link is at least 24px tall', () => {
    const f = renderToStaticMarkup(createElement(HomeFooter, { links: FOOTER_LINKS }))
    const links = f.match(/<a [^>]*>/g)!
    expect(links.length).toBe(FOOTER_LINKS.length + 1)
    for (const a of links) expect(a).toContain('min-h-6')
  })
})

describe('A screen reader meets the headings in order', () => {
  it('on /learnai, where the section heading is the page’s h1, no h3 comes before the first h2', () => {
    const h = renderToStaticMarkup(createElement(LearnSection, { headingLevel: 'h1', cta: { label: 'Go', href: '#x' } }))
    const levels = [...h.matchAll(/<h([1-6])/g)].map((m) => Number(m[1]))
    expect(levels[0]).toBe(1)
    for (let i = 1; i < levels.length; i++) expect(levels[i] - levels[i - 1]).toBeLessThanOrEqual(1)
  })

  it('on the home page the tiles stay one level under the section’s h2', () => {
    const h = renderToStaticMarkup(createElement(LearnSection, { cta: { label: 'Go', href: '#x' } }))
    expect(h).toMatch(/<h2/)
    expect(h).not.toMatch(/<h[14]/)
  })

  it('no chat door tile with a state label is left on the home page to be read run together (decision 210 removed them)', () => {
    const text = HTML.replace(/<[^>]+>/g, '')
    expect(text).not.toMatch(/Microsoft Teams|Google Chat|WhatsApp/)
    expect(HTML).not.toMatch(/<h4/)
  })
})

describe('A public page never names a firm in the course title', () => {
  it('the public course title is the generic title, without a firm’s onboarding label', () => {
    expect(publicCourseTitle('Working in the AI era — Tapin onboarding')).toBe('Working in the AI era')
    expect(publicCourseTitle('Working in the AI era')).toBe('Working in the AI era')
  })

  it('the syllabus download does not say "Tapin onboarding", or Tapin at all', async () => {
    const file = await syllabus().text()
    expect(file).not.toMatch(/Tapin/)
    expect(syllabusText(syllabusOf(course()))).not.toMatch(/Tapin/)
    expect(file.split('\n')[0]).toBe('# Working in the AI era')
  })

  it('the home page does not say "Tapin onboarding"', () => {
    expect(HTML).not.toMatch(/Tapin onboarding/)
  })
})

describe('the hero free line (decision 213)', () => {
  it('is a check-marked line sized to its text, not a bordered box that reads as an input', () => {
    const line = HTML.match(/<p data-offer=""[^>]*>/)?.[0] ?? ''
    expect(line).toContain('inline-flex')
    expect(line).not.toMatch(/border|w-full|max-w-\[620px\]/)
  })
})
