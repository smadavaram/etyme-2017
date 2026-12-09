import { describe, it, expect } from 'vitest'
import {
  periodsToWrite, periodFor, storedHolding, asPeriodOn, payFileHash, fileChangedSays,
  stubsFor, finalPayCheck, dryRunCycle, FIRST_SUNDAY_NOT_SET,
  FINAL_PAY_DEADLINE_NOT_CONFIRMED, type StoredPeriod, type StubSource,
} from '@/lib/money/stored-pay-periods'
import { DEFAULT_PAY_RHYTHM, type PayRhythm } from '@/lib/pay-dates'

// Tapin-shaped: every other week from Sunday Dec 27, 2026 (docs/decisions/92),
// worked out the Wednesday and paid the Friday after the period's Saturday.
const tapin: PayRhythm = { ...DEFAULT_PAY_RHYTHM, payPeriod: 'BIWEEKLY', payFirstPeriodStart: '2026-12-27' }

const row = (over: Partial<StubSource> = {}): StubSource => ({
  buyContractId: 'bc1', person: { id: 'p1', name: 'Priya Raman' }, payCurrency: 'USD',
  hours: 80, grossCents: 400_000, overtimeHours: 0, premiumCents: 0, rates: null, rateCents: 5_000, ...over,
})

describe('stored pay periods', () => {
  it('the first written pay period starts on Sunday Dec 27 and is paid on Friday Jan 15', () => {
    const r = periodsToWrite(tapin, {}, '2027-01-09', [])
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.periods).toEqual([
      { periodStart: '2026-12-27', periodEnd: '2027-01-09', calcDate: '2027-01-13', payDate: '2027-01-15', frequency: 'BIWEEKLY' },
    ])
  })

  it('nothing before the first Sunday is written, because no pay ran then', () => {
    const r = periodsToWrite(tapin, {}, '2026-12-20', [])
    expect(r.ok && r.periods).toEqual([])
  })

  it('writing the same periods twice adds nothing the second time', () => {
    const first = periodsToWrite(tapin, {}, '2027-02-06', [])
    if (!first.ok) throw new Error(first.message)
    expect(first.periods).toHaveLength(3)
    const again = periodsToWrite(tapin, {}, '2027-02-06', first.periods)
    expect(again.ok && again.periods).toEqual([])
  })

  it('a holiday added after a period is written never moves that period’s pay day', () => {
    const w = periodsToWrite(tapin, {}, '2027-01-09', [])
    if (!w.ok) throw new Error(w.message)
    const laterRule = { holidays: ['2027-01-15'] }
    expect(periodFor('2027-01-04', w.periods, tapin, laterRule)!.payOn).toBe('2027-01-15')
  })

  it('a holiday added before a period is written moves that period’s pay day off the holiday', () => {
    const w = periodsToWrite(tapin, {}, '2027-01-09', [])
    if (!w.ok) throw new Error(w.message)
    const laterRule = { holidays: ['2027-01-29'] }
    const next = periodsToWrite(tapin, laterRule, '2027-01-23', w.periods)
    if (!next.ok) throw new Error(next.message)
    expect(next.periods).toHaveLength(1)
    expect(next.periods[0].periodStart).toBe('2027-01-10')
    expect(next.periods[0].payDate).not.toBe('2027-01-29')
  })

  // Superseded 2026-12-08 (docs/decisions/191): a company that pays by
  // the month has its periods written too, by calendar month.
  it('a company that pays once a month has its calendar months written, each paid on its own pay day', () => {
    const r = periodsToWrite({ ...tapin, payPeriod: 'MONTHLY' }, {}, '2027-01-31', [], { today: '2026-12-08' })
    expect(r.ok && r.periods.map((p) => [p.periodStart, p.periodEnd, p.frequency])).toEqual([
      ['2026-12-01', '2026-12-31', 'MONTHLY'], ['2027-01-01', '2027-01-31', 'MONTHLY'],
    ])
  })

  it('no period is written until the Owner sets the first Sunday', () => {
    const r = periodsToWrite({ ...tapin, payFirstPeriodStart: null }, {}, '2027-01-31', [])
    expect(r).toEqual({ ok: false, message: FIRST_SUNDAY_NOT_SET })
  })

  it('a written period is read back with the days it was written with', () => {
    const s: StoredPeriod = { periodStart: new Date('2026-12-27T00:00:00Z'), periodEnd: new Date('2027-01-09T00:00:00Z'), calcDate: new Date('2027-01-13T00:00:00Z'), payDate: new Date('2027-01-15T00:00:00Z'), frequency: 'BIWEEKLY' }
    expect(asPeriodOn(s)).toMatchObject({ start: '2026-12-27', end: '2027-01-09', calcOn: '2027-01-13', payOn: '2027-01-15' })
    expect(storedHolding('2027-01-10', [s])).toBeNull()
  })
})

