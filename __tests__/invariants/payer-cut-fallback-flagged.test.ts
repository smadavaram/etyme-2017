/**
 * Decision 209, answer 12: escalated to Sharath, not ruled. Where a payer's
 * cut cannot be priced to a split line's days, the check keeps falling back
 * to the whole week's hours exactly as before, and each case is flagged.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const match = readFileSync(join(process.cwd(), 'src/lib/invoice-match.ts'), 'utf8')
const onSpan = match.slice(match.indexOf('const hoursOnSpan'), match.indexOf('const hoursOnSpan') + 900)

describe('the payer-cut whole-week fallback is left as it is and flagged for Sharath', () => {
  it('a cut that cannot be priced to a split line’s days still reads the whole week’s hours', () => {
    expect(onSpan).toMatch(/return priced\?\.hours \?\? r\.hours/)
  })
  it('each time the fallback is taken the case is put on the record for Sharath', () => {
    expect(onSpan).toMatch(/if \(!priced\) fellBack\?\.push\(/)
    expect(match).toMatch(/if \(fellBack\.length > 0\) await flagCutFallbacks\(fellBack\)/)
  })
})
