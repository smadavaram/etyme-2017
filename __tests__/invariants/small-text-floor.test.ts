import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'

// Decision 213, round-4 audit item 15 and round-5 defect (10–11 px labels):
// small text has a 12px floor, set once in the shared tokens.
function files(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) files(p, out)
    else if (p.endsWith('.tsx')) out.push(p)
  }
  return out
}

describe('the small-text floor', () => {
  it('no screen sets text smaller than 12px', () => {
    const bad = files('src').filter((f) => /text-\[(9|9\.5|10|10\.5|11|11\.5)px\]/.test(readFileSync(f, 'utf8')))
    expect(bad).toEqual([])
  })
  it('eyebrows, stat labels, pills and table headers are at least 12px, and badges 12px, in the shared tokens', () => {
    const css = readFileSync('src/app/globals.css', 'utf8')
    for (const cls of ['.eyebrow', '.lbl', '.stat-label', '.pill', '.data-table th']) {
      const block = css.slice(css.indexOf(`${cls} {`), css.indexOf('}', css.indexOf(`${cls} {`)))
      expect(block, cls).toMatch(/font-size: 1[2-9]px/)
    }
    const chip = css.slice(css.indexOf('.chip {'), css.indexOf('}', css.indexOf('.chip {')))
    expect(chip).toMatch(/font-size: 12px/)
  })
  it('the type scale in the Tailwind config has no size under 12px', () => {
    const cfg = readFileSync('tailwind.config.ts', 'utf8')
    for (const t of ['eyebrow', 'colhead', 'chip', 'label']) expect(cfg, t).toMatch(new RegExp(`'${t}':\\s*\\['12px'`))
  })
})
