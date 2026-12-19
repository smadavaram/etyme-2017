import { describe, it, expect } from 'vitest'
import {
  checkAddition, checkDeduction, checkAdvanceRequest, checkAdvanceApproval,
  advanceRoomCents, planAdvanceRecovery, checkAdvanceAtEnd, ADVANCE_RECOVERY_LABEL,
  type PayDeduction,
} from '@/lib/money/pay-lines'

const day = (s: string) => new Date(`${s}T12:00:00Z`)
const ded = (over: Partial<PayDeduction>): PayDeduction => ({
  kind: 'WORKER_AUTHORIZED', label: 'Laptop repayment', amountCents: 5000, source: 'TYPED',
  authorizationDocumentId: 'doc_1', authorizedAt: day('2026-12-01'), madeAt: day('2026-12-15'), ...over,
})

describe('#27 additions are their own labelled lines', () => {
  it('takes a labelled positive addition', () => {
    expect(checkAddition({ label: 'Holiday bonus', amountCents: 10000 }).ok).toBe(true)
  })
  it('refuses a line with no label or no amount', () => {
    expect(checkAddition({ label: '', amountCents: 100 }).ok).toBe(false)
    expect(checkAddition({ label: 'Bonus', amountCents: 0 }).ok).toBe(false)
    expect(checkAddition({ label: 'Bonus', amountCents: 10.5 }).ok).toBe(false)
  })
  it('sends a rate change to a new PO, never a pay line', () => {
    const v = checkAddition({ label: 'Rate increase to 65', amountCents: 500 })
    expect(v.ok).toBe(false)
    if (!v.ok) expect(v.says).toMatch(/new PO/)
  })
})

describe('#27 deductions come in three kinds only', () => {
  it('refuses any other kind', () => {
    expect(checkDeduction(ded({ kind: 'OTHER' })).ok).toBe(false)
    expect(checkDeduction(ded({ kind: 'PENALTY' })).ok).toBe(false)
  })
  it('statutory: from the payroll provider only, never typed', () => {
    expect(checkDeduction(ded({ kind: 'STATUTORY', label: 'Federal tax', source: 'PAYROLL_RAIL' })).ok).toBe(true)
    expect(checkDeduction(ded({ kind: 'STATUTORY', label: 'Federal tax', source: 'TYPED' })).ok).toBe(false)
  })
  it('the payroll provider only supplies statutory lines', () => {
    expect(checkDeduction(ded({ source: 'PAYROLL_RAIL' })).ok).toBe(false)
  })
  it('court-ordered: needs the order attached', () => {
    expect(checkDeduction(ded({ kind: 'COURT_ORDERED', label: 'Garnishment', courtOrderDocumentId: null })).ok).toBe(false)
    expect(checkDeduction(ded({ kind: 'COURT_ORDERED', label: 'Garnishment', courtOrderDocumentId: 'doc_9' })).ok).toBe(true)
  })
  it('worker-authorized: the written agreement is on the record first', () => {
    expect(checkDeduction(ded({})).ok).toBe(true)
    expect(checkDeduction(ded({ authorizationDocumentId: null })).ok).toBe(false)
    expect(checkDeduction(ded({ authorizedAt: day('2026-12-20') })).ok).toBe(false)
  })
  it('a deduction is never a rate change either', () => {
    expect(checkDeduction(ded({ label: 'Hourly rate cut' })).ok).toBe(false)
  })
})

describe('#28 a salary advance', () => {
  const base = { amountCents: 40000, earnedUnpaidCents: 100000, requestedBy: 'u_maker' }
  it('is only against wages earned and not yet paid', () => {
    expect(checkAdvanceRequest({ ...base, earnedUnpaidCents: 0 }).ok).toBe(false)
    expect(checkAdvanceRequest(base).ok).toBe(true)
  })
  it('is capped at the earned-to-date amount, less advances not yet recovered', () => {
    expect(checkAdvanceRequest({ ...base, amountCents: 100001 }).ok).toBe(false)
    expect(checkAdvanceRequest({ ...base, amountCents: 100000 }).ok).toBe(true)
    expect(advanceRoomCents({ earnedUnpaidCents: 100000, outstandingAdvanceCents: 70000 })).toBe(30000)
    expect(checkAdvanceRequest({ ...base, outstandingAdvanceCents: 70000 }).ok).toBe(false)
  })
  it('needs a second person to approve it, never the one who asked', () => {
    expect(checkAdvanceApproval(base).ok).toBe(false)
    expect(checkAdvanceApproval({ ...base, approvedBy: 'u_maker' }).ok).toBe(false)
    expect(checkAdvanceApproval({ ...base, approvedBy: 'u_checker' }).ok).toBe(true)
  })
  it('an approval never lifts the cap', () => {
    expect(checkAdvanceApproval({ ...base, amountCents: 200000, approvedBy: 'u_checker' }).ok).toBe(false)
  })
})

describe('#28 recovery from the next pay runs', () => {
  it('takes it back as labelled lines, never below zero pay, and keeps what is left', () => {
    const r = planAdvanceRecovery(50000, [
      { runId: 'r1', netPayCents: 30000 },
      { runId: 'r2', netPayCents: 0 },
      { runId: 'r3', netPayCents: 15000 },
    ])
    expect(r.lines).toEqual([
      { runId: 'r1', label: ADVANCE_RECOVERY_LABEL, amountCents: 30000 },
      { runId: 'r3', label: ADVANCE_RECOVERY_LABEL, amountCents: 15000 },
    ])
    expect(r.outstandingCents).toBe(5000)
  })
  it('stops once the advance is repaid', () => {
    const r = planAdvanceRecovery(10000, [{ runId: 'r1', netPayCents: 30000 }, { runId: 'r2', netPayCents: 30000 }])
    expect(r.lines).toHaveLength(1)
    expect(r.outstandingCents).toBe(0)
  })
})

describe('#28 never written off silently when an engagement ends', () => {
  it('stays open until a named person decides', () => {
    expect(checkAdvanceAtEnd({ outstandingCents: 5000 }).open).toBe(true)
    expect(checkAdvanceAtEnd({ outstandingCents: 5000, decision: 'WRITE_OFF' }).open).toBe(true)
  })
  it('a write-off needs a reason and a second person', () => {
    const w = { outstandingCents: 5000, decision: 'WRITE_OFF' as const, decidedBy: 'u_a' }
    expect(checkAdvanceAtEnd({ ...w, reason: 'Worker passed away during the engagement.' }).open).toBe(true)
    expect(checkAdvanceAtEnd({ ...w, reason: 'too small', approvedBy: 'u_b' }).open).toBe(true)
    expect(checkAdvanceAtEnd({ ...w, reason: 'Worker passed away during the engagement.', approvedBy: 'u_a' }).open).toBe(true)
    expect(checkAdvanceAtEnd({ ...w, reason: 'Worker passed away during the engagement.', approvedBy: 'u_b' }).open).toBe(false)
  })
  it('recovery from final pay closes it', () => {
    expect(checkAdvanceAtEnd({ outstandingCents: 5000, decision: 'RECOVER_FROM_FINAL_PAY', decidedBy: 'u_a' }).open).toBe(false)
  })
  it('nothing left means nothing open', () => {
    expect(checkAdvanceAtEnd({ outstandingCents: 0 }).open).toBe(false)
  })
})
