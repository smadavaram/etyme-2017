import { describe, it, expect } from 'vitest'
import { deskRefusal, deskFrom, deskAsked, deskName, desksOpen, whoAsked, whoRefusal } from '@/lib/demo-desks'
import { readFileSync } from 'fs'
import { join } from 'path'

// Tellisford Solutions as the seeded world has it: an owner, and four
// delivery staff whose seats carry their discipline as the role name.
const tellisford = { name: 'Tellisford Solutions', kind: 'GSI' }
const tellisfordSeats = ['Owner', 'Validation Engineer', 'Data Engineer', 'ERP Finance Consultant', 'Integration Architect']

describe('the demo door says which desks a firm actually has', () => {
  it('asking for the AP desk at Tellisford names the AP & Payroll desk as the one nobody holds, and lists the seats that are held', () => {
    const r = deskRefusal({ asWorld: 'world-tellisford', company: tellisford, desk: 'ap', heldRoles: tellisfordSeats })
    expect(r.message).toContain(
      'Nobody holds the AP & Payroll role at Tellisford Solutions in the demo; these roles are seated: Owner, Validation Engineer'
    )
  })

  it('never tells a firm with an owner seated that nobody is seated there', () => {
    const r = deskRefusal({ asWorld: 'world-tellisford', company: tellisford, desk: 'ap', heldRoles: tellisfordSeats })
    expect(r.message).not.toMatch(/nobody is seated/i)
  })

  it('says how to open the seat that is there: asking for no role sits you as the first seat granted', () => {
    const r = deskRefusal({ asWorld: 'world-tellisford', company: tellisford, desk: 'ap', heldRoles: tellisfordSeats })
    expect(r.message).toContain('Ask for no role to sit as the Owner.')
  })

  it('names the desk keys that would open, so a visitor can ask again by name', () => {
    const r = deskRefusal({
      asWorld: 'world-tecwyn', company: { name: 'Tecwyn', kind: 'VENDOR' }, desk: 'programme',
      heldRoles: ['Owner', 'Recruiter', 'AP & Payroll', 'Recruiter'],
    })
    expect(r.desks).toEqual(['ap', 'recruiter', 'payroll'])
    expect(r.message).toContain('seated: Owner, Recruiter, AP & Payroll.')
    expect(r.message).toContain('Ask for "ap", "recruiter" or "payroll" by name.')
  })

  it('at a client the AP desk is the AP Clerk, in the client\'s own word', () => {
    expect(deskName('ap', 'CLIENT')).toBe('AP Clerk')
    expect(deskName('ap', 'VENDOR')).toBe('AP & Payroll')
    expect(deskName('hr', 'CLIENT')).toBe('HR Partner')
  })

  it('at a firm that sells, the AP desk opens the AP & Payroll seat', () => {
    expect(desksOpen(['AP & Payroll'])).toContain('ap')
  })

  // Decision 213: no API route or machine talk on a public page; staff hear the detail.
  it('a demo company missing from the world reads "The demo is not available right now." and staff are told which one', () => {
    const r = deskRefusal({ asWorld: 'world-nowhere', company: null, desk: 'ap', heldRoles: [] })
    expect(r.message).toBe('The demo is not available right now.')
    expect(r.staff).toBe("There is no world-nowhere in this deployment's world. POST /api/seed-world to build it first.")
  })

  it('a demo company with no seat reads the same plain sentence, and staff are told to seed it', () => {
    const r = deskRefusal({ asWorld: 'world-empty', company: { name: 'Empty Co', kind: 'VENDOR' }, desk: 'ap', heldRoles: [] })
    expect(r.message).toBe('The demo is not available right now.')
    expect(r.staff).toBe('Nobody is seated at Empty Co yet. POST /api/seed-world to build it first.')
  })

  it('the demo page links the plain sentence to Contact and never prints an API route', () => {
    const read = (f: string) => readFileSync(f, 'utf8')
    const picker = read('src/app/demo/desk-picker.tsx')
    expect(picker).toContain('href="/contact"')
    expect(picker).not.toContain('seeded once by whoever runs this deployment')
    expect(read('src/app/api/demo/route.ts')).toContain('tellStaff(')
  })

  it('a desk key nobody has defined is read as no desk, not as a desk', () => {
    expect(deskFrom('owner')).toBeNull()
    expect(deskFrom(7)).toBeNull()
    expect(deskFrom('ap')).toBe('ap')
  })
})

