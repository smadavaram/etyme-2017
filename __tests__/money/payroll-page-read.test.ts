import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { draftsFrom, stubsFrom, payItemsFrom } from '@/lib/money/payroll-page-read'
import { DraftsList } from '@/app/dashboard/payroll/payroll-drafts'

const seededDrafts = {
  data: {
    label: 'Draft prepared by the payroll agent. Nothing is paid until a person runs payroll.',
    drafts: [{
      id: 'd1', period: 'Nov 15 – Nov 28, 2026', people: 1, totalGross: '$2,800.00',
      rows: [{ person: 'Anil Rao', hours: 40, overtimeHours: 0, grossPay: '$2,800.00', currency: 'USD', held: ['The week of Nov 22 is not accepted yet.'] }],
    }],
  },
}

describe('the payroll page reads every reply without crashing (walk D6)', () => {
  it('a drafts reply with no drafts list reads as no drafts, never a crash', () => {
    expect(draftsFrom({ data: { label: 'x' } })).toEqual({ label: 'x', drafts: [] })
  })

  it('a stored draft row with no held list reads as nothing held', () => {
    const read = draftsFrom({ data: { label: '', drafts: [{ id: 'd', rows: [{ person: 'A' }] }] } })
    expect(read?.drafts[0].rows[0].held).toEqual([])
  })

  it('a refusal, which carries no data, reads as nothing to draw', () => {
    expect(draftsFrom({ error: { message: 'Reading payroll needs payroll.read.' } })).toBeNull()
    expect(stubsFrom({ error: { message: 'no' } })).toBeNull()
    expect(stubsFrom(null)).toBeNull()
  })

  it('a stubs reply with no periods or stubs reads as empty lists and no totals', () => {
    expect(stubsFrom({ data: { period: null } })).toEqual({ period: null, periods: [], stubs: [], totals: {} })
  })

  it('a pay item with no weeks listed reads with an empty list of weeks, so the Client column can be drawn', () => {
    const items = payItemsFrom<{ timesheets: unknown[] }>({ data: { payItems: [{ id: 'p1' }] } })
    expect(items[0].timesheets).toEqual([])
    expect(payItemsFrom({ data: {} })).toEqual([])
  })

  it('the drafts section draws nothing on the empty world', () => {
    expect(renderToStaticMarkup(createElement(DraftsList, { label: '', drafts: [] }))).toBe('')
  })

  it('the drafts section draws the person, the hours, the gross and each held week on seeded data', () => {
    const read = draftsFrom(seededDrafts)!
    const html = renderToStaticMarkup(createElement(DraftsList, read))
    expect(html).toContain('Anil Rao')
    expect(html).toContain('40 hours, $2,800.00')
    expect(html).toContain('The week of Nov 22 is not accepted yet.')
  })

  it('the drafts section draws a stored draft that lost its held list instead of crashing', () => {
    const read = draftsFrom({ data: { label: '', drafts: [{ id: 'd', period: 'Nov', people: 1, totalGross: '$1.00', rows: [{ person: 'B', hours: 1, grossPay: '$1.00' }] }] } })!
    expect(renderToStaticMarkup(createElement(DraftsList, read))).toContain('B: 1 hours')
  })
})
