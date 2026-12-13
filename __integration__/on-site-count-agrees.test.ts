import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { GET as program } from '@/app/api/program/route'
import { GET as regions } from '@/app/api/program/regions/route'
import { GET as people } from '@/app/api/people/route'
import { GET as tenure } from '@/app/api/tenure/route'

/**
 * UI defect R5, "on-site counts disagree" (Pax, 2026-12-13; trust first).
 * A client reads how many people it has on site on four screens: the
 * program page, the regions page, the people register and the tenure
 * ledger. They must give the same number. The register counted only
 * people a supplier had submitted, so a contract loaded straight onto
 * the program (Northbend's Tobias Lindqvist, Corvane's whole import) was
 * on site everywhere but there.
 */

const onSiteEverywhere = async (email: string) => {
  as(email)
  const p = await json(await program(req('GET', '/api/program')))
  const r = await json(await regions(req('GET', '/api/program/regions')))
  const g = await json(await people(req('GET', '/api/people')))
  const t = await json(await tenure(req('GET', '/api/tenure')))
  for (const x of [p, r, g, t]) expect(x.status, JSON.stringify(x.body).slice(0, 300)).toBe(200)
  return {
    program: p.body.data.summary.activeContractors,
    regions: r.body.data.total.contractors,
    register: g.body.data.people.filter((x: any) => x.onSite).length,
    tenure: (t.body.data.people ?? t.body.data.rows).filter((x: any) => x.onSite).length,
    registerRows: g.body.data.people,
  }
}

describe('every screen gives a client the same on-site count', () => {
  beforeAll(async () => { await freshWorld() })

  for (const [slug, expected] of [['world-northbend', 8], ['world-cavanaugh', 5], ['world-harlow-health', 5], ['world-corvane', 359]] as const) {
    it(`${slug}: program, regions, register and tenure all say ${expected}`, async () => {
      const n = await onSiteEverywhere(`${slug}@demo.etyme.local`)
      expect({ program: n.program, regions: n.regions, register: n.register, tenure: n.tenure })
        .toEqual({ program: expected, regions: expected, register: expected, tenure: expected })
    }, 120_000)
  }

  it('a person placed with no submission is on the register as placed, never as rejected', async () => {
    const n = await onSiteEverywhere('world-northbend@demo.etyme.local')
    const tobias = n.registerRows.find((x: any) => x.name === 'Tobias Lindqvist')
    expect(tobias).toBeTruthy()
    expect(tobias.onSite).toBe(true)
    expect(tobias.state).toBe('PLACED')
    expect(tobias.offers).toEqual([])
  }, 120_000)

  it('a person who only signed and has not started is listed but not counted on site', async () => {
    const n = await onSiteEverywhere('world-northbend@demo.etyme.local')
    const notStarted = n.registerRows.filter((x: any) => !x.onSite && x.startingOn)
    for (const x of notStarted) expect(x.onSite).toBe(false)
    expect(n.register).toBe(n.program)
  }, 120_000)
})
