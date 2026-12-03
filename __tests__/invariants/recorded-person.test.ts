import { describe, it, expect } from 'vitest'
import { listingAnswer, mayRecordFor, recordingFloor, type PersonTies } from '@/lib/money/recorded-person'

/**
 * "Record a placement" writes a sell line, a pay line and the cycles
 * behind them. It used to take any person id, so a firm could put a
 * placement — and the tenure, paperwork and pay that hang off it — on
 * somebody who was nobody to it. Since 2026-12-02 it also needs her own yes.
 */

const none: PersonTies = { employee: false, listing: null, ownCompany: false }

describe('a person is placed only where she said yes (ruling, 2026-12-02)', () => {
  it('a person the firm neither employs nor has on its bench is refused, in a sentence naming the invitation and her yes', () => {
    expect(mayRecordFor(none, 'Rosa Amadi')).toEqual({
      ok: false,
      code: 'NO_RECORD_OF_PERSON',
      says: 'Rosa Amadi is not on your bench or your payroll; invite them to your bench, and they can be placed once they say yes.',
      field: 'personId',
    })
  })

  it('an invited person who has not answered cannot be placed, and the refusal names her yes', () => {
    expect(mayRecordFor({ ...none, listing: 'INVITED' }, 'Maya Patel')).toEqual({
      ok: false,
      code: 'AWAITING_HER_YES',
      says: 'Maya Patel has not said yes to your bench yet, and can be placed once that yes is on record.',
      field: 'personId',
    })
  })

  it('a person who said no to the bench cannot be placed', () => {
    const r = mayRecordFor({ ...none, listing: 'DECLINED' }, 'Maya Patel')
    expect(r.ok).toBe(false)
    expect(r.ok ? '' : r.says).toBe('Maya Patel said no to your bench, and can be placed only after saying yes to a new invitation.')
  })

  it('a person who left the bench cannot be placed', () => {
    const r = mayRecordFor({ ...none, listing: 'REVOKED' }, 'Maya Patel')
    expect(r.ok).toBe(false)
    expect(r.ok ? '' : r.says).toBe('Maya Patel left your bench, and can be placed only after saying yes to a new invitation.')
  })

  it('a person who said yes to the bench can be placed', () => {
    expect(mayRecordFor({ ...none, listing: 'GRANTED' }, 'Rosa Amadi')).toEqual({ ok: true, via: 'listing' })
  })

  it('the firm’s own employee can be placed with no bench listing, because the employment is the consent', () => {
    expect(mayRecordFor({ ...none, employee: true }, 'Rosa Amadi')).toEqual({ ok: true, via: 'employee' })
  })

  it('a one-person company may record its own owner’s work', () => {
    expect(mayRecordFor({ ...none, ownCompany: true }, 'Rosa Amadi')).toEqual({ ok: true, via: 'ownCompany' })
  })
})

describe('the refusal names the firm, so it reads right to a client at the award as well as to the firm itself', () => {
  it('a person nobody at the firm knows is refused with the firm named, never "your bench"', () => {
    const r = mayRecordFor(none, 'Rosa Amadi', 'Brightmoor')
    expect(r.ok ? '' : r.says).toBe('Rosa Amadi is not on Brightmoor’s bench or payroll; invite them to Brightmoor’s bench, and they can be placed once they say yes.')
  })

  it('an unanswered invitation names the firm whose bench is waiting on her yes', () => {
    const r = mayRecordFor({ ...none, listing: 'INVITED' }, 'Maya Patel', 'Brightmoor')
    expect(r.ok ? '' : r.says).toBe('Maya Patel has not said yes to Brightmoor’s bench yet, and can be placed once that yes is on record.')
  })

  it('a no and a withdrawal name the firm too', () => {
    const no = mayRecordFor({ ...none, listing: 'DECLINED' }, 'Maya Patel', 'Brightmoor')
    const left = mayRecordFor({ ...none, listing: 'REVOKED' }, 'Maya Patel', 'Brightmoor')
    expect(no.ok ? '' : no.says).toBe('Maya Patel said no to Brightmoor’s bench, and can be placed only after saying yes to a new invitation.')
    expect(left.ok ? '' : left.says).toBe('Maya Patel left Brightmoor’s bench, and can be placed only after saying yes to a new invitation.')
  })
})

describe('her answer on a firm’s bench, read off her listings there', () => {
  it('a live yes wins over an older listing she withdrew', () => {
    expect(listingAnswer([{ state: 'GRANTED', revokedAt: new Date() }, { state: 'GRANTED', revokedAt: null }])).toBe('GRANTED')
  })
  it('a yes she later withdrew is not a yes', () => {
    expect(listingAnswer([{ state: 'GRANTED', revokedAt: new Date() }])).toBe('REVOKED')
  })
  it('an unanswered invitation reads as invited, never as a yes', () => {
    expect(listingAnswer([{ state: 'INVITED', revokedAt: null }])).toBe('INVITED')
  })
  it('a declined listing reads as declined', () => {
    expect(listingAnswer([{ state: 'DECLINED', revokedAt: null }])).toBe('DECLINED')
  })
  it('no listing at all reads as nothing', () => {
    expect(listingAnswer([])).toBeNull()
  })
})

describe('the first day a recorded placement owes a reminder', () => {
  it('is the recording day at midnight UTC, whatever the hour it was recorded', () => {
    expect(recordingFloor(new Date('2026-10-06T23:59:00Z')).toISOString()).toBe('2026-10-06T00:00:00.000Z')
    expect(recordingFloor(new Date('2026-10-06T00:00:00Z')).toISOString()).toBe('2026-10-06T00:00:00.000Z')
  })

  it('is never the day before, so a week that ended yesterday and is due today keeps its reminder', () => {
    expect(recordingFloor(new Date('2026-10-06T08:00:00Z')).getTime()).toBeGreaterThan(new Date('2026-10-05T23:59:59Z').getTime())
  })
})
