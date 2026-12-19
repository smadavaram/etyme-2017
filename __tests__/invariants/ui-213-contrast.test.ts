import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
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

function tsxFiles(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) tsxFiles(p, out)
    else if (p.endsWith('.tsx')) out.push(p)
  }
  return out
}
const screens = tsxFiles('src').map((f) => ({ f, s: readFileSync(f, 'utf8') }))
const classStrings = (s: string) => s.match(/["'`][^"'`\n]*etyme-[^"'`\n]*["'`]/g) ?? []

describe('words on the sunk ground and status cues (decision 213, contrast and visual cues)', () => {
  it('no class string draws muted or faint words on the full sunk ground, where they read under 4.5:1', () => {
    const bad: string[] = []
    for (const { f, s } of screens) for (const c of classStrings(s)) {
      if (/(^|[\s"'`])bg-etyme-sunk(?![/\w-])/.test(c) && /(^|[\s"'`])text-etyme-(muted|faint)\b/.test(c)) bad.push(`${f}: ${c.slice(0, 90)}`)
    }
    expect(bad).toEqual([])
  })
  it('no mark is drawn in the border color: the crumb slash and the idle sort arrows read at 1.3:1 in it (UI defect R5, 2026-12-13)', () => {
    expect(ratio('#E3DFD5', '#FFFFFF')).toBeLessThan(3)
    expect(ratio(text.faint, '#FFFFFF')).toBeGreaterThanOrEqual(4.5)
    const bad = screens.filter(({ s }) => /(^|[\s"'`])text-etyme-rule\b/.test(s)).map(({ f }) => f)
    expect(bad).toEqual([])
    expect(readFileSync('src/components/shell/header.tsx', 'utf8')).toContain('<span aria-hidden="true" className="text-etyme-faint">/</span>')
  })
  it('no status word is drawn in a faded copy of its color (attention, verified, muted or faint at an opacity)', () => {
    const bad = screens.filter(({ s }) => /(^|[\s"'`])text-etyme-(attention|verified|muted|faint)\/\d+/.test(s)).map(({ f }) => f)
    expect(bad).toEqual([])
  })
  it('every status pill on a public panel carries its own icon, so it never rests on color alone', () => {
    expect(readFileSync('src/lib/public-site/story-panel.tsx', 'utf8')).toContain('<PillIcon tone={p.pill} />')
    const s = readFileSync('src/lib/public-site/pill-icon.tsx', 'utf8')
    expect(s).toContain('data-pill-icon')
    for (const tone of ['ok', 'wait', 'att', 'mute']) expect(s).toMatch(new RegExp(`PILL_ICON[\\s\\S]*\\b${tone}: <`))
  })
  it('the sign-in refusal and the late tag on a decision card each carry a warning icon beside the words', () => {
    for (const f of ['src/app/(auth)/sso/page.tsx', 'src/app/(auth)/sso/finish.tsx', 'src/app/dashboard/conversations/one-card.tsx']) {
      expect(readFileSync(f, 'utf8'), f).toContain('data-status-icon="attention"')
    }
  })
  it('a status chip on a role map carries the same icon, and the chosen seat tab is ink, keeping the one accent color for the buy button', () => {
    const s = readFileSync('src/lib/public-site/corvane-map-view.tsx', 'utf8')
    expect(s).toContain('<PillIcon tone={c.chip} />')
    expect(s).not.toContain('bg-etyme-action text-white')
  })
})
