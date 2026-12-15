/**
 * Pax's screen validation of 2026-12-13: the defects found on the deployed
 * screens, each held by a sentence so it cannot come back.
 */
import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { companyPage } from '@/lib/public-site/company-page'
import { PRICING_OFFER } from '@/lib/public-site/pricing-words'

describe('Pax, 2026-12-13: the pricing free line', () => {
  it('/pricing says "Free for 60 days. No card, no contract." once, not once per tier card', () => {
    const { Page } = companyPage('/pricing')
    const html = renderToStaticMarkup(createElement(Page))
    expect(html.split(PRICING_OFFER).length - 1).toBe(1)
    expect(html.split('Free for 60 days').length - 1).toBe(1)
  })
})

describe('Pax, 2026-12-13: the accent is on the primary action only', () => {
  it('a section eyebrow on a public page is never drawn in the action color', async () => {
    const { TONES } = await import('@/lib/public-site/grid')
    for (const t of Object.values(TONES)) expect(t.eyebrow).not.toMatch(/etyme-action/)
  })

  it('a check mark on the home page is drawn in the verified green, as on /pricing, never in the action color', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const home = readFileSync(join(process.cwd(), 'src/app/page.tsx'), 'utf8')
    const marks = home.match(/<b aria-hidden="true" className="[^"]*">✓<\/b>/g) ?? []
    expect(marks.length).toBeGreaterThan(0)
    for (const m of marks) { expect(m).not.toMatch(/etyme-action/); expect(m).toContain('text-etyme-verified') }
  })
})

describe('Pax, 2026-12-13: the demo video slot', () => {
  it('the proof video slot is absent while there is no video, and never draws a frame without a poster', async () => {
    const { ProofVideo } = await import('@/lib/public-site/proof-video')
    expect(renderToStaticMarkup(createElement(ProofVideo))).toBe('')
    expect(ProofVideo({ src: '/walk.mp4', poster: null })).toBeNull()
    const on = renderToStaticMarkup(ProofVideo({ src: '/walk.mp4', poster: '/walk.png' })!)
    expect(on).toContain('poster="/walk.png"')
  })
})

describe('Pax, 2026-12-15: the home page keeps the accent for the buy button', () => {
  it('an ordinary link on the home page is ink, never the action color', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const home = readFileSync(join(process.cwd(), 'src/app/page.tsx'), 'utf8')
    const link = home.match(/^const LINK = '([^']*)'/m)?.[1] ?? ''
    expect(link).toContain('text-etyme-ink')
    expect(link).not.toMatch(/etyme-action/)
  })
})

describe('Pax, 2026-12-15: the returning sign-in button reads "Continue as <email>"', () => {
  it('the button says "Continue as", with a space before the address', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const login = readFileSync(join(process.cwd(), 'src/app/(auth)/login/page.tsx'), 'utf8')
    expect(login).toMatch(/\{CONTINUE\} as<\/span>\{' '\}/)
  })
})

describe('Pax, 2026-12-15: the firm dashboard', () => {
  const read = async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    return readFileSync(join(process.cwd(), 'src/app/dashboard/page.tsx'), 'utf8')
  }
  it('draws no explainer paragraph under the headline: the welcome line is behind the "?"', async () => {
    const page = await read()
    expect(page).not.toMatch(/<p[^>]*>\{queue\.welcome\}<\/p>/)
    expect(page).toMatch(/<HelpTip label="About Today">[\s\S]*queue\.welcome[\s\S]*<\/HelpTip>/)
  })
  it('has a Trainings door, where the firm has Trainings on and the seat may open it', async () => {
    const page = await read()
    expect(page).toContain('data-door="trainings"')
    expect(page).toContain('href="/dashboard/training"')
    expect(page).toMatch(/includes\('TRAIN_TO_BENCH'\) && mayOpen\('\/dashboard\/training', permissions\)/)
  })
})
