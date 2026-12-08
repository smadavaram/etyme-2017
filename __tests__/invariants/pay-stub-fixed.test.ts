import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'

const ROOT = join(__dirname, '..', '..')
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(n) ? [p] : []
  })
}

describe('a pay stub is fixed once issued', () => {
  it('no code in the app updates, upserts or deletes a pay stub', () => {
    const offenders = files(join(ROOT, 'src')).filter((f) =>
      /payStub\s*\.\s*(update|updateMany|upsert|delete|deleteMany)\b/.test(readFileSync(f, 'utf8')))
    expect(offenders.map((f) => f.slice(ROOT.length + 1))).toEqual([])
  })

  it('the payroll page shows issued stubs with a badge and asks when final pay is due through an icon with its label', () => {
    const page = readFileSync(join(ROOT, 'src/app/dashboard/payroll/page.tsx'), 'utf8')
    const stubs = readFileSync(join(ROOT, 'src/app/dashboard/payroll/pay-stubs.tsx'), 'utf8')
    expect(page).toContain('<PayStubs />')
    expect(stubs).toContain("fetch(`/api/payroll/stubs")
    expect(stubs).toContain('/api/payroll/final-pay?buyContract=')
    expect(stubs).toMatch(/<IconAction icon="calendar" label="When is final pay due"/)
    expect(stubs).toMatch(/<Chip tone="verified"[^>]*>Issued<\/Chip>/)
  })

  it('the final pay route reads its deadline only from the confirmed rules and never states a number of days itself', () => {
    const route = readFileSync(join(ROOT, 'src/app/api/payroll/final-pay/route.ts'), 'utf8')
    expect(route).toContain('finalPayDeadline(')
    expect(route).not.toMatch(/\brules\s*:/)
    expect(route).not.toMatch(/CALENDAR_DAYS_AFTER/)
  })
})
