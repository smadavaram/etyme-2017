import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import resolveConfig from 'tailwindcss/resolveConfig'
import config from '../../tailwind.config'

function lum(hex: string) {
  const c = hex.replace('#', '').match(/../g)!.map((h) => parseInt(h, 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
function ratio(a: string, b: string) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
const full = resolveConfig(config as never) as unknown as { theme: { textColor: { etyme: Record<string, string> } } }
const text = full.theme.textColor.etyme
const css = readFileSync('src/app/globals.css', 'utf8')

describe('small text reads at WCAG AA on every ground (decision 213)', () => {
  it('the faint token, used as text, reads at 4.5:1 or better on canvas, surface and white', () => {
    for (const ground of ['#F0EEE6', '#FBFAF7', '#FFFFFF']) expect(ratio(text.faint, ground)).toBeGreaterThanOrEqual(4.5)
  })
  it('attention, used as text, reads at 4.5:1 or better on white, surface and its own wash', () => {
    for (const ground of ['#FFFFFF', '#FBFAF7', '#F7EDE6']) expect(ratio(text.attention, ground)).toBeGreaterThanOrEqual(4.5)
  })
  it('no shared text class (eyebrow, stat label, table header) pairs the faint token with small type', () => {
    for (const cls of ['.eyebrow', '.stat-label', '.data-table th']) {
      const block = css.slice(css.indexOf(`${cls} {`), css.indexOf('}', css.indexOf(`${cls} {`)))
      expect(block, cls).not.toContain('var(--color-faint)')
    }
  })
  it('the attention chip draws its words in the darker attention text color', () => {
    expect(css).toMatch(/\.chip--attention \{[^}]*color: var\(--color-attention-text\)/)
  })
  it('ink on the sunk ground reads at 4.5:1 or better, where muted does not', () => {
    expect(ratio('#1F1E1D', '#E7E4DA')).toBeGreaterThanOrEqual(4.5)
    expect(ratio('#6B6862', '#E7E4DA')).toBeLessThan(4.5)
  })
})
