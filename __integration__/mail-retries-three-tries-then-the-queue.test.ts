/**
 * The mail retry rule against Postgres (owner ruling 2026-12-13: "three
 * attempts with backoff, minutes, then half an hour, then a couple of
 * hours, then stop and surface the failure on the decision queue; never
 * drop a mail silently"). The provider is a stand-in that can be switched
 * down, up or refusing: nothing here sends an email. Made-up firms; the
 * people are on .test addresses, which the sender treats as real ones.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import { prisma, resetDatabase, req, json } from './harness'
import { deliverWritten, deliverAgain, notificationRowFor } from '@/lib/notify'
import { holdForRetry, retryDueMail, surfaceGaveUp, nudgeRetries } from '@/lib/notify/mail-retry-queue'
import { GAVE_UP_PREFIX, GAVE_UP_HELD_AS, gaveUpCard } from '@/lib/notify/mail-retry'
import { GET as retryJob } from '@/app/api/cron/retry-mail/route'

const saved = { resend: process.env.RESEND_API_KEY, from: process.env.NOTIFY_FROM_EMAIL, cron: process.env.CRON_SECRET }
const SENDER = 'notices@mail.etyme.test'
const MINUTE = 60_000

let provider: 'UP' | 'DOWN' | 'REFUSING' = 'DOWN'
const handed: { to: string; subject: string }[] = []
const handedFor = (subject: string) => handed.filter((h) => h.subject === subject).length

const s: Record<string, string> = {}

const firm = async (key: string, name: string, slug: string) => {
  const co = await prisma.company.create({ data: { name, slug, kind: 'VENDOR', currency: 'USD', domain: `${slug}.example`, claimedAt: new Date() } })
  s[key] = co.id
}
const seatAt = async (key: string, company: string, email: string, name: string, roleName: string) => {
  const role = await prisma.role.create({ data: { companyId: company, name: roleName, permissions: [] } })
  const p = await prisma.person.create({ data: { name, primaryEmail: email } })
  await prisma.context.create({ data: { personId: p.id, companyId: company, type: 'EMPLOYEE', roleId: role.id } })
  s[key] = p.id
}

/** Write one email notice and send it, awaited, the way a notice written in a transaction is sent. */
const raise = async (personId: string, companyId: string | null, title: string) => {
  const row = await prisma.notification.create({
    data: notificationRowFor({ personId, ...(companyId ? { companyId } : {}), type: 'SYSTEM', title, body: `${title}, in full.`, channel: 'EMAIL' }),
    select: { id: true },
  })
  await deliverWritten(row.id)
  return row.id
}
const notice = (id: string) => prisma.notification.findUnique({ where: { id }, select: { deliveryState: true, deliveryNote: true, deliveredAt: true, channel: true } })
const held = (id: string) => prisma.mailRetry.findUnique({ where: { notificationId: id } })
const ledger = (id: string) => prisma.mailSend.findMany({ where: { recordType: 'Notification', recordId: id }, orderBy: { createdAt: 'asc' }, select: { outcome: true, template: true } })
const cards = (companyId: string) => prisma.decisionItem.findMany({ where: { companyId, question: { startsWith: GAVE_UP_PREFIX } }, orderBy: { createdAt: 'asc' } })
const reported = () => prisma.incident.findMany({ where: { where: { startsWith: 'mail retries' } }, orderBy: { at: 'asc' }, select: { where: true, message: true, companyId: true, personId: true } })
/** The time a held notice comes due, plus a second. */
const dueTime = async (id: string) => new Date((await held(id))!.nextAttemptAt!.getTime() + 1000)
/** Fail every new try of one notice, one pass per wait. Returns the last pass and its time. */
const failEveryTry = async (id: string) => {
  provider = 'DOWN'
  let last = await retryDueMail(await dueTime(id))
  for (let i = 0; i < 5 && (await held(id))!.state === 'WAITING'; i++) last = await retryDueMail(await dueTime(id))
  return last
}

/** Settle whatever earlier checks left waiting, so a pass in the next group tries only its own notices. */
const settleLeftovers = () => prisma.mailRetry.updateMany({ where: { state: 'WAITING' }, data: { state: 'SENT', nextAttemptAt: null, settledAt: new Date() } })