describe('the pay file for the outside provider', () => {
  it('the same pay file made twice has the same fingerprint and says nothing', () => {
    const h = payFileHash('a,b\n1,2\n')
    expect(h).toBe(payFileHash('a,b\n1,2\n'))
    expect(fileChangedSays(h, '2027-01-13', h)).toBeNull()
  })

  it('a pay file that differs from the one made before says the provider must be told', () => {
    const says = fileChangedSays(payFileHash('one'), new Date('2027-01-13T10:00:00Z'), payFileHash('two'))
    expect(says).toContain('differs from the one made on 2027-01-13')
  })
})

describe('pay stubs', () => {
  const period: StoredPeriod = { periodStart: '2026-12-27', periodEnd: '2027-01-09', calcDate: '2027-01-13', payDate: '2027-01-15', frequency: 'BIWEEKLY' }

  it('a pay stub carries exactly the hours and gross pay on the pay file, with its period and pay day', () => {
    const { stubs } = stubsFor(period, [row({ hours: 79.5, grossCents: 397_500 })])
    expect(stubs).toHaveLength(1)
    expect(stubs[0]).toMatchObject({ personId: 'p1', buyContractId: 'bc1', currency: 'USD', hours: 7950, grossCents: 397_500 })
    expect(stubs[0].lines).toMatchObject({ hoursUnit: 'hundredths', periodStart: '2026-12-27', payDate: '2027-01-15' })
  })

  it('a person with nothing to pay in the period gets no stub', () => {
    expect(stubsFor(period, [row({ hours: 0, grossCents: 0 })]).stubs).toEqual([])
  })

  it('hours with no pay rate are refused a stub rather than stubbed at zero', () => {
    const r = stubsFor(period, [row({ rateCents: null, rates: null })])
    expect(r.stubs).toEqual([])
    expect(r.refused[0].says).toBe('Priya Raman has hours with no pay rate, so no pay stub is written.')
  })
})

describe('final pay', () => {
  const period: StoredPeriod = { periodStart: '2026-12-27', periodEnd: '2027-01-09', calcDate: '2027-01-13', payDate: '2027-01-15', frequency: 'BIWEEKLY' }

  it('final pay names the regular pay day and gives no state deadline until regulatory confirms one', () => {
    const c = finalPayCheck('2027-01-05', [period])
    expect(c.nextPayDay).toBe('2027-01-15')
    expect(c.deadline).toBeNull()
    expect(c.says).toContain(FINAL_PAY_DEADLINE_NOT_CONFIRMED)
  })

  it('a last day in no written period says so instead of naming a pay day', () => {
    const c = finalPayCheck('2027-03-01', [period])
    expect(c.nextPayDay).toBeNull()
    expect(c.says).toContain('no pay period holding it is written yet')
  })
})

