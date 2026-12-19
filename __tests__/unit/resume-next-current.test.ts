import { describe, it, expect } from 'vitest'
import { nextCurrent, lastOne } from '@/lib/resumes'

/**
 * Three-rule check, rule 1 (Pax 2026-12-13): a person who still has CVs on
 * file always has a current one, so deleting the current CV hands
 * "current" to the newest one left.
 */

const v = (id: string, day: number, over: Partial<{ isCurrent: boolean; deletedAt: Date | null }> = {}) => ({
  id, label: `CV ${id}`, fileName: `${id}.pdf`, sizeBytes: 1000,
  isCurrent: over.isCurrent ?? false,
  createdAt: new Date(Date.UTC(2026, 10, day)),
  deletedAt: over.deletedAt ?? null,
  sentTo: [] as string[],
})

describe('which CV becomes current when one is deleted', () => {
  it('hands current to the newest version left when the current one goes', () => {
    const all = [v('a', 1), v('b', 5), v('c', 9, { isCurrent: true }), v('d', 3)]
    expect(nextCurrent(all, 'c')).toBe('b')
  })

  it('skips versions already deleted', () => {
    const all = [v('a', 1), v('b', 5, { deletedAt: new Date() }), v('c', 9, { isCurrent: true })]
    expect(nextCurrent(all, 'c')).toBe('a')
  })

  it('changes nothing when the one deleted was not current', () => {
    const all = [v('a', 1, { isCurrent: true }), v('b', 5)]
    expect(nextCurrent(all, 'b')).toBeNull()
  })

  it('leaves none when the last one goes, which lastOne says first', () => {
    const all = [v('a', 1, { isCurrent: true })]
    expect(nextCurrent(all, 'a')).toBeNull()
    expect(lastOne(all, 'a')).toBe(true)
  })

  it('names nothing for an id that is not on the list', () => {
    expect(nextCurrent([v('a', 1, { isCurrent: true })], 'zz')).toBeNull()
  })
})
