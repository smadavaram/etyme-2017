import { describe, it, expect } from 'vitest'
import { isBillableSeat } from '@/lib/money/pricing-flow'
import { isCompanyEmail, isWorkerOnlyRole, seatRowOf } from '@/lib/money/seat-rows'

/**
 * Owner ruling, 2026-12-13 (Sharath, through Pax): "If employees use company
 * emails — they will be billed like staff." Placed workers, clients and
 * viewers stay free. Every name here is made up.
 */
const NOW = new Date('2026-12-14T00:00:00Z')
const OWN = new Set(['northwind.example'])
const seat = (type: string, permissions: string[] | null, email: string, name = 'Member') =>
  isBillableSeat(seatRowOf({ type, revokedAt: null, role: permissions === null ? null : { permissions, name }, email }, OWN), NOW)

describe('an employee on a company email is billed like staff', () => {
  it('a deskless employee on the firm’s own domain is a seat', () => {
    expect(seat('EMPLOYEE', [], 'asha@northwind.example')).toBe(true)
  })
  it('a deskless employee with no role at all, on the firm’s domain, is a seat', () => {
    expect(seat('EMPLOYEE', null, 'asha@northwind.example')).toBe(true)
  })
  it('a subdomain of the firm’s own domain is the firm’s email', () => {
    expect(seat('EMPLOYEE', [], 'asha@us.northwind.example')).toBe(true)
  })
  it('the same employee on a personal address is not a seat unless they hold a desk', () => {
    expect(seat('EMPLOYEE', [], 'asha@gmail.com')).toBe(false)
    expect(seat('EMPLOYEE', ['consultants.read'], 'asha@gmail.com', 'Recruiter')).toBe(true)
  })
  it('staff with a desk count whatever their address, as before', () => {
    expect(seat('EMPLOYEE', ['consultants.read'], 'ravi@northwind.example', 'Recruiter')).toBe(true)
  })
  it('a placed worker stays free on a company email', () => {
    expect(seat('EMPLOYEE', ['assignments.read', 'timesheets.read'], 'kai@northwind.example', 'Worker')).toBe(false)
  })
  it('viewers, consultants and client contacts stay free on a company email', () => {
    expect(seat('EMPLOYEE', ['consultants.read'], 'v@northwind.example', 'Viewer')).toBe(false)
    expect(seat('CONSULTANT', [], 'c@northwind.example')).toBe(false)
    expect(seat('CLIENT_CONTACT', [], 'cc@northwind.example')).toBe(false)
  })
  it('a revoked seat is never counted', () => {
    expect(isBillableSeat(seatRowOf({ type: 'EMPLOYEE', revokedAt: new Date('2026-12-01'), role: { permissions: [], name: 'Member' }, email: 'a@northwind.example' }, OWN), NOW)).toBe(false)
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