describe('the Dec 27 dry run on Tapin-shaped data', () => {
  it('the first cycle writes its period, stubs each paid person and totals gross pay per currency, never across currencies', () => {
    const r = dryRunCycle({
      rhythm: tapin, rule: {}, day: '2027-01-04', written: [],
      rows: [
        row(),
        row({ buyContractId: 'bc2', person: { id: 'p2', name: 'Arjun Mehta' }, hours: 40, grossCents: 180_000, rateCents: 4_500 }),
        row({ buyContractId: 'bc3', person: { id: 'p3', name: 'Lena Ortiz' }, payCurrency: 'INR', hours: 80, grossCents: 9_600_000, rateCents: 120_000 }),
      ],
      csv: 'file',
    })
    if (!r.ok) throw new Error(r.message)
    expect(r.result.period).toMatchObject({ start: '2026-12-27', end: '2027-01-09', payOn: '2027-01-15' })
    expect(r.result.writtenNow).toBe(1)
    expect(r.result.stubs).toHaveLength(3)
    expect(r.result.totalGrossCents).toEqual({ USD: 580_000, INR: 9_600_000 })
  })

  it('a dry run on a day before the first period refuses rather than inventing a cycle', () => {
    const r = dryRunCycle({ rhythm: tapin, rule: {}, day: '2026-12-20', written: [], rows: [row()], csv: '' })
    expect(r.ok).toBe(false)
  })
})

describe('pay period findings fixed on 2026-12-08', () => {
  it('a second pay file that lists only what is still to pay tells the payroll person to send it as an addition, never a replacement', () => {
    const says = fileChangedSays(payFileHash('one'), '2027-01-13', payFileHash('two'), { paidAlready: true })!
    expect(says).toContain('only what is still to pay')
    expect(says).not.toContain('replaces')
  })

  it('a second pay file made before anything was paid says it replaces the first', () => {
    const says = fileChangedSays(payFileHash('one'), '2027-01-13', payFileHash('two'), { paidAlready: false })!
    expect(says).toContain('replaces')
  })

  it('periods are not written more than a year past today, because later holidays are not known', () => {
    const r = periodsToWrite(tapin, {}, '2029-01-05', [], { today: '2026-12-08' })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.message).toContain('2027-12-08')
  })

  it('a written period that does not match the company’s current pay rhythm refuses the next write instead of adding overlapping periods', () => {
    const old: StoredPeriod = { periodStart: '2026-12-27', periodEnd: '2027-01-09', calcDate: '2027-01-13', payDate: '2027-01-15', frequency: 'BIWEEKLY' }
    const weekly: PayRhythm = { ...tapin, payPeriod: 'WEEKLY' }
    const r = periodsToWrite(weekly, {}, '2027-01-20', [old], { today: '2026-12-08' })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.message).toContain('Dec 27')
  })

  it('a period from a pay rhythm the company no longer uses is not read as the period holding a day', () => {
    const old: StoredPeriod = { periodStart: '2026-12-27', periodEnd: '2027-01-09', calcDate: '2027-01-13', payDate: '2027-01-15', frequency: 'BIWEEKLY' }
    const weekly: PayRhythm = { ...tapin, payPeriod: 'WEEKLY' }
    expect(periodFor('2026-12-29', [old], weekly)!.end).toBe('2027-01-02')
  })

  it('a period written under a first Sunday the company has since moved is not read as the period holding a day, and a period that is still the company’s own keeps its written pay day', () => {
    const old: StoredPeriod = { periodStart: '2026-12-27', periodEnd: '2027-01-09', calcDate: '2027-01-13', payDate: '2027-01-15', frequency: 'BIWEEKLY' }
    // The first Sunday moved a week on: the Payroll page uses the new periods at once.
    const moved: PayRhythm = { ...tapin, payFirstPeriodStart: '2027-01-03' }
    const now = periodFor('2027-01-05', [old], moved)!
    expect([now.start, now.end]).toEqual(['2027-01-03', '2027-01-16'])
    // Unmoved, the same row is the period, with the pay day as written even after a holiday lands on it.
    const kept = periodFor('2027-01-05', [old], tapin, { holidays: ['2027-01-15'] })!
    expect([kept.start, kept.end, kept.payOn]).toEqual(['2026-12-27', '2027-01-09', '2027-01-15'])
  })

  it('final pay for a last day past the written periods says no written pay day covers it rather than naming one', () => {
    const p: StoredPeriod = { periodStart: '2026-12-27', periodEnd: '2027-01-09', calcDate: '2027-01-13', payDate: '2027-01-15', frequency: 'BIWEEKLY' }
    const r = finalPayCheck('2027-02-01', [p])
    expect(r.nextPayDay).toBeNull()
    expect(r.deadline).toBeNull()
  })
})
