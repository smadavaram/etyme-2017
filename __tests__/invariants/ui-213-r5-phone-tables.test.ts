import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { globSync } from 'glob'
import ts from 'typescript'

// Decision 213, round-5 defect: tables cut off on a phone. A table is wider
// than a 390px screen as soon as it has four columns of figures; without a box
// that scrolls sideways, its right-hand columns are simply not there.
// A table passes if it scrolls itself, sits in a box that scrolls, or is not
// drawn on a phone at all (hidden / block below sm, where cards stand in).
const SCROLLS = /overflow-x-auto|overflow-auto|overflow-x-scroll|overflow-scroll-x/
const PHONE_OFF = /\bhidden sm:table\b|\bblock\b.*\bsm:table\b|\blearn-pairs\b/
// The homepage hero's sample table is three short columns drawn by the lead's
// decision-219 work; it is checked there.
const LEFT_TO_ITS_OWNER = new Set(['src/app/page.tsx'])

function cutTables(file: string): string[] {
  const src = readFileSync(file, 'utf8')
  if (!src.includes('<table')) return []
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const cls = (o: ts.JsxOpeningElement) => {
    for (const a of o.attributes.properties) if (!ts.isJsxSpreadAttribute(a) && a.name.getText() === 'className') return a.initializer?.getText() ?? ''
    return ''
  }
  const out: string[] = []
  const visit = (n: ts.Node) => {
    if (ts.isJsxElement(n) && n.openingElement.tagName.getText() === 'table') {
      const own = cls(n.openingElement)
      let ok = SCROLLS.test(own) || PHONE_OFF.test(own)
      for (let p: ts.Node | undefined = n.parent, hops = 0; !ok && p && hops < 12; p = p.parent) {
        if (ts.isJsxElement(p)) { hops++; if (SCROLLS.test(cls(p.openingElement))) ok = true }
      }
      if (!ok) out.push(`${file}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`)
    }
    ts.forEachChild(n, visit)
  }
  visit(sf)
  return out
}

describe('tables on a phone', () => {
  it('every table scrolls sideways or is replaced by cards on a phone', () => {
    const bad = globSync('src/**/*.tsx').filter((f) => !LEFT_TO_ITS_OWNER.has(f)).flatMap(cutTables)
    expect(bad).toEqual([])
  })
  it('the shared sideways-scroll box exists', () => {
    expect(readFileSync('src/app/globals.css', 'utf8')).toMatch(/\.overflow-scroll-x \{\s*overflow-x: auto;/)
  })
})
