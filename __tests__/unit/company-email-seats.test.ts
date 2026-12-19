import { describe, it, expect } from 'vitest'
import { isBillableSeat } from '@/lib/money/pricing-flow'
import { isCompanyEmail, isWorkerOnlyRole, seatRowOf } from '@/lib/money/seat-rows'

/**
 * Owner rulings, 2026-12-13 and 2026-12-14 (Sharath, through Pax): a seat
 * needs BOTH an address on the tenant firm's own domain AND an internal role
 * (owner, recruiter, admin, staff). A worker the firm placed on its own
 * domain is a billed seat too. Personal addresses, a client's domain and
 * another firm's domain are free; clients and viewers never are seats.
 * Every name here is made up.
 */
const NOW = new Date('2026-12-14T00:00:00Z')
const OWN = new Set(['northwind.example'])
const WORKER = ['assignments.read', 'timesheets.read']
const seat = (type: string, permissions: string[] | null, email: string, name = 'Member') =>
  isBillableSeat(seatRowOf({ type, revokedAt: null, role: permissions === null ? null : { permissions, name }, email }, OWN), NOW)

describe('a seat is own domain plus an internal role', () => {
  it('owner, admin and recruiter on the firm’s own domain are seats', () => {
    expect(seat('EMPLOYEE', ['company.manage'], 'o@northwind.example', 'Owner')).toBe(true)
    expect(seat('EMPLOYEE', ['consultants.read'], 'ravi@northwind.example', 'Recruiter')).toBe(true)
    expect(seat('PARTNER', ['consultants.read'], 'p@northwind.example', 'Admin')).toBe(true)
  })
  it('a subdomain of the firm’s own domain is the firm’s email', () => {
    expect(seat('EMPLOYEE', ['consultants.read'], 'ravi@us.northwind.example', 'Recruiter')).toBe(true)
  })
  it('the same internal role on a personal address is free, in the network', () => {
    expect(seat('EMPLOYEE', ['consultants.read'], 'ravi@gmail.com', 'Recruiter')).toBe(false)
  })
  it('own domain with no role at all is not a seat', () => {
    expect(seat('EMPLOYEE', null, 'asha@northwind.example')).toBe(false)
    expect(seat('EMPLOYEE', [], 'asha@northwind.example')).toBe(false)
  })
  it('a worker the firm placed is a billed seat on the firm’s own domain', () => {
    expect(seat('EMPLOYEE', WORKER, 'kai@northwind.example', 'Worker')).toBe(true)
    expect(seat('CONSULTANT', WORKER, 'kai@northwind.example', 'Worker')).toBe(true)
  })
  it('a placed worker on a personal email stays free', () => {
    expect(seat('CONSULTANT', WORKER, 'kai@gmail.com', 'Worker')).toBe(false)
  })
  it('a worker on a client’s office domain is never a seat', () => {
    expect(seat('CONSULTANT', WORKER, 'kai@bigclient.example', 'Worker')).toBe(false)
    expect(seat('EMPLOYEE', ['consultants.read'], 'kai@bigclient.example', 'Recruiter')).toBe(false)
  })
  it('viewers and client contacts stay free on any domain', () => {
    expect(seat('EMPLOYEE', ['consultants.read'], 'v@northwind.example', 'Viewer')).toBe(false)
    expect(seat('CLIENT_CONTACT', ['consultants.read'], 'cc@northwind.example')).toBe(false)
  })
  it('a revoked seat is never counted', () => {
    expect(isBillableSeat(seatRowOf({ type: 'EMPLOYEE', revokedAt: new Date('2026-12-01'), role: { permissions: ['consultants.read'], name: 'Recruiter' }, email: 'a@northwind.example' }, OWN), NOW)).toBe(false)
  })
  it('a look-alike domain is not the firm’s', () => {
    expect(isCompanyEmail('a@northwind.example.evil.test', OWN)).toBe(false)
    expect(isCompanyEmail('a@notnorthwind.example', OWN)).toBe(false)
    expect(isCompanyEmail(null, OWN)).toBe(false)
  })
  it('a worker-only role holds the two own-work reads and nothing else', () => {
    expect(isWorkerOnlyRole(['assignments.read'])).toBe(true)
    expect(isWorkerOnlyRole([])).toBe(false)
    expect(isWorkerOnlyRole(['assignments.read', 'consultants.read'])).toBe(false)
  })
})

describe('a firm that has proved no domain yet (Pax, 2026-12-14)', () => {
  const NONE = new Set<string>()
  const seatNone = (type: string, permissions: string[] | null, email: string, name = 'Member') =>
    isBillableSeat(seatRowOf({ type, revokedAt: null, role: permissions === null ? null : { permissions, name }, email }, NONE), NOW)

  it('staff with an internal role are seats whatever their address', () => {
    expect(seatNone('EMPLOYEE', ['company.manage'], 'owner@gmail.com', 'Owner')).toBe(true)
    expect(seatNone('EMPLOYEE', ['consultants.read'], 'ravi@northwind.example', 'Recruiter')).toBe(true)
  })
  it('a placed worker stays free: no address is the company’s own yet', () => {
    expect(seatNone('CONSULTANT', WORKER, 'kai@gmail.com', 'Worker')).toBe(false)
    expect(seatNone('EMPLOYEE', WORKER, 'kai@northwind.example', 'Worker')).toBe(false)
  })
  it('viewers, client contacts, no role and revoked seats stay free', () => {
    expect(seatNone('EMPLOYEE', ['consultants.read'], 'v@gmail.com', 'Viewer')).toBe(false)
    expect(seatNone('CLIENT_CONTACT', ['consultants.read'], 'cc@gmail.com')).toBe(false)
    expect(seatNone('EMPLOYEE', null, 'a@gmail.com')).toBe(false)
    expect(isBillableSeat(seatRowOf({ type: 'EMPLOYEE', revokedAt: new Date('2026-12-01'), role: { permissions: ['consultants.read'], name: 'Recruiter' }, email: 'a@gmail.com' }, NONE), NOW)).toBe(false)
  })
  it('once a domain is proved, the two-part test applies again', () => {
    expect(seat('EMPLOYEE', ['consultants.read'], 'ravi@gmail.com', 'Recruiter')).toBe(false)
  })
})
