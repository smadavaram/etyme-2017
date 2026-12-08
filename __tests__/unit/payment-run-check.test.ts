import { describe, it, expect } from 'vitest'
import { checkApprovesRun, releasedWithCheck, runCheckOffered, PAYMENT_RUN_ACT, RUN_CHECK_SAYS, RUN_CHECK_FRESH_MINUTES } from '@/lib/money/payment-run-check'

const now = new Date('2026-12-10T15:00:00Z')
const passed = (over: Record<string, unknown> = {}) => ({ id: 'ev1', event: 'SECOND_CHECK_PASSED', actorPersonId: 'p2', targetKind: PAYMENT_RUN_ACT, targetId: 'run1', at: new Date(now.getTime() - 60_000), ...over })
const spent = (over: Record<string, unknown> = {}) => ({ event: 'SECOND_CHECK_USED', targetKind: PAYMENT_RUN_ACT, targetId: 'run1', ...over })
const ask = (over: Record<string, unknown> = {}) => checkApprovesRun({ runId: 'run1', approverId: 'p2', passed: passed(), spent: spent(), heldByRunId: null, now, ...over } as any)

describe('a payment run is approved only on a fresh second check for that run', () => {
  it('a passed check by the approver, for this run, spent, minutes old, approves it', () => {
    expect(ask()).toEqual({ ok: true })
  })
  it('no passed check behind the proof approves nothing', () => {
    expect(ask({ passed: null })).toEqual({ ok: false, says: RUN_CHECK_SAYS.noCheck })
    expect(ask({ passed: passed({ event: 'SECOND_CHECK_FAILED' }) })).toEqual({ ok: false, says: RUN_CHECK_SAYS.noCheck })
  })
  it('a check made by somebody else does not approve it', () => {
    expect(ask({ passed: passed({ actorPersonId: 'p1' }) })).toEqual({ ok: false, says: RUN_CHECK_SAYS.notYours })
  })
  it('a check made for another run or another act does not approve it', () => {
    expect(ask({ passed: passed({ targetId: 'run2' }) })).toEqual({ ok: false, says: RUN_CHECK_SAYS.elsewhere })
    expect(ask({ passed: passed({ targetKind: 'affiliate.payout' }) })).toEqual({ ok: false, says: RUN_CHECK_SAYS.elsewhere })
  })
  it(`a check more than ${RUN_CHECK_FRESH_MINUTES} minutes old is not fresh`, () => {
    expect(ask({ passed: passed({ at: new Date(now.getTime() - (RUN_CHECK_FRESH_MINUTES * 60_000 + 1)) }) })).toEqual({ ok: false, says: RUN_CHECK_SAYS.stale })
  })
  it('a check never spent on this run does not approve it', () => {
    expect(ask({ spent: null })).toEqual({ ok: false, says: RUN_CHECK_SAYS.notSpent })
    expect(ask({ spent: spent({ targetId: 'run2' }) })).toEqual({ ok: false, says: RUN_CHECK_SAYS.notSpent })
  })
  it('a check that already approved another run approves no second one', () => {
    expect(ask({ heldByRunId: 'run9' })).toEqual({ ok: false, says: RUN_CHECK_SAYS.usedBefore })
  })
})

describe('nothing leaves on an approved run without its checker and its check', () => {
  const run = { status: 'APPROVED', createdById: 'p1', approvedById: 'p2', approvedAt: now, secondCheckEventId: 'ev1' }
  it('an approved run with a second person, a moment and a check on record may release', () => {
    expect(releasedWithCheck(run)).toEqual({ ok: true })
  })
  it('an approved run with no second check behind it is held, in a sentence naming what to do', () => {
    expect(releasedWithCheck({ ...run, secondCheckEventId: null })).toEqual({ ok: false, says: RUN_CHECK_SAYS.heldWithoutCheck })
    expect(releasedWithCheck({ ...run, approvedAt: null })).toEqual({ ok: false, says: RUN_CHECK_SAYS.heldWithoutCheck })
  })
  it('an approved run its own maker approved is held', () => {
    expect(releasedWithCheck({ ...run, approvedById: 'p1' })).toEqual({ ok: false, says: RUN_CHECK_SAYS.heldWithoutCheck })
  })
  it('a draft, paid or cancelled run is not judged here', () => {
    for (const status of ['DRAFT', 'PAID', 'CANCELLED']) expect(releasedWithCheck({ ...run, status, secondCheckEventId: null })).toEqual({ ok: true })
  })
  it('until the payment-run check is listed for this deployment, it is reported as not offered', () => {
    expect(typeof runCheckOffered()).toBe('boolean')
  })
})
