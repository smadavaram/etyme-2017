import { describe, it, expect } from 'vitest'
import { foldTrainingCounts } from '@/lib/training/console-counts'

describe('the trainings console folds rows into counts (181 §6)', () => {
  const names = new Map([['a', 'Acme Staffing'], ['b', 'Birch Talent']])
  const r = foldTrainingCounts({
    names,
    courses: [{ companyId: 'a', adopted: false }, { companyId: 'a', adopted: true }, { companyId: 'b', adopted: false }],
    enrolments: [{ companyId: 'a', finished: true }, { companyId: 'a', finished: false }, { companyId: 'b', finished: true }, { companyId: 'a', finished: true }],
    shown: [{ companyId: 'a' }, { companyId: 'z' }],
  })
  it('counts each firm, most enrolled first', () => {
    expect(r.firms[0]).toEqual({ firm: 'Acme Staffing', courses: 2, fromAnotherFirm: 1, enrolled: 3, finished: 2, shown: 1 })
    expect(r.firms[1]).toEqual({ firm: 'Birch Talent', courses: 1, fromAnotherFirm: 0, enrolled: 1, finished: 1, shown: 0 })
  })
  it('a firm no longer listed is counted under a plain label, never dropped', () => {
    expect(r.firms.find((f) => f.firm === 'A firm no longer listed')?.shown).toBe(1)
  })
  it('the total is the sum of the firms', () => {
    expect(r.total).toEqual({ courses: 3, fromAnotherFirm: 1, enrolled: 4, finished: 3, shown: 2 })
  })
})
