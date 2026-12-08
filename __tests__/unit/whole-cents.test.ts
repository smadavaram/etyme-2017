import { describe, it, expect } from 'vitest'
import { minorFromWhole, wholeForColumn, fromDecimal, fromPrismaDecimal } from '@/lib/money'
import { sumMinor, rollUpFigures } from '@/lib/money/whole-cents'

describe('whole cents (M1): a Decimal column is read and written in integer minor units', () => {
  it('a bill total of 300.30 dollars reads as exactly 30030 cents', () => {
    expect(minorFromWhole('300.30', 'USD')).toBe(30030)
  })

  it('a figure the float multiplication rounds the wrong way still reads to the cent: 1.005 dollars is 101 cents, as the database rounds it', () => {
    expect(Math.round(1.005 * 100)).toBe(100)
    expect(minorFromWhole('1.005', 'USD')).toBe(101)
    expect(fromDecimal(1.005, 'USD').minor).toBe(101)
  })

  it('the largest figure a Decimal(12, 2) column holds reads without losing a cent', () => {
    expect(minorFromWhole('9999999999.99', 'USD')).toBe(999999999999)
  })

  it('yen has no minor unit and a three-decimal dinar has three, so neither is read as a hundred', () => {
    expect(minorFromWhole('15000', 'JPY')).toBe(15000)
    expect(minorFromWhole('12.345', 'KWD')).toBe(12345)
  })

  it('a negative correction reads as negative cents', () => {
    expect(minorFromWhole('-45.10', 'USD')).toBe(-4510)
  })

  it('a Prisma Decimal reads through the same exact door', () => {
    expect(fromPrismaDecimal({ toString: () => '200.20' }, 'usd')).toEqual({ minor: 20020, currency: 'USD' })
  })

  it('cents are written to the column as text, never as a float: 30030 cents is "300.30"', () => {
    expect(wholeForColumn(30030, 'USD')).toBe('300.30')
    expect(wholeForColumn(5, 'USD')).toBe('0.05')
    expect(wholeForColumn(-4510, 'USD')).toBe('-45.10')
    expect(wholeForColumn(15000, 'JPY')).toBe('15000')
    expect(wholeForColumn(12345, 'KWD')).toBe('12.345')
  })

  it('every figure written and read back is the same number of cents', () => {
    for (const c of [0, 1, 7, 99, 100, 30030, 123456789, 999999999999]) {
      expect(minorFromWhole(wholeForColumn(c, 'USD'), 'USD')).toBe(c)
    }
  })

  it('receipts of 100.10 and 200.20 dollars settle a 300.30 dollar bill, which a float sum leaves short', () => {
    expect(100.1 + 200.2 >= 300.3).toBe(false)
    const r = rollUpFigures('300.30', ['100.10', '200.20'], 'USD')
    expect(r).toEqual({ paidMinor: 30030, totalMinor: 30030, settled: true })
  })

  it('a bill a cent short of its total is not settled', () => {
    expect(rollUpFigures('300.30', ['100.10', '200.19'], 'USD').settled).toBe(false)
  })

  it('ten receipts of ten cents add to exactly one dollar', () => {
    expect(sumMinor(Array(10).fill('0.10'), 'USD')).toBe(100)
  })

  it('a bill with no receipts is owed in full and paid nothing', () => {
    expect(rollUpFigures('50.00', [], 'USD')).toEqual({ paidMinor: 0, totalMinor: 5000, settled: false })
  })
})

import { typedAmount, columnRefuses } from '@/lib/money'

describe('a typed amount is validated as the figure that is written', () => {
  const says = 'A credit note is for a positive amount.'
  it('an empty box, a blank, null or false is refused in the sentence, never written as NaN', () => {
    for (const raw of ['', ' ', null, false, undefined, true]) {
      expect(typedAmount(raw, 'USD', says)).toEqual({ ok: false, says })
    }
  })
  it('a hexadecimal number is refused rather than written as zero', () => {
    expect(typedAmount('0x64', 'USD', says)).toEqual({ ok: false, says })
  })
  it('an amount that rounds to no cents is refused in the sentence', () => {
    expect(typedAmount('0.004', 'USD', says)).toEqual({ ok: false, says })
  })
  it('zero and a negative amount are refused', () => {
    expect(typedAmount('0', 'USD', says).ok).toBe(false)
    expect(typedAmount(-5, 'USD', says).ok).toBe(false)
  })
  it('a plain amount as text or a number reads to its exact cents', () => {
    expect(typedAmount('300.30', 'USD', says)).toEqual({ ok: true, minor: 30030 })
    expect(typedAmount(100, 'USD', says)).toEqual({ ok: true, minor: 10000 })
    expect(typedAmount('15000', 'JPY', says)).toEqual({ ok: true, minor: 15000 })
  })
  it('a three-decimal dinar is refused at a write, because the columns hold two decimals', () => {
    expect(columnRefuses('KWD')).toMatch(/three decimal places/)
    expect(typedAmount('1.005', 'KWD', says)).toMatchObject({ ok: false })
    expect(columnRefuses('USD')).toBeNull()
  })
})
