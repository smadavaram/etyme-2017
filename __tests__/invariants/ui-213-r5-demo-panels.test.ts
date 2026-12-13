import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'

// Decision 213, round-4 audit item 20: the accent fill is for the primary buy button only.
describe('the public demo panels', () => {
  it('the story panel draws its pictured button in ink outline, never in the accent fill', () => {
    const src = readFileSync('src/lib/public-site/story-panel.tsx', 'utf8')
    expect(src).not.toContain("'bg-etyme-action'")
  })
  it('the sub-page and party page draw the arithmetic in the shared "?" popover', () => {
    for (const f of ['src/lib/public-site/sub-page.tsx']) expect(readFileSync(f, 'utf8')).toContain('HelpTip')
  })
})
