import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'

// Decision 213: no prose above a table. A section's explainer moves behind the
// one shared "?" (HelpTip), it is not deleted. These seven sat as a paragraph
// between a heading and the list or table it explains.
const MOVED: Array<[string, string]> = [
  ['alumni/page.tsx', 'Institutional memory at {clientName}'],
  ['ap/receipts.tsx', 'What your suppliers sent. Each is checked against the order'],
  ['bench/bench-profit.tsx', 'days on the bench cost, against the margin earned'],
  ['bench/our-bench.tsx', 'managers and HR, never a client. HR is told of every step.'],
  ['my-work/commissions/page.tsx', 'What each commission set for you earned this month'],
  ['program/page.tsx', 'Timesheets, expenses, and signatures across every vendor in one queue'],
  ['program/team/page.tsx', 'HR reads the job; Procurement reads suppliers and rate.'],
  ['compliance/page.tsx', 'The same check the start button runs.'],
  ['compliance/page.tsx', 'Lapsed cover, and a firm the state no longer says may trade'],
  ['companies/page.tsx', 'These, not how much a supplier discloses, are how a supplier is judged.'],
]

const read = (f: string) => readFileSync(join(process.cwd(), 'src/app/dashboard', f), 'utf8')

describe('section explainers sit behind the "?", round 5', () => {
  for (const [file, words] of MOVED) {
    it(`${file}: the explainer is kept, inside the "?" and not a paragraph above the data`, () => {
      const src = read(file)
      const at = src.indexOf(words)
      expect(at, 'the sentence is kept, not deleted').toBeGreaterThan(-1)
      const open = src.lastIndexOf('<HelpTip', at)
      const close = src.lastIndexOf('</HelpTip>', at)
      expect(open, 'opened by a HelpTip').toBeGreaterThan(-1)
      expect(open > close, 'not closed again before the sentence').toBe(true)
      expect(src).toContain("import { HelpTip } from '@/components/help-tip'")
    })
  }

  it('no screen prints a spec section number like "Addendum D §D.3.3" as words a reader sees', () => {
    const src = read('companies/page.tsx')
    // Comments may cite the addendum; JSX text may not.
    const shown = src.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    expect(shown).not.toMatch(/Addendum [A-Z] §/)
  })
})
