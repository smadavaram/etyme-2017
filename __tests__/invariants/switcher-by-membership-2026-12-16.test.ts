/**
 * The switcher is the person's own (Pax for Sharath, 2026-12-15): any owner,
 * admin or staff person who holds a seat at two or more firms switches
 * between them from one login, in one tap. Only the Superadmin line is
 * gated on Etyme's staff list. Each sentence fails if the switcher is
 * keyed to the staff list again.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { switcherEntries, switcherOpens } from '@/components/shell/workspace-switcher'
import { hatsFor } from '@/lib/nav-table'

const twoFirms = hatsFor({
  seats: [
    { contextId: 'c-tapin', companyName: 'Tapin', roleName: 'Owner', type: 'EMPLOYEE', companyKind: 'VENDOR' },
    { contextId: 'c-tecwyn', companyName: 'Tecwyn Inc.', roleName: 'Owner', type: 'EMPLOYEE', companyKind: 'VENDOR' },
  ],
  activeContextId: 'c-tapin', personName: 'Sharath M', isConsultant: false, youOffered: false, hat: 'firm',
})

describe('the switcher follows the person’s seats, not the staff list', () => {
  it('an owner at two firms, not on the staff list, gets the switcher with both firms and no Superadmin line', () => {
    const entries = switcherEntries(twoFirms, false)
    expect(entries.map((e) => e.label.split(' · ')[0])).toEqual(['Tapin', 'Tecwyn Inc.'])
    expect(entries.some((e) => e.label === 'Superadmin')).toBe(false)
    expect(switcherOpens(entries)).toBe(true)
  })
  it('one firm and no staff address: nothing to switch to, so it does not open', () => {
    expect(switcherOpens(switcherEntries(twoFirms.slice(0, 1).map((h) => ({ ...h, current: true })), false))).toBe(false)
  })
  it('the staff list adds only the Superadmin line', () => {
    const staff = switcherEntries(twoFirms, true)
    expect(staff.length).toBe(twoFirms.length + 1)
    expect(staff[staff.length - 1].label).toBe('Superadmin')
  })
  it('the switcher’s code never reads the staff list itself; the session’s superadmin flag decides one line', () => {
    const src = readFileSync(join(process.cwd(), 'src/components/shell/workspace-switcher.tsx'), 'utf8')
    expect(src).not.toMatch(/ETYME_STAFF_EMAILS|isStaff/)
  })
})
