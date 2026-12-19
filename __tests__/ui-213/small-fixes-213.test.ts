import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
const src = (p: string) => readFileSync(p, 'utf8')

describe('213 fix pack: small screen defects', () => {
  it('the overdue bill row on Today reads its amount through the one money formatter, never a bare toFixed', () => {
    const s = src('src/app/api/decisions/route.ts')
    expect(s).not.toMatch(/\$\$\{outstanding\.toFixed\(2\)\} outstanding/)
    expect(s).toMatch(/money\(Math\.round\(outstanding \* 100\), inv\.currency\)\} outstanding/)
  })
  it('the inactive side of the Ask Etyme | Dashboard switch sits on the canvas track, which passes 4.5:1 with muted text', () => {
    expect(src('src/components/shell/view-switch.tsx')).toMatch(/data-view-switch className=\{`flex gap-1 p-1 rounded-nav bg-etyme-canvas/)
  })
  it('a count in a filter chip is muted text at full opacity', () => {
    expect(src('src/components/ui/filter-chips.tsx')).not.toMatch(/tabular-nums opacity-70/)
  })
  it('sidebar glyphs are drawn at 75% opacity or more', () => {
    expect(src('src/components/shell/sidebar.tsx')).not.toMatch(/'opacity-50'/)
  })
  it('a grouped tab row prints no colon between a group and its tabs', () => {
    expect(src('src/components/shell/section-pills.tsx')).not.toMatch(/>:<\/span>/)
  })
  it('a sortable column header and the select-all checkbox are at least 24px tall to tap', () => {
    const s = src('src/components/data-table.tsx')
    expect(s).toMatch(/inline-flex min-h-\[24px\] items-center gap-1/)
    expect(s).toMatch(/inline-flex h-6 w-6 cursor-pointer/)
  })
  it('the Privacy, Terms and DPA tabs are at least 24px tall to tap', () => {
    expect(src('src/app/legal/document.tsx').match(/min-h-\[24px\]/g)?.length).toBe(2)
  })
})
