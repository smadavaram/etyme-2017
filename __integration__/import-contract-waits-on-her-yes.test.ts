import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, as, req, json, freshWorld } from './harness'
import { POST as commitImport } from '@/app/api/imports/[id]/commit/route'

/**
 * Decision 151 (2026-12-02): no placement without the person's own yes.
 * An import writes a row's contract only where the firm employs her, she
 * gave a live yes to its bench, or she is the firm. Every other row's
 * contract stays on the import row, and the summary says it waits.
 */

const D = '@demo.etyme.local'
const TELLISFORD_OWNER = `world-tellisford${D}`
let tellisford = ''
let body: any
const ids: Record<string, string> = {}
const START = '2026-11-02T00:00:00.000Z'

beforeAll(async () => {
  await freshWorld()
  tellisford = (await prisma.company.findUniqueOrThrow({ where: { slug: 'world-tellisford' }, select: { id: true } })).id

  // Somebody who said yes to Tellisford's bench and has not withdrawn it.
  const yes = await prisma.person.create({ data: { name: 'Lena Brook', primaryEmail: 'lena@brook-import.example' } })
  const prof = await prisma.consultantProfile.create({ data: { personId: yes.id, skills: ['dbt'], visibility: 'INTERNAL' } })
  await prisma.benchListing.create({ data: { consultantId: prof.id, companyId: tellisford, tier: 'RETAINED', state: 'GRANTED', invitedAt: new Date(), respondedAt: new Date(), grantedAt: new Date() } })
  await prisma.context.create({ data: { personId: yes.id, companyId: tellisford, type: 'CONSULTANT' } })
  ids.yes = yes.id

  const imp = await prisma.import.create({
    data: { companyId: tellisford, kind: 'PEOPLE', fileName: 'tellisford-151.csv', mapping: { mappings: [], unmapped: [], warnings: [], refused: [] }, rowCount: 3, issueCount: 0 },
  })
  const rows = [
    { name: 'Omar Invite', email: 'omar@invite-import.example', contractType: 'C2C', skills: ['Kafka'], payRate: 60, billRate: 80, startDate: START },
    { name: 'Wei Payroll', email: 'wei@payroll-import.example', contractType: 'W2', skills: ['SAP'], payRate: 40, billRate: 70, startDate: START },
    { name: 'Lena Brook', email: 'lena@brook-import.example', contractType: 'C2C', skills: ['dbt'], payRate: 55, billRate: 75, startDate: START },
  ]
  for (const parsed of rows) await prisma.importRow.create({ data: { importId: imp.id, raw: parsed as object, parsed: parsed as object, issues: [] } })
  as(TELLISFORD_OWNER)
  const r = await json(await commitImport(req('POST', `/api/imports/${imp.id}/commit`), { params: Promise.resolve({ id: imp.id }) }))
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  body = r.body.data
  ids.invite = (await prisma.person.findUniqueOrThrow({ where: { primaryEmail: 'omar@invite-import.example' } })).id
  ids.payroll = (await prisma.person.findUniqueOrThrow({ where: { primaryEmail: 'wei@payroll-import.example' } })).id
}, 600_000)

describe('an import writes a contract only for somebody who said yes', () => {
  it('a contractor row whose listing is only an invitation writes no contract, and the summary says it waits on their yes', async () => {
    expect(await prisma.sellContract.count({ where: { personId: ids.invite } })).toBe(0)
    expect(await prisma.buyContractCandidate.count({ where: { personId: ids.invite } })).toBe(0)
    expect(body.contractWaits.map((w: any) => w.name)).toEqual(['Omar Invite'])
    expect(body.message).toContain('Omar Invite: contract waits on their yes')
  })

  it('an own-employee W2 row writes its contract as before', async () => {
    expect(await prisma.sellContract.count({ where: { personId: ids.payroll, companyId: tellisford } })).toBe(1)
    expect(await prisma.buyContractCandidate.count({ where: { personId: ids.payroll } })).toBe(1)
  })

  it('a person with a live yes on the bench gets her contract', async () => {
    expect(await prisma.sellContract.count({ where: { personId: ids.yes, companyId: tellisford } })).toBe(1)
    expect(await prisma.buyContractCandidate.count({ where: { personId: ids.yes } })).toBe(1)
  })
})
