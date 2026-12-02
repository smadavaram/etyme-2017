import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { inlineContactBody, inlineContactAnswer } from '@/components/inline-add/rules'

/**
 * D-007 row 43, on the seeded world: on a week's "Get the client's
 * approval", the supplier adds the approver as a contact at the client
 * from "+ Add", the contact is offered and chosen, and the approval
 * request saves with that person. Made-up people only.
 */

const { GET: readApprovals, POST: sendOrAttach } = await import('@/app/api/week-approvals/route')
const { POST: addContact } = await import('@/app/api/contacts/route')

const D = '@demo.etyme.local'
const CS = `world-computer-systems${D}`
const TECWYN = `world-tecwyn${D}`
const HELENA = 'helena.marsh@seed.etyme.invalid'
let week = ''
let northbend = ''

const read = async () => json(await readApprovals(req('GET', `/api/week-approvals?timesheetId=${week}`)))

beforeAll(async () => {
  await freshWorld()
  northbend = (await prisma.company.findFirstOrThrow({ where: { slug: 'world-northbend' }, select: { id: true } })).id
  const helena = await prisma.person.findUniqueOrThrow({ where: { primaryEmail: HELENA } })
  week = (await prisma.timesheet.findFirstOrThrow({
    where: { personId: helena.id, status: 'SUBMITTED', clientApprovedAt: null },
    orderBy: { periodStart: 'desc' },
  })).id
}, 240_000)

describe('an approver added inline on a week approval', () => {
  it('the supplier’s week offers + Add at the client, and never to the worker', async () => {
    as(CS)
    const seen = await read()
    expect(seen.body.data.act.ok).toBe(true)
    expect(seen.body.data.act.contactsAt).toBe(northbend)
    as(HELENA)
    const own = await read()
    expect(own.body.data.act.contactsAt ?? null).toBeNull()
  })

  it('a contact added at the client is offered as the approver, chosen, and the approval request saves with that person', async () => {
    as(CS)
    const built = inlineContactBody({ name: 'Imogen Calder', email: 'imogen.calder@northbend.example' }, northbend)
    expect('body' in built).toBe(true)
    const made = await json(await addContact(req('POST', '/api/contacts', (built as any).body) as any))
    const out = inlineContactAnswer(made.status, made.body)
    expect('chosen' in out, JSON.stringify(made.body)).toBe(true)
    const chosen = (out as any).chosen
    // Nothing is emailed by recording a contact; the row is this firm's own.
    expect(chosen.email).toBe('imogen.calder@northbend.example')

    const seen = await read()
    expect(seen.body.data.act.contacts).toContainEqual({ name: 'Imogen Calder', email: 'imogen.calder@northbend.example' })

    const sent = await json(await sendOrAttach(req('POST', '/api/week-approvals', {
      timesheetId: week, how: 'LINK', approverName: chosen.name, approverEmail: chosen.email, contracts: null,
    })))
    expect(sent.body?.error, JSON.stringify(sent.body)).toBeUndefined()
    expect(sent.status).toBeLessThan(300)
    const row = await prisma.weekApproval.findFirstOrThrow({ where: { timesheetId: week, approverEmail: 'imogen.calder@northbend.example' } })
    expect(row.approverName).toBe('Imogen Calder')
  })

  it('a contact typed with no email is refused on the dialog in a sentence, and nothing is posted', () => {
    const built = inlineContactBody({ name: 'Imogen Calder', email: '' }, northbend)
    expect(built).toEqual({ says: 'An email address, so they can be chosen here and reached later.' })
  })

  it('where the route refuses the contact, the dialog shows the route’s own sentence and chooses nobody', async () => {
    as(TECWYN)
    const r = await json(await addContact(req('POST', '/api/contacts', { name: 'Imogen Calder', email: 'imogen.calder@northbend.example', atCompanyId: 'no-such-company' }) as any))
    const out = inlineContactAnswer(r.status, r.body)
    expect(out).toEqual({ says: r.body.error.message })
    expect(r.body.error.message.length).toBeGreaterThan(10)
  })
})
