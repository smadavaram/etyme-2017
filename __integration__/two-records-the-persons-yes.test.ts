import { describe, it, expect, beforeAll, vi } from 'vitest'

// The person's own door reads who is signed in from the session token.
// Here the token is whoever this file says is signed in.
const session = vi.hoisted(() => ({ email: null as string | null }))
vi.mock('next-auth/jwt', () => ({ getToken: async () => (session.email ? { email: session.email } : null) }))

import { as, req, json, prisma, freshWorld } from './harness'

import { GET as duplicateCheck, POST as decide } from '@/app/api/identity/route'
import { GET as myQuestions, POST as myAnswer } from '@/app/api/account/record-joins/route'
import { GET as tenure } from '@/app/api/tenure/route'
import { fuseRecords, isTombstone } from '@/lib/person-fuse'
import { primaryFor } from '@/lib/identity/linked-address'

/**
 * A record somebody signs in to is joined only on that person's own yes.
 *
 * Ruled by the owner, 2026-12-16 ("Build it"), on top of "Fuse with
 * undo" (2026-12-15): when a client confirms two records as one person
 * and somebody signs in to either, that person is asked. If both are
 * signed in to, both are asked. A no keeps the records apart.
 *
 *   Northbend Athletic        the client that confirms.
 *   Dele Adeyemi / D Adeyemi  Dele signs in, and is the NEWER record.
 *   Ama Boateng / A Boateng   somebody signs in to both.
 *   Kofi Mensah / K Mensah    both again; the last yes comes from the newer one.
 *   Zainab Bello / Z Bello    only Zainab signs in when the client confirms.
 */

const OFFICER = 'world-northbend-compliance@demo.etyme.local'
const DAY = 86_400_000
const today = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z')
const ago = (days: number) => new Date(today.getTime() - days * DAY)

let northbend = ''
let officerId = ''
let vendors: { id: string }[] = []

const emailOf = (name: string) => `${name.toLowerCase().replace(/[^a-z]+/g, '-')}@yes.test`

async function person(name: string, createdAt: Date, extra: Record<string, unknown> = {}) {
  return (await prisma.person.create({ data: { name, primaryEmail: emailOf(name), createdAt, ...extra } })).id
}

async function signsInWith(personId: string, name: string, provider: 'GOOGLE' | 'MICROSOFT') {
  return prisma.credential.create({
    data: { personId, provider: provider as any, providerId: `yes-test-${personId}`, email: emailOf(name) },
  })
}

async function line(personId: string, vendor: number, startDate: Date, endDate: Date) {
  return prisma.sellContract.create({
    data: { companyId: vendors[vendor].id, clientCompanyId: northbend, personId, billRate: 10_000, startDate, endDate, state: 'ENDED' as any },
  })
}

/** A pair with one ended placement each at Northbend, through two suppliers. */
async function pair(older: string, newer: string) {
  const a = await person(older, ago(700))
  const b = await person(newer, ago(300))
  await line(a, 0, ago(560), ago(291))
  await line(b, 1, ago(290), ago(100))
  return [a, b] as const
}

async function clientSays(body: Record<string, unknown>) {
  as(OFFICER)
  const r = await json(await decide(req('POST', '/api/identity', body)))
  expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
  return r.body.data as { state: string; joined: boolean; says: string }
}

async function clientPage() {
  as(OFFICER)
  const r = await json(await duplicateCheck(req('GET', '/api/identity')))
  expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
  return r.body.data as {
    joined: { aId: string; bId: string }[]
    waiting: { aId: string; bId: string; says: string; refused: boolean }[]
  }
}

async function questionsFor(email: string | null) {
  session.email = email
  return json(await myQuestions(req('GET', '/api/account/record-joins')))
}

async function answerAs(email: string | null, body: Record<string, unknown>) {
  session.email = email
  return json(await myAnswer(req('POST', '/api/account/record-joins', body)))
}

const matchOf = async (a: string, b: string) => {
  const [personAId, personBId] = [a, b].sort()
  return prisma.identityMatch.findUniqueOrThrow({
    where: { companyId_personAId_personBId: { companyId: northbend, personAId, personBId } },
  })
}
const asksOf = async (a: string, b: string) =>
  prisma.personJoinAsk.findMany({ where: { identityMatchId: (await matchOf(a, b)).id }, orderBy: { personId: 'asc' } })
