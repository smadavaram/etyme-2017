import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'

import { POST as decide } from '@/app/api/identity/route'
import { GET as horizon } from '@/app/api/governance/horizon/route'
import { GET as tenure } from '@/app/api/tenure/route'
import { daysOnSite, monthsOf } from '@/lib/tenure-days'

/**
 * Tenure is computed, never typed (ruling of 2026-12-14).
 *
 * Two doors kept a figure of their own. Deciding that two records are
 * one person saved whatever month count the request carried and read it
 * back as that person's tenure. And the horizon added one figure per
 * contract, so a chain's two rungs over the same months read double.
 *
 *   Northbend Athletic  an eighteen-month limit and a ninety-day break.
 */

const OFFICER = 'world-northbend-compliance@demo.etyme.local'
const DAY = 86_400_000

let northbend = ''
let vendors: { id: string }[] = []

const day = (s: string) => new Date(`${s}T00:00:00Z`)

async function person(name: string) {
  const slug = name.toLowerCase().replace(/[^a-z]+/g, '-')
  return prisma.person.create({ data: { name, primaryEmail: `${slug}@computed-tenure.test` } })
}

async function contract(personId: string, vendor: number, startDate: Date, endDate: Date | null, state: string) {
  return prisma.sellContract.create({
    data: {
      companyId: vendors[vendor].id, clientCompanyId: northbend, personId,
      billRate: 10_000, startDate, endDate, state: state as any,
    },
  })
}

async function decideOn(body: Record<string, unknown>) {
  as(OFFICER)
  return json(await decide(req('POST', '/api/identity', body)))
}

async function horizonFor(personId: string) {
  as(OFFICER)
  const r = await json(await horizon(req('GET', '/api/governance/horizon?days=365')))
  expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
  return (r.body.data.horizon as any[]).filter((i) => i.subject.id === personId && i.kind === 'TENURE_CAP')
}

beforeAll(async () => {
  await freshWorld()
  const client = await prisma.company.findFirstOrThrow({ where: { name: 'Northbend Athletic' }, select: { id: true } })
  northbend = client.id
  vendors = await prisma.company.findMany({ where: { kind: { in: ['VENDOR', 'GSI'] } }, select: { id: true }, take: 2 })
}, 120_000)

