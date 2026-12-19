import { describe, it, expect } from 'vitest'
import { searchCourses, readScope, namedFirms, isFree, type CourseRow } from '@/lib/training/course-search'
import { jobGaps } from '@/lib/training/paths/for-skills'

const firm = (id: string, open = true) => ({ id, name: `Firm ${id}`, slug: `firm-${id}`, open })
const row = (id: string, f: ReturnType<typeof firm>, o: Partial<CourseRow> = {}): CourseRow =>
  ({ id, title: `Course ${id}`, description: null, category: null, trackKey: 'kids', price: null, isPublic: false, firm: f, ...o })
const base = { q: '', own: new Set(['a']), named: new Set<string>(), shelfFirmId: null, enrolled: new Map<string, string>() }

describe('Trainings search across her own firm, named firms and the directory (Pax, 2026-12-12)', () => {
  const rows = [
    row('own', firm('a')),
    row('pubB', firm('b'), { isPublic: true }),
    row('privB', firm('b')),
    row('paidB', firm('b'), { isPublic: true, price: 4900 }),
    row('offC', firm('c', false), { isPublic: true }),
  ]
  it('her own firm shows every course of a firm she belongs to, and nothing else', () => {
    expect(searchCourses(rows, { ...base, scope: 'OWN' }).map((f) => f.id)).toEqual(['own'])
  })
  it('a named firm shows only its published courses', () => {
    const ids = searchCourses(rows, { ...base, scope: 'NAMED', named: new Set(['firm-b']) }).map((f) => f.id)
    expect(ids.sort()).toEqual(['paidB', 'pubB'])
  })
  it('the directory shows her own and every published course, never a private one or a firm with Trainings off', () => {
    const ids = searchCourses(rows, { ...base, scope: 'DIRECTORY' }).map((f) => f.id)
    expect(ids).toContain('own')
    expect(ids).toEqual(expect.arrayContaining(['pubB', 'paidB']))
    expect(ids).not.toContain('privB')
    expect(ids).not.toContain('offC')
  })
  it('free and paid sit side by side, and the amount never leaves the library', () => {
    const found = searchCourses(rows, { ...base, scope: 'DIRECTORY' })
    expect(found.find((f) => f.id === 'paidB')).toMatchObject({ free: false })
    expect(found.find((f) => f.id === 'pubB')).toMatchObject({ free: true })
    expect(JSON.stringify(found)).not.toMatch(/4900|49/)
    expect(isFree({ price: null })).toBe(true)
    expect(isFree({ price: 0 })).toBe(true)
    expect(isFree({ price: 100 })).toBe(false)
  })
  it('an unknown scope reads as the directory, and at most ten named firms are kept', () => {
    expect(readScope('nonsense')).toBe('DIRECTORY')
    expect(readScope('own')).toBe('OWN')
    expect(namedFirms(Array.from({ length: 12 }, (_, i) => `f${i}`).join(','))).toHaveLength(10)
  })
})

describe('a job-ready path is made only from the skills she lacks', () => {
  it('compares skills without regard to case or spaces, and names each missing one once', () => {
    expect(jobGaps(['Python', ' SQL ', 'sql', 'Kubernetes'], ['python', 'Docker'])).toEqual(['SQL', 'Kubernetes'])
  })
  it('a person who lists every skill the job asks for lacks nothing', () => {
    expect(jobGaps(['Python'], ['PYTHON'])).toEqual([])
  })
})
