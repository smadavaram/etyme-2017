import { describe, it, expect } from 'vitest'
import {
  decide, signature, summarize, termSentence,
  DEFAULT_WINDOW_DAYS, ANOMALY_HOLD_BELOW, SILENCE_NEVER_APPROVES, type Sheet,
} from '@/lib/auto-approval'

/**
 * A contractor works a week, submits, and the manager who approves it is
 * on holiday. Two weeks later the vendor cannot invoice, the contractor
 * cannot be paid, and nobody did anything wrong.
 *
 * Until Dec 17 2026 the agreement said how long the client had, and after
 * that silence counted. Sharath ruled that out: the approved timesheet is
 * staffing's acceptance event, and silence never approves one. A week past
 * its window is chased instead. Every branch is tested.
 */

const NOW = new Date('2026-08-29T09:00:00Z')
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000)

function sheet(over: Partial<Sheet> = {}): Sheet {
  return {
    id: 'ts-1',
    personName: 'Rohan Menon',
    submittedAt: daysAgo(6),
    totalHours: 40,
    clientApprovedAt: null,
    anomalyScore: 90,
    anomalyReason: null,
    windowDays: 5,
    autoApproves: true,
    clientName: 'Calder Manufacturing',
    ...over,
  }
}

describe('silence never approves a timesheet', () => {
  it('is said once, in plain words', () => {
    expect(SILENCE_NEVER_APPROVES).toBe('Silence never approves a timesheet. A week waiting past its window is chased.')
  })

  it('chases once the window has passed, and approves nothing', () => {
    const d = decide(sheet(), NOW)
    expect(d.verdict).toBe('CHASE')
    expect(d.says).toBe(
      'Rohan Menon sent 40 hours 6 days ago and Calder Manufacturing has not answered. ' +
      'Silence never approves a timesheet, so the approver is being chased.'
    )
  })

  it('chases even where an old order said silence counts, however long it waits', () => {
    for (const autoApproves of [true, false]) {
      expect(decide(sheet({ autoApproves, submittedAt: daysAgo(90) }), NOW).verdict).toBe('CHASE')
    }
  })

  it('waits while there is still time, and says how much', () => {
    const d = decide(sheet({ submittedAt: daysAgo(2) }), NOW)
    expect(d.verdict).toBe('WAITING')
    expect(d.says).toBe('Calder Manufacturing has 3 more days to approve this.')
  })

  it('does not say "1 days" on the last day', () => {
    expect(decide(sheet({ submittedAt: daysAgo(4) }), NOW).says).toMatch(/1 more day to/)
  })

  it('falls back to five days where the agreement says nothing', () => {
    expect(DEFAULT_WINDOW_DAYS).toBe(5)
    expect(decide(sheet({ windowDays: null, submittedAt: daysAgo(4) }), NOW).verdict).toBe('WAITING')
    expect(decide(sheet({ windowDays: null, submittedAt: daysAgo(5) }), NOW).verdict).toBe('CHASE')
  })
})

describe('what it refuses to do', () => {
  it('never fires on a sheet with a question over it, however long it waits', () => {
    // Auto-approving the one sheet that is actually wrong is how a client
    // stops trusting all of it.
    const d = decide(
      sheet({ submittedAt: daysAgo(90), anomalyScore: 20, anomalyReason: '60 hours in one week' }),
      NOW
    )
    expect(d.verdict).toBe('HELD')
    expect(d.says).toBe(
      'Held for a person: 60 hours in one week. Automatic approval does not apply to a sheet with a question over it.'
    )
  })

  it('holds below the threshold and chases above it', () => {
    expect(ANOMALY_HOLD_BELOW).toBe(60)
    expect(decide(sheet({ anomalyScore: 59 }), NOW).verdict).toBe('HELD')
    expect(decide(sheet({ anomalyScore: 60 }), NOW).verdict).toBe('CHASE')
  })

  it('treats a sheet nobody has assessed as ordinary rather than suspect', () => {
    expect(decide(sheet({ anomalyScore: null }), NOW).verdict).toBe('CHASE')
  })

  it('never returns an approval, on any sheet', () => {
    const verdicts = [
      sheet(), sheet({ autoApproves: false }), sheet({ windowDays: 0 }), sheet({ anomalyScore: null, submittedAt: daysAgo(365) }),
    ].map((s) => decide(s, NOW).verdict as string)
    expect(verdicts).not.toContain('APPROVE')
  })

  it('leaves an already approved sheet alone', () => {
    expect(decide(sheet({ clientApprovedAt: daysAgo(1) }), NOW).verdict).toBe('ALREADY')
  })
})

describe('what an old automatic approval wrote down', () => {
  it('named nobody, because an auto-approval that names a manager is a forgery', () => {
    // The whole value of the record is that somebody can tell the two
    // apart four months later when the invoice is disputed.
    const sig = signature(NOW)
    expect(sig.clientApprovedById).toBeNull()
    expect(sig.autoApproved).toBe(true)
    expect(sig.clientApprovedAt).toEqual(NOW)
  })
})

describe('the overnight report', () => {
  it('leads with what was held, because that is the news', () => {
    const out = summarize([
      decide(sheet({ id: 'a' }), NOW),
      decide(sheet({ id: 'b' }), NOW),
      decide(sheet({ id: 'c', anomalyScore: 10, anomalyReason: 'odd' }), NOW),
      decide(sheet({ id: 'd', submittedAt: daysAgo(1) }), NOW),
    ])
    expect(out.says).toBe(
      '1 held for a person, 2 past their window, approver chased, 1 still inside the window.'
    )
    expect(out.chased).toBe(2)
    expect(out.held).toBe(1)
  })

  it('says nothing happened rather than printing zeroes', () => {
    expect(summarize([]).says).toBe('No timesheets waiting on a client.')
  })
})

describe('the term, in the client’s own words', () => {
  it('says the approver decides and silence approves nothing, whatever an old order said', () => {
    const says = 'Timesheets wait for the approver named on the contract. Nothing is ever approved automatically: ' +
      'a week not answered within 5 working days is chased.'
    expect(termSentence(5, true)).toBe(says)
    expect(termSentence(5, false)).toBe(says)
  })

  it('does not say "1 working days"', () => {
    expect(termSentence(1, true)).toMatch(/within 1 working day is chased\./)
  })
})
