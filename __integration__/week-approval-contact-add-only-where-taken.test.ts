import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { readWeekChain } from '@/lib/week-approval'

/**
 * D-007 row 43, the gap: "+ Add a contact at {client}" on a week is drawn
 * only where the contacts route would take that client for the reading
 * seat's firm (the route's own book and `mayWorkAt`). A sub-vendor whose
 * Companies list does not hold the end client is not offered a button the
 * route would refuse; the prime that sells to the client still is.
 */

const { GET: readApprovals } = await import('@/app/api/week-approvals/route')
const { POST: addContact } = await import('@/app/api/contacts/route')

let week = ''
let clientId = ''
let primeEmail = ''
let subEmail = ''

const seatAt = async (companyId: string) => (await prisma.context.findFirstOrThrow({
  where: { companyId, revokedAt: null, suspendedAt: null },
  orderBy: { grantedAt: 'asc' },
  select: { person: { select: { primaryEmail: true } } },
})).person.primaryEmail

/**
 * Whether the contacts route takes a contact at this company for the
 * signed-in seat, asked without writing anything: a blank name is refused
 * for its own reason (422) only after the book check passes, and the book
 * check refuses first (403, NOT_ON_YOUR_BOOK).
 */
const routeTakes = async (atCompanyId: string) => {
  const r = await json(await addContact(req('POST', '/api/contacts', { name: '', email: null, atCompanyId }) as any))
  return r.body?.error?.code !== 'NOT_ON_YOUR_BOOK'
}

beforeAll(async () => {
  await freshWorld()
  const weeks = await prisma.timesheet.findMany({
    where: { status: 'SUBMITTED', clientApprovedAt: null },
    orderBy: [{ periodStart: 'desc' }, { id: 'asc' }],
    select: { id: true },
  })
  for (const w of weeks) {
    const c = await readWeekChain(w.id)
    if (!c || c.ladder.length < 2 || c.clientOffPlatform) continue
    const bottom = c.ladder[c.ladder.length - 1]
    // The seed's sub-vendors all know the site's client by name on their
    // own line. A sub-vendor that was never told (the line names its prime
    // and no end client, and it holds no row of its own about the client)
    // is the case the button must not lie to, so this week is made one.
    await prisma.sellContract.update({ where: { id: bottom.sellContractId }, data: { endClientCompanyId: null } })
    await prisma.counterparty.deleteMany({ where: { companyId: bottom.companyId, otherCompanyId: c.clientId } })
    const after = await readWeekChain(w.id)
    if (!after || after.clientId !== c.clientId) continue
    const sub = await seatAt(bottom.companyId)
    as(sub)
    if (await routeTakes(c.clientId)) continue
    week = w.id
    clientId = c.clientId
    primeEmail = await seatAt(c.ladder[0].companyId)
    subEmail = sub
    break
  }
  expect(week, 'the seeded world holds a week filed through a sub-vendor whose list lacks the end client').not.toBe('')
}, 240_000)

const read = async () => json(await readApprovals(req('GET', `/api/week-approvals?timesheetId=${week}`)))

describe('+ Add a contact at the client is drawn only where the contacts route would take it', () => {
  it('a sub-vendor whose Companies list does not hold the end client is not offered + Add', async () => {
    as(subEmail)
    const seen = await read()
    expect(seen.status).toBe(200)
    expect(seen.body.data.act.ok, 'the sub-vendor may act on the week').toBe(true)
    expect(seen.body.data.act.contactsAt ?? null).toBeNull()
  })

  it('the route would indeed refuse that sub-vendor a contact at the end client', async () => {
    as(subEmail)
    const made = await json(await addContact(req('POST', '/api/contacts', { name: 'Ada Quill', email: 'ada.quill@client.example', atCompanyId: clientId }) as any))
    expect(made.status).toBe(403)
    expect(made.body.error.code).toBe('NOT_ON_YOUR_BOOK')
  })

  it('the prime that sells to the client is still offered + Add at the client', async () => {
    as(primeEmail)
    const seen = await read()
    expect(seen.status).toBe(200)
    expect(seen.body.data.act.contactsAt).toBe(clientId)
  })
})
