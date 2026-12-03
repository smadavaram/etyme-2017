import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { RECORDED_NOT_STARTED } from '@/lib/money/inline-placement'

/**
 * D-007 rows 5 to 8 (decision 151) on the seeded world. "+ Add" on Add
 * expense and on the invoice receipt opens Record a placement, whose line
 * is a draft; the firm's expense door refuses a draft in a sentence,
 * logged first. "+ Add" beside a commission's payee invites a teammate,
 * who is named only once she accepts.
 */

const contracts = await import('@/app/api/contracts/route')
const expenses = await import('@/app/api/expenses/route')
const invite = await import('@/app/api/access/invite/route')
const commissions = await import('@/app/api/contracts/[id]/commissions/route')

const OWNER = 'world-brightmoor@demo.etyme.local'
let brightmoor = ''
let personId = ''
let clientId = ''
let draftLine = ''
let workerEmail = ''

beforeAll(async () => {
  await freshWorld()
  brightmoor = (await prisma.company.findUniqueOrThrow({ where: { slug: 'world-brightmoor' }, select: { id: true } })).id
  // Somebody Brightmoor employs, so the line needs no bench listing.
  // Somebody else than the Owner, so the firm's door is the one asked.
  const worker = await prisma.context.findFirstOrThrow({ where: { companyId: brightmoor, type: 'EMPLOYEE', revokedAt: null, person: { primaryEmail: { not: OWNER } } }, select: { personId: true, person: { select: { primaryEmail: true } } }, orderBy: { personId: 'asc' } })
  personId = worker.personId
  workerEmail = worker.person.primaryEmail!
  // A client Brightmoor already bills, read by name of the relationship, never "the first row".
  const line = await prisma.sellContract.findFirstOrThrow({ where: { companyId: brightmoor, state: 'IN_PROGRESS' }, select: { clientCompanyId: true }, orderBy: { id: 'asc' } })
  clientId = line.clientCompanyId
  as(OWNER)
  const made = await json(await contracts.POST(req('POST', '/api/contracts', { personId, companyId: brightmoor, clientCompanyId: clientId, billRate: 9000, billCurrency: 'USD', startDate: '2027-05-03', engagementType: 'W2', payRate: 6000, payCurrency: 'USD' }) as any))
  expect(made.status, JSON.stringify(made.body)).toBe(201)
  draftLine = (await prisma.sellContract.findFirstOrThrow({ where: { companyId: brightmoor, personId, clientCompanyId: clientId, startDate: new Date('2027-05-03') }, select: { id: true } })).id
}, 600_000)

const expenseOn = (sellContractId: string) => ({
  sellContractId, personId, category: 'TRAVEL', description: 'Train to the site',
  periodStart: '2027-05-03T00:00:00.000Z', periodEnd: '2027-05-07T00:00:00.000Z',
  items: [{ description: 'Train', quantity: 1, unitPrice: 42.5 }],
})

describe('Add expense never rides on a placement that has not started (D-007 row 5)', () => {
  it('a placement recorded from + Add is a draft, so the expense form does not choose it', async () => {
    const line = await prisma.sellContract.findUniqueOrThrow({ where: { id: draftLine }, select: { state: true } })
    expect(line.state).toBe('DRAFT')
    expect(RECORDED_NOT_STARTED).toBe('Recorded. An expense is filed once the placement starts.')
  })

  it('the firm’s expense door refuses a placement that has not started, in a sentence, and writes no expense', async () => {
    as(OWNER)
    const before = await prisma.expense.count({ where: { sellContractId: draftLine } })
    const res = await json(await expenses.POST(req('POST', '/api/expenses?books=own', expenseOn(draftLine)) as any))
    expect(res.status, JSON.stringify(res.body)).toBe(409)
    expect(res.body.error.code).toBe('NOT_STARTED')
    expect(res.body.error.message).toMatch(/has not started yet\. An expense is filed once the placement starts\.$/)
    expect(await prisma.expense.count({ where: { sellContractId: draftLine } })).toBe(before)
  })

  it('she cannot file her own expense on her placement before it starts either, and the sentence is the same', async () => {
    as(workerEmail)
    const res = await json(await expenses.POST(req('POST', '/api/expenses', expenseOn(draftLine)) as any))
    expect(res.status, JSON.stringify(res.body)).toBe(409)
    expect(res.body.error.message).toBe('This placement has not started yet. An expense is filed once the placement starts.')
    expect(await prisma.expense.count({ where: { sellContractId: draftLine } })).toBe(0)
  })

  it('the refusal is on the access log before it is sent', async () => {
    const row = await prisma.accessLog.findFirst({ where: { subjectId: personId, allowed: false, reason: { contains: 'a placement that has not started' } } })
    expect(row).not.toBeNull()
  })
})

describe('a commission payee added inline is a teammate invited, named only once she accepts (D-007 row 8)', () => {
  const EMAIL = 'marisol.quintero@inline-payee.example'
  let invitedPerson = ''

  beforeAll(async () => {
    as(OWNER)
    const recruiter = (await prisma.role.findFirstOrThrow({ where: { companyId: brightmoor, name: 'Recruiter' }, select: { id: true } })).id
    const r = await json(await invite.POST(req('POST', '/api/access/invite', { email: EMAIL, name: 'Marisol Quintero', roleId: recruiter }) as any))
    expect([200, 201], JSON.stringify(r.body)).toContain(r.status)
    const seat = await prisma.context.findFirstOrThrow({ where: { companyId: brightmoor, revokedAt: null, person: { primaryEmail: EMAIL } }, select: { personId: true, invitedAt: true } })
    expect(seat.invitedAt).not.toBeNull()
    invitedPerson = seat.personId
  })

  const params = (id: string) => ({ params: Promise.resolve({ id }) })

  it('a teammate invited and not yet accepted is not offered as who earns it', async () => {
    as(OWNER)
    const res = await json(await commissions.GET(req('GET', `/api/contracts/${draftLine}/commissions`) as any, params(draftLine)))
    expect(res.status, JSON.stringify(res.body)).toBe(200)
    expect(res.body.data.mayEdit).toBe(true)
    expect(res.body.data.people.map((p: { id: string }) => p.id)).not.toContain(invitedPerson)
  })

  it('a commission naming a teammate who has not accepted is refused in a sentence, and nothing is written', async () => {
    as(OWNER)
    const res = await json(await commissions.POST(req('POST', `/api/contracts/${draftLine}/commissions`, {
      kind: 'SALES', earnedById: invitedPerson, basis: 'SHARE_OF_MARGIN', rateBps: 1000, fromDate: '2027-05-03', reason: 'She brought the client in.',
    }) as any, params(draftLine)))
    expect(res.status, JSON.stringify(res.body)).toBe(422)
    expect(res.body.error.field).toBe('earnedById')
    expect(res.body.error.message).toBe('Marisol Quintero is invited, not a member yet. They can be named once they accept the invitation.')
    expect(await prisma.contractCommission.count({ where: { earnedById: invitedPerson } })).toBe(0)
  })

  it('once she has signed in, the same commission is set', async () => {
    await prisma.context.updateMany({ where: { companyId: brightmoor, personId: invitedPerson }, data: { invitedAt: null } })
    as(OWNER)
    const res = await json(await commissions.POST(req('POST', `/api/contracts/${draftLine}/commissions`, {
      kind: 'SALES', earnedById: invitedPerson, basis: 'SHARE_OF_MARGIN', rateBps: 1000, fromDate: '2027-05-03', reason: 'She brought the client in.',
    }) as any, params(draftLine)))
    expect(res.status, JSON.stringify(res.body)).toBe(200)
  })
})
