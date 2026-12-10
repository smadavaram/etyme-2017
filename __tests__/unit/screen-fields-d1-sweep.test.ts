import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * A screen is done only with a unit test for every field on it (owner's rule,
 * 2026-12-09). These are the signed-in screens whose paragraphs were shortened
 * in the D1 sweep (828254f8a). For every field on each of them, one sentence:
 * the field carries words a person reads (its own label, the label around it,
 * a label pointing at it, or the Field wrapper's label), and the screen reads
 * what is typed or chosen in it. A field added to one of these screens without
 * words, or left unwired, fails here by its line.
 */

const SCREENS = [
  'access/page.tsx', 'ap/page.tsx', 'ap/payment-run-file.tsx', 'ap/receipt-form.tsx', 'ap/receipts.tsx',
  'ar/page.tsx', 'bench/our-bench.tsx', 'companies/outreach/detection.tsx', 'companies/outreach/learning.tsx',
  'companies/outreach/page.tsx', 'compliance/page.tsx', 'consultants/page.tsx', 'contracts/order-panel.tsx',
  'contracts/record-placement-modal.tsx', 'conversations/ask-etyme.tsx', 'decisions/agents/page.tsx',
  'governance/page.tsx', 'identity/page.tsx', 'invoices/invoice-money.tsx', 'leads/page.tsx',
  'my-work/commissions/page.tsx', 'packets/page.tsx', 'payroll/page.tsx', 'people/page.tsx',
  'profitability/cut-table.tsx', 'program/agreements/page.tsx', 'program/budget/page.tsx', 'program/page.tsx',
  'program/seats/page.tsx', 'program/team/page.tsx', 'purchase-orders/page.tsx', 'requirements/[id]/matches.tsx',
  'requisitions/[id]/page.tsx', 'requisitions/chain.tsx', 'requisitions/page.tsx', 'submissions/[id]/terms/page.tsx',
  'submissions/confirmation-dialog.tsx',
]

type FieldTag = { line: number; tag: string; attrs: string; start: number }

/** Every input, select and textarea in a source file, with its attributes read brace by brace (an arrow's ">" never ends a tag). */
function fieldsIn(s: string): FieldTag[] {
  const out: FieldTag[] = []
  const re = /<(input|select|textarea|Input|Select|Textarea)\b/g
  let m: RegExpExecArray | null
  while ((m = re.exec(s))) {
    let i = m.index + m[0].length, depth = 0, q: string | null = null
    for (; i < s.length; i++) {
      const c = s[i]
      if (q) { if (c === q && s[i - 1] !== '\\') q = null; continue }
      if (depth > 0 && (c === '"' || c === "'" || c === '`')) { q = c; continue }
      if (depth === 0 && c === '"') { q = c; continue }
      if (c === '{') depth++
      else if (c === '}') depth--
      else if (c === '>' && depth === 0) break
    }
    out.push({ line: s.slice(0, m.index).split('\n').length, tag: m[1], attrs: s.slice(m.index + m[0].length, i), start: m.index })
  }
  return out
}

/** The words a person reads for this field, or null. */
function wordsFor(s: string, f: FieldTag): string | null {
  const a = f.attrs
  const own = a.match(/\baria-label=(?:"([^"]+)"|\{([^}]+)\})/) ?? a.match(/\blabel=(?:"([^"]+)"|\{([^}]+)\})/)
  if (own) return own[1] ?? own[2]
  if (/\baria-labelledby=/.test(a)) return 'labelled by another element'
  const id = a.match(/\bid=(?:"([^"]+)"|\{`([^`]+)`\})/)
  if (id && (s.includes(`htmlFor="${id[1] ?? ''}"`) || (id[2] && s.includes(`htmlFor={\`${id[2]}\`}`)))) return `label for ${id[1] ?? id[2]}`
  if (id && id[1] && new RegExp(`<Field[^>]*\\bid="${id[1]}"`).test(s)) return `Field for ${id[1]}`
  const before = s.slice(Math.max(0, f.start - 1500), f.start)
  const openLabel = before.lastIndexOf('<label'), closeLabel = before.lastIndexOf('</label>')
  if (openLabel > closeLabel) return 'the label around it'
  const openField = before.lastIndexOf('<Field'), closeField = before.lastIndexOf('</Field>')
  if (openField > closeField) {
    const lab = before.slice(openField).match(/\blabel=(?:"([^"]+)"|\{([^}]+)\})/)
    if (lab) return lab[1] ?? lab[2]
  }
  // A visible label printed just above the field, with no other field between them.
  const near = s.slice(Math.max(0, f.start - 700), f.start)
  const lastField = Math.max(...['<input', '<select', '<textarea', '<Input', '<Select', '<Textarea'].map((t) => near.lastIndexOf(t)))
  const sib = [...near.matchAll(/<(label|Lbl)\b[^>]*>([\s\S]*?)<\/\1>/g)].filter((x) => (x.index ?? 0) > lastField).pop()
  if (sib && sib[2].trim()) return `the label above it: ${sib[2].trim().replace(/\s+/g, ' ').slice(0, 60)}`
  return null
}

/** The screen reads what is typed: a change handler, a name a form reads, a ref, or a default the form submits. A bare value with no handler cannot be typed into, so it does not count. */
const wired = (f: FieldTag) => /\b(onChange|onInput|onBlur|name|ref|defaultValue|defaultChecked|readOnly)=/.test(f.attrs) || /type="hidden"/.test(f.attrs)

for (const screen of SCREENS) {
  const s = readFileSync(join(process.cwd(), 'src/app/dashboard', screen), 'utf8')
  const fields = fieldsIn(s).filter((f) => !/type="(hidden|submit|button)"/.test(f.attrs))
  describe(`every field on ${screen}, field by field`, () => {
    it('the screen still holds the fields this test counts', () => {
      expect(fields.length).toBeGreaterThan(0)
    })
    for (const f of fields) {
      const words = wordsFor(s, f)
      it(`the ${f.tag} on line ${f.line} carries words a person reads (${words ?? 'none'})`, () => {
        expect(words, `${screen}:${f.line} has no label, aria-label or Field label`).not.toBeNull()
      })
      it(`the ${f.tag} on line ${f.line} is read by the screen when a person types or chooses`, () => {
        expect(wired(f), `${screen}:${f.line} has no onChange, name, ref or value`).toBe(true)
      })
    }
  })
}