const liveJoin = async (a: string, b: string) =>
  prisma.personFusion.findFirst({ where: { identityMatchId: (await matchOf(a, b)).id, splitAt: null } })
const waitingOn = async (a: string, b: string) =>
  (await clientPage()).waiting.filter((w) => [w.aId, w.bId].sort().join() === [a, b].sort().join())

/** A notice is written in the background, so it is looked for until it is there. */
async function noticesFor(personId: string, title: RegExp, atLeast = 1) {
  for (let i = 0; i < 40; i++) {
    const rows = (await prisma.notification.findMany({ where: { personId } })).filter((n) => title.test(n.title))
    if (rows.length >= atLeast) return rows
    await new Promise((r) => setTimeout(r, 50))
  }
  return []
}

beforeAll(async () => {
  await freshWorld()
  northbend = (await prisma.company.findFirstOrThrow({ where: { name: 'Northbend Athletic' }, select: { id: true } })).id
  officerId = (await prisma.person.findFirstOrThrow({ where: { primaryEmail: OFFICER }, select: { id: true } })).id
  vendors = await prisma.company.findMany({ where: { kind: { in: ['VENDOR', 'GSI'] } }, select: { id: true }, take: 2 })
}, 120_000)

describe('one of the two records is signed in to: that person is asked, and their yes joins them', () => {
  let dAdeyemi = ''
  let dele = ''
  let askId = ''

  beforeAll(async () => {
    // The record nobody signs in to is the OLDER one here, so the test
    // shows the signed-in record stands whatever its age.
    ;[dAdeyemi, dele] = await pair('D Adeyemi', 'Dele Adeyemi')
    await signsInWith(dele, 'Dele Adeyemi', 'GOOGLE')
  })

  it('the client confirming joins nothing yet, asks Dele and nobody else, and says who it waits on', async () => {
    const answer = await clientSays({ aId: dele, bId: dAdeyemi, same: true })
    expect(answer.joined).toBe(false)
    expect(answer.says).toContain('needs that person’s own yes')
    expect(answer.says).toContain('Waiting for Dele Adeyemi to say yes')
    const asks = await asksOf(dele, dAdeyemi)
    expect(asks.map((a) => [a.personId, a.otherId, a.answer, a.askedById])).toEqual([[dele, dAdeyemi, null, officerId]])
    askId = asks[0].id
    expect(await liveJoin(dele, dAdeyemi)).toBeNull()
  })

  it('Dele gets a notice in the app that opens the account page and names nothing of the other record', async () => {
    const [notice] = await noticesFor(dele, /second record also you/)
    expect(notice).toBeTruthy()
    expect(notice.channel).toBe('IN_APP')
    expect((notice.data as any).href).toBe('/dashboard/settings/password')
    expect(`${notice.title} ${notice.body}`).toContain('Northbend Athletic')
    expect(`${notice.title} ${notice.body}`).not.toContain('D Adeyemi')
  })

  it('the client’s page lists the pair as waiting on Dele', async () => {
    const waiting = await waitingOn(dele, dAdeyemi)
    expect(waiting).toHaveLength(1)
    expect(waiting[0].refused).toBe(false)
    expect(waiting[0].says).toContain('Waiting for Dele Adeyemi')
  })

  it('Dele is shown who asked and the other record’s name, and not its address', async () => {
    const r = await questionsFor(emailOf('Dele Adeyemi'))
    expect(r.status).toBe(200)
    expect(r.body.data.asks).toHaveLength(1)
    expect(r.body.data.asks[0]).toMatchObject({ id: askId, company: 'Northbend Athletic', otherName: 'D Adeyemi' })
    expect(JSON.stringify(r.body)).not.toContain(emailOf('D Adeyemi'))
    expect(JSON.stringify(r.body)).not.toContain(dAdeyemi)
  })

  it('nobody signed in is turned away', async () => {
    expect((await questionsFor(null)).status).toBe(401)
    expect((await answerAs(null, { askId, yes: true })).status).toBe(401)
  })

  it('another signed-in person sees no question and cannot answer Dele’s', async () => {
    expect((await questionsFor(OFFICER)).body.data.asks).toEqual([])
    const r = await answerAs(OFFICER, { askId, yes: true })
    expect(r.status).toBe(404)
    expect((await asksOf(dele, dAdeyemi))[0].answer).toBeNull()
    expect(await liveJoin(dele, dAdeyemi)).toBeNull()
  })

  it('an answer that is not a plain yes or no is refused and changes nothing', async () => {
    const r = await answerAs(emailOf('Dele Adeyemi'), { askId, yes: 'yes' })
    expect(r.status).toBe(422)
    expect((await asksOf(dele, dAdeyemi))[0].answer).toBeNull()
  })

  it('Dele says yes: the two are joined, and the record Dele signs in to is the one that stands', async () => {
    const r = await answerAs(emailOf('Dele Adeyemi'), { askId, yes: true })
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(r.body.data).toMatchObject({ joined: true, signInAgain: false })
    const join = await liveJoin(dele, dAdeyemi)
    expect(join).toMatchObject({ survivorId: dele, absorbedId: dAdeyemi, fusedById: dele })
    expect(await prisma.sellContract.count({ where: { personId: dele } })).toBe(2)
    expect(await prisma.sellContract.count({ where: { personId: dAdeyemi } })).toBe(0)
    expect((await prisma.person.findUniqueOrThrow({ where: { id: dele } })).primaryEmail).toBe(emailOf('Dele Adeyemi'))
    expect(isTombstone((await prisma.person.findUniqueOrThrow({ where: { id: dAdeyemi } })).primaryEmail)).toBe(true)
  })

  it('the client hears the yes, the pair leaves the waiting list and is listed as joined', async () => {
    expect(await noticesFor(officerId, /Dele Adeyemi said yes/)).toHaveLength(1)
    const page = await clientPage()
    expect(page.waiting).toEqual([])
    expect(page.joined.some((j) => j.aId === dele && j.bId === dAdeyemi)).toBe(true)
  })

  it('the Tenure page shows one row and one record', async () => {
    as(OFFICER)
    const r = await json(await tenure(req('GET', '/api/tenure')))
    const rows = (r.body.data.people as any[]).filter((p) => [dele, dAdeyemi].includes(p.personId))
    expect(rows).toHaveLength(1)
    expect(rows[0].personId).toBe(dele)
    expect(rows[0].records).toBe(1)
  })

  it('the question is gone from Dele’s page, and answering it twice is refused', async () => {
    expect((await questionsFor(emailOf('Dele Adeyemi'))).body.data.asks).toEqual([])
    expect((await answerAs(emailOf('Dele Adeyemi'), { askId, yes: false })).status).toBe(409)
    expect(await liveJoin(dele, dAdeyemi)).not.toBeNull()
  })

  it('the client can still split it: both records are back as they were, and the old yes is not kept', async () => {
    const answer = await clientSays({ aId: dele, bId: dAdeyemi, same: false, note: 'Two different dates of birth on file.' })
    expect(answer.says).toContain('Split back into two records')
    expect(await prisma.sellContract.count({ where: { personId: dele } })).toBe(1)
    expect(await prisma.sellContract.count({ where: { personId: dAdeyemi } })).toBe(1)
    expect((await prisma.person.findUniqueOrThrow({ where: { id: dAdeyemi } })).primaryEmail).toBe(emailOf('D Adeyemi'))
    expect(await asksOf(dele, dAdeyemi)).toEqual([])
  })

  it('confirming again asks again, and this time Dele says no: nothing is joined', async () => {
    await clientSays({ aId: dele, bId: dAdeyemi, same: true })
    const [ask] = await asksOf(dele, dAdeyemi)
    expect(ask.answer).toBeNull()
    const r = await answerAs(emailOf('Dele Adeyemi'), { askId: ask.id, yes: false })
    expect(r.body.data).toMatchObject({ joined: false, signInAgain: false })
    expect(r.body.data.says).toContain('stay apart')
    expect(await liveJoin(dele, dAdeyemi)).toBeNull()
    expect(await prisma.sellContract.count({ where: { personId: dAdeyemi } })).toBe(1)
  })

  it('the client is shown the no, and hears it', async () => {
    const waiting = await waitingOn(dele, dAdeyemi)
    expect(waiting).toHaveLength(1)
    expect(waiting[0].refused).toBe(true)
    expect(waiting[0].says).toContain('Dele Adeyemi said no')
    expect(await noticesFor(officerId, /Dele Adeyemi said no/)).toHaveLength(1)
  })

  it('a no stands: confirming again does not join and does not put the question again', async () => {
    const answer = await clientSays({ aId: dele, bId: dAdeyemi, same: true })
    expect(answer.joined).toBe(false)
    expect(answer.says).toContain('Dele Adeyemi said no')
    const asks = await asksOf(dele, dAdeyemi)
    expect(asks.map((a) => a.answer)).toEqual(['NO'])
    expect((await questionsFor(emailOf('Dele Adeyemi'))).body.data.asks).toEqual([])
  })

  it('recording them as two people takes the pair off the waiting list and keeps the no on record', async () => {
    await clientSays({ aId: dele, bId: dAdeyemi, same: false, note: 'The person says the second record is not theirs.' })
    expect(await waitingOn(dele, dAdeyemi)).toEqual([])
    expect((await asksOf(dele, dAdeyemi)).map((a) => a.answer)).toEqual(['NO'])
  })
})

