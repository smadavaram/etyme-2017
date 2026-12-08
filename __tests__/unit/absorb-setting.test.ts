import { describe, it, expect } from 'vitest'
import { absorbState, nextAbsorbChange, absorbSavedSays, absorbForMonth } from '@/lib/money/absorb-setting'

const ON = { sellsTo: true, clientOnEtyme: true }

describe('who pays a client’s fee (decision 189, rule 2)', () => {
  it('a client with no change on the record pays its own fee', () => {
    expect(absorbState([])).toBe(false)
  })
  it('the change with the highest sequence is the choice now, whatever order the rows come in', () => {
    expect(absorbState([{ seq: 2, fromAbsorb: true, toAbsorb: false }, { seq: 3, fromAbsorb: false, toAbsorb: true }, { seq: 1, fromAbsorb: false, toAbsorb: true }])).toBe(true)
  })
  it('the first change to pay a client’s fee is written as sequence 1, from off to on, with its reason', () => {
    expect(nextAbsorbChange([], ON, true, '  Agreed at renewal ')).toEqual({ ok: true, row: { seq: 1, fromAbsorb: false, toAbsorb: true, reason: 'Agreed at renewal' } })
  })
  it('handing the fee back to the client takes the next sequence and records where it came from', () => {
    expect(nextAbsorbChange([{ seq: 1, fromAbsorb: false, toAbsorb: true }], ON, false, 'Renewal ended')).toEqual({ ok: true, row: { seq: 2, fromAbsorb: true, toAbsorb: false, reason: 'Renewal ended' } })
  })
  it('a change without a reason is refused in a sentence', () => {
    expect(nextAbsorbChange([], ON, true, '   ')).toEqual({ ok: false, says: 'Give a reason for the change. It is kept on the record.' })
  })
  it('a change that does not say who pays is refused', () => {
    expect(nextAbsorbChange([], ON, 'yes', 'why')).toMatchObject({ ok: false })
  })
  it('a change that is already the choice now is refused rather than written twice', () => {
    expect(nextAbsorbChange([], ON, false, 'why')).toEqual({ ok: false, says: 'This client already pays its own fee.' })
    expect(nextAbsorbChange([{ seq: 1, fromAbsorb: false, toAbsorb: true }], ON, true, 'why')).toEqual({ ok: false, says: 'You already pay this client’s fee.' })
  })
  it('a firm cannot pay the fee of a client it does not bill on a contract', () => {
    expect(nextAbsorbChange([], { sellsTo: false, clientOnEtyme: true }, true, 'why')).toMatchObject({ ok: false, says: 'You can pay the fee only for a client you bill on a contract.' })
  })
  it('a firm cannot pay the fee of a client not on Etyme, because no client fee applies there', () => {
    expect(nextAbsorbChange([], { sellsTo: true, clientOnEtyme: false }, true, 'why')).toMatchObject({ ok: false })
  })
  it('a firm that pays a client’s fee may hand it back even after the client left Etyme', () => {
    expect(nextAbsorbChange([{ seq: 1, fromAbsorb: false, toAbsorb: true }], { sellsTo: true, clientOnEtyme: false }, false, 'Client left')).toMatchObject({ ok: true, row: { seq: 2 } })
  })
  it('the saved sentence says who pays from the next statement', () => {
    expect(absorbSavedSays(true)).toBe('Saved. You pay this client’s fee. Which month it starts from is waiting on a ruling.')
    expect(absorbSavedSays(false)).toBe('Saved. The client pays its own fee. Which month it starts from is waiting on a ruling.')
    expect(absorbSavedSays(true)).not.toMatch(/next statement/)
  })
})

describe('who pays a client’s fee for a month', () => {
  const at = (d: string) => new Date(`${d}T12:00:00Z`)
  it('a setting unchanged since before the month began holds for the whole month', () => {
    expect(absorbForMonth([{ seq: 1, fromAbsorb: false, toAbsorb: true, at: at('2026-10-15') }], '2026-11')).toEqual({ ok: true, absorb: true })
  })
  it('a change made after November began is refused for November, never read as the setting now', () => {
    const got = absorbForMonth([{ seq: 1, fromAbsorb: false, toAbsorb: true, at: at('2026-10-15') }, { seq: 2, fromAbsorb: true, toAbsorb: false, at: at('2026-12-01') }], '2026-11')
    expect(got.ok).toBe(false)
    expect(!got.ok && got.says).toMatch(/not ruled/)
  })
  it('no change ever means the client pays its own fee', () => {
    expect(absorbForMonth([], '2026-11')).toEqual({ ok: true, absorb: false })
  })
})
