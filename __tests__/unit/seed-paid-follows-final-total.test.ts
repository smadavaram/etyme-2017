import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { paidAgainstFinalTotal } from '../../prisma/seed-paid'

/**
 * Decision 216 (a): the demo seed recomputes each bill's header from its
 * lines, and IN_BRIM01_001 kept the paid figure typed for the old total,
 * so it read as paid above its total. Demo data only; no money logic moves.
 */
describe('a seeded bill is never paid above its final total (decision 216)', () => {
  it('a bill seeded as paid is paid exactly its final total, whatever was typed before its lines were added', () => {
    expect(paidAgainstFinalTotal({ status: 'PAID', typedPaid: 9600, finalTotal: 4800 })).toEqual({ paid: 4800, status: 'PAID' })
    expect(paidAgainstFinalTotal({ status: 'PAID', typedPaid: 9600, finalTotal: 14400 })).toEqual({ paid: 14400, status: 'PAID' })
  })
  it('a bill seeded as partly paid keeps its part payment while it is below the final total', () => {
    expect(paidAgainstFinalTotal({ status: 'PARTIALLY_PAID', typedPaid: 5000, finalTotal: 12600 })).toEqual({ paid: 5000, status: 'PARTIALLY_PAID' })
  })
  it('a part payment that would reach the final total is the whole total, read as paid', () => {
    expect(paidAgainstFinalTotal({ status: 'PARTIALLY_PAID', typedPaid: 5000, finalTotal: 4800 })).toEqual({ paid: 4800, status: 'PAID' })
  })
  it('a bill seeded as issued carries nothing paid', () => {
    expect(paidAgainstFinalTotal({ status: 'ISSUED', typedPaid: 0, finalTotal: 4800 })).toEqual({ paid: 0, status: 'ISSUED' })
  })
  it('the seed writes each payment row from the bill’s final paid figure, never from a typed amount', () => {
    const seed = readFileSync('prisma/seed.ts', 'utf8')
    expect(seed).toContain('paidAgainstFinalTotal(')
    expect(seed).not.toMatch(/amount: (9600|5000|16200),/)
  })
})
