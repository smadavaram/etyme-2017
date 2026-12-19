import { describe, it, expect } from 'vitest'
import {
  BENEFITS_HIGH, BENEFITS_LOW, buySignals, freedomNumber, insuranceChecklist, lanesPage, marketAlignment, nextDepth,
  niche, partnersOrSolo, portalConfig, profitMath, snapshot, type Sections,
} from '@/lib/training/founder-workbook'
import { START_DOORS } from '@/lib/public-site/start-doors'
import { wordsNobodyUses, britishSpellings, unverifiableClaims } from '@/lib/positioning'

/** Decision 171: the founder workbook is an engine. Each section's result comes only from her answers, the record, or a ruled constant. */
describe('the founder workbook', () => {
  it('strengths become a niche of at most three lanes and a plain positioning line', () => {
    const r = niche({ strengths: 'SQL, Tableau, Python, forklift', firm: 'Harbor Talent' })
    expect(r.lanes[0]).toBe('Data and analytics')
    expect(r.lanes.length).toBeLessThanOrEqual(3)
    expect(r.positioning).toMatch(/^Harbor Talent supplies .+ people\.$/)
  })

  it('the niche catalog is horizontal: care and warehouse strengths find their own lanes', () => {
    expect(niche({ strengths: 'nursing, clinical care', firm: 'A' }).lanes).toContain('Healthcare staffing')
    expect(niche({ strengths: 'warehouse, forklift', firm: 'A' }).lanes).toContain('Light industrial and warehouse')
  })

  it('market alignment with no evidence says "No evidence yet" and invents nothing', () => {
    const r = marketAlignment({ lanes: ['Data and analytics'], recordCounts: {}, yours: '' })
    expect(r.verdict).toBe('NO_EVIDENCE')
    expect(r.says).toBe('No evidence yet.')
    expect(r.evidence).toEqual([])
  })

  it('every market verdict carries its evidence, from the record or her own notes', () => {
    const r = marketAlignment({ lanes: ['Data and analytics'], recordCounts: { 'Data and analytics': 3 }, yours: 'A buyer asked for two analysts' })
    expect(r.verdict).toBe('DEMAND_SEEN')
    expect(r.evidence.map((e) => e.source)).toEqual(['RECORD', 'YOURS'])
    expect(r.evidence[0].says).toContain('3 open job requests')
  })

  it('an employed consultant’s freedom number is base salary over twelve, with true breakeven 25 to 35 percent higher', () => {
    const r = freedomNumber({ branch: 'EMPLOYED', baseSalary: 120000 })
    if ('refused' in r) throw new Error(r.refused)
    expect(r.monthly).toBe(10000)
    expect(r.trueLow).toBeCloseTo(10000 * (1 + BENEFITS_LOW))
    expect(r.trueHigh).toBeCloseTo(10000 * (1 + BENEFITS_HIGH))
  })

  it('an existing owner’s breakeven is costs plus draw', () => {
    const r = freedomNumber({ branch: 'OWNER', monthlyCosts: 3000, monthlyDraw: 7000 })
    if ('refused' in r) throw new Error(r.refused)
    expect(r.monthly).toBe(10000)
    expect(r.trueLow).toBeCloseTo(3000 + 7000 * 1.25)
  })

  it('runway is whole months of savings, never rounded up, and the bridge says when it falls short of first revenue', () => {
    const r = freedomNumber({ branch: 'EMPLOYED', baseSalary: 120000, savings: 35000, monthsToFirstRevenue: 5 })
    if ('refused' in r) throw new Error(r.refused)
    expect(r.runwayMonths).toBe(3)
    expect(r.bridge.covered).toBe(false)
    expect(r.bridge.gapMonths).toBe(2)
  })

  it('the ladder reads step 1 below the freedom number, step 2 while scaling, step 3 past true breakeven', () => {
    const at = (p: number) => { const r = freedomNumber({ branch: 'EMPLOYED', baseSalary: 120000, monthlyProfitNow: p }); return 'refused' in r ? null : r.stage }
    expect(at(5000)).toBe(1)
    expect(at(12000)).toBe(2)
    expect(at(20000)).toBe(3)
  })

  it('a missing salary is refused in a sentence', () => {
    expect(freedomNumber({ branch: 'EMPLOYED' })).toEqual({ refused: 'Enter your base salary for a year.' })
  })

  it('the agent recommends the first service step the record does not show yet', () => {
    expect(nextDepth({ staffing: true }).next).toBe('pods')
    expect(nextDepth({}).next).toBe('staffing')
  })

  it('buy signals come from record events, and with no agent the reason is said', () => {
    expect(buySignals({ leads: 0, questions: 0, jobRequests90d: 0, agentOn: false }).verdict).toBe('NO_EVIDENCE')
    const r = buySignals({ leads: 2, questions: 0, jobRequests90d: 1, agentOn: false })
    expect(r.verdict).toBe('SIGNALS')
    expect(r.agent).toContain('add credits or your own AI key')
  })

  it('profit math on her own numbers carries the platform costs (the Tier 1 price for one seat, decision 210; flat 2% from 2026-12-08) as honest lines', () => {
    const r = profitMath({ billRate: 100, payRate: 70, hoursPerMonth: 160, contractors: 2, teamSeats: 1, creditsPerMonth: 20, freedomMonthly: 8000 })
    if ('refused' in r) throw new Error(r.refused)
    // Revenue 32,000; pay 22,400; Tier 1 for one seat 49; the supplier's flat 2% on money through Etyme 640; credits 20.
    expect(r.gross).toBe(9600)
    expect(r.lines.find((l) => l.label.startsWith('Tier 1'))!.monthly).toBe(49)
    expect(r.lines.find((l) => l.label.startsWith('Etyme 2%'))!.monthly).toBe(640)
    expect(r.net).toBe(9600 - 49 - 640 - 20)
    expect(r.vsFreedom).toBe(r.net - 8000)
  })

  it('on work Etyme brought her, the seller line is 2%', () => {
    const r = profitMath({ billRate: 100, payRate: 70, hoursPerMonth: 160, contractors: 2, teamSeats: 1, flowOrigin: 'ORIGINATED' })
    if ('refused' in r) throw new Error(r.refused)
    expect(r.lines.find((l) => l.label.startsWith('Etyme 2%'))!.monthly).toBe(640)
  })

  it('with clients paying outside Etyme the flow line is zero', () => {
    const r = profitMath({ billRate: 100, payRate: 70, hoursPerMonth: 160, contractors: 1, teamSeats: 0, paidThroughEtyme: false })
    if ('refused' in r) throw new Error(r.refused)
    expect(r.lines.find((l) => l.label.startsWith('Etyme 2%'))!.monthly).toBe(0)
  })

  it('the insurance checklist names the five covers and counts what she has', () => {
    const r = insuranceChecklist(['eo', 'gl'])
    expect(r.items.map((i) => i.key)).toEqual(['eo', 'gl', 'cyber', 'wc', 'umbrella'])
    expect(r.done).toBe(2)
  })

  it('partners or solo defaults to solo, and a partner only when ownership multiplies', () => {
    expect(partnersOrSolo({}).verdict).toBe('SOLO')
    expect(partnersOrSolo({ ownershipMultiplies: true }).verdict).toBe('PARTNER')
  })

  it('workbook answers set the portal’s lanes, the freedom target and the founder checklist', () => {
    const strengths = niche({ strengths: 'SQL, Tableau', firm: 'Harbor Talent' })
    const freedom = freedomNumber({ branch: 'EMPLOYED', baseSalary: 96000 })
    const sections: Sections = {
      strengths: { answers: {}, result: strengths, doneAt: 'x' },
      freedom: { answers: {}, result: freedom, doneAt: 'x' },
    }
    const before = portalConfig({}, null)
    expect(before.lanes).toEqual([])
    expect(before.checklist.every((c) => !c.done)).toBe(true)
    const after = portalConfig(sections, null)
    expect(after.lanes).toEqual(strengths.lanes)
    expect(after.freedomTarget).toBe(8000)
    expect(after.checklist.filter((c) => c.done).map((c) => c.key)).toEqual(['niche', 'freedom'])
    expect(portalConfig(sections, new Date()).checklist.find((c) => c.key === 'portal')!.done).toBe(true)
    expect(lanesPage(after)!.body).toContain(strengths.lanes[0])
  })

  it('the snapshot is hers to keep and says living data refreshes only inside Etyme', () => {
    const s = snapshot({ firm: 'A', branch: 'EMPLOYED', sections: {}, at: new Date('2026-12-06T00:00:00Z') })
    expect(String(s.note)).toContain('refresh only inside Etyme')
  })

  it('the three doors promise no income and use the trade’s plain words', () => {
    const text = START_DOORS.flatMap((d) => [d.title, d.who, ...d.steps, d.primary.t, d.secondary?.t ?? '']).join('. ')
    expect(text).not.toMatch(/\$|income|earn|guarantee|revenue/i)
    expect(wordsNobodyUses(text)).toEqual([])
    expect(britishSpellings(text)).toEqual([])
    expect(unverifiableClaims(text)).toEqual([])
  })

  it('the resume door is the worker’s own: it opens her own page, never a firm’s', () => {
    const resume = START_DOORS.find((d) => d.key === 'resume')!
    expect(resume.primary.href).toContain('as=candidate')
    expect(resume.primary.href).toContain('/dashboard/my-page')
  })
})

describe('the get-started page (decision 213)', () => {
  const page = require('node:fs').readFileSync('src/app/(site)/get-started/page.tsx', 'utf8') as string
  it('has one filled Start free for the page, in the pill shape, and each card ask is a plain link', () => {
    expect(page.match(/className=\{PRIMARY\}/g)).toHaveLength(1)
    expect(page).toMatch(/const PRIMARY = '[^']*rounded-full/)
    expect(page).not.toContain('btn-primary')
  })
  it('says supplier portal, never vendor portal, freedom number or tonight', () => {
    const text = START_DOORS.flatMap((d) => [d.title, ...d.steps, d.primary.t]).join(' ')
    expect(text).not.toMatch(/vendor|freedom number|tonight|compliance check/i)
    expect(text).toContain('supplier portal')
  })
})
