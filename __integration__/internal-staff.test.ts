import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, as, req, json, freshWorld } from './harness'
import { GET as bench } from '@/app/api/bench/route'
import { GET as consultants } from '@/app/api/consultants/route'
import { internalStaffAt } from '@/app/api/bench/internal-staff'
import { POST as markInternal } from '@/app/api/settings/bench/internal-staff/route'
import { POST as turnHoliday } from '@/app/api/settings/bench/people/route'

/**
 * D-004, the proof case (ruling of 2026-12-01). A made-up firm whose bench
 * listed its role accounts (accounts, contracts, hr, legal, marketing) and
 * its admin team, the Owner included. After the fix none of them is on
 * the bench; a person on it by her own yes stays, and the firm's own
 * engineer who came off a project is on it.
 */

const DAY = 86_400_000
const DOMAIN = 'pellwood-staffing.example'
const OWNER = `dalia.moreno@${DOMAIN}`

let firm = ''
let client = ''
const staff: string[] = []
let consented = ''
let cameOff = ''

async function person(name: string, slug: string, listed: boolean) {
  const p = await prisma.person.create({ data: { name, primaryEmail: `${slug}@${DOMAIN}` } })
  const profile = await prisma.consultantProfile.create({ data: { personId: p.id, skills: ['validation'] } })
  if (listed) {
    await prisma.benchListing.create({
      data: {
        consultantId: profile.id, companyId: firm, tier: 'MARKETING', state: 'GRANTED',
        invitedAt: new Date(Date.now() - 40 * DAY), grantedAt: new Date(Date.now() - 30 * DAY),
      },
    })
  }
  return p.id
}

async function seat(personId: string, name: string, permissions: string[]) {
  const role = await prisma.role.create({ data: { companyId: firm, name, permissions } })
  await prisma.context.create({ data: { personId, companyId: firm, roleId: role.id, type: 'EMPLOYEE' } })
}

beforeAll(async () => {
  await freshWorld()
  firm = (await prisma.company.create({ data: { name: 'Pellwood Staffing', slug: 'pellwood-internal-staff', kind: 'VENDOR', currency: 'USD' } })).id
  client = (await prisma.company.create({ data: { name: 'Ostrander Clinics', slug: 'ostrander-internal-staff', kind: 'CLIENT', currency: 'USD' } })).id

  const owner = await prisma.person.create({ data: { name: 'Dalia Moreno', primaryEmail: OWNER } })
  const ownerProfile = await prisma.consultantProfile.create({ data: { personId: owner.id, skills: [] } })
  await prisma.benchListing.create({
    data: { consultantId: ownerProfile.id, companyId: firm, tier: 'MARKETING', state: 'GRANTED', invitedAt: new Date(Date.now() - 40 * DAY), grantedAt: new Date(Date.now() - 30 * DAY) },
  })
  await seat(owner.id, 'Owner', ['*'])
  staff.push(owner.id)

  for (const [slug, role] of [['accounts', 'Accounts Receivable'], ['contracts', 'Contract Manager'], ['hr', 'HR'], ['legal', 'Legal'], ['marketing', 'Marketing']] as const) {
    const id = await person(`${slug} (role account)`, slug, true)
    await seat(id, role, ['consultants.read', 'contracts.read'])
    staff.push(id)
  }
  const admin = await person('Ruben Ashby', 'ruben.ashby', true)
  await seat(admin, 'Admin', ['users.manage', 'consultants.read'])
  staff.push(admin)

  consented = await person('Noor Haddad', 'noor.haddad', true)

  cameOff = await person('Ines Varga', 'ines.varga', false)
  await seat(cameOff, 'Engineer', ['assignments.read', 'timesheets.read'])
  await prisma.sellContract.create({
    data: {
      companyId: firm, clientCompanyId: client, personId: cameOff, billRate: 9_500, state: 'ENDED',
      startDate: new Date(Date.now() - 120 * DAY), endDate: new Date(Date.now() - 10 * DAY),
    },
  })
}, 300_000)

