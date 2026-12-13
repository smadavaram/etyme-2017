import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, resetDatabase } from './harness'

import { POST as respond } from '@/app/api/invitations/[id]/respond/route'
import { POST as declineDoor } from '@/app/api/invitations/[id]/decline/route'
import { GET as inbox } from '@/app/api/invitations/route'
import { GET as job } from '@/app/api/requisitions/[id]/route'
import { DECLINE_COPY, DECLINE_MESSAGE_MAX } from '@/lib/invitation-decline'

/**
 * Legacy parity B13: a supplier declines a job invitation with a short
 * message, the client reads it on the job beside that supplier's name,
 * and the supplier reads its own words back. Nobody else reads them.
 * Made-up firms on reserved domains.
 */
const s: Record<string, string> = {}
const seat = { client: 'ines@calder-works.example', a: 'omar@northlight-staffing.example', b: 'june@pine-row-talent.example', c: 'teo@ember-gate-staffing.example', d: 'ada@ash-lane-talent.example' }

const firm = async (key: string, name: string, slug: string, kind: 'CLIENT' | 'VENDOR', email: string, person: string) => {
  const co = await prisma.company.create({ data: { name, slug, kind, currency: 'USD', domain: `${slug}.example`, claimedAt: new Date() } })
  const role = await prisma.role.create({ data: { companyId: co.id, name: 'Owner', permissions: ['*'] } })
  const p = await prisma.person.create({ data: { name: person, primaryEmail: email } })
  await prisma.context.create({ data: { personId: p.id, companyId: co.id, type: 'EMPLOYEE', roleId: role.id } })
  s[key] = co.id
  s[`${key}Person`] = p.id
}
const invite = async (key: string, to: string) => {
  s[key] = (await prisma.requirementInvitation.create({
    data: { requirementId: s.job, fromCompanyId: s.client, toCompanyId: to, payMin: 6000, payMax: 7000, expiresAt: new Date(Date.now() + 14 * 86_400_000) },
  })).id
}
const answer = async (who: string, id: string, body: unknown) => {
  as(who)
  return json(await respond(req('POST', `/api/invitations/${id}/respond`, body), { params: Promise.resolve({ id }) }))
}
const jobAsClient = async () => {
  as(seat.client)
  const r = await json(await job(req('GET', `/api/requisitions/${s.job}`), { params: Promise.resolve({ id: s.job }) }))
  expect(r.status).toBe(200)
  return r.body.data.invitations as { id: string; status: string; declined: { message: string | null; at: string } | null }[]
}
const inboxOf = async (who: string) => {
  as(who)
  const r = await json(await inbox(req('GET', '/api/invitations')))
  expect(r.status).toBe(200)
  return r
}
const declineLines = () => prisma.automationLog.findMany({ where: { action: 'INVITATION_DECLINED' }, orderBy: { at: 'asc' } })

const SAID = 'We have nobody at this rate until March.'

beforeAll(async () => {
  await resetDatabase()
  process.env.NEXTAUTH_SECRET = process.env.NEXTAUTH_SECRET || 'integration-test-secret'
  await firm('client', 'Calder Works', 'calder-works', 'CLIENT', seat.client, 'Ines Calder')
  await firm('a', 'Northlight Staffing', 'northlight-staffing', 'VENDOR', seat.a, 'Omar North')
  await firm('b', 'Pine Row Talent', 'pine-row-talent', 'VENDOR', seat.b, 'June Pine')
  await firm('c', 'Ember Gate Staffing', 'ember-gate-staffing', 'VENDOR', seat.c, 'Teo Ember')
  await firm('d', 'Ash Lane Talent', 'ash-lane-talent', 'VENDOR', seat.d, 'Ada Ash')
  s.job = (await prisma.requirement.create({
    data: { companyId: s.client, title: 'Purchasing analyst', skills: ['Procurement'], raisedById: s.clientPerson, ownerId: s.clientPerson },
  })).id
  await invite('invA', s.a)
  await invite('invB', s.b)
  await invite('invC', s.c)
  await invite('invD', s.d)
}, 180_000)

