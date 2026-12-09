import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync, existsSync } from 'fs'
import { join, relative } from 'path'
import { isConsumerDomain } from '@/lib/company-domains'
import { classifyEmail } from '@/lib/onboarding'
import { companyDomain } from '@/lib/supplier-list'

/**
 * The ERP rule, one master record per fact (audit and duplication sweep,
 * 2026-12-09). Each fact below had two or more definitions that could
 * disagree; each now has one, and these lines fail if a second comes back.
 */
const ROOT = join(__dirname, '..', '..')
const SRC = join(ROOT, 'src')
function files(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) files(p, out)
    else if (/\.(ts|tsx)$/.test(n)) out.push(p)
  }
  return out
}
const ALL = files(SRC).map((p) => ({ path: relative(ROOT, p).split('\\').join('/'), text: readFileSync(p, 'utf8') }))
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8')
const where = (test: (t: string) => boolean) => ALL.filter((f) => test(f.text)).map((f) => f.path)

describe('one price book', () => {
  it('no file but the adopted price book writes down a seat or contractor price', () => {
    expect(where((t) => /\bPRICES\s*=|starterUnitCents|starterPlatformFeeCents|enterpriseUnitCents/.test(t))).toEqual([])
    expect(where((t) => /seatCentsPerMonth\s*:\s*\d/.test(t))).toEqual(['src/lib/money/pricing-flow.ts'])
  })
  it('the Plan & billing statement reads the same price book as the billing module', () => {
    expect(read('src/lib/money/tenant-statement.ts')).toContain("from '@/lib/money/pricing-flow'")
    expect(read('src/lib/money/statement-document.ts')).toContain("from './pricing-flow'")
    expect(read('src/lib/money/billing-module.ts')).toContain("from './pricing-flow'")
  })
})

describe('one reader for pay dates', () => {
  it('a pay day is moved off a day nobody works by one function, defined once', () => {
    expect(where((t) => /function movedOff\(/.test(t))).toEqual(['src/lib/pay-dates.ts'])
  })
  it('Settings reads its pay period and day-off rule through the door the Payroll page reads', () => {
    const s = read('src/lib/payroll-settings.ts')
    expect(s).toContain('companyPayPeriods(')
    expect(s).toContain('periodFor(')
    expect(s).not.toMatch(/loadCompanyHolidays|payPeriodHolding\(|policyFrom\(/)
  })
  it('every caller that looks up a written period by day passes the company’s current schedule', () => {
    for (const f of ALL) {
      for (const m of f.text.matchAll(/storedHolding\(([^)]*)\)/g)) {
        if (/export function/.test(f.text.slice(Math.max(0, m.index! - 20), m.index!))) continue
        expect(m[1].split(',').length, `${f.path}: storedHolding(${m[1]})`).toBe(3)
      }
    }
  })
})

describe('one list of consumer email providers', () => {
  it('only lib/company-domains lists consumer providers', () => {
    expect(where((t) => /'gmail\.com'/.test(t) && /'yahoo\.com'/.test(t))).toEqual(['src/lib/company-domains.ts'])
    expect(where((t) => /EXCLUDED_DOMAINS|isExcludedDomain|CONSUMER_DOMAINS\s*=/.test(t))).toEqual([])
  })
  it('a live.com, googlemail.com, ymail.com or pm.me person is a candidate at sign-up, sign-in and the supplier import alike', () => {
    for (const d of ['live.com', 'googlemail.com', 'ymail.com', 'pm.me', 'facebook.com', 'yahoo.co.in']) {
      expect(isConsumerDomain(d), d).toBe(true)
      expect(classifyEmail(`priya@${d}`), d).toBe('CONSUMER')
      expect(companyDomain(`priya@${d}`), d).toBeNull()
    }
  })
})

describe('one staff list', () => {
  it('staff is read from ETYME_STAFF_EMAILS in one place only', () => {
    expect(where((t) => /env\.ETYME_STAFF_EMAILS/.test(t))).toEqual(['src/lib/alerts.ts'])
  })
  it('no check admits a whole etyme.com domain as staff', () => {
    expect(where((t) => /domains:\s*\[\s*'etyme\.com'\s*\]/.test(t))).toEqual([])
  })
})

describe('shared documents', () => {
  it('the link each shared document carries opens a page that exists', () => {
    expect(read('src/app/api/shared/[token]/route.ts')).toContain('/api/shared/${token}/document/${i.id}')
    expect(existsSync(join(ROOT, 'src/app/api/shared/[token]/document/[id]/route.ts'))).toBe(true)
  })
  it('opening a shared document writes the read on the person’s own record', () => {
    const r = read('src/app/api/shared/[token]/document/[id]/route.ts')
    expect(r).toContain('recordAccess(')
    expect(r.indexOf('recordAccess(')).toBeLessThan(r.indexOf('new NextResponse(new Uint8Array'))
  })
})