beforeAll(async () => {
  await resetDatabase()
  process.env.RESEND_API_KEY = 're_test'
  process.env.NOTIFY_FROM_EMAIL = SENDER
  process.env.CRON_SECRET = 'retry-mail-test'
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: { body: string }) => {
    const b = JSON.parse(init.body)
    handed.push({ to: Array.isArray(b.to) ? b.to[0] : b.to, subject: b.subject })
    if (provider === 'DOWN') return new Response(JSON.stringify({ message: 'Service unavailable' }), { status: 503 })
    if (provider === 'REFUSING') return new Response(JSON.stringify({ message: 'Invalid recipient' }), { status: 422 })
    return new Response(JSON.stringify({ id: 'msg_1' }), { status: 200 })
  }))
  vi.spyOn(console, 'error').mockImplementation(() => {})

  await firm('northlight', 'Northlight Staffing', 'northlight-staffing')
  await seatAt('ines', s.northlight, 'ines@northlight-staffing.test', 'Ines Okafor', 'Owner')
  await seatAt('priya', s.northlight, 'priya@northlight-staffing.test', 'Priya Raman', 'Recruiter')
  await seatAt('tomas', s.northlight, 'tomas@northlight-staffing.test', 'Tomas Lind', 'Recruiter')
  await firm('pinerow', 'Pine Row Talent', 'pine-row-talent')
  await seatAt('june', s.pinerow, 'june@pine-row-talent.test', 'June Abara', 'Recruiter')
  const loner = await prisma.person.create({ data: { name: 'Sam Ortega', primaryEmail: 'sam@nobodys-firm.test' } })
  s.sam = loner.id
}, 900_000)

afterAll(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  for (const [k, v] of [['RESEND_API_KEY', saved.resend], ['NOTIFY_FROM_EMAIL', saved.from], ['CRON_SECRET', saved.cron]] as const) {
    if (v === undefined) delete process.env[k]
    else process.env[k] = v
  }
})