describe('a message that is refused changes nothing', () => {
  it('a message one character over the limit is refused in a sentence that names the limit', async () => {
    const r = await answer(seat.a, s.invA, { action: 'decline', reason: 'x'.repeat(DECLINE_MESSAGE_MAX + 1) })
    expect(r.status).toBe(422)
    expect(r.body.error.field).toBe('reason')
    expect(r.body.error.message).toBe(DECLINE_COPY.tooLong)
  })

  it('a message that is not text is refused', async () => {
    const r = await answer(seat.a, s.invA, { action: 'decline', reason: { $ne: null } })
    expect(r.status).toBe(422)
    expect(r.body.error.message).toBe(DECLINE_COPY.notText)
  })

  it('after both refusals the invitation is still open and nothing was written or sent', async () => {
    expect((await prisma.requirementInvitation.findUniqueOrThrow({ where: { id: s.invA } })).status).toBe('SENT')
    expect(await declineLines()).toHaveLength(0)
    expect(await prisma.notification.count({ where: { personId: s.clientPerson } })).toBe(0)
  })
})

describe('a supplier declines with a short message', () => {
  it('her words are kept as one tidy paragraph and given back in the answer', async () => {
    const r = await answer(seat.a, s.invA, { action: 'decline', reason: '  We have nobody\n at this   rate until March.  ' })
    expect(r.status).toBe(200)
    expect(r.body.data.status).toBe('DECLINED')
    expect(r.body.data.declined).toEqual({ message: SAID })
    const [line] = await declineLines()
    expect(line.companyId).toBe(s.client)
    expect(line.reason).toBe(SAID)
    expect(line.payload).toEqual({ invitationId: s.invA, requirementId: s.job, vendorId: s.a, message: SAID })
  })

  it('the client reads the message on the job, on that supplier’s row and no other', async () => {
    const rows = await jobAsClient()
    const a = rows.find((i) => i.id === s.invA)!
    expect(a.status).toBe('DECLINED')
    expect(a.declined!.message).toBe(SAID)
    expect(new Date(a.declined!.at).getTime()).toBeGreaterThan(Date.now() - 60_000)
    for (const other of rows.filter((i) => i.id !== s.invA)) expect(other.declined).toBeNull()
  })

  it('the supplier reads its own words back on its own card', async () => {
    const r = await inboxOf(seat.a)
    const mine = r.body.data.invitations.find((i: any) => i.id === s.invA)
    expect(mine.status).toBe('DECLINED')
    expect(mine.declined.message).toBe(SAID)
  })

  it('another supplier invited to the same job is shown nothing of it', async () => {
    const r = await inboxOf(seat.b)
    expect(r.body.data.invitations.map((i: any) => i.id)).toEqual([s.invB])
    expect(r.body.data.invitations[0].declined).toBeNull()
    expect(JSON.stringify(r.body)).not.toContain('until March')
    expect(JSON.stringify(r.body)).not.toContain('Northlight')
  })

  it('another supplier cannot decline for it, with or without a message', async () => {
    const r = await answer(seat.b, s.invC, { action: 'decline', reason: 'Not ours to say.' })
    expect(r.status).toBe(403)
    expect((await prisma.requirementInvitation.findUniqueOrThrow({ where: { id: s.invC } })).status).toBe('SENT')
    expect(JSON.stringify(await declineLines())).not.toContain('Not ours to say.')
  })

  it('a message of exactly the limit is taken whole', async () => {
    const full = 'y'.repeat(DECLINE_MESSAGE_MAX)
    const r = await answer(seat.d, s.invD, { action: 'decline', reason: full })
    expect(r.status).toBe(200)
    expect((await jobAsClient()).find((i) => i.id === s.invD)!.declined!.message).toBe(full)
  })
})