describe('the demo door never hands the Owner seat to a desk nobody asked for', () => {
  const brightmoor = { name: 'Brightmoor Staffing', kind: 'VENDOR' }
  const seats = ['Owner', 'Recruiter', 'AP & Payroll', 'Account Manager']

  it('a desk word that is not a desk is read as unknown, not as asking for the first seat', () => {
    expect(deskAsked('owner')).toEqual({ desk: null, unknown: 'owner' })
    expect(deskAsked('recruter')).toEqual({ desk: null, unknown: 'recruter' })
    expect(deskAsked(7)).toEqual({ desk: null, unknown: '7' })
  })

  it('asking with no desk at all is still a request for the first seat', () => {
    expect(deskAsked(undefined)).toEqual({ desk: null, unknown: null })
    expect(deskAsked(null)).toEqual({ desk: null, unknown: null })
    expect(deskAsked('')).toEqual({ desk: null, unknown: null })
    expect(deskAsked('ap')).toEqual({ desk: 'ap', unknown: null })
  })

  it('an unknown desk is refused in a sentence that says no seat was taken and names the desks this firm has', () => {
    const r = deskRefusal({ asWorld: 'world-brightmoor', company: brightmoor, desk: null, heldRoles: seats, unknown: 'owner' })
    expect(r.message).toContain('There is no "owner" role in the demo, so no seat was taken.')
    expect(r.message).toContain('At Brightmoor Staffing you can ask for "ap", "account", "recruiter" or "payroll" by name.')
    expect(r.desks).toEqual(['ap', 'account', 'recruiter', 'payroll'])
  })

  it('the refusal of an unknown desk says the Owner seat is opened only by asking for no role', () => {
    const r = deskRefusal({ asWorld: 'world-brightmoor', company: brightmoor, desk: null, heldRoles: seats, unknown: 'admin' })
    expect(r.message).toContain('Ask for no role to sit as the Owner.')
  })

  it('the demo route refuses an unknown desk before it reads anybody\'s seat as the caller\'s', () => {
    const route = readFileSync(join(process.cwd(), 'src/app/api/demo/route.ts'), 'utf8')
    expect(route).toContain('deskAsked(')
    expect(route).not.toMatch(/deskFrom\(\(body/)
    expect(route).toMatch(/const email = unknownDesk \? undefined :/)
  })
})

describe('the demo door seats a delivery manager, and the right one where two hold the desk', () => {
  it('the demo door seats a delivery manager: "delivery" is a desk and opens the Delivery Manager role', () => {
    expect(deskFrom('delivery')).toBe('delivery')
    expect(desksOpen(['Owner', 'Delivery Manager'])).toEqual(['delivery'])
  })

  it('every desk chip on the demo page that names a person is a delivery desk at Tellisford, one for each manager in the move', async () => {
    const { INTEGRATOR_SEATS } = await import('@/app/demo/seats')
    const named = INTEGRATOR_SEATS.flatMap((s) => (s.desks ?? []).filter((d) => d.who).map((d) => `${s.slug}:${d.desk}:${d.who}`))
    expect(named).toEqual(['world-tellisford:delivery:Ingrid Solberg', 'world-tellisford:delivery:Rahul Dandekar'])
  })

  it('a name asked for is trimmed, and anything that is not a name is read as no name', () => {
    expect(whoAsked('  Rahul Dandekar ')).toBe('Rahul Dandekar')
    expect(whoAsked('')).toBeNull()
    expect(whoAsked(42)).toBeNull()
    expect(whoAsked(undefined)).toBeNull()
  })

  it('asking for somebody who does not hold the desk is refused in a sentence that names who does', () => {
    const m = whoRefusal({ company: tellisford, desk: 'delivery', who: 'Sunil Raghavan', holders: ['Ingrid Solberg', 'Rahul Dandekar'] })
    expect(m).toBe(
      'Sunil Raghavan does not hold the Delivery Manager role at Tellisford Solutions in the demo, so no seat was taken. ' +
      'The Delivery Manager role there is held by Ingrid Solberg or Rahul Dandekar.'
    )
  })

  it('the demo route reads a name only alongside a desk, so a name alone can never open the Owner seat', () => {
    const src = readFileSync(join(process.cwd(), 'src/app/api/demo/route.ts'), 'utf8')
    expect(src).toMatch(/const who = desk \? whoAsked\(/)
  })
})

describe('a door’s numbers come from the record, never from a phrase', () => {
  it('the Tellisford door says how many days ago Karthik left, from his last day on the record', async () => {
    const { INTEGRATOR_SEATS, fillDoors } = await import('@/app/demo/seats')
    const tellisford = INTEGRATOR_SEATS.find((s) => s.slug === 'world-tellisford')!
    expect(tellisford.about).not.toMatch(/three weeks/)
    const [filled] = fillDoors([tellisford], { karthikLastDay: new Date('2026-08-31T00:00:00Z') }, new Date('2026-10-01T15:00:00Z'))
    expect(filled.about).toContain('Karthik left an avionics project 31 days ago.')
  })

  it('with no last day on the record the door says nothing about when, rather than a guess', async () => {
    const { INTEGRATOR_SEATS, fillDoors } = await import('@/app/demo/seats')
    const [filled] = fillDoors(INTEGRATOR_SEATS.filter((s) => s.slug === 'world-tellisford'), { karthikLastDay: null }, new Date())
    expect(filled.about).not.toMatch(/\{|\d+ days ago/)
  })

  it('days ago are whole calendar days, and today and yesterday are said as words', async () => {
    const { daysAgoWords } = await import('@/app/demo/seats')
    const today = new Date('2026-10-06T23:30:00Z')
    expect(daysAgoWords(new Date('2026-10-06T00:00:00Z'), today)).toBe('today')
    expect(daysAgoWords(new Date('2026-10-05T00:00:00Z'), today)).toBe('yesterday')
    expect(daysAgoWords(new Date('2026-09-05T00:00:00Z'), today)).toBe('31 days ago')
  })
})

describe('every seeded person on the work has a worker door, and only one', () => {
  // Imported here so the sentences above keep their own import line.
  const lib = () => import('@/lib/demo-desks')
  const reserved = (e: string) => /\.(invalid|example|local)$/.test(e.split('@')[1] ?? '')
  const row = (over: Partial<import('@/lib/demo-desks').WorkerRow>): import('@/lib/demo-desks').WorkerRow => ({
    personId: 'p-rajesh', name: 'Rajesh Iyer', email: 'rajesh.iyer@seed.etyme.invalid',
    firmSlug: 'world-brightmoor', firmName: 'Brightmoor Staffing', holdsADesk: false, paused: false, ...over,
  })

  it('every seeded person on a placement or a submission has a worker door on the demo page under the firm that holds them', async () => {
    const { workerDoors } = await lib()
    const doors = workerDoors(
      [
        row({}),
        row({ personId: 'p-rosa2', name: 'Ana Ruiz', email: 'ana.ruiz@seed.etyme.invalid' }),
        row({ personId: 'p-tomasz', name: 'Tomasz Nowak', email: 'tomasz.nowak@seed.etyme.invalid', firmSlug: 'world-sahasra', firmName: 'Sahasra Talent' }),
      ],
      { doored: [], reserved }
    )
    expect(doors.firms.map((f) => f.name)).toEqual(['Brightmoor Staffing', 'Sahasra Talent'])
    const brightmoor = doors.firms[0]
    expect(brightmoor.workers.map((w) => w.label)).toEqual(['Open as Ana Ruiz, worker', 'Open as Rajesh Iyer, worker'])
    expect(doors.without).toEqual([])
  })

  it('a worker door opens the person’s own seat and nothing of the firm’s: a person whose seat holds a role at the firm gets no worker door, and says why', async () => {
    const { workerDoors } = await lib()
    const doors = workerDoors([row({ name: 'Jenna Okafor', email: 'jenna@seed.etyme.invalid', holdsADesk: true })], { doored: [], reserved })
    expect(doors.firms).toEqual([])
    expect(doors.without[0].because).toBe('Jenna Okafor holds a role at Brightmoor Staffing, so their door is that role’s, on the firm’s row.')
  })

  it('a person who already has a door gets no second one', async () => {
    const { workerDoors } = await lib()
    const doors = workerDoors(
      [row({ personId: 'p-helena', name: 'Helena Marsh', email: 'helena.marsh@seed.etyme.invalid' }), row({})],
      { doored: ['Helena.Marsh@seed.etyme.invalid'], reserved }
    )
    expect(doors.firms.flatMap((f) => f.workers.map((w) => w.name))).toEqual(['Rajesh Iyer'])
    expect(doors.without).toEqual([{ name: 'Helena Marsh', because: 'Helena Marsh has a door of their own on the page.' }])
  })

  it('no worker door opens an address somebody could buy, or a seat that is paused', async () => {
    const { workerDoors } = await lib()
    const doors = workerDoors(
      [row({ email: 'rajesh@gmail.com' }), row({ personId: 'p-2', name: 'Paused Person', email: 'p2@seed.etyme.invalid', paused: true })],
      { doored: [], reserved }
    )
    expect(doors.firms).toEqual([])
    expect(doors.without.map((w) => w.name)).toEqual(['Rajesh Iyer', 'Paused Person'])
  })
})
