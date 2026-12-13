import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { notePlacement } from '@/components/help-tip'
import { rolesShort } from '@/lib/one-person'
import { cardBlockHeight } from '@/app/dashboard/conversations/ask-etyme'

const read = (p: string) => readFileSync(p, 'utf8')

describe('213 round 4, slice 1: the first screen holds the work', () => {
  it('once somebody asks, the decision card folds to one strip with its buttons and is never clipped', () => {
    expect(cardBlockHeight(true)).toBe('max-h-none')
    const card = read('src/app/dashboard/conversations/one-card.tsx')
    expect(card).toContain('data-one-card-compact')
    expect(read('src/app/dashboard/conversations/ask-etyme.tsx')).toContain("compact={turns.some((t) => t.from === 'you')}")
  })
  it('on a phone a "Needs you" row puts its sentence on the full width and its buttons below', () => {
    expect(read('src/components/twin-conversation/decision-rows.tsx')).toContain('min-w-0 flex-1 basis-full sm:basis-0')
  })
  it('the "?" note opens inside a 390px screen even when the "?" sits at its right edge', () => {
    const p = notePlacement(350, 390)
    expect(p.left + p.width).toBeLessThanOrEqual(390 - 16)
    expect(p.left).toBeGreaterThanOrEqual(16)
    expect(notePlacement(20, 1440)).toEqual({ left: 20, width: 256 })
  })
  it('on a phone a stat tile is its number and label only, two to a row', () => {
    const s = read('src/components/ui/surface.tsx')
    expect(s).toContain('hidden text-[12px] leading-snug text-etyme-muted sm:block')
    expect(read('src/app/dashboard/payroll/page.tsx')).toContain('grid grid-cols-2 gap-3 sm:grid-cols-2 lg:grid-cols-4')
  })
  it('Rate history fills one Approve for the page; every other row’s Approve is plain', () => {
    expect(read('src/app/dashboard/rate-history/page.tsx')).toContain("className={i === 0 ? 'px-3 py-1.5 bg-etyme-action")
  })
  it('Receivables puts bills to send under the table, and Companies keeps its seven tiles on one row', () => {
    const ar = read('src/app/dashboard/ar/page.tsx')
    expect(ar.indexOf('<StatRow book={book} />')).toBeLessThan(ar.indexOf('To send · {data.toSend.length}'))
    expect(read('src/app/dashboard/companies/page.tsx')).toContain('grid grid-cols-2 gap-3 lg:grid-cols-7')
  })
  it('client Compliance and Agreements keep the table on the first screen', () => {
    const c = read('src/app/dashboard/compliance/page.tsx')
    expect(c.indexOf('{/* Tab content */}')).toBeLessThan(c.indexOf('Checks recorded on people and firms'))
    expect(read('src/app/dashboard/program/agreements/page.tsx')).toContain('queue.slice(0, 3)')
  })
  it('explainer paragraphs on Payables, Payroll, Profitability, Agents, the worker’s hours and Today’s billing tile sit behind the "?"', () => {
    expect(read('src/app/dashboard/ap/page.tsx')).toContain('<HelpTip label="About pay-when-paid">')
    expect(read('src/app/dashboard/payroll/page.tsx')).toContain('<HelpTip label="About reserves">')
    expect(read('src/app/dashboard/profitability/page.tsx')).toContain('<HelpTip label="About the detail">')
    expect(read('src/app/dashboard/decisions/agents/page.tsx')).toContain('<HelpTip label="About the switches">')
    expect(read('src/app/dashboard/my-work/page.tsx')).toContain('<HelpTip label="About filing hours">')
    expect(read('src/app/dashboard/page.tsx')).not.toContain('{note && <p className="text-[11px] text-etyme-faint mt-2">{note}</p>}')
  })
  it('a supplier card shows a count chip and one link, never a sentence beside its badge', () => {
    const s = read('src/app/dashboard/suppliers/page.tsx')
    expect(s).toContain('Get agreement signed')
    expect(s).not.toContain('<p className="mt-1 text-[12px] text-etyme-attention">{noAgreement(s)}</p>')
  })
  it('a candidate card shows one job and "+N more", and a firm named "Inc." never gets two periods', () => {
    expect(rolesShort(['Java developer', 'QA lead', 'Analyst'])).toBe('Java developer +2 more')
    expect(rolesShort(['Java developer'])).toBe('Java developer')
    expect(read('src/lib/one-person.ts')).toContain("vendorNames[0].replace(/\\.$/, '')")
  })
  it('the phone drawer keeps the account behind one initials row, so the whole menu shows', () => {
    const m = read('src/components/shell/mobile-nav.tsx')
    expect(m).toContain('data-account-drawer')
    expect(m).toContain('{shown && <div id="mobile-account">')
  })
})
