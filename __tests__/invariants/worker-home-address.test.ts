import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { HOME_ADDRESS_SAYS, homeAddressOn, payrollWorkState, readHomeAddressInput, usStateCode } from '@/lib/home-address'
import { buildExport, taxStateNote, toCsv, type SheetToPay } from '@/lib/payroll-export'

/**
 * Package 4 (decision 220 hand-off; parity A1): a worker's home address with
 * dated history, read by the payroll file for the state of home and of
 * work. Every name and address here is made up.
 */
const d = (s: string) => new Date(`${s}T00:00:00Z`)
const NOW = d('2026-12-14')
const good = { street: '12 Pine St', city: 'Thornton', state: 'CO', postalCode: '80229', effectiveFrom: '2026-03-01' }

describe('a worker gives their home address', () => {
  it('a street is required', () => {
    expect(readHomeAddressInput({ ...good, street: ' ' }, NOW)).toMatchObject({ ok: false, field: 'street', says: HOME_ADDRESS_SAYS.noStreet })
  })
  it('a city is required', () => {
    expect(readHomeAddressInput({ ...good, city: '' }, NOW)).toMatchObject({ ok: false, field: 'city' })
  })
  it('a US address needs a state, as a real two-letter code or its name', () => {
    expect(readHomeAddressInput({ ...good, state: '' }, NOW)).toMatchObject({ ok: false, field: 'state', says: HOME_ADDRESS_SAYS.noState })
    expect(readHomeAddressInput({ ...good, state: 'ZZ' }, NOW)).toMatchObject({ ok: false, field: 'state', says: HOME_ADDRESS_SAYS.badState })
    const named = readHomeAddressInput({ ...good, state: 'colorado' }, NOW)
    expect(named.ok && named.row.state).toBe('CO')
  })
  it('a US zip is five digits, or five, a dash and four', () => {
    expect(readHomeAddressInput({ ...good, postalCode: '8022' }, NOW)).toMatchObject({ ok: false, field: 'postalCode' })
    expect(readHomeAddressInput({ ...good, postalCode: '80229-1234' }, NOW).ok).toBe(true)
  })
  it('the country is two letters, US unless they say', () => {
    const r = readHomeAddressInput(good, NOW)
    expect(r.ok && r.row.country).toBe('US')
    expect(readHomeAddressInput({ ...good, country: 'India' }, NOW)).toMatchObject({ ok: false, field: 'country' })
    const abroad = readHomeAddressInput({ street: '4 MG Road', city: 'Hyderabad', state: 'Telangana', postalCode: '500001', country: 'in' }, NOW)
    expect(abroad.ok && abroad.row.country).toBe('IN')
  })
  it('the day it became home is kept, and a day more than a year ahead is refused', () => {
    const r = readHomeAddressInput(good, NOW)
    expect(r.ok && r.row.effectiveFrom.toISOString()).toBe('2026-03-01T00:00:00.000Z')
    expect(readHomeAddressInput({ ...good, effectiveFrom: '2028-01-01' }, NOW)).toMatchObject({ ok: false, field: 'effectiveFrom' })
    expect(readHomeAddressInput({ ...good, effectiveFrom: 'soon' }, NOW)).toMatchObject({ ok: false, field: 'effectiveFrom' })
  })
  it('with no day given, home starts today', () => {
    const r = readHomeAddressInput({ ...good, effectiveFrom: '' }, NOW)
    expect(r.ok && r.row.effectiveFrom.toISOString()).toBe('2026-12-14T00:00:00.000Z')
  })
})

