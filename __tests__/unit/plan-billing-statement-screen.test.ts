import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { menuFor } from '@/lib/nav-table'

/**
 * B3, decision 177: Settings › Company › Plan & billing shows each Etyme
 * invoice as its statement, data first. The screen reads the route's own
 * statements (lib/money/etyme-statement), never works a figure out again.
 */
const page = readFileSync(join(process.cwd(), 'src/app/dashboard/settings/billing/page.tsx'), 'utf8')
const route = readFileSync(join(process.cwd(), 'src/app/api/settings/billing/route.ts'), 'utf8')

describe('the Plan & billing statement screen', () => {
  it('reads the statements the billing route returns, and the route returns them', () => {
    expect(route).toMatch(/statements/)
    expect(page).toContain("fetch('/api/settings/billing')")
    expect(page).toMatch(/d\.statements/)
  })

  it('shows the amount due, the credits and the net from the statement, never a second sum', () => {
    expect(page).toContain('st.amountDueCents')
    expect(page).toContain('st.creditedCents')
    expect(page).toContain('st.netCents')
    expect(page).not.toMatch(/\.reduce\(/)
  })

  it('shows each statement’s status as a badge in the statement’s own words', () => {
    const tones = page.slice(page.indexOf('const BADGE_TONE'), page.indexOf('}', page.indexOf('const BADGE_TONE') + 80))
    for (const b of ['Paid', 'Credited in full', 'Due', 'Reported, waiting for Etyme']) expect(tones).toContain(b)
    expect(page).toMatch(/<Chip tone=\{BADGE_TONE\[st\.badge\]\}>/)
  })

  it('a statement that cannot be shown is a badge carrying the reason, not a figure', () => {
    expect(page).toMatch(/tone="danger" title=\{st\.says\}/)
  })

  it('opening the lines and paying are brand-kit icons with a label on hover', () => {
    expect(page).toMatch(/<IconAction icon=\{shown \? 'chevron-up' : 'eye'\}/)
    expect(page).toContain('<IconAction icon="payment" label="Pay invoice"')
  })

  it('a late line names the month it is late for', () => {
    expect(page).toContain('l.lateFor')
  })

  it('carries no paragraph above the table', () => {
    expect(page).not.toMatch(/<p[\s>]/)
  })

  it('is on the menu of an Owner and of Finance, and never of an Admin', () => {
    const has = (role: string) => JSON.stringify(menuFor('VENDOR', false, { roleName: role, permissions: ['invoices.read', 'settings.manage'] } as any)).includes('/dashboard/settings/billing')
    expect(has('Owner')).toBe(true)
    expect(has('Finance')).toBe(true)
    expect(has('Admin')).toBe(false)
  })
})

describe('the Plan & billing “to pay” count (duplication sweep #13)', () => {
  it('counts what is still unpaid by the one billing-status reader, so a reported invoice still counts until Etyme confirms it', () => {
    expect(page).toContain("from '@/lib/money/billing-status'")
    expect(page).toMatch(/invoiceToPay\(i\.status, /)
    expect(page).not.toMatch(/status === 'ISSUED'/)
    expect(page).toMatch(/status: 'ISSUED' \| 'REPORTED' \| 'PAID'/)
  })

  it('an invoice credited in full, with nothing due, is not counted as to pay: the count reads the statement’s amount due', () => {
    expect(page).toMatch(/invoices\.filter\(\(i, n\) => invoiceToPay\(i\.status, amountDueOf\(d\.statements\?\.\[n\]\)\)\)/)
    expect(page).not.toMatch(/invoiceStillUnpaid\(/)
  })
})
