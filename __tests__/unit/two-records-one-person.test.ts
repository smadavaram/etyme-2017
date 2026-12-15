import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { onePersonFrom, byOnePerson, countedAcrossSays, EVERY_RECORD_APART } from '@/lib/same-person'
import { daysOnSite, standingAgainstLimit } from '@/lib/tenure-days'
import { tenureWarningsFor } from '@/lib/twin/rules/tenure'

/**
 * Two records confirmed as the same person have one tenure.
 *
 * Ruled by Pax, 2026-12-14: "when two records are confirmed as the same
 * person, they merge into ONE person record ... There is no separate
 * tenure to combine; if the merge leaves two placement sets on one
 * record, the computed tenure must read across both."
 *
 * This file checks the part with no database: who counts as one person,
 * how lines are grouped, and that the one tenure calculation, handed
 * both records' lines, gives the answer for the person.
 */

const DAY = 86_400_000
const NOW = new Date('2026-12-15T00:00:00Z')
const ago = (days: number) => new Date(NOW.getTime() - days * DAY)

describe('which records are one person', () => {
  it('a record nobody linked is its own person', () => {
    const one = onePersonFrom([])
    expect(one.keyOf('p1')).toBe('p1')
    expect(one.recordsOf('p1')).toEqual(['p1'])
    expect(one.countOf('p1')).toBe(1)
  })

  it('two confirmed records share one key, whichever one is asked about', () => {
    const one = onePersonFrom([{ personAId: 'p1', personBId: 'p2' }])
    expect(one.keyOf('p1')).toBe(one.keyOf('p2'))
    expect(one.countOf('p1')).toBe(2)
    expect(one.countOf('p2')).toBe(2)
  })

  it('the record asked about comes first in its own list', () => {
    const one = onePersonFrom([{ personAId: 'p1', personBId: 'p2' }])
    expect(one.recordsOf('p1')).toEqual(['p1', 'p2'])
    expect(one.recordsOf('p2')).toEqual(['p2', 'p1'])
  })

  it('links chain, so A with B and B with C is one person with three records', () => {
    const one = onePersonFrom([
      { personAId: 'a', personBId: 'b' },
      { personAId: 'b', personBId: 'c' },
    ])
    expect(new Set([one.keyOf('a'), one.keyOf('b'), one.keyOf('c')]).size).toBe(1)
    expect(one.recordsOf('c').sort()).toEqual(['a', 'b', 'c'])
  })

  it('the key does not depend on the order the links were confirmed in', () => {
    const forward = onePersonFrom([{ personAId: 'a', personBId: 'b' }, { personAId: 'b', personBId: 'c' }])
    const backward = onePersonFrom([{ personAId: 'c', personBId: 'b' }, { personAId: 'b', personBId: 'a' }])
    expect(forward.keyOf('c')).toBe(backward.keyOf('c'))
  })

  it('a link between one pair leaves everybody else apart', () => {
    const one = onePersonFrom([{ personAId: 'p1', personBId: 'p2' }])
    expect(one.keyOf('p3')).toBe('p3')
    expect(one.keyOf('p3')).not.toBe(one.keyOf('p1'))
  })

  it('a record linked to itself, or a link with a blank side, changes nothing', () => {
    const one = onePersonFrom([{ personAId: 'p1', personBId: 'p1' }, { personAId: '', personBId: 'p2' }])
    expect(one.countOf('p1')).toBe(1)
    expect(one.countOf('p2')).toBe(1)
  })

  it('widening a list of people adds every record linked to one of them, once', () => {
    const one = onePersonFrom([{ personAId: 'p1', personBId: 'p2' }])
    expect(one.widen(['p1', 'p3', 'p1']).sort()).toEqual(['p1', 'p2', 'p3'])
  })

  it('with no links, nobody is joined to anybody', () => {
    expect(EVERY_RECORD_APART.recordsOf('x')).toEqual(['x'])
    expect(EVERY_RECORD_APART.widen(['x', 'y'])).toEqual(['x', 'y'])
  })
})

describe('lines are grouped by person, not by record', () => {
  const lines = [
    { personId: 'p1', n: 1 },
    { personId: 'p3', n: 2 },
    { personId: 'p2', n: 3 },
    { personId: 'p1', n: 4 },
  ]

  it('two confirmed records are one group holding the lines of both', () => {
    const groups = byOnePerson(lines, onePersonFrom([{ personAId: 'p1', personBId: 'p2' }]))
    expect(groups.size).toBe(2)
    expect(groups.get('p1')!.map((l) => l.n)).toEqual([1, 3, 4])
    expect(groups.get('p3')!.map((l) => l.n)).toEqual([2])
  })

  it('a group goes by the record on its first line, and every line keeps its own record', () => {
    const groups = byOnePerson([{ personId: 'p2' }, { personId: 'p1' }], onePersonFrom([{ personAId: 'p1', personBId: 'p2' }]))
    expect([...groups.keys()]).toEqual(['p2'])
    expect(groups.get('p2')!.map((l) => l.personId)).toEqual(['p2', 'p1'])
  })

  it('with no links, the grouping is the one there always was: one group a record', () => {
    const groups = byOnePerson(lines, EVERY_RECORD_APART)
    expect([...groups.keys()].sort()).toEqual(['p1', 'p2', 'p3'])
  })
})