describe('an email notice that does not leave is held, tried three more times, then put in front of the firm', () => {
  const TITLE = 'Timesheet approved for the week of December 7'
  let id = ''
  let failedAt = 0

  it('a notice whose email fails is marked failed, is on the mail ledger once, and is held with its first new try due in five minutes', async () => {
    provider = 'DOWN'
    failedAt = Date.now()
    id = await raise(s.priya, s.northlight, TITLE)
    expect(await notice(id)).toMatchObject({ deliveryState: 'FAILED', channel: 'EMAIL', deliveredAt: null })
    expect((await ledger(id)).map((r) => [r.outcome, r.template])).toEqual([['FAILED_DELIVERY', 'notice']])
    const row = await held(id)
    expect(row).toMatchObject({ state: 'WAITING', attempts: 0, settledAt: null })
    expect(row!.lastNote).toContain('503')
    const wait = row!.nextAttemptAt!.getTime() - failedAt
    expect(wait).toBeGreaterThanOrEqual(5 * MINUTE)
    expect(wait).toBeLessThan(6 * MINUTE)
    expect(handedFor(TITLE)).toBe(1)
  })

  it('a pass before the five minutes are up tries nothing', async () => {
    const pass = await retryDueMail(new Date(failedAt + 4 * MINUTE))
    expect(pass).toMatchObject({ due: 0, tried: 0 })
    expect(handedFor(TITLE)).toBe(1)
    expect(await held(id)).toMatchObject({ state: 'WAITING', attempts: 0 })
  })

  it('the first new try, still failing, is a second ledger row and waits thirty minutes for the next', async () => {
    const at = await dueTime(id)
    const pass = await retryDueMail(at)
    expect(pass).toMatchObject({ due: 1, tried: 1, left: 0, waiting: 1, gaveUp: 0, cards: 0 })
    expect(handedFor(TITLE)).toBe(2)
    expect((await ledger(id)).map((r) => r.outcome)).toEqual(['FAILED_DELIVERY', 'FAILED_DELIVERY'])
    const row = await held(id)
    expect(row).toMatchObject({ state: 'WAITING', attempts: 1 })
    expect(row!.nextAttemptAt!.getTime() - at.getTime()).toBe(30 * MINUTE)
    expect(await cards(s.northlight)).toHaveLength(0)
  })

  it('a pass during the thirty minutes tries nothing', async () => {
    const row = await held(id)
    const pass = await retryDueMail(new Date(row!.nextAttemptAt!.getTime() - MINUTE))
    expect(pass.tried).toBe(0)
    expect(handedFor(TITLE)).toBe(2)
  })

  it('the second new try, still failing, waits two hours for the last', async () => {
    const at = await dueTime(id)
    const pass = await retryDueMail(at)
    expect(pass).toMatchObject({ tried: 1, waiting: 1, gaveUp: 0 })
    const row = await held(id)
    expect(row).toMatchObject({ state: 'WAITING', attempts: 2 })
    expect(row!.nextAttemptAt!.getTime() - at.getTime()).toBe(120 * MINUTE)
    expect(handedFor(TITLE)).toBe(3)
  })

  it('the third new try, still failing, is the last: the notice is given up on and one card opens for the firm’s Owner', async () => {
    const at = await dueTime(id)
    const pass = await retryDueMail(at)
    expect(pass).toMatchObject({ tried: 1, left: 0, waiting: 0, gaveUp: 1, cards: 1, reported: [] })
    expect(handedFor(TITLE)).toBe(4)
    expect((await ledger(id)).map((r) => r.outcome)).toEqual(['FAILED_DELIVERY', 'FAILED_DELIVERY', 'FAILED_DELIVERY', 'FAILED_DELIVERY'])
    const row = await held(id)
    expect(row).toMatchObject({ state: 'GAVE_UP', attempts: 3, nextAttemptAt: null })
    expect(row!.settledAt).toEqual(at)
    expect(await notice(id)).toMatchObject({ deliveryState: 'FAILED' })

    const opened = await cards(s.northlight)
    expect(opened).toHaveLength(1)
    const card = gaveUpCard({ personName: 'Priya Raman', title: TITLE })
    expect(opened[0]).toMatchObject({ state: 'OPEN', ownerPersonId: s.ines, question: card.question, proof: card.proof })
    expect(opened[0].question).toBe('An email did not arrive: Priya Raman was not reached. Read why.')
    expect(opened[0].proofLinks).toEqual([{ recordType: 'Person', recordId: s.priya }])
  })

  it('the card’s opening is on the record ledger under the rule’s own name', async () => {
    const [card] = await cards(s.northlight)
    const acts = await prisma.recordAction.findMany({ where: { companyId: s.northlight, recordId: card.id }, select: { action: true, heldAs: true, summary: true } })
    expect(acts).toHaveLength(1)
    expect(acts[0]).toMatchObject({ action: 'OPENED', heldAs: GAVE_UP_HELD_AS })
    expect(acts[0].summary).toContain('Priya Raman was not reached')
  })

  it('the card shows no email address and none of the provider’s words', async () => {
    const [card] = await cards(s.northlight)
    const text = `${card.question} ${card.proof}`
    expect(text).not.toContain('@')
    expect(text).not.toMatch(/Resend|503|Service unavailable/)
  })

  it('a notice given up on is never tried again, however long after', async () => {
    const pass = await retryDueMail(new Date(Date.now() + 30 * 24 * 60 * MINUTE))
    expect(pass).toMatchObject({ due: 0, tried: 0 })
    expect(handedFor(TITLE)).toBe(4)
  })

  it('a second notice to the same person, given up on while the card is open, opens no second card', async () => {
    provider = 'DOWN'
    const second = await raise(s.priya, s.northlight, 'A second notice for Priya')
    const last = await failEveryTry(second)
    expect(await held(second)).toMatchObject({ state: 'GAVE_UP', attempts: 3 })
    expect(last).toMatchObject({ gaveUp: 1, cards: 0, reported: [] })
    expect(await cards(s.northlight)).toHaveLength(1)
  })

  it('a notice to another person at the firm, given up on, opens that person’s own card', async () => {
    const other = await raise(s.tomas, s.northlight, 'A notice for Tomas')
    const last = await failEveryTry(other)
    expect(last).toMatchObject({ gaveUp: 1, cards: 1 })
    const opened = await cards(s.northlight)
    expect(opened.map((c) => c.question)).toEqual([
      'An email did not arrive: Priya Raman was not reached. Read why.',
      'An email did not arrive: Tomas Lind was not reached. Read why.',
    ])
  })

  it('once the Owner has read the card, a later give-up for the same person opens a new one', async () => {
    const [first] = await cards(s.northlight)
    await prisma.decisionItem.update({ where: { id: first.id }, data: { state: 'APPROVED', decidedByPersonId: s.ines, decidedAt: new Date() } })
    const third = await raise(s.priya, s.northlight, 'A third notice for Priya')
    const last = await failEveryTry(third)
    expect(last).toMatchObject({ gaveUp: 1, cards: 1 })
    const open = (await cards(s.northlight)).filter((c) => c.state === 'OPEN' && c.question.includes('Priya Raman'))
    expect(open).toHaveLength(1)
  })
})