describe('a decline with no message', () => {
  it('is recorded as a decline that said nothing, and both sides read it so', async () => {
    const r = await answer(seat.b, s.invB, { action: 'decline', reason: '   ' })
    expect(r.status).toBe(200)
    expect(r.body.data.declined).toEqual({ message: null })
    const b = (await jobAsClient()).find((i) => i.id === s.invB)!
    expect(b.declined!.message).toBeNull()
    expect(b.declined!.at).toBeTruthy()
    const mine = (await inboxOf(seat.b)).body.data.invitations[0]
    expect(mine.declined.message).toBeNull()
  })

  it('the stock phrase the log keeps for no reason is never shown as her message', async () => {
    const line = (await declineLines()).find((l) => (l.payload as any).invitationId === s.invB)!
    expect(line.reason).toBe(DECLINE_COPY.noReason)
    expect(JSON.stringify(await jobAsClient())).not.toContain(DECLINE_COPY.noReason)
  })
})

describe('the other decline door leaves the same record', () => {
  it('a decline sent through it is read back by the client and the supplier the same way', async () => {
    as(seat.c)
    const r = await json(await declineDoor(req('POST', `/api/invitations/${s.invC}/decline`, { reason: 'Our bench is committed through spring.' }), { params: Promise.resolve({ id: s.invC }) }))
    expect(r.status).toBe(200)
    expect((await jobAsClient()).find((i) => i.id === s.invC)!.declined!.message).toBe('Our bench is committed through spring.')
    const mine = (await inboxOf(seat.c)).body.data.invitations[0]
    expect(mine.declined.message).toBe('Our bench is committed through spring.')
  })
})

describe('what the readers will and will not take from the log', () => {
  it('a line written before messages were kept apart is read from its reason', async () => {
    await prisma.automationLog.updateMany({
      where: { action: 'INVITATION_DECLINED', payload: { path: ['invitationId'], equals: s.invC } },
      data: { reason: 'An older way of saying no.', payload: { invitationId: s.invC, requirementId: s.job, vendorId: s.c } },
    })
    expect((await jobAsClient()).find((i) => i.id === s.invC)!.declined!.message).toBe('An older way of saying no.')
  })

  it('a line in another company’s log that names this job is not read onto it', async () => {
    await prisma.automationLog.create({
      data: {
        companyId: s.b, action: 'INVITATION_DECLINED', summary: 'forged', reason: 'Planted words.',
        payload: { invitationId: s.invA, requirementId: s.job, vendorId: s.a, message: 'Planted words.' },
      },
    })
    expect(JSON.stringify(await jobAsClient())).not.toContain('Planted words.')
    expect(JSON.stringify((await inboxOf(seat.a)).body)).not.toContain('Planted words.')
    expect((await jobAsClient()).find((i) => i.id === s.invA)!.declined!.message).toBe(SAID)
  })

  it('an invitation that is not declined carries no decline, whatever the log holds', async () => {
    await prisma.requirementInvitation.update({ where: { id: s.invD }, data: { status: 'SENT' } })
    expect((await jobAsClient()).find((i) => i.id === s.invD)!.declined).toBeNull()
    expect((await inboxOf(seat.d)).body.data.invitations[0].declined).toBeNull()
  })

  it('accepting with a note keeps no decline message', async () => {
    const r = await answer(seat.d, s.invD, { action: 'accept', reason: 'Two people in mind.' })
    expect(r.status).toBe(200)
    expect(r.body.data.declined).toBeNull()
    expect((await jobAsClient()).find((i) => i.id === s.invD)!.declined).toBeNull()
  })
})

describe('whoever raised the job is told in the supplier’s words', () => {
  it('the notice for the first decline carries her message', async () => {
    let notice = null as any
    for (let i = 0; i < 40 && !notice; i++) {
      notice = await prisma.notification.findFirst({ where: { personId: s.clientPerson, title: 'Northlight Staffing declined Purchasing analyst' } })
      if (!notice) await new Promise((r) => setTimeout(r, 50))
    }
    expect(notice).not.toBeNull()
    expect(notice.body).toContain(SAID)
  })
})
