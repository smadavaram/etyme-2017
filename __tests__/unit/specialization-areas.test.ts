import { describe, it, expect } from 'vitest'
import {
  evidenceAreas, specializationAreas, readOwnerAreas, areaOf, groupByArea, type AreaEvidence,
} from '@/lib/public-site/board'

/** Record 157, Amendment 3: the board and the bench are organized by the firm's proven strength. */

const ev = (kind: AreaEvidence['kind'], id: string, skills: string[]): AreaEvidence => ({ kind, id, skills })
const record = [
  ev('PLACEMENT', 'p1', ['SAP FICO', 'SAP CO']),
  ev('COMPLETED', 'p2', ['sap fico']),
  ev('BENCH', 'b1', ['SAP RAR', 'SAP FICO']),
  ev('BENCH', 'b2', ['SAP BRIM']),
]

describe('specialization areas', () => {
  it('an area is read from placements, bench yeses and completed engagements, ranked by that evidence', () => {
    const areas = evidenceAreas(record)
    expect(areas[0]).toMatchObject({ name: 'SAP FICO', evidence: 3, by: 'RECORD' })
    expect(areas.map((a) => a.name)).toEqual(['SAP FICO', 'SAP BRIM', 'SAP CO', 'SAP RAR'])
  })

  it('no area is invented: with no evidence and no owner naming there are none', () => {
    expect(specializationAreas([], [])).toEqual([])
    expect(evidenceAreas([ev('BENCH', 'b', [])])).toEqual([])
  })

  it('an area is named in the record’s own spelling, never a family Etyme made up', () => {
    const names = evidenceAreas(record).map((a) => a.name)
    for (const n of names) expect(record.some((r) => r.skills.includes(n))).toBe(true)
  })

  it('one row counts once for an area however often it repeats the skill', () => {
    expect(evidenceAreas([ev('BENCH', 'b', ['Spark', 'spark', ' Spark '])])[0].evidence).toBe(1)
  })

  it('the owner’s own areas replace the reading, in her order, with the record’s evidence counted', () => {
    const areas = specializationAreas(record, [{ name: 'SAP Revenue', skills: ['SAP RAR', 'SAP BRIM'] }, { name: 'SAP Finance', skills: ['SAP FICO'] }])
    expect(areas).toEqual([
      { name: 'SAP Revenue', skills: ['SAP RAR', 'SAP BRIM'], evidence: 2, by: 'OWNER' },
      { name: 'SAP Finance', skills: ['SAP FICO'], evidence: 3, by: 'OWNER' },
    ])
  })

  it('an area the owner named stands on her naming even with no evidence yet', () => {
    expect(specializationAreas([], [{ name: 'Group Reporting', skills: [] }])).toEqual([
      { name: 'Group Reporting', skills: ['Group Reporting'], evidence: 0, by: 'OWNER' },
    ])
  })

  it('a malformed or repeated owner area is dropped, never guessed at', () => {
    expect(readOwnerAreas(null)).toEqual([])
    expect(readOwnerAreas([{ name: 'x' }, { name: 'SAP', skills: ['SAP FICO', 3] }, { name: 'sap' }, 'junk'])).toEqual([
      { name: 'SAP', skills: ['SAP FICO'] },
    ])
  })

  it('a pipeline role drafted from a skill family is filed under its area', () => {
    const areas = evidenceAreas(record)
    expect(areaOf(['SAP FICO', 'Controlling'], areas)).toBe('SAP FICO')
    expect(areaOf(['Payroll'], areas)).toBeNull()
  })

  it('the board groups postings by the firm’s specialization areas, in the areas’ order', () => {
    const areas = specializationAreas(record, [{ name: 'SAP Revenue', skills: ['SAP RAR'] }, { name: 'SAP Finance', skills: ['SAP FICO'] }])
    const jobs = [
      { id: 'a', skills: ['SAP FICO'] }, { id: 'b', skills: ['Java'] }, { id: 'c', skills: ['SAP RAR'] },
    ]
    const groups = groupByArea(jobs, areas, (j) => j.skills)
    expect(groups.map((g) => [g.area, g.items.map((i) => i.id)])).toEqual([
      ['SAP Revenue', ['c']], ['SAP Finance', ['a']], [null, ['b']],
    ])
  })

  it('an empty area is not drawn and nothing is dropped from the board', () => {
    const areas = specializationAreas([], [{ name: 'Empty', skills: ['Cobol'] }, { name: 'Data', skills: ['Spark'] }])
    const groups = groupByArea([{ s: ['Spark'] }, { s: ['Go'] }], areas, (x) => x.s)
    expect(groups.map((g) => g.area)).toEqual(['Data', null])
    expect(groups.flatMap((g) => g.items)).toHaveLength(2)
  })

  it('with no areas the board is one plain list', () => {
    expect(groupByArea([{ s: ['Go'] }], [], (x) => x.s)).toEqual([{ area: null, items: [{ s: ['Go'] }] }])
  })
})
