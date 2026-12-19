import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { switcherEntries, switcherOpens } from '@/components/shell/workspace-switcher'
import { bellHref, bellLabel, ACTIVITY_HREF } from '@/components/shell/activity-bell'
import { switchLandsOn, FIRM_SWITCH_HREF } from '@/components/session-provider'
import { sidebarPropsFrom } from '@/components/shell/sidebar-props'
import { invitedTabLabel } from '@/app/dashboard/bench/invited-tab'
import { ASK_ETYME_HREF, type HatLine } from '@/lib/nav-table'

const read = (p: string) => readFileSync(p, 'utf8')
const hat = (label: string, current: boolean, contextId: string): HatLine => ({ hat: 'firm', contextId, label, current } as HatLine)

describe('the workspace switcher (decision 213)', () => {
  it('a person with two seats and a staff address sees three entries: both firms and Superadmin', () => {
    const entries = switcherEntries([hat('Tapin · Owner', true, 'c1'), hat('Tecwyn Inc. · Admin', false, 'c2')], true)
    expect(entries.map((e) => e.label)).toEqual(['Tapin · Owner', 'Tecwyn Inc. · Admin', 'Superadmin'])
    expect(switcherOpens(entries)).toBe(true)
  })
  it('a staff address with no firm seat still reaches Superadmin from the footer', () => {
    expect(switcherOpens(switcherEntries([], true))).toBe(true)
  })
  it('a person with one seat and no staff address gets a plain footer with nowhere else to go', () => {
    expect(switcherOpens(switcherEntries([hat('Tapin · Owner', true, 'c1')], false))).toBe(false)
  })
  it('the sidebar footer is the switcher, and the account menu keeps the same list', () => {
    expect(read('src/components/shell/sidebar.tsx')).toContain('<WorkspaceSwitcher')
    const sw = read('src/components/shell/workspace-switcher.tsx')
    expect(sw).toContain('<HatList')
    expect(sw).toContain('<SuperadminLine')
    expect(sw).toMatch(/aria-haspopup="menu"/)
    expect(read('src/components/shell/header.tsx')).toContain('<HatList')
  })
  it('a switch never detours through /setup: a firm seat lands on its workspace, the You hat on Ask Etyme', () => {
    expect(switchLandsOn({ hat: 'firm' })).toBe(FIRM_SWITCH_HREF)
    expect(FIRM_SWITCH_HREF).toBe('/dashboard')
    expect(switchLandsOn({ hat: 'you' } as never)).toBe(ASK_ETYME_HREF)
  })
  it('a staff address with no firm seat reads "Superadmin" in the footer, never "Consultant"', () => {
    const p = sidebarPropsFrom({ loading: false, company: null, contextType: 'CONSULTANT', isWorker: false, permissions: [], superadmin: true, person: { name: 'Walk Staff' } } as never)
    expect(p.companyLabel).toBe('Superadmin')
  })
})

describe('the bell and the one Activity surface (decision 213)', () => {
  // 213 fix pack: one control, one destination; the bell opens the decision queue for every seat.
  it('the bell opens the same decision queue for every seat, never the past-events log', () => {
    expect(bellHref(['governance.read'])).toBe(ASK_ETYME_HREF)
    expect(bellHref(['timesheets.read'])).toBe(ASK_ETYME_HREF)
    expect(bellHref(['governance.read'])).not.toBe(ACTIVITY_HREF)
  })
  it('the top bar + New is an outline button, so a page keeps its one filled action', () => {
    const h = read('src/components/shell/header.tsx')
    expect(h).toContain('border border-etyme-action text-etyme-action-press bg-etyme-raised')
  })
  it('the setup notice is not a banner above the page; it lives in the greeting', () => {
    expect(read('src/app/dashboard/layout.tsx')).not.toContain('<SetupReminder />')
  })
  it('no screen says vendor or requirement where a person reads it', () => {
    expect(read('src/app/dashboard/submissions/page.tsx')).not.toContain("'From vendor'")
    expect(read('src/app/dashboard/placements/[id]/page.tsx')).not.toContain('No requirement is recorded')
  })
  it('placeholders use the muted token for contrast', () => {
    expect(read('src/app/globals.css')).toMatch(/\.input::placeholder\s*\{[^}]*var\(--muted\)/)
  })
  // 213 round 4: the bell opens the decision queue, so its label names decisions, not Activity (record 130).
  it('the bell says its count of decisions to a screen reader, matching where it opens', () => {
    expect(bellLabel(3)).toBe('Decisions, 3 need you')
    expect(bellLabel(1)).toBe('Decisions, 1 needs you')
    expect(bellLabel(0)).toBe('Decisions, nothing needs you')
  })
  it('the top bar draws the bell, and the account button shows at every width', () => {
    const h = read('src/components/shell/header.tsx')
    expect(h).toContain('<ActivityBell')
    expect(h).toContain('className="block md:relative" ref={accountRef}')
  })
})