describe('both records are signed in to: both are asked, and one yes is not enough', () => {
  let ama = ''
  let aBoateng = ''

  beforeAll(async () => {
    ;[ama, aBoateng] = await pair('Ama Boateng', 'A Boateng')
    await signsInWith(ama, 'Ama Boateng', 'GOOGLE')
    await signsInWith(aBoateng, 'A Boateng', 'MICROSOFT')
  })

  it('the client confirming asks both', async () => {
    const answer = await clientSays({ aId: ama, bId: aBoateng, same: true })
    expect(answer.joined).toBe(false)
    expect(answer.says).toContain('Ama Boateng')
    expect(answer.says).toContain('A Boateng')
    expect((await asksOf(ama, aBoateng)).map((a) => a.personId).sort()).toEqual([ama, aBoateng].sort())
  })

  it('the first yes joins nothing and says the other yes is still needed', async () => {
    const mine = (await questionsFor(emailOf('A Boateng'))).body.data.asks
    expect(mine).toHaveLength(1)
    expect(mine[0].otherName).toBe('Ama Boateng')
    const r = await answerAs(emailOf('A Boateng'), { askId: mine[0].id, yes: true })
    expect(r.body.data.joined).toBe(false)
    expect(r.body.data.says).toContain('when its yes comes in too')
    expect(await liveJoin(ama, aBoateng)).toBeNull()
    const waiting = await waitingOn(ama, aBoateng)
    expect(waiting[0].says).toBe('Waiting for Ama Boateng to say yes. The question is on their account page.')
  })

  it('the second yes joins them; the older record stands and the other sign-in now opens it', async () => {
    const mine = (await questionsFor(emailOf('Ama Boateng'))).body.data.asks
    const r = await answerAs(emailOf('Ama Boateng'), { askId: mine[0].id, yes: true })
    expect(r.body.data).toMatchObject({ joined: true, signInAgain: false })
    expect(await liveJoin(ama, aBoateng)).toMatchObject({ survivorId: ama, absorbedId: aBoateng })
    // Both sign-ins are on the record that stands.
    expect(await prisma.credential.count({ where: { personId: ama } })).toBe(2)
    // The second address is a verified sign-in address of the first record.
    expect(await primaryFor(emailOf('A Boateng'))).toBe(emailOf('Ama Boateng'))
  })

  it('the session that was signed in to the second record opens nothing until it signs in again', async () => {
    expect((await questionsFor(emailOf('A Boateng'))).status).toBe(401)
  })

  it('a split undoes all of that: the sign-in, the second address and the record’s own address go back', async () => {
    await clientSays({ aId: ama, bId: aBoateng, same: false, note: 'Not the same person after all.' })
    expect(await prisma.credential.count({ where: { personId: ama } })).toBe(1)
    expect(await prisma.credential.count({ where: { personId: aBoateng } })).toBe(1)
    expect(await primaryFor(emailOf('A Boateng'))).toBeNull()
    expect((await prisma.person.findUniqueOrThrow({ where: { id: aBoateng } })).primaryEmail).toBe(emailOf('A Boateng'))
    expect((await questionsFor(emailOf('A Boateng'))).status).toBe(200)
  })
})