describe('the history answers what was home on a day', () => {
  const rows = [
    { state: 'CO', effectiveFrom: d('2025-01-01'), recordedAt: d('2025-01-01') },
    { state: 'WY', effectiveFrom: d('2026-06-01'), recordedAt: d('2026-06-02') },
  ]
  it('a week before the move reads the old home', () => {
    expect(homeAddressOn(rows, d('2026-05-31'))?.state).toBe('CO')
  })
  it('a week after the move reads the new home', () => {
    expect(homeAddressOn(rows, d('2026-06-15'))?.state).toBe('WY')
  })
  it('before the first address there is none', () => {
    expect(homeAddressOn(rows, d('2024-12-31'))).toBeNull()
  })
  it('two addresses from the same day: the later one recorded stands (a correction)', () => {
    const fixed = [...rows, { state: 'MT', effectiveFrom: d('2026-06-01'), recordedAt: d('2026-06-03') }]
    expect(homeAddressOn(fixed, d('2026-07-01'))?.state).toBe('MT')
  })
  it('the old row is never edited by a move: the route only creates', () => {
    const route = readFileSync(join(process.cwd(), 'src/app/api/me/home-address/route.ts'), 'utf8')
    const lib = readFileSync(join(process.cwd(), 'src/lib/home-address.ts'), 'utf8')
    expect(route + lib).not.toMatch(/personHomeAddress\.(update|delete|upsert)/)
  })
  it('only the person writes their own: the route writes for the caller and takes no person id', () => {
    const route = readFileSync(join(process.cwd(), 'src/app/api/me/home-address/route.ts'), 'utf8')
    expect(route).toMatch(/addHomeAddress\(caller\.person\.id,/)
    expect(route).not.toMatch(/personId/)
  })
})

describe('the payroll file reads the state of home and of work', () => {
  const sheet = (over: Partial<SheetToPay> = {}): SheetToPay => ({
    personName: 'Rohan Menon', payrollId: 'E10041', contractType: 'W2', cutOvertime: 'ABOVE_THE_LINE', weAreTheEmployer: true,
    periodStart: d('2026-08-01'), periodEnd: d('2026-08-07'),
    weeks: [{ weekOf: '2026-08-03', regularHours: 40, leaveHours: 0, overHours: 0, client: { treatment: null, appliedBps: null } }],
    submittedHours: 40, acceptedHours: null, employerAcceptedAt: d('2026-08-08'), payRateCents: 7800, payModel: 'FIXED_HOURLY',
    paidOnSalaryBasis: false, rule: 'US_FLSA', assertion: null, currency: 'USD', orderNumber: 'SO-1', ...over,
  })

  it('the site gives the work state; a remote site works from home', () => {
    expect(payrollWorkState({ state: 'Colorado', isRemote: false }, 'WY')).toBe('CO')
    expect(payrollWorkState({ state: null, isRemote: true }, 'WY')).toBe('WY')
    expect(payrollWorkState(null, 'WY')).toBeNull()
  })
  it('the generic file carries work_state and home_state; the street never appears', () => {
    const csv = toCsv(buildExport('GENERIC', [sheet({ workState: 'CO', homeState: 'WY' })]))
    const [head, line] = csv.split('\n')
    expect(head.endsWith(',work_state,home_state')).toBe(true)
    expect(line.endsWith(',CO,WY')).toBe(true)
    expect(csv).not.toMatch(/Pine/)
  })
  it('ADP and Paychex carry both states on every record (Pax, 2026-12-14)', () => {
    const adp = toCsv(buildExport('ADP', [sheet({ workState: 'CO', homeState: 'WY' })])).split('\n')
    const px = toCsv(buildExport('PAYCHEX', [sheet({ workState: 'CO', homeState: 'WY' })])).split('\n')
    expect(adp[0]).toBe('Co Code,File #,Name,Reg Hours,O/T Hours,Rate,Period Start,Period End,Dept,Worked In State,Lived In State')
    expect(px[0]).toBe('Employee ID,Employee Name,Earnings Code,Hours,Rate,Amount,Pay Period End,Cost Center,Work State,Resident State')
    for (const row of [...adp.slice(1), ...px.slice(1)]) expect(row.endsWith(',CO,WY')).toBe(true)
  })
  it('a wage line with no home state says so, and is still paid', () => {
    const e = buildExport('GENERIC', [sheet({ workState: 'CO', homeState: null })])
    expect(e.lines).toHaveLength(1)
    expect(e.caveats.join(' ')).toMatch(/Rohan Menon has no home address on file/)
  })
  it('working in one state and living in another is named for the provider', () => {
    expect(taxStateNote({ personName: 'Rohan Menon', contractType: 'W2', workState: 'CO', homeState: 'WY' })).toMatch(/works in CO and lives in WY/)
    expect(taxStateNote({ personName: 'Rohan Menon', contractType: 'W2', workState: 'CO', homeState: 'CO' })).toBeNull()
  })
  it('a corp-to-corp or 1099 line carries no state note: it is not a wage', () => {
    expect(taxStateNote({ personName: 'A', contractType: 'C2C', homeState: null })).toBeNull()
    expect(taxStateNote({ personName: 'A', contractType: 'IND_1099', homeState: null })).toBeNull()
  })
  it('no figure changes: the states ride beside the money', () => {
    const a = buildExport('GENERIC', [sheet()])
    const b = buildExport('GENERIC', [sheet({ workState: 'CO', homeState: 'WY' })])
    expect(b.totalCents).toBe(a.totalCents)
    expect(b.lines[0].totalCents).toBe(a.lines[0].totalCents)
  })
  it('the state code reader accepts codes and names, and refuses others', () => {
    expect(usStateCode('co')).toBe('CO')
    expect(usStateCode('New York')).toBe('NY')
    expect(usStateCode('Telangana')).toBeNull()
  })
})