describe('a try that leaves settles the notice', () => {
  beforeAll(async () => { await settleLeftovers() })

  it('a notice that fails once and leaves on its first new try is marked sent on its own row, and no card opens', async () => {
    provider = 'DOWN'
    const before = (await cards(s.northlight)).length
    const id = await raise(s.tomas, s.northlight, 'Leaves on the first new try')
    const at = await dueTime(id)
    provider = 'UP'
    const pass = await retryDueMail(at)
    expect(pass).toMatchObject({ tried: 1, left: 1, waiting: 0, gaveUp: 0, cards: 0 })
    expect(await held(id)).toMatchObject({ state: 'SENT', attempts: 1, nextAttemptAt: null, lastNote: null })
    const row = await notice(id)
    expect(row).toMatchObject({ deliveryState: 'SENT' })
    expect(row!.deliveredAt).not.toBeNull()
    expect((await ledger(id)).map((r) => r.outcome)).toEqual(['FAILED_DELIVERY', 'SENT'])
    expect(await cards(s.northlight)).toHaveLength(before)
  })

  it('a notice that leaves on its third new try is sent after four sends in all, and no card opens', async () => {
    provider = 'DOWN'
    const before = (await cards(s.northlight)).length
    const id = await raise(s.tomas, s.northlight, 'Leaves on the last try')
    await retryDueMail(await dueTime(id))
    await retryDueMail(await dueTime(id))
    provider = 'UP'
    const pass = await retryDueMail(await dueTime(id))
    expect(pass).toMatchObject({ tried: 1, left: 1, gaveUp: 0 })
    expect(await held(id)).toMatchObject({ state: 'SENT', attempts: 3 })
    expect(await notice(id)).toMatchObject({ deliveryState: 'SENT' })
    expect(handedFor('Leaves on the last try')).toBe(4)
    expect(await cards(s.northlight)).toHaveLength(before)
  })

  it('a notice the provider refuses outright is held and tried again the same way', async () => {
    provider = 'REFUSING'
    const id = await raise(s.tomas, s.northlight, 'Refused, then taken')
    expect(await notice(id)).toMatchObject({ deliveryState: 'FAILED' })
    expect((await held(id))!.lastNote).toContain('422')
    provider = 'UP'
    await retryDueMail(await dueTime(id))
    expect(await held(id)).toMatchObject({ state: 'SENT', attempts: 1 })
  })

  it('a notice that left on its first send is not held at all', async () => {
    provider = 'UP'
    const id = await raise(s.tomas, s.northlight, 'Left at once')
    expect(await notice(id)).toMatchObject({ deliveryState: 'SENT' })
    expect(await held(id)).toBeNull()
  })

  it('a notice on a deployment with no email sender is not set up, and is not held', async () => {
    const key = process.env.RESEND_API_KEY
    delete process.env.RESEND_API_KEY
    try {
      const id = await raise(s.tomas, s.northlight, 'No sender here')
      expect(await notice(id)).toMatchObject({ deliveryState: 'NOT_CONFIGURED' })
      expect(await held(id)).toBeNull()
    } finally {
      process.env.RESEND_API_KEY = key
    }
  })

  it('a held notice that some other path has since marked sent is settled without another email', async () => {
    provider = 'DOWN'
    const id = await raise(s.tomas, s.northlight, 'Marked sent elsewhere')
    await prisma.notification.update({ where: { id }, data: { deliveryState: 'SENT', deliveredAt: new Date() } })
    const pass = await retryDueMail(await dueTime(id))
    expect(pass).toMatchObject({ tried: 1, left: 1 })
    expect(handedFor('Marked sent elsewhere')).toBe(1)
    expect(await held(id)).toMatchObject({ state: 'SENT' })
  })

  it('sending a notice again that is not failed sends nothing and answers its state as it stands', async () => {
    provider = 'UP'
    const id = await raise(s.tomas, s.northlight, 'Already sent')
    expect(await deliverAgain(id)).toMatchObject({ state: 'SENT' })
    expect(handedFor('Already sent')).toBe(1)
    expect(await deliverAgain('no-such-notice')).toBeNull()
  })
})

