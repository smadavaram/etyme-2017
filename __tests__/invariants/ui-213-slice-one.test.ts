import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { gapBadge } from '@/components/help-tip'
import { benchHeadCount, availableShort } from '@/app/dashboard/bench/invited-tab'
import { kitIconFor } from '@/components/shell/nav-icon-kit'
import { refundRuleShown, REFUND_RULE } from '@/lib/money/billing-module'
import { cardBlockHeight } from '@/app/dashboard/conversations/ask-etyme'

const read = (p: string) => readFileSync(p, 'utf8')

describe('Ask Etyme gives the thread the screen once somebody asks (decision 213)', () => {
  it('before a question the card may fill the first screen; after one it folds to one strip and is never clipped', () => {
    expect(cardBlockHeight(false)).toBe('max-h-[calc(100%-9rem)] overflow-y-auto')
    // 213 r4: the card is never clipped; once asked it folds to one strip.
    expect(cardBlockHeight(true)).toBe('max-h-none')
  })
  it('the send button is outlined, so the card keeps the one filled action', () => {
    expect(read('src/app/dashboard/conversations/ask-etyme.tsx')).not.toContain('bg-etyme-action text-white hover:bg-etyme-action-hover')
  })
})

describe('explainer text sits behind the "?" and the surface shows data (decision 213)', () => {
  // Round 4 (r3 defect 15, decision 213: one "?" per heading): who files hours joins the heading's own "?".
  it('Timesheets says who files hours behind the "?", never as a paragraph beside the heading', () => {
    const t = read('src/app/dashboard/timesheets/page.tsx')
    expect(t).toContain('filing && !filing.may && filing.says ? filing.says : null')
    expect(t).not.toContain('<p className="text-[12px] text-etyme-muted max-w-xs">{filing.says}</p>')
  })
  it('Receivables and Payables show the gaps as one badge, with the list behind the "?"', () => {
    expect(gapBadge(1)).toBe('1 gap not counted')
    expect(gapBadge(3)).toBe('3 gaps not counted')
    for (const p of ['src/app/dashboard/ar/page.tsx', 'src/app/dashboard/ap/page.tsx']) {
      const s = read(p)
      expect(s).toContain('{gapBadge(data.gaps.length)}')
      expect(s).not.toMatch(/<Lbl>What this screen cannot (yet )?see<\/Lbl>/)
    }
  })
  it('a client’s Payables never reads "Owed to us"', () => {
    expect(read('src/app/dashboard/ap/page.tsx')).toContain("const bothSides = m != null && !buyerOnly")
  })
  it('a supplier with no invoice receipts reads one line', () => {
    expect(read('src/app/dashboard/ap/page.tsx')).toContain('No invoice receipts yet.')
  })
  it('the client’s Today shows stat chips, not a paragraph of counts', () => {
    const s = read('src/app/dashboard/program/page.tsx')
    expect(s).toContain('data-testid="today-chips"')
    expect(s).not.toContain('more signed who')
  })
  it('Payroll, the worker pages and a long panel subtitle put their explanations behind the "?"', () => {
    expect(read('src/app/dashboard/payroll/page.tsx')).toContain('<HelpTip label="About pay periods">{periodSays}</HelpTip>')
    expect(read('src/app/dashboard/my-work/paperwork/page.tsx')).toContain('<HelpTip label="About your paperwork">')
    expect(read('src/app/dashboard/my-page/page.tsx')).toContain('<HelpTip label="About your page">')
    expect(read('src/app/dashboard/my-work/page.tsx')).toContain('<HelpTip label="About your CV">')
    expect(read('src/components/ui/surface.tsx')).toContain('subtitle && !subtitleStaysALine(subtitle) && <div className="mt-1"><HelpTip')
  })
})

