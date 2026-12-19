import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { subtitleStaysALine } from '@/components/ui/surface'

describe('the clarity pass on every page head (decision 213)', () => {
  it('a short subheading of eight words or fewer stays as the one line under the heading', () => {
    expect(subtitleStaysALine('Contract lines that name you.')).toBe(true)
  })
  it('an explainer paragraph moves behind the "?" beside the heading, never above the table', () => {
    expect(subtitleStaysALine('Each person files her own week, and the client signs it before anybody bills a single hour of it.')).toBe(false)
  })
  it('a subtitle that is not plain words (links, figures) moves behind the "?" too', () => {
    expect(subtitleStaysALine({} as never)).toBe(false)
  })
  it('the page head draws the shared HelpTip for the explainer', () => {
    const src = readFileSync('src/components/ui/surface.tsx', 'utf8')
    expect(src).toMatch(/<HelpTip/)
  })
  it('the "?" button is at least 24 by 24 pixels', () => {
    expect(readFileSync('src/components/help-tip.tsx', 'utf8')).toMatch(/h-6 w-6/)
  })
})