describe('deciding two records are one person records months the server worked out', () => {
  let a = ''
  let b = ''

  beforeAll(async () => {
    a = (await person('Ilse Varga')).id
    b = (await person('Ilse Varga-Holm')).id
    // The same twelve months, once under each supplier.
    await contract(a, 0, day('2025-01-01'), day('2025-12-31'), 'ENDED')
    await contract(b, 1, day('2025-01-01'), day('2025-12-31'), 'ENDED')
  })

  it('does not believe a month count sent in the request', async () => {
    const r = await decideOn({ aId: a, bId: b, same: true, monthsIfSame: 999 })
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    const [first, second] = [a, b].sort()
    const row = await prisma.identityMatch.findUniqueOrThrow({
      where: { companyId_personAId_personBId: { companyId: northbend, personAId: first, personBId: second } },
    })
    expect(row.monthsIfSame).toBe(12)
    expect(row.state).toBe('CONFIRMED')
  })

  it('says the figure it worked out, counting the overlap once', async () => {
    const r = await decideOn({ aId: a, bId: b, same: true, monthsIfSame: 999 })
    expect(r.body.data.says).toContain('12 months here')
    expect(r.body.data.says).not.toContain('999')
    expect(r.body.data.says).not.toContain('24')
  })

  it('works it out again when the pair is decided a second time, so the record is as of that decision', async () => {
    await contract(a, 0, day('2026-01-01'), day('2026-06-30'), 'ENDED')
    const r = await decideOn({ aId: a, bId: b, same: false, note: 'Two different people after all.', monthsIfSame: 1 })
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    const [first, second] = [a, b].sort()
    const row = await prisma.identityMatch.findUniqueOrThrow({
      where: { companyId_personAId_personBId: { companyId: northbend, personAId: first, personBId: second } },
    })
    expect(row.state).toBe('DISMISSED')
    expect(row.monthsIfSame).toBe(18)
  })

  it('counts only time on site: a cancelled contract and a draft add nothing', async () => {
    const c = (await person('Otis Brandvold')).id
    const e = (await person('Otis Brandvold-Reyes')).id
    await contract(c, 0, day('2025-01-01'), day('2025-03-31'), 'ENDED')
    await contract(c, 0, day('2023-01-01'), null, 'CANCELLED')
    await contract(e, 1, day('2024-01-01'), day('2024-12-31'), 'DRAFT')
    await contract(e, 1, day('2025-07-01'), day('2025-09-30'), 'ENDED')
    await decideOn({ aId: c, bId: e, same: true })
    const [first, second] = [c, e].sort()
    const row = await prisma.identityMatch.findUniqueOrThrow({
      where: { companyId_personAId_personBId: { companyId: northbend, personAId: first, personBId: second } },
    })
    expect(row.monthsIfSame).toBe(6)
  })

  it('counts a contract still running to today', async () => {
    const c = (await person('Maren Adeyemi')).id
    const e = (await person('Maren Adeyemi-Lund')).id
    const started = new Date(Date.now() - 200 * DAY)
    await contract(c, 0, started, null, 'IN_PROGRESS')
    await contract(e, 1, started, null, 'IN_PROGRESS')
    await decideOn({ aId: c, bId: e, same: true })
    const [first, second] = [c, e].sort()
    const row = await prisma.identityMatch.findUniqueOrThrow({
      where: { companyId_personAId_personBId: { companyId: northbend, personAId: first, personBId: second } },
    })
    expect(row.monthsIfSame).toBe(monthsOf(daysOnSite([{ startDate: started, endDate: null }])))
    expect(row.monthsIfSame).toBe(6)
  })
})

describe('what is about to go wrong reads the same tenure as the Tenure page', () => {
  it('somebody ten months in under a prime and its sub-vendor at once is not called past an eighteen-month limit', async () => {
    const p = await person('Halvard Okonkwo')
    const started = new Date(Date.now() - 300 * DAY)
    await contract(p.id, 0, started, null, 'IN_PROGRESS')
    await contract(p.id, 1, started, null, 'IN_PROGRESS')

    const items = await horizonFor(p.id)
    expect(items).toHaveLength(1)
    expect(items[0].headline).toContain('reaches the 18-month time limit on')
    expect(items[0].headline).not.toContain('is past')

    as(OFFICER)
    const ledger = await json(await tenure(req('GET', '/api/tenure')))
    const row = ledger.body.data.people.find((x: any) => x.personId === p.id)
    // Three hundred days, once, whichever side of midnight the run falls.
    expect([300, 301]).toContain(row.countedDays)
    expect(row.status).toBe('OK')
  })

  it('a contract cancelled long ago with no end date is not eighteen months of anything', async () => {
    const p = await person('Signe Abara')
    await contract(p.id, 0, new Date(Date.now() - 900 * DAY), null, 'CANCELLED')
    await contract(p.id, 1, new Date(Date.now() - 30 * DAY), null, 'IN_PROGRESS')

    // One month in against eighteen: the limit is more than a year away,
    // so nothing is on the horizon for them at all.
    expect(await horizonFor(p.id)).toHaveLength(0)
  })

  it('somebody really past the limit still reads past it', async () => {
    const p = await person('Corin Achterberg')
    await contract(p.id, 0, new Date(Date.now() - 600 * DAY), null, 'IN_PROGRESS')

    const items = await horizonFor(p.id)
    expect(items).toHaveLength(1)
    expect(items[0].headline).toContain('is past the 18-month time limit')
  })
})