describe('the activity log speaks the trade’s words (decision 213)', () => {
  const s = read('src/app/dashboard/automation/page.tsx')
  it('its filter chips name a kind of work, never an event type name', () => {
    expect(s).toContain('.map(([cat, count]) => ({ key: cat, label: cat, count }))')
    expect(s).not.toContain('label: actionLabel(action)')
  })
  it('it draws no "Highest level" tile and no "no model involved" caption', () => {
    expect(s).not.toContain('label="Highest level"')
    expect(s).not.toContain('no model involved')
  })
  it('the seeded rows say bench and do-not-use list, never vendor bench or blacklist', () => {
    const seed = read('prisma/seed.ts')
    expect(seed).not.toContain('removal from vendor bench')
    expect(seed).not.toContain('added to blacklist')
  })
})

describe('Plan & billing prints no internal note (decision 213)', () => {
  it('a rule still waiting on the Owner is held off the customer screen', () => {
    expect(refundRuleShown('Credits are refunded. (Owner to confirm.)')).toBeNull()
    expect(refundRuleShown('Credits never expire.')).toBe('Credits never expire.')
  })
})

describe('the confirmed credits refund term shows on Plan & billing (decision 216)', () => {
  it('the credits refund term is shown to the customer now that the Owner confirmed it', () => {
    expect(refundRuleShown(REFUND_RULE)).toBe('Credits never expire and are not refunded, except where the law requires it.')
  })
})

describe('one filled action per section, and badges not sentences (decision 213)', () => {
  it('Expenses offers "Approve all submitted" as an outline button', () => {
    const s = read('src/app/dashboard/expenses/page.tsx')
    expect(s).not.toMatch(/className="btn-primary text-\[13px\] disabled:opacity-50"\s*>\s*\{actionLoading \? 'Processing…' : `Approve all/)
  })
  it('a submission row’s Place button is outlined', () => {
    expect(read('src/app/dashboard/submissions/page.tsx')).not.toContain('text-white bg-etyme-action hover:bg-etyme-action/90')
  })
  it('expense categories carry no emoji', () => {
    expect(read('src/app/dashboard/expenses/page.tsx')).not.toMatch(/'(✈|🖥|📚|🏠|🍽|📋) /u)
  })
  it('a contract line says who pays or bills as a badge, the sentence in its tooltip', () => {
    expect(read('src/app/dashboard/contracts/page.tsx')).toContain('title={line.does}>')
  })
  it('the sidebar draws brand-kit icons for the main links', () => {
    expect(kitIconFor('/dashboard/timesheets')).toBe('timesheet')
    expect(kitIconFor('/dashboard/expenses')).toBe('expense')
    expect(kitIconFor('/dashboard/companies')).toBe('building')
    expect(kitIconFor('/dashboard/settings/users')).toBe('settings')
    expect(read('src/components/shell/sidebar.tsx')).toContain('<NavIcon icon={item.icon} active={active} href={item.href} />')
  })
})

describe('the bench says what it counts and links her public page (decision 213)', () => {
  it('the heading reads "8 listed · 2 free now" when the list holds placed people', () => {
    expect(benchHeadCount(8, 2)).toBe('8 listed · 2 free now')
    expect(benchHeadCount(2, 2)).toBe('2')
    expect(benchHeadCount(5, null)).toBe('5')
  })
  it('a placed person reads "Placed to Oct 8, 2027"', () => {
    expect(availableShort('On a placement until Oct 8, 2027')).toBe('Placed to Oct 8, 2027')
    expect(availableShort('Available now')).toBe('Available now')
  })
  it('a row links her public page only where she switched it on and said yes to the listing', () => {
    expect(read('src/app/api/bench/route.ts')).toContain("publicPage: !typed && !masked && l.state === 'GRANTED'")
    expect(read('src/app/dashboard/bench/page.tsx')).toContain('Public page</a>')
  })
})

describe('tiles are one height and names wrap instead of cutting off (decision 213)', () => {
  it('a stat tile fills its grid cell', () => {
    expect(read('src/components/ui/surface.tsx')).toContain("'block h-full rounded-panel border")
  })
  it('project names on Timesheets, Bills and Expenses wrap to two lines', () => {
    expect(read('src/app/dashboard/timesheets/page.tsx')).toContain('line-clamp-2')
    expect(read('src/app/dashboard/invoices/page.tsx')).toContain('line-clamp-2')
    expect(read('src/app/dashboard/expenses/page.tsx')).toContain('line-clamp-2')
  })
})
