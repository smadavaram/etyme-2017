import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'

// Pax, 2026-12-13: where she made her page public, the link shows and opens
// /c/<slug> from the candidate record and the bench. The card and the bench
// already drew it; the Candidates list showed only a "Public" chip.
const read = (f: string) => readFileSync(join(process.cwd(), f), 'utf8')

describe('the candidate public link opens her page', () => {
  it('on the Candidates list, a Public chip is the link to her page and does not open the row', () => {
    const src = read('src/app/dashboard/consultants/page.tsx')
    const at = src.indexOf('data-public-link-open')
    expect(at).toBeGreaterThan(-1)
    const tag = src.slice(src.lastIndexOf('<a', at), src.indexOf('>', src.indexOf('className=', at)))
    expect(tag).toContain('href={l.url}')
    expect(tag).toContain('e.stopPropagation()')
    expect(src.slice(src.lastIndexOf("if (l.state === 'PUBLIC' && l.url)", at), at)).toContain("l.state === 'PUBLIC' && l.url")
  })

  it('on her card, the public link is drawn with its address and Copy link', () => {
    const src = read('src/app/dashboard/consultants/page.tsx')
    expect(src).toMatch(/link\.state === 'PUBLIC' && link\.url && \(/)
    expect(src).toContain('<a href={link.url} target="_blank"')
  })

  it('on the bench, a row with her page carries a Public page link', () => {
    const src = read('src/app/dashboard/bench/page.tsx')
    expect(src).toMatch(/row\.publicPage && <a href=\{row\.publicPage\}/)
  })
})
