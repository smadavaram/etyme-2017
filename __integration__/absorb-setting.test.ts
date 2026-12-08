import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, resetDatabase } from './harness'
import { absorbClients, changeAbsorb } from '@/lib/money/absorb-setting-db'

/**
 * Decision 189, rule 2, on a real Postgres: the supplier's choice to pay one
 * client's fee is an append-only ledger with a sequence. Every name is made up.
 */

let agency = '', onClient = '', offClient = '', stranger = '', owner = ''

beforeAll(async () => {
  await resetDatabase()
  owner = (await prisma.person.create({ data: { name: 'Mira Okafor', primaryEmail: 'mira@absorb-agency.example' } })).id
  const worker = (await prisma.person.create({ data: { name: 'Teo Lind', primaryEmail: 'teo@absorb-worker.example' } })).id
  agency = (await prisma.company.create({ data: { name: 'Absorb Staffing', slug: 'absorb-staffing', kind: 'VENDOR', claimedAt: new Date() } })).id
  onClient = (await prisma.company.create({ data: { name: 'Brightmoor Foods', slug: 'brightmoor-foods', kind: 'CLIENT', claimedAt: new Date() } })).id
  offClient = (await prisma.company.create({ data: { name: 'Calder Works', slug: 'calder-works', kind: 'CLIENT' } })).id
  stranger = (await prisma.company.create({ data: { name: 'Dunmore Retail', slug: 'dunmore-retail', kind: 'CLIENT', claimedAt: new Date() } })).id
  for (const c of [onClient, offClient]) {
    await prisma.sellContract.create({ data: { companyId: agency, clientCompanyId: c, personId: worker, billRate: 7500, startDate: new Date('2026-11-01T00:00:00Z') } })
  }
}, 300_000)

describe('who pays a client’s fee, on the record', () => {
  it('the list holds every client the firm bills on a contract, each paying its own fee until a change says otherwise', async () => {
    const rows = await absorbClients(agency, prisma)
    expect(rows.map((r) => [r.name, r.onEtyme, r.absorb])).toEqual([['Brightmoor Foods', true, false], ['Calder Works', false, false]])
  })

  it('the Owner’s change is written as one row with sequence 1, who made it and why, and the list reads it back', async () => {
    const got = await changeAbsorb({ supplierCompanyId: agency, clientCompanyId: onClient, byPersonId: owner, toAbsorb: true, reason: 'Agreed at renewal' }, prisma)
    expect(got).toMatchObject({ ok: true, row: { seq: 1 } })
    expect(await prisma.clientFeeAbsorbChange.findMany({ where: { supplierCompanyId: agency, clientCompanyId: onClient } })).toMatchObject([{ seq: 1, fromAbsorb: false, toAbsorb: true, byPersonId: owner, reason: 'Agreed at renewal' }])
    expect((await absorbClients(agency, prisma)).find((r) => r.clientCompanyId === onClient)).toMatchObject({ absorb: true, reason: 'Agreed at renewal' })
  })

  it('handing the fee back appends sequence 2 and leaves sequence 1 untouched', async () => {
    expect(await changeAbsorb({ supplierCompanyId: agency, clientCompanyId: onClient, byPersonId: owner, toAbsorb: false, reason: 'Renewal ended' }, prisma)).toMatchObject({ ok: true, row: { seq: 2, fromAbsorb: true } })
    const rows = await prisma.clientFeeAbsorbChange.findMany({ where: { supplierCompanyId: agency, clientCompanyId: onClient }, orderBy: { seq: 'asc' } })
    expect(rows.map((r) => [r.seq, r.toAbsorb, r.reason])).toEqual([[1, true, 'Agreed at renewal'], [2, false, 'Renewal ended']])
  })

  it('two changes saved at the same moment write one row, and the second is refused in a sentence', async () => {
    const both = await Promise.all([1, 2].map(() => changeAbsorb({ supplierCompanyId: agency, clientCompanyId: onClient, byPersonId: owner, toAbsorb: true, reason: 'Race' }, prisma)))
    expect(both.filter((b) => b.ok)).toHaveLength(1)
    expect(both.find((b) => !b.ok)).toMatchObject({ says: expect.any(String) })
    expect(await prisma.clientFeeAbsorbChange.count({ where: { supplierCompanyId: agency, clientCompanyId: onClient } })).toBe(3)
  })

  it('nothing is written for a client not on Etyme or a firm the agency does not bill', async () => {
    expect(await changeAbsorb({ supplierCompanyId: agency, clientCompanyId: offClient, byPersonId: owner, toAbsorb: true, reason: 'why' }, prisma)).toMatchObject({ ok: false })
    expect(await changeAbsorb({ supplierCompanyId: agency, clientCompanyId: stranger, byPersonId: owner, toAbsorb: true, reason: 'why' }, prisma)).toMatchObject({ ok: false })
    expect(await prisma.clientFeeAbsorbChange.count({ where: { clientCompanyId: { in: [offClient, stranger] } } })).toBe(0)
  })
})