describe('two passes never send one notice twice', () => {
  beforeAll(async () => { await settleLeftovers() })

  it('two passes at the same moment hand the notice to the provider once between them', async () => {
    provider = 'DOWN'
    const id = await raise(s.tomas, s.northlight, 'Claimed once')
    const at = await dueTime(id)
    const [a, b] = await Promise.all([retryDueMail(at), retryDueMail(at)])
    expect(a.tried + b.tried).toBe(1)
    expect(handedFor('Claimed once')).toBe(2)
    expect(await held(id)).toMatchObject({ state: 'WAITING', attempts: 1 })
  })

  it('a pass that died after claiming a notice leaves it to come due again ten minutes later', async () => {
    provider = 'DOWN'
    const id = await raise(s.tomas, s.northlight, 'Claimed by a pass that died')
    const at = await dueTime(id)
    await retryDueMail(at, 25, { again: async () => { throw new Error('the pass died here') } })
    // The thrown try is counted as a failed one, never lost.
    expect(await held(id)).toMatchObject({ state: 'WAITING', attempts: 1 })
    const row = await prisma.mailRetry.update({ where: { notificationId: id }, data: { attempts: 0, nextAttemptAt: new Date(at.getTime() + 10 * MINUTE) } })
    expect((await retryDueMail(new Date(at.getTime() + 9 * MINUTE))).tried).toBe(0)
    expect((await retryDueMail(new Date(row.nextAttemptAt!.getTime() + 1000))).tried).toBe(1)
  })

  it('a notice is held once: holding it again changes nothing', async () => {
    provider = 'DOWN'
    const id = await raise(s.tomas, s.northlight, 'Held once')
    const first = await held(id)
    expect(await holdForRetry(id, 'again')).toBe('ALREADY')
    expect(await held(id)).toEqual(first)
    expect(await prisma.mailRetry.count({ where: { notificationId: id } })).toBe(1)
  })

  it('a notice that cannot be held, because it is not there, is reported to staff', async () => {
    const before = (await reported()).length
    expect(await holdForRetry('no-such-notice', 'x')).toBe('LOST')
    await vi.waitFor(async () => { expect((await reported()).length).toBe(before + 1) }, { timeout: 5000 })
    expect((await reported()).at(-1)!.where).toBe('mail retries: a failed email notice could not be held for another try')
  })

  it('a held row goes when its notice goes', async () => {
    provider = 'DOWN'
    const id = await raise(s.tomas, s.northlight, 'Deleted while held')
    expect(await held(id)).not.toBeNull()
    await prisma.notification.delete({ where: { id } })
    expect(await held(id)).toBeNull()
  })
})

describe('a give-up that cannot go on a queue is reported to Etyme’s staff, never dropped', () => {
  beforeAll(async () => { await settleLeftovers() })

  it('a notice raised under no firm, given up on, is reported with the person it was for and opens no card', async () => {
    provider = 'DOWN'
    const before = (await reported()).length
    const id = await raise(s.sam, null, 'A notice under no firm')
    expect(await held(id)).toMatchObject({ state: 'WAITING' })
    const last = await failEveryTry(id)
    expect(last).toMatchObject({ gaveUp: 1, cards: 0 })
    expect(last.reported).toEqual(['An email notice raised under no firm did not leave after every try. It is in the person’s inbox only.'])
    const rows = await reported()
    expect(rows).toHaveLength(before + 1)
    expect(rows.at(-1)).toMatchObject({ where: 'mail retries: an email notice was given up on and no card could be opened', personId: s.sam, companyId: null })
    expect(await prisma.decisionItem.count({ where: { question: { startsWith: GAVE_UP_PREFIX }, proofLinks: { array_contains: [{ recordType: 'Person', recordId: s.sam }] } } })).toBe(0)
  })

  it('a notice at a firm with no Owner seat, given up on, is reported with the firm', async () => {
    provider = 'DOWN'
    const before = (await reported()).length
    const id = await raise(s.june, s.pinerow, 'A notice at a firm with no Owner')
    const last = await failEveryTry(id)
    expect(last).toMatchObject({ gaveUp: 1, cards: 0 })
    expect(last.reported).toEqual(['An email notice did not leave after every try, and nobody at its firm holds a working seat to be told.'])
    const rows = await reported()
    expect(rows).toHaveLength(before + 1)
    expect(rows.at(-1)).toMatchObject({ companyId: s.pinerow, personId: s.june })
    expect(await cards(s.pinerow)).toHaveLength(0)
  })

  it('surfacing a notice that is gone says so and opens nothing', async () => {
    expect(await surfaceGaveUp('no-such-notice')).toMatchObject({ result: 'GONE', says: null })
  })

  it('one firm’s card is never on another firm’s queue', async () => {
    expect(await cards(s.pinerow)).toHaveLength(0)
    expect((await cards(s.northlight)).every((c) => c.companyId === s.northlight)).toBe(true)
  })
})

