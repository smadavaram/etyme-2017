import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { GET as readHome, POST as addHome } from '@/app/api/me/home-address/route'
import { GET as payrollExport } from '@/app/api/payroll/export/route'

/**
 * Package 4 on a real Postgres: a worker adds their own home address, a
 * move keeps the old one, and the payroll file reads the state that was home
 * on each period's last day. Every name is from the seeded demo world.
 */
const PAYROLL_DESK = 'world-brightmoor-payroll@demo.etyme.local'
const iso = (d: Date) => d.toISOString().slice(0, 10)
const it_: Record<string, any> = {}

async function file() {
  as(PAYROLL_DESK)
  const r = await json(await payrollExport(req('GET', `/api/payroll/export?from=${it_.from}&to=${it_.to}&provider=GENERIC`)))
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  return r.body.data
}

describe('a worker’s home address reaches the payroll file as a state only', () => {
  beforeAll(async () => {
    await freshWorld()
    const to = new Date()
    it_.to = iso(to)
    it_.from = iso(new Date(to.getTime() - 120 * 86_400_000))
    const data = await file()
    const line = data.lines.find((l: any) => l.personId && l.contractType === 'W2')
    expect(line, 'the seeded world has a W-2 line on the file').toBeTruthy()
    it_.line = line
    it_.person = await prisma.person.findUniqueOrThrow({ where: { id: line.personId }, select: { id: true, primaryEmail: true, name: true } })
  })

  it('before any address, the line has no home state and the file says so', async () => {
    const data = await file()
    const mine = data.lines.find((l: any) => l.personId === it_.person.id)
    expect(mine.homeState).toBeNull()
    expect(data.caveats.join(' ')).toContain(`${it_.person.name} has no home address on file`)
  })

  it('the worker adds their own address; a bad state is refused in a sentence', async () => {
    as(it_.person.primaryEmail)
    const bad = await json(await addHome(req('POST', '/api/me/home-address', { street: '12 Pine St', city: 'Thornton', state: 'ZZ', postalCode: '80229' })))
    expect(bad.status).toBe(422)
    expect(bad.body.error.field).toBe('state')
    const ok = await json(await addHome(req('POST', '/api/me/home-address', { street: '12 Pine St', city: 'Thornton', state: 'CO', postalCode: '80229', effectiveFrom: '2020-01-01' })))
    expect(ok.status, JSON.stringify(ok.body)).toBe(201)
    const read = await json(await readHome(req('GET', '/api/me/home-address')))
    expect(read.body.current.state).toBe('CO')
  })

  it('the payroll file reads the state, and never the street', async () => {
    const data = await file()
    const mine = data.lines.filter((l: any) => l.personId === it_.person.id)
    expect(mine.length).toBeGreaterThan(0)
    for (const l of mine) expect(l.homeState).toBe('CO')
    expect(JSON.stringify(data)).not.toContain('Pine')
  })

  it('a move from tomorrow keeps every past week on the old state', async () => {
    as(it_.person.primaryEmail)
    const tomorrow = iso(new Date(Date.now() + 86_400_000))
    const moved = await json(await addHome(req('POST', '/api/me/home-address', { street: '9 Elk Rd', city: 'Cheyenne', state: 'WY', postalCode: '82001', effectiveFrom: tomorrow })))
    expect(moved.status).toBe(201)
    const data = await file()
    for (const l of data.lines.filter((x: any) => x.personId === it_.person.id)) expect(l.homeState).toBe('CO')
    const rows = await prisma.personHomeAddress.findMany({ where: { personId: it_.person.id } })
    expect(rows).toHaveLength(2)
  })

  it('someone else signed in sees only their own address, never this worker’s', async () => {
    as(PAYROLL_DESK)
    const read = await json(await readHome(req('GET', '/api/me/home-address')))
    expect(JSON.stringify(read.body)).not.toContain('Pine')
  })
})
