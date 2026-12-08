import { describe, it, expect } from 'vitest'
import { finalPayDeadline, CONFIRMED_FINAL_PAY_RULES, isConfirmed, type ConfirmedFinalPayRule } from '@/lib/money/final-pay'

// One written period: Dec 27 to Jan 9, paid Jan 15. The states and rules
// below are fixtures for the arithmetic, never a statement of any state's law.
const written = [{ periodStart: '2026-12-27', periodEnd: '2027-01-09', calcDate: '2027-01-11', payDate: '2027-01-15', frequency: 'BIWEEKLY' }]
const src = { citation: 'Fixture code section 1', confirmedBy: 'etyme-regulatory', confirmedOn: '2026-12-08' }
const rule = (r: Partial<ConfirmedFinalPayRule>): ConfirmedFinalPayRule => ({ state: 'ZZ', appliesTo: 'ANY', due: { kind: 'LAST_DAY' }, source: src, ...r })

describe('final pay deadline', () => {
  it('no state final pay rule is confirmed today, so production gives no deadline anywhere', () => {
    expect(CONFIRMED_FINAL_PAY_RULES).toHaveLength(0)
    const a = finalPayDeadline({ lastDay: '2027-01-05', written, workState: 'ZZ' })
    expect(a.deadline).toBeNull()
    expect(a.nextPayDay).toBe('2027-01-15')
    expect(a.says).toContain('not confirmed with a source yet')
  })

  it('a rule without a citation, a confirmer or a real confirmation day gives no deadline', () => {
    for (const bad of [{ ...src, citation: ' ' }, { ...src, confirmedBy: '' }, { ...src, confirmedOn: 'soon' }]) {
      expect(isConfirmed(rule({ source: bad }))).toBe(false)
      expect(finalPayDeadline({ lastDay: '2027-01-05', written, workState: 'ZZ', rules: [rule({ source: bad })] }).deadline).toBeNull()
    }
  })

  it('a site with no state recorded gives no deadline and says to record the state', () => {
    const a = finalPayDeadline({ lastDay: '2027-01-05', written, workState: null, rules: [rule({})] })
    expect(a.deadline).toBeNull()
    expect(a.says).toContain('state of her work site is not recorded')
  })

  it('a rule confirmed for another state is never borrowed', () => {
    expect(finalPayDeadline({ lastDay: '2027-01-05', written, workState: 'YY', rules: [rule({})] }).deadline).toBeNull()
  })

  it('a confirmed rule due on the last day gives the last day, names its source, and says to pay off cycle', () => {
    const a = finalPayDeadline({ lastDay: '2027-01-05', written, workState: 'zz', rules: [rule({})] })
    expect(a.deadline).toBe('2027-01-05')
    expect(a.payBeforeRegularDay).toBe(true)
    expect(a.source).toEqual(src)
    expect(a.says).toContain('Fixture code section 1, confirmed by etyme-regulatory on 2026-12-08')
    expect(a.says).toContain('pay her off cycle')
  })

  it('a confirmed rule of calendar days after the last day counts calendar days across the month end', () => {
    const a = finalPayDeadline({ lastDay: '2026-12-29', written, workState: 'ZZ', rules: [rule({ due: { kind: 'CALENDAR_DAYS_AFTER', days: 6 } })] })
    expect(a.deadline).toBe('2027-01-04')
  })

  it('a confirmed next-regular-pay-day rule gives the written pay day and no off-cycle warning', () => {
    const a = finalPayDeadline({ lastDay: '2027-01-05', written, workState: 'ZZ', rules: [rule({ due: { kind: 'NEXT_REGULAR_PAY_DAY' } })] })
    expect(a.deadline).toBe('2027-01-15')
    expect(a.payBeforeRegularDay).toBe(false)
  })

  it('a next-regular-pay-day rule with no written period holding the last day gives no deadline', () => {
    const a = finalPayDeadline({ lastDay: '2027-03-01', written, workState: 'ZZ', rules: [rule({ due: { kind: 'NEXT_REGULAR_PAY_DAY' } })] })
    expect(a.deadline).toBeNull()
    expect(a.says).toContain('Write the pay periods first')
  })

  it('where the state rule depends on how she left and nobody said, no deadline is given until they say', () => {
    const rules = [rule({ appliesTo: 'INVOLUNTARY' }), rule({ appliesTo: 'VOLUNTARY', due: { kind: 'CALENDAR_DAYS_AFTER', days: 3 } })]
    expect(finalPayDeadline({ lastDay: '2027-01-05', written, workState: 'ZZ', rules }).deadline).toBeNull()
    expect(finalPayDeadline({ lastDay: '2027-01-05', written, workState: 'ZZ', rules, separation: 'VOLUNTARY' }).deadline).toBe('2027-01-08')
    expect(finalPayDeadline({ lastDay: '2027-01-05', written, workState: 'ZZ', rules, separation: 'INVOLUNTARY' }).deadline).toBe('2027-01-05')
  })

  it('two confirmed rules for one state that disagree give no deadline', () => {
    const rules = [rule({}), rule({ due: { kind: 'CALENDAR_DAYS_AFTER', days: 3 } })]
    const a = finalPayDeadline({ lastDay: '2027-01-05', written, workState: 'ZZ', rules })
    expect(a.deadline).toBeNull()
    expect(a.says).toContain('disagree')
  })

  it('a rule for both leavings never hides a different rule for a worker let go: the deadline waits on how she left', () => {
    const rules = [rule({ due: { kind: 'NEXT_REGULAR_PAY_DAY' } as ConfirmedFinalPayRule['due'] }), rule({ appliesTo: 'INVOLUNTARY' })]
    expect(finalPayDeadline({ lastDay: '2027-01-05', written, workState: 'ZZ', rules }).says).toMatch(/depends on whether she resigned/)
    const letGo = finalPayDeadline({ lastDay: '2027-01-05', written, workState: 'ZZ', rules, separation: 'INVOLUNTARY' })
    expect(letGo.deadline).toBeNull()
    expect(letGo.says).toContain('disagree')
  })

  it('a confirmation day that does not exist, such as February 31, does not confirm a rule', () => {
    expect(isConfirmed(rule({ source: { ...src, confirmedOn: '2026-02-31' } }))).toBe(false)
    expect(isConfirmed(rule({ source: { ...src, confirmedOn: '2026-04-31' } }))).toBe(false)
    expect(isConfirmed(rule({}))).toBe(true)
  })
})
