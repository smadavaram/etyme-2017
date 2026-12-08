import { describe, it, expect } from 'vitest'
import { refuseUnlessLocal, writesDuring, dryRunReport, reportLines, DEC27_PERIOD } from '@/lib/money/dec27-dry-run'

const detail = (personName: string, totalHours: number, grossPay: number, currency = 'USD', exemptHeld: string | null = null) =>
  ({ buyContractId: personName, buyContractCandidateId: personName, personName, totalHours, grossPay, currency, exemptHeld })

describe('the Dec 27 dry run, where it may run', () => {
  it('runs on a database on this machine', () => {
    expect(refuseUnlessLocal('postgresql://postgres@localhost:5432/etyme')).toBeNull()
    expect(refuseUnlessLocal('postgresql://postgres@127.0.0.1/etyme')).toBeNull()
  })
  it('refuses a database on any other host, naming the host, before it connects', () => {
    expect(refuseUnlessLocal('postgresql://u@db.example.com:5432/prod')).toBe(
      'The dry run runs on a local database only, and DATABASE_URL points at db.example.com. Nothing was run.')
  })
  it('refuses when no database address is set rather than guessing one', () => {
    expect(refuseUnlessLocal(undefined)).toMatch(/needs DATABASE_URL/)
  })
  it('refuses a remote host named in the address’s host parameter, which the connector uses over the address’s own host', () => {
    expect(refuseUnlessLocal('postgresql://u@localhost/etyme?host=db.staging.example')).toMatch(/points at db\.staging\.example/)
    expect(refuseUnlessLocal('postgresql:///etyme?host=db.staging.example')).toMatch(/points at db\.staging\.example/)
    expect(refuseUnlessLocal('postgresql:///etyme?host=/var/run/postgresql')).toBeNull()
  })
  it('refuses an address it cannot read', () => {
    expect(refuseUnlessLocal('not a url')).toMatch(/could not read DATABASE_URL/)
  })
})

describe('the Dec 27 dry run, what it reports', () => {
  it('covers the period from Sunday Dec 27, 2026 to Saturday Jan 9, 2027', () => {
    expect(DEC27_PERIOD).toEqual({ start: '2026-12-27', end: '2027-01-09' })
  })
  it('says nothing was written when no count moved', () => {
    const t = { automationLogs: 1, completedCycles: 0, payPeriods: 0, payrollDrafts: 0 }
    expect(writesDuring(t, { ...t })).toEqual([])
  })
  it('names every count that moved during a dry run', () => {
    const t = { automationLogs: 1, completedCycles: 0, payPeriods: 0, payrollDrafts: 0 }
    expect(writesDuring(t, { ...t, completedCycles: 2 })).toEqual(['pay days marked went from 0 to 2'])
  })
  it('keeps dollars and rupees apart and never adds them', () => {
    const r = dryRunReport({ details: [detail('A', 80, 360_000), detail('B', 40, 2_000_000, 'INR')], payOn: '2027-01-15' }, [])
    expect(r.grossByCurrency).toEqual({ USD: 360_000, INR: 2_000_000 })
  })
  it('lists a held week with its reason even when nothing is left to pay that person', () => {
    const r = dryRunReport({ details: [detail('C', 0, 0, 'USD', 'Over 40 hours and nobody has said whether he is exempt.')], payOn: null }, [])
    expect(r.rows.map((x) => x.held)).toEqual([['Over 40 hours and nobody has said whether he is exempt.']])
  })
  it('prints the table, the total and the verdict', () => {
    const lines = reportLines(dryRunReport({ details: [detail('Asha Menon', 80, 360_000)], payOn: '2027-01-15' }, []))
    expect(lines[0]).toBe('Dry run, pay period 2026-12-27 to 2027-01-09, pay day 2027-01-15')
    expect(lines.at(-1)).toBe('Nothing was written.')
    expect(lines.some((l) => l.startsWith('Asha Menon | 80 |'))).toBe(true)
  })
})