describe('the bench page: table first, invited list on its own tab (decision 213)', () => {
  const page = read('src/app/dashboard/bench/page.tsx')
  it('the invited tab reads "Invited · waiting (47)"', () => {
    expect(invitedTabLabel(47)).toBe('Invited · waiting (47)')
  })
  it('the invited list is drawn only on its tab, never above the bench table', () => {
    expect(page).toContain("scope === 'company' && invitedOpen && askedPeople.length > 0")
  })
  it('Bench Burn sits on Bench performance, not above the table', () => {
    expect(page).toContain('showProfit && burnData && burnData.benchSize > 0 && <BenchBurnPanel')
  })
  it('the letter block and partner needs come after the table', () => {
    expect(page.indexOf('<WhoIsAvailable')).toBeGreaterThan(page.indexOf('<ListSurface'))
  })
  it('the heading sentence is behind the "?"', () => {
    expect(page).toContain('<HelpTip label="About the bench">')
  })
})

describe('Today keeps one filled action per section (decision 213)', () => {
  it('only the first card in the queue is filled; the rest are outlined', () => {
    const rows = read('src/components/twin-conversation/decision-rows.tsx')
    expect(rows).toContain("const act = n === 0 ? 'btn-primary' : 'btn-secondary'")
    expect((rows.match(/btn-primary/g) ?? []).length).toBe(1)
    expect(read('src/app/dashboard/page.tsx')).not.toContain('btn-primary')
  })
})

describe('contracts and their orders (decision 213)', () => {
  it('an open contract shows no raw record id', () => {
    expect(read('src/app/dashboard/contracts/page.tsx')).not.toContain('contract.id.slice(0, 12)')
  })
  it('each order on a contract links to its page and writes its date in words', () => {
    const panel = read('src/app/dashboard/contracts/order-panel.tsx')
    expect(panel).toContain('href={`/dashboard/purchase-orders#order-${o.id}`}')
    expect(panel).toContain('formatDay(o.startDate)')
  })
  it('All orders shows a firm not on Etyme as a badge with its sentence behind the "?", and spaces the type from the number', () => {
    const po = read('src/app/dashboard/purchase-orders/page.tsx')
    expect(po).toContain('Not on Etyme')
    expect(po).not.toContain('<p className="text-[12px] text-etyme-muted mb-2">{po.offSystem}</p>')
    expect(po).toContain('id={`order-${po.id}`}')
  })
  it('a sample person reads as a badge, not a sentence', () => {
    expect(read('src/app/dashboard/conversations/sign-in-link.tsx')).toContain('Sample person')
  })
})

describe('Timesheets: the waiting-week notice is a chip with its count (decision 213)', () => {
  it('the weeks waiting for the client are a chip that opens, not a card above the table', () => {
    expect(read('src/app/dashboard/timesheets/page.tsx')).toContain('Waiting for the client · {waitingClient.length}')
  })
})

describe('Payroll’s link to Settings lands on the pay-day field (decision 213)', () => {
  it('a monthly schedule carries the first-pay-day anchor on its pay days', () => {
    expect(read('src/components/settings/payroll-panel.tsx')).toContain('<div id={FIRST_PAY_DAY_ID} className="grid')
  })
})