describe('Internal staff never sit on the bench (D-004)', () => {
  it('the firm’s role accounts and admin team, the Owner included, are its internal staff by default', async () => {
    const internal = await internalStaffAt(firm, [...staff, consented, cameOff], new Date())
    expect([...internal].sort()).toEqual([...staff].sort())
  })

  it('after the fix none of the role accounts or the admin team is on the bench, and a consented bench person stays', async () => {
    as(OWNER)
    const b = await json(await bench(req('GET', '/api/bench?scope=company')))
    expect(b.status).toBe(200)
    const rows = [...b.body.data.tiers.RETAINED, ...b.body.data.tiers.MARKETING]
    const ids = rows.map((r: { personId?: string; consultant?: { personId?: string } }) => r.personId ?? r.consultant?.personId)
    for (const id of staff) expect(ids).not.toContain(id)
    expect(ids).toContain(consented)
  })

  it('the bench count leaves internal staff out, and counts the engineer who came off a project', async () => {
    as(OWNER)
    const b = await json(await bench(req('GET', '/api/bench?scope=company')))
    expect(b.body.data.totals.onBench).toBe(2)
  })

  it('Candidates reads internal staff as “Internal staff”, never as on the bench', async () => {
    as(OWNER)
    const c = await json(await consultants(req('GET', '/api/consultants?limit=100')))
    expect(c.status).toBe(200)
    const byPerson = new Map(c.body.data.map((r: { personId: string; standing: string | null }) => [r.personId, r.standing]))
    for (const id of staff) expect(byPerson.get(id)).toBe('INTERNAL_STAFF')
    expect(byPerson.get(consented)).toBe('ON_BENCH')
  })

  it('the Owner marks a role account as internal staff, and one ledger row names the person, the change, who made it and when', async () => {
    as(OWNER)
    const r = await json(await markInternal(req('POST', '/api/settings/bench/internal-staff', { personId: staff[1], internal: true })))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(r.body.data.message).toMatch(/is internal staff, set by Dalia Moreno\./)
    const rows = await prisma.automationLog.findMany({ where: { companyId: firm, action: 'INTERNAL_STAFF_MARKED' } })
    expect(rows).toHaveLength(1)
    expect(rows[0].summary).toMatch(/^Dalia Moreno marked as internal staff accounts \(role account\) on \d{4}-\d{2}-\d{2}$/)
    expect(rows[0].reversible).toBe(true)
    const seat = await prisma.context.findFirstOrThrow({ where: { companyId: firm, personId: staff[1] } })
    expect(seat).toMatchObject({ internalStaff: true, internalStaffSetById: staff[0] })
    expect(seat.internalStaffSetAt).not.toBeNull()
  })

  // Waits on etyme-supply: internalStaffAt must read Context.internalStaff.
  it.skip('the Owner marks the firm’s own engineer as internal staff, and the bench count drops by one, then the undo puts her back (waits on internalStaffAt reading the mark, etyme-supply’s file)', async () => {
    as(OWNER)
    const r = await json(await markInternal(req('POST', '/api/settings/bench/internal-staff', { personId: cameOff, internal: true })))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect((await json(await bench(req('GET', '/api/bench?scope=company')))).body.data.totals.onBench).toBe(1)
    await markInternal(req('POST', '/api/settings/bench/internal-staff', { personId: cameOff, internal: null }))
    expect((await json(await bench(req('GET', '/api/bench?scope=company')))).body.data.totals.onBench).toBe(2)
  })

  it('an admin who is not the Owner is refused in a sentence, and the refusal is logged before it is sent', async () => {
    as(`ruben.ashby@${DOMAIN}`)
    const r = await json(await markInternal(req('POST', '/api/settings/bench/internal-staff', { personId: consented, internal: true })))
    expect(r.status).toBe(403)
    expect(r.body.error.message).toBe('Only the Owner, or an admin the Owner chose, marks somebody as internal staff.')
    const logged = await prisma.accessLog.findFirst({ where: { subjectId: consented, allowed: false } })
    expect(logged).not.toBeNull()
  })

  it('somebody with no seat at the firm cannot be marked as internal staff', async () => {
    as(OWNER)
    const r = await json(await markInternal(req('POST', '/api/settings/bench/internal-staff', { personId: consented, internal: true })))
    expect(r.status).toBe(409)
    expect(r.body.error.message).toBe('Noor Haddad holds no seat at Pellwood Staffing, so they cannot be internal staff here.')
  })

  it('holiday pay on the bench refuses internal staff in a sentence', async () => {
    as(OWNER)
    const r = await json(await turnHoliday(req('POST', '/api/settings/bench/people', { personId: staff[1], paid: true })))
    expect(r.status).toBe(403)
    expect(r.body.error.message).toMatch(/is internal staff at Pellwood Staffing, never on the bench, so holiday pay on the bench does not apply\.$/)
  })
})
