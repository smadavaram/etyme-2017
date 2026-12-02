import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { benchPolicyLink, BENCH_POLICY_HREF } from '@/app/dashboard/bench/bench-policy-link'

const at = (roleName: string | null, over: Partial<{ companyKind: string | null; consultantSeat: boolean }> = {}) => ({
  companyName: 'Northwind Staffing', companyKind: 'VENDOR', roleName, consultantSeat: false, ...over,
}) as Parameters<typeof benchPolicyLink>[0]

describe('the Bench page links to the bench policy in Settings, for the seats that set it', () => {
  it('the owner, an admin and finance at a bench firm are shown the Bench policy link', () => {
    for (const r of ['Owner', 'Admin', 'Finance']) {
      expect(benchPolicyLink(at(r))).toEqual({ href: BENCH_POLICY_HREF, label: 'Bench policy' })
    }
  })
  it('a recruiter, who works the bench but does not set its policy, is not shown the link', () => {
    expect(benchPolicyLink(at('Recruiter'))).toBeNull()
  })
  it('a worker signed in on her own seat is never shown the bench policy link', () => {
    expect(benchPolicyLink(at('Owner', { consultantSeat: true }))).toBeNull()
  })
  it('a client, which carries nobody between projects, is never shown the bench policy link', () => {
    expect(benchPolicyLink(at('Owner', { companyKind: 'CLIENT' }))).toBeNull()
  })
  it('the bench policy link opens the Bench pay settings page at its existing address', () => {
    expect(BENCH_POLICY_HREF).toBe('/dashboard/settings/bench-pay')
  })
  it('the Bench page draws the link behind the same gate the bench pay routes refuse by', () => {
    const page = readFileSync(join(__dirname, '../../src/app/dashboard/bench/page.tsx'), 'utf8')
    expect(page).toMatch(/\{turnsHolidays && \(\s*<Link href=\{BENCH_POLICY_HREF/)
    expect(page).toMatch(/const turnsHolidays = mayChangeBenchPay\(/)
  })
})
