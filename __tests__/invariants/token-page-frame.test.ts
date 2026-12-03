import { describe, it, expect, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

/**
 * Item 0, 2026-12-03: the footer's one row can be drawn without page
 * analytics (for the sign-in pages), and the signed-out one-time-link pages
 * share one frame on the one public grid.
 */
vi.mock('@vercel/analytics/react', () => ({ Analytics: () => createElement('i', { 'data-analytics': '' }) }))

import { FooterRow, SiteFooter } from '@/lib/public-site/frame'
import { TokenPageFrame } from '@/lib/public-site/token-page-frame'
import { FOOTER_LINKS } from '@/lib/public-site/skeleton-words'

const html = (el: any) => renderToStaticMarkup(el)

describe('the footer row and the footer', () => {
  it('the footer row draws every footer link and no page analytics', () => {
    const out = html(createElement(FooterRow))
    for (const l of FOOTER_LINKS) expect(out).toContain(`href="${l.href}"`)
    expect(out).not.toContain('data-analytics')
  })

  it('the public footer is the same row with page analytics', () => {
    const out = html(createElement(SiteFooter))
    expect(out).toContain('data-analytics')
    expect(out).toContain(html(createElement(FooterRow)))
  })
})

describe('the frame for a one-time-link page', () => {
  it('draws the logo, one section on the grid, and the heading on the grid line', () => {
    const out = html(createElement(TokenPageFrame, { heading: 'Answer the question' }))
    expect(out.match(/data-public-section=/g)).toHaveLength(1)
    expect(out).toMatch(/<h1[^>]*data-grid-heading=""/)
    expect(out).toContain('aria-label="Etyme — home"')
  })

  it('draws at most one filled action, in the grid action row', () => {
    const out = html(createElement(TokenPageFrame, { heading: 'Welcome', primary: { t: 'Open your page', href: '/x' } }))
    expect(out.match(/bg-etyme-action/g)).toHaveLength(1)
    expect(out).toContain('data-grid-cta=""')
    expect(html(createElement(TokenPageFrame, { heading: 'Welcome' }))).not.toContain('bg-etyme-action')
  })

  it('carries no page analytics, because the address is somebody\'s own link', () => {
    expect(html(createElement(TokenPageFrame, { heading: 'Welcome' }))).not.toContain('data-analytics')
  })
})
