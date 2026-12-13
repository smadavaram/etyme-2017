import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { globSync } from 'glob'
import ts from 'typescript'

// Decision 213, round-5 defect: placeholder-only inputs and pages with no h1.
// A field must have a name a screen reader says: inside a <label> (or a
// component that draws one around it), an aria-label, aria-labelledby, or an
// id that a htmlFor points at. Grey hint text alone disappears once the
// person types, and a screen reader does not read it as the field's name.
const WRAPS = new Set(['label', 'Labelled'])
const SKIP_TYPES = new Set(['hidden', 'checkbox', 'radio', 'submit', 'file', 'button'])

function unnamedFields(file: string): string[] {
  const src = readFileSync(file, 'utf8')
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const out: string[] = []
  const visit = (n: ts.Node) => {
    if (ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) {
      const tag = n.tagName.getText()
      if (tag === 'input' || tag === 'textarea' || tag === 'select') {
        const attrs: Record<string, string> = {}
        let spread = false
        for (const a of n.attributes.properties) {
          if (ts.isJsxSpreadAttribute(a)) spread = true
          else attrs[a.name.getText()] = a.initializer ? a.initializer.getText() : 'true'
        }
        const type = (attrs.type ?? '').replace(/["'{}]/g, '')
        let ok = spread || SKIP_TYPES.has(type) || 'aria-label' in attrs || 'aria-labelledby' in attrs || 'aria-hidden' in attrs || 'title' in attrs
        for (let p: ts.Node | undefined = n.parent; !ok && p; p = p.parent) {
          if (ts.isJsxElement(p) && WRAPS.has(p.openingElement.tagName.getText())) ok = true
        }
        if (!ok && attrs.id) ok = attrs.id.startsWith('{') || src.includes(`htmlFor=${attrs.id}`)
        if (!ok) out.push(`${file}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1} <${tag}>`)
      }
    }
    ts.forEachChild(n, visit)
  }
  visit(sf)
  return out
}

describe('every field has a name a screen reader says', () => {
  it('no input, text box or menu anywhere relies on its placeholder alone', () => {
    const bad = globSync('src/**/*.tsx').flatMap(unnamedFields)
    expect(bad).toEqual([])
  })
  it('a field inside Field with no shared props still carries its own name', () => {
    // Field's label points at an id that a raw <textarea> or <select> does not take.
    expect(readFileSync('src/app/dashboard/companies/page.tsx', 'utf8')).toContain('aria-label={`What you want from ${name}`}')
    expect(readFileSync('src/app/dashboard/founder/page.tsx', 'utf8')).toContain('aria-label="Where you start"')
  })
})

describe('every page has one h1, even when it refuses', () => {
  for (const [f, t] of [['training', 'Trainings'], ['proposals', 'Proposals'], ['pods', 'Project teams']] as const) {
    it(`${f}: the refusal is drawn under a "${t}" heading`, () => {
      expect(readFileSync(`src/app/dashboard/${f}/page.tsx`, 'utf8')).toContain(`<PageHead title="${t}" /><RefusedState`)
    })
  }
})