describe('the one tenure calculation, handed both records, gives the person’s tenure', () => {
  // Record one: 270 days through one supplier, ended. Record two: the
  // next day onward through another supplier, still on site.
  const first = { startDate: ago(560), endDate: ago(291) }
  const second = { startDate: ago(290), endDate: null }
  const rules = { capMonths: 18, breakDays: 90 }

  it('the days span both sets of placements', () => {
    expect(daysOnSite([first], NOW)).toBe(270)
    expect(daysOnSite([second], NOW)).toBe(290)
    expect(daysOnSite([first, second], NOW)).toBe(560)
  })

  it('placements over the same weeks on the two records are those weeks once, not twice', () => {
    const same = { startDate: ago(200), endDate: ago(101) }
    expect(daysOnSite([same, { ...same }], NOW)).toBe(daysOnSite([same], NOW))
  })

  it('neither record is past an 18-month limit alone, and the person is', () => {
    const alone1 = standingAgainstLimit([{ ...first, live: false }], rules, NOW)
    const alone2 = standingAgainstLimit([{ ...second, live: true }], rules, NOW)
    const together = standingAgainstLimit([{ ...first, live: false }, { ...second, live: true }], rules, NOW)
    expect(alone1.pastLimit).toBe(false)
    expect(alone2.pastLimit).toBe(false)
    expect(together.pastLimit).toBe(true)
    expect(together.countedDays).toBe(560)
  })

  it('the twin warns once about the person, on all their lines, where it warned about neither record', () => {
    const lines = [
      { personId: 'p1', personName: 'Asha Varma', supplierName: 'First Supplier', ...first, live: false },
      { personId: 'p2', personName: 'A Varma', supplierName: 'Second Supplier', startDate: second.startDate, endDate: new Date(NOW.getTime() + 60 * DAY), live: true },
    ]
    const limit = { capMonths: 18, breakDays: 90, warnAtDays: [90, 60, 30] }
    expect(tenureWarningsFor(lines, limit, NOW)).toEqual([])
    const warned = tenureWarningsFor(lines, limit, NOW, onePersonFrom([{ personAId: 'p1', personBId: 'p2' }]))
    expect(warned).toHaveLength(1)
    expect(warned[0].tier).toBe('BREACH')
    expect(warned[0].daysOnSite).toBe(560)
    expect(warned[0].suppliers).toEqual(['First Supplier', 'Second Supplier'])
  })
})

describe('what the screens say', () => {
  it('a row counted across two records says so', () => {
    expect(countedAcrossSays(2)).toBe('Counted across 2 records confirmed as one person.')
    expect(countedAcrossSays(3)).toBe('Counted across 3 records confirmed as one person.')
  })

  it('a row for one record says nothing', () => {
    expect(countedAcrossSays(1)).toBeNull()
    expect(countedAcrossSays(0)).toBeNull()
  })
})

describe('every reader that works out tenure at a client reads the confirmed links', () => {
  const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')
  const readers = [
    'src/app/api/tenure/route.ts',
    'src/app/api/people/[id]/route.ts',
    'src/app/api/people/route.ts',
    'src/lib/governance.ts',
    'src/app/api/submissions/route.ts',
    'src/app/api/governance/horizon/route.ts',
    'src/lib/agents/compliance-watch.ts',
    'src/lib/twin/rules/tenure.ts',
    'src/app/api/alumni/route.ts',
    'src/app/api/alumni/ask-back/route.ts',
    'src/app/api/program/regions/read.ts',
    'src/lib/team-structure/read.ts',
    'src/app/api/requirements/[id]/screen/route.ts',
  ]
  for (const path of readers) {
    it(`${path} asks which records are one person`, () => {
      const source = read(path)
      expect(source).toContain("from '@/lib/same-person'")
      expect(source).toMatch(/onePersonAt\(/)
    })
  }

  it('the link is read from confirmed rows only, and only the asking client’s', () => {
    const source = read('src/lib/same-person.ts')
    expect(source).toContain("where: { companyId: clientCompanyId, state: 'CONFIRMED' }")
  })

  it('nothing about tenure is stored on the link: same-person writes nothing', () => {
    const source = read('src/lib/same-person.ts')
    expect(source).not.toMatch(/\.(create|update|upsert|delete)(Many)?\(/)
  })
})