describe('what is due is tried as soon as the sender is seen working', () => {
  beforeAll(async () => { await settleLeftovers() })

  it('when another notice leaves, a held notice that is due is tried without waiting for the job', async () => {
    provider = 'DOWN'
    const id = await raise(s.tomas, s.northlight, 'Tried on the nudge')
    await prisma.mailRetry.update({ where: { notificationId: id }, data: { nextAttemptAt: new Date(Date.now() - MINUTE) } })
    provider = 'UP'
    await raise(s.priya, s.northlight, 'The notice that leaves')
    await vi.waitFor(async () => { expect(await held(id)).toMatchObject({ state: 'SENT', attempts: 1 }) }, { timeout: 10_000, interval: 100 })
    expect(await notice(id)).toMatchObject({ deliveryState: 'SENT' })
  })

  it('a nudge tries at most two notices, and the job tries the rest', async () => {
    provider = 'DOWN'
    const ids: string[] = []
    for (const n of [1, 2, 3]) ids.push(await raise(s.tomas, s.northlight, `Nudge batch ${n}`))
    const at = new Date(Date.now() + 6 * MINUTE)
    await nudgeRetries(at)
    const afterNudge = await prisma.mailRetry.count({ where: { notificationId: { in: ids }, attempts: 1 } })
    expect(afterNudge).toBe(2)
    await retryDueMail(at)
    expect(await prisma.mailRetry.count({ where: { notificationId: { in: ids }, attempts: 1 } })).toBe(3)
  })
})

describe('the retry job’s route', () => {
  beforeAll(async () => { await settleLeftovers() })

  it('a caller without the cron secret is refused and nothing is tried', async () => {
    const before = handed.length
    const res = await json(await retryJob(req('GET', '/api/cron/retry-mail')))
    expect(res.status).toBe(401)
    expect(handed.length).toBe(before)
  })

  it('the scheduler’s call runs one pass and says what it did in a sentence', async () => {
    provider = 'UP'
    const id = await raise(s.tomas, s.northlight, 'Left at once, before the job')
    expect(await held(id)).toBeNull()
    await settleLeftovers()
    const request = new Request('http://localhost/api/cron/retry-mail', { headers: { authorization: 'Bearer retry-mail-test' } })
    const res = await json(await retryJob(request as never))
    expect(res.status).toBe(200)
    expect(res.body.data).toMatchObject({ due: 0, tried: 0, left: 0, waiting: 0, gaveUp: 0, cards: 0, reported: [], summary: 'No email is waiting for another try.' })
  })

  it('the scheduler’s call tries what is due', async () => {
    provider = 'DOWN'
    const id = await raise(s.tomas, s.northlight, 'Due when the job runs')
    await prisma.mailRetry.update({ where: { notificationId: id }, data: { nextAttemptAt: new Date(Date.now() - MINUTE) } })
    provider = 'UP'
    const request = new Request('http://localhost/api/cron/retry-mail', { headers: { authorization: 'Bearer retry-mail-test' } })
    const res = await json(await retryJob(request as never))
    expect(res.body.data).toMatchObject({ due: 1, tried: 1, left: 1, summary: '1 tried, 1 left, 0 to try again, 0 given up on.' })
    expect(await held(id)).toMatchObject({ state: 'SENT' })
  })
})
