import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { REDEEM_WORDS, codeShapeOk, lifetimePlanWords, normalizeCode, redeemedSays, seatCapSays, seatRoom, tierOfKey } from '@/lib/money/appsumo'
import { SEAT_TIERS, seatMonthCharge } from '@/lib/money/pricing-flow'

/**
 * AppSumo redemption (Pax, 2026-12-13): the words a buyer reads and the
 * lifetime seat limit, without a database.
 */
const FREE_TALK = /\b60\b|free days|days free|free trial/i

describe('an AppSumo code, as typed', () => {
  it('is read without spaces and in capitals, so a pasted code with a stray space still matches', () => {
    expect(normalizeCode('  abcd-1234 \n')).toBe('ABCD-1234')
    expect(normalizeCode(null)).toBe('')
  })
  it('is letters, digits and dashes, 4 to 64 of them', () => {
    expect(codeShapeOk('ABCD-1234')).toBe(true)
    expect(codeShapeOk('AB')).toBe(false)
    expect(codeShapeOk('AB<script>')).toBe(false)
  })
})

describe('the lifetime tiers are the three monthly tiers', () => {
  it('Tier 1, 2 and 3 cover 3, 10 and 25 team seats, the same as $49, $99 and $199 a month', () => {
    expect(SEAT_TIERS.map((t) => [t.key, t.maxSeats])).toEqual([['TIER_1', 3], ['TIER_2', 10], ['TIER_3', 25]])
    expect(tierOfKey('TIER_3')?.maxSeats).toBe(25)
    expect(tierOfKey('TIER_4')).toBeNull()
  })
})

describe('no "60 days free" anywhere in this flow', () => {
  it('none of the buyer’s sentences mention a free period', () => {
    const all = [...Object.values(REDEEM_WORDS), ...SEAT_TIERS.map(redeemedSays), seatCapSays({ tierKey: 'TIER_3', maxSeats: 25 }), seatCapSays({ tierKey: 'TIER_1', maxSeats: 3 }), lifetimePlanWords({ tierKey: 'TIER_2', maxSeats: 10, seatsInUse: 4 })]
    for (const s of all) expect(s, s).not.toMatch(FREE_TALK)
  })
  it('the redeem screen and the redeem route say nothing about free days either', () => {
    for (const f of ['src/components/settings/lifetime-panel.tsx', 'src/app/api/settings/billing/lifetime/route.ts', 'src/lib/money/appsumo.ts']) {
      const code = readFileSync(f, 'utf8').split('\n').filter((l) => !/^\s*(\*|\/\/|\/\*\*)/.test(l)).join('\n')
      expect(code, f).not.toMatch(FREE_TALK)
    }
  })
  it('a lifetime firm owes no seat month, and its reason is the purchase, never the free days', () => {
    const inside = seatMonthCharge({ startedAt: new Date('2026-12-01'), monthStart: new Date('2026-12-01'), seats: 5, shape: 'LIFETIME' })
    const after = seatMonthCharge({ startedAt: new Date('2026-01-01'), monthStart: new Date('2026-12-01'), seats: 25, shape: 'LIFETIME' })
    for (const d of [inside, after]) {
      expect(d.owed).toBe(false)
      if (!d.owed) expect(d.why).not.toMatch(FREE_TALK)
    }
  })
})

describe('the lifetime seat limit', () => {
  it('seat 25 fits Tier 3, seat 26 does not, and the refusal says the firm moves to a monthly subscription', () => {
    expect(seatRoom({ tierKey: 'TIER_3', maxSeats: 25, seatsNow: 24, adds: true })).toEqual({ ok: true })
    const r = seatRoom({ tierKey: 'TIER_3', maxSeats: 25, seatsNow: 25, adds: true })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.says).toBe('Your lifetime plan covers up to 25 team seats, and all 25 are in use. To add more, your firm moves to a monthly subscription, where each team seat past 25 is $8 a month. Ask Etyme to set it up.')
  })
  it('a smaller tier stops at its own limit and names itself', () => {
    const r = seatRoom({ tierKey: 'TIER_1', maxSeats: 3, seatsNow: 3, adds: true })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.says).toMatch(/^Your lifetime plan, Tier 1, covers up to 3 team seats/)
  })
  it('a change that adds no team seat is never refused, even at the limit', () => {
    expect(seatRoom({ tierKey: 'TIER_3', maxSeats: 25, seatsNow: 25, adds: false })).toEqual({ ok: true })
  })
})
