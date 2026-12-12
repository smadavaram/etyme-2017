import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { SUPPLIER_ASK_COPY } from '@/lib/public-site/firm-page'

const read = (f: string) => readFileSync(f, 'utf8')

describe('the supplier portal asks a supplier’s question (decision 213)', () => {
  it('asks "What do you supply?" with a supplier’s example, never a buyer’s', () => {
    expect(SUPPLIER_ASK_COPY.askLabel).toBe('What do you supply?')
    expect(SUPPLIER_ASK_COPY.askPlaceholder).not.toMatch(/need|from December|for six months/i)
    expect(read('src/app/portal/[slug]/page.tsx')).toContain('asSupplier />')
  })
  it('labels every field of the ask with a visible label, not a placeholder alone', () => {
    const ask = read('src/app/site/ask.tsx')
    for (const id of ['ask-email', 'ask-what', 'ask-name', 'ask-company']) expect(ask).toContain(`htmlFor="${id}"`)
    expect(ask).not.toContain('aria-label={copy.namePlaceholder}')
  })
  it('signed out, the book is a heading and one line, not a grey band holding a link', () => {
    const book = read('src/app/portal/[slug]/book-view.tsx')
    expect(book).toContain('data-section="book-signed-out" className="sec plain"')
  })
})

describe('the party door header on a phone (decision 213)', () => {
  it('folds the header links into a Menu below 860 wide, so none is lost', () => {
    expect(read('src/app/site/door-kit.tsx')).toContain('data-door-menu=""')
    const css = read('src/app/site/[slug]/layouts.css')
    expect(css).toMatch(/@media \(max-width:860px\)\{\.tsite \.phone-menu\{display:block/)
  })
  it('lets the firm’s name wrap on a phone instead of cutting it', () => {
    expect(read('src/app/site/[slug]/layouts.css')).toContain('.tsite .brand span{white-space:normal')
  })
})

describe('a firm’s own site reads as the firm (decision 213)', () => {
  it('says each skill once under a lane, never "Kubernetes / Kubernetes"', async () => {
    const { laneSkills } = await import('@/app/site/[slug]/door-view')
    expect(laneSkills({ name: 'Kubernetes', skills: ['Kubernetes', 'Helm'] })).toEqual(['Helm'])
  })
  it('says the role on each placement row in Latest, so the rows are not identical, and never the client', async () => {
    const { feedSays } = await import('@/lib/public-site/board')
    expect(feedSays('PLACEMENT_MADE', 'Data engineer')).toBe('A placement started: Data engineer')
    expect(read('src/lib/public-site.ts')).toContain("feedSays('PLACEMENT_MADE', c.requirement?.title ?? null)")
  })
  it('speaks of its credentials in the first person, "What we hold"', () => {
    expect(read('src/app/site/[slug]/site-view.tsx')).toContain("'What we hold'")
  })
  it('draws no "Talk to" heading without a control under it', () => {
    const door = read('src/app/site/[slug]/door-view.tsx')
    expect(door).toContain('<a href="#ask">Ask {m.name} a question</a>')
    expect(door).not.toContain('<p className="d-line">{site.does}</p>}</>)}')
  })
})

describe('the workspace switcher (decision 213)', () => {
  it('puts the role on its own line, so "Talvern Medical · Owner" never loses the role to a cut', () => {
    const src = read('src/components/shell/hat-list.tsx')
    expect(src).toContain('data-hat-role=""')
    expect(src).not.toContain('<span className="truncate">{line.label}</span>')
  })
})