describe('when the last yes comes from the record that does not stand, that person is told to sign in again', () => {
  it('says so', async () => {
    const [kofi, kMensah] = await pair('Kofi Mensah', 'K Mensah')
    await signsInWith(kofi, 'Kofi Mensah', 'GOOGLE')
    await signsInWith(kMensah, 'K Mensah', 'GOOGLE')
    await clientSays({ aId: kofi, bId: kMensah, same: true })
    const first = (await questionsFor(emailOf('Kofi Mensah'))).body.data.asks[0]
    expect((await answerAs(emailOf('Kofi Mensah'), { askId: first.id, yes: true })).body.data.joined).toBe(false)
    const last = (await questionsFor(emailOf('K Mensah'))).body.data.asks[0]
    const r = await answerAs(emailOf('K Mensah'), { askId: last.id, yes: true })
    expect(r.body.data).toMatchObject({ joined: true, signInAgain: true })
    expect(r.body.data.says).toContain('Sign in again')
    expect(await liveJoin(kofi, kMensah)).toMatchObject({ survivorId: kofi, absorbedId: kMensah })
  })
})

describe('the second record begins to be signed in to after the client confirmed', () => {
  it('the first yes does not join them: the second record is asked too, and its yes is needed', async () => {
    const [zainab, zBello] = await pair('Zainab Bello', 'Z Bello')
    await signsInWith(zainab, 'Zainab Bello', 'GOOGLE')
    await clientSays({ aId: zainab, bId: zBello, same: true })
    expect((await asksOf(zainab, zBello)).map((a) => a.personId)).toEqual([zainab])

    await prisma.person.update({ where: { id: zBello }, data: { passwordHash: 'set' } })
    const mine = (await questionsFor(emailOf('Zainab Bello'))).body.data.asks[0]
    const r = await answerAs(emailOf('Zainab Bello'), { askId: mine.id, yes: true })
    expect(r.body.data.joined).toBe(false)
    expect(await liveJoin(zainab, zBello)).toBeNull()
    expect((await asksOf(zainab, zBello)).map((a) => a.personId).sort()).toEqual([zainab, zBello].sort())
    expect(await noticesFor(zBello, /second record also you/)).toHaveLength(1)

    const theirs = (await questionsFor(emailOf('Z Bello'))).body.data.asks[0]
    expect((await answerAs(emailOf('Z Bello'), { askId: theirs.id, yes: true })).body.data.joined).toBe(true)
  })
})

describe('the join itself checks the yes, whoever calls it', () => {
  it('a pair somebody signs in to is not joined without a yes to this very question', async () => {
    const [efua, eOwusu] = await pair('Efua Owusu', 'E Owusu')
    await signsInWith(efua, 'Efua Owusu', 'GOOGLE')
    const [personAId, personBId] = [efua, eOwusu].sort()
    const match = await prisma.identityMatch.create({
      data: { companyId: northbend, personAId, personBId, confidence: 'LIKELY', score: 70, signals: [], monthsIfSame: 15, state: 'CONFIRMED' },
    })
    const tryJoin = () =>
      prisma.$transaction((tx) => fuseRecords(tx, { companyId: northbend, identityMatchId: match.id, aId: efua, bId: eOwusu, actorPersonId: officerId }))

    expect(await tryJoin()).toMatchObject({ fused: false, why: 'SIGNS_IN' })

    // A yes to some other question is not a yes to this one.
    await prisma.personJoinAsk.create({
      data: { companyId: northbend, identityMatchId: 'another-question', personId: efua, otherId: eOwusu, askedById: officerId, answer: 'YES', answeredAt: new Date() },
    })
    expect(await tryJoin()).toMatchObject({ fused: false, why: 'SIGNS_IN' })

    // A no is not a yes.
    await prisma.personJoinAsk.create({
      data: { companyId: northbend, identityMatchId: match.id, personId: efua, otherId: eOwusu, askedById: officerId, answer: 'NO', answeredAt: new Date() },
    })
    expect(await tryJoin()).toMatchObject({ fused: false, why: 'SIGNS_IN' })
    expect(await prisma.personFusion.count({ where: { identityMatchId: match.id } })).toBe(0)
  })
})
