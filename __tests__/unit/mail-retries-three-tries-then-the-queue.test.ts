/**
 * The mail retry rule, as rules (owner ruling 2026-12-13: "three attempts
 * with backoff, minutes, then half an hour, then a couple of hours, then
 * stop and surface the failure on the decision queue; never drop a mail
 * silently"). The rows are checked against Postgres in
 * __integration__/mail-retries-three-tries-then-the-queue.test.ts.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import {
  RETRY_WAITS_MINUTES, RETRY_TRIES, RETRY_LEASE_MINUTES, RETRY_BATCH, RETRY_NUDGE, RETRY_STATES,
  worthAnotherTry, firstTryAt, leaseUntil, isDue, keptNote, afterTry, waitWords, waitsInWords,
  GAVE_UP_PREFIX, GAVE_UP_HELD_AS, gaveUpLink, quotedTitle, gaveUpCard, emptyPass, passSays,
} from '@/lib/notify/mail-retry'
import { onlyAcknowledged, PROOF_TYPES } from '@/lib/decision-queue'
import { JOBS } from '@/lib/autonomy'

const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8')
const T0 = new Date('2026-12-13T15:00:00.000Z')
const minutesAfter = (d: Date, from: Date) => (d.getTime() - from.getTime()) / 60_000

describe('how long a failed email notice waits before each new try', () => {
  it('the waits are five minutes, then thirty minutes, then two hours', () => {
    expect([...RETRY_WAITS_MINUTES]).toEqual([5, 30, 120])
  })

  it('a notice gets three new tries after its first send failed', () => {
    expect(RETRY_TRIES).toBe(3)
  })

  it('each wait is longer than the one before it', () => {
    for (let i = 1; i < RETRY_WAITS_MINUTES.length; i++) expect(RETRY_WAITS_MINUTES[i]).toBeGreaterThan(RETRY_WAITS_MINUTES[i - 1])
  })

  it('the first new try is due five minutes after the send that failed', () => {
    expect(minutesAfter(firstTryAt(T0), T0)).toBe(5)
  })

  it('a pass holds the notice it is trying for ten minutes, longer than any send takes and shorter than the next wait', () => {
    expect(minutesAfter(leaseUntil(T0), T0)).toBe(RETRY_LEASE_MINUTES)
    expect(RETRY_LEASE_MINUTES).toBe(10)
    expect(RETRY_LEASE_MINUTES).toBeLessThan(RETRY_WAITS_MINUTES[1])
  })

  it('one pass of the job tries at most twenty-five notices, and the pass after another notice leaves tries at most two', () => {
    expect(RETRY_BATCH).toBe(25)
    expect(RETRY_NUDGE).toBe(2)
  })

  it('the waits are said in words a person reads', () => {
    expect(waitWords(1)).toBe('1 minute')
    expect(waitWords(5)).toBe('5 minutes')
    expect(waitWords(30)).toBe('30 minutes')
    expect(waitWords(60)).toBe('1 hour')
    expect(waitWords(120)).toBe('2 hours')
    expect(waitWords(90)).toBe('90 minutes')
    expect(waitsInWords()).toBe('5 minutes, 30 minutes and 2 hours')
    expect(waitsInWords([5])).toBe('5 minutes')
    expect(waitsInWords([5, 30])).toBe('5 minutes and 30 minutes')
    expect(waitsInWords([])).toBe('')
  })
})

describe('which notices are held for another try', () => {
  it('an email notice that was tried and did not leave is held', () => {
    expect(worthAnotherTry('EMAIL', 'FAILED')).toBe(true)
  })

  it('an email notice that left is not held', () => {
    expect(worthAnotherTry('EMAIL', 'SENT')).toBe(false)
  })

  it('an email notice on a deployment with no sender is not held, because trying again changes nothing', () => {
    expect(worthAnotherTry('EMAIL', 'NOT_CONFIGURED')).toBe(false)
  })

  it('an email notice to a demo address is not held, because nothing is ever sent to one', () => {
    expect(worthAnotherTry('EMAIL', 'DEMO_SKIPPED')).toBe(false)
  })

  it('a notice still waiting for its first send is not held', () => {
    expect(worthAnotherTry('EMAIL', 'PENDING')).toBe(false)
  })

  it('a Teams notice or an in-app notice is not held: the rule is about email', () => {
    expect(worthAnotherTry('TEAMS', 'FAILED')).toBe(false)
    expect(worthAnotherTry('IN_APP', 'FAILED')).toBe(false)
  })
})

describe('when a held notice may be tried', () => {
  it('a waiting notice is due once its time has come', () => {
    expect(isDue({ state: 'WAITING', nextAttemptAt: T0 }, T0)).toBe(true)
    expect(isDue({ state: 'WAITING', nextAttemptAt: new Date(T0.getTime() - 1) }, T0)).toBe(true)
  })

  it('a waiting notice is not due before its time', () => {
    expect(isDue({ state: 'WAITING', nextAttemptAt: new Date(T0.getTime() + 1) }, T0)).toBe(false)
  })

  it('a notice that left or was given up on is never due again', () => {
    expect(isDue({ state: 'SENT', nextAttemptAt: T0 }, T0)).toBe(false)
    expect(isDue({ state: 'GAVE_UP', nextAttemptAt: T0 }, T0)).toBe(false)
    expect(isDue({ state: 'WAITING', nextAttemptAt: null }, T0)).toBe(false)
  })

  it('a held notice is in one of three states', () => {
    expect([...RETRY_STATES]).toEqual(['WAITING', 'SENT', 'GAVE_UP'])
  })
})

describe('what a held notice becomes after each new try', () => {
  it('a first new try that fails waits thirty minutes for the second', () => {
    const step = afterTry({ attempts: 0 }, false, 'Resend answered 503: busy', T0)
    expect(step.state).toBe('WAITING')
    expect(step.attempts).toBe(1)
    expect(minutesAfter(step.nextAttemptAt!, T0)).toBe(30)
    expect(step.settledAt).toBeNull()
    expect(step.lastNote).toBe('Resend answered 503: busy')
  })

  it('a second new try that fails waits two hours for the third', () => {
    const step = afterTry({ attempts: 1 }, false, 'still down', T0)
    expect(step.state).toBe('WAITING')
    expect(step.attempts).toBe(2)
    expect(minutesAfter(step.nextAttemptAt!, T0)).toBe(120)
  })

  it('a third new try that fails is the last: the notice is given up on and nothing more is due', () => {
    const step = afterTry({ attempts: 2 }, false, 'still down', T0)
    expect(step.state).toBe('GAVE_UP')
    expect(step.attempts).toBe(3)
    expect(step.nextAttemptAt).toBeNull()
    expect(step.settledAt).toEqual(T0)
    expect(step.lastNote).toBe('still down')
  })

  it('a try that leaves settles the notice as sent, whichever try it was', () => {
    for (const attempts of [0, 1, 2]) {
      const step = afterTry({ attempts }, true, null, T0)
      expect(step.state).toBe('SENT')
      expect(step.attempts).toBe(attempts + 1)
      expect(step.nextAttemptAt).toBeNull()
      expect(step.settledAt).toEqual(T0)
      expect(step.lastNote).toBeNull()
    }
  })

  it('a first send and three new tries take two hours and thirty-five minutes at the soonest', () => {
    let at = firstTryAt(T0)
    let attempts = 0
    for (;;) {
      const step = afterTry({ attempts }, false, 'down', at)
      attempts = step.attempts
      if (step.state === 'GAVE_UP') break
      at = step.nextAttemptAt!
    }
    expect(attempts).toBe(3)
    expect(minutesAfter(at, T0)).toBe(155)
  })

  it('a count that is somehow past three still gives up and never schedules a fourth wait', () => {
    const step = afterTry({ attempts: 7 }, false, 'down', T0)
    expect(step.state).toBe('GAVE_UP')
    expect(step.nextAttemptAt).toBeNull()
  })

  it('the kept note is one line of at most three hundred characters, and an empty note is kept as nothing', () => {
    expect(keptNote('  two\n lines  ')).toBe('two lines')
    expect(keptNote('')).toBeNull()
    expect(keptNote('   ')).toBeNull()
    expect(keptNote(null)).toBeNull()
    expect(keptNote(undefined)).toBeNull()
    expect(keptNote('x'.repeat(400))!.length).toBe(300)
    expect(keptNote('x'.repeat(300))).toBe('x'.repeat(300))
  })
})

describe('the card a firm’s Owner reads when Etyme gives up on a notice', () => {
  const card = gaveUpCard({ personName: 'Priya Raman', title: 'Timesheet approved for the week of December 7' })

  it('the question starts the same way every time, names the person and ends with Read why.', () => {
    expect(card.question).toBe('An email did not arrive: Priya Raman was not reached. Read why.')
    expect(card.question.startsWith(GAVE_UP_PREFIX)).toBe(true)
  })

  it('the queue offers Done on it and nothing to approve', () => {
    expect(onlyAcknowledged(card.question)).toBe(true)
  })

  it('the proof names the notice, says how many times Etyme tried and when, and says what to do next', () => {
    expect(card.proof).toBe(
      'Etyme emailed Priya Raman the notice “Timesheet approved for the week of December 7” and it did not leave. ' +
      'Etyme tried again after 5 minutes, 30 minutes and 2 hours, and every try failed, so it has stopped trying. ' +
      'The notice is still waiting in their Etyme inbox. ' +
      'Tell them another way, and check the email address on their record.',
    )
  })

  it('the card never shows an email address, a provider’s name, a status code or a pronoun guessed from a name', () => {
    const text = `${card.question} ${card.proof}`
    expect(text).not.toMatch(/@/)
    expect(text).not.toMatch(/Resend|SendGrid|\b[45]\d\d\b/)
    expect(text).not.toMatch(/\b(he|she|his|her|him)\b/i)
  })

  it('the card uses none of the words a person is never shown', () => {
    const text = `${card.question} ${card.proof}`.toLowerCase()
    expect(text).not.toContain('desk')
    expect(text).not.toContain('program office')
    expect(text).not.toContain('retry')
  })

  it('a long title is cut to one line of at most 120 characters', () => {
    const long = quotedTitle(`Line one\nline two ${'x'.repeat(200)}`)
    expect(long.startsWith('“Line one line two')).toBe(true)
    expect(long.length).toBe(122)
    expect(long.endsWith('…”')).toBe(true)
  })

  it('a notice with no title is called a notice, and a person with no name is somebody on your list', () => {
    expect(quotedTitle('')).toBe('a notice')
    expect(quotedTitle(null)).toBe('a notice')
    const bare = gaveUpCard({ personName: '  ', title: null })
    expect(bare.question).toBe('An email did not arrive: Somebody on your list was not reached. Read why.')
    expect(bare.proof).toContain('the notice a notice and it did not leave')
  })

  it('the card is about the person who did not hear, a record the queue can open', () => {
    expect(gaveUpLink('per_1')).toEqual({ recordType: 'Person', recordId: 'per_1' })
    expect(PROOF_TYPES.map((p) => p.type)).toContain('Person')
  })

  it('the record action that opens it names the rule, not a person’s role', () => {
    expect(GAVE_UP_HELD_AS).toBe('the mail retry rule')
  })
})

describe('what one pass says it did', () => {
  it('a pass with nothing due says so', () => {
    expect(passSays(emptyPass())).toBe('No email is waiting for another try.')
  })

  it('a pass that found notices another pass was already trying says so', () => {
    expect(passSays({ ...emptyPass(), due: 2 })).toBe('Every email that was due is being tried by another pass.')
  })

  it('a pass that tried notices counts what left, what waits and what was given up on', () => {
    expect(passSays({ due: 4, tried: 4, left: 3, waiting: 1, gaveUp: 0, cards: 0, reported: [] }))
      .toBe('4 tried, 3 left, 1 to try again, 0 given up on.')
  })

  it('a pass that gave up on notices says how many cards opened and how many went to staff', () => {
    expect(passSays({ due: 3, tried: 3, left: 0, waiting: 0, gaveUp: 3, cards: 1, reported: ['x', 'y'] }))
      .toBe('3 tried, 0 left, 0 to try again, 3 given up on. 1 card opened, 2 reported to staff.')
    expect(passSays({ due: 2, tried: 2, left: 0, waiting: 0, gaveUp: 2, cards: 2, reported: [] }))
      .toBe('2 tried, 0 left, 0 to try again, 2 given up on. 2 cards opened, 0 reported to staff.')
  })
})

describe('where the rule is wired, read from the files', () => {
  const RULES = read('src/lib/notify/mail-retry.ts')
  const QUEUE = read('src/lib/notify/mail-retry-queue.ts')
  const NOTIFY = read('src/lib/notify.ts')
  const ROUTE = read('src/app/api/cron/retry-mail/route.ts')
  const DAILY = read('src/app/api/cron/daily/route.ts')
  const SCHEMA = read('prisma/schema.prisma')

  it('the rules are pure: the file imports nothing', () => {
    expect(RULES).not.toMatch(/^import /m)
  })

  it('the notice sender holds a failed email, and a new try by the rule is not held a second time', () => {
    expect(NOTIFY).toContain("worthAnotherTry(route.channel, outcome.state)")
    expect(NOTIFY).toContain('holdForRetry(notificationId, outcome.note)')
    expect(NOTIFY).toContain("if (!opts.again && route.channel === 'EMAIL')")
    expect(NOTIFY).toContain('{ again: true }')
  })

  it('a notice that is no longer failed is never sent again', () => {
    expect(NOTIFY).toContain("if (row.deliveryState !== 'FAILED') return { state: row.deliveryState, note: row.deliveryNote }")
  })

  it('a notice is claimed before it is tried, so two passes never send it twice', () => {
    const claim = QUEUE.indexOf('const claimed = await prisma.mailRetry.updateMany')
    const send = QUEUE.indexOf('outcome = await again(row.notificationId)')
    expect(claim).toBeGreaterThan(0)
    expect(send).toBeGreaterThan(claim)
    expect(QUEUE).toContain("where: { id: row.id, state: 'WAITING', nextAttemptAt: row.nextAttemptAt }")
    expect(QUEUE).toContain('if (claimed.count !== 1) continue')
  })

  it('a give-up that cannot go on a queue is reported to staff, never dropped', () => {
    expect(QUEUE).toContain("reportError('mail retries: an email notice was given up on and no card could be opened'")
    expect(QUEUE).toContain("reportError('mail retries: a failed email notice could not be held for another try'")
  })

  it('the queue file never talks to an email provider: every try goes back through the notice sender and the one mail door', () => {
    expect(QUEUE).not.toMatch(/api\.resend\.com|api\.sendgrid\.com|fetch\(/)
    expect(QUEUE).toContain("await import('@/lib/notify')")
  })

  it('the job’s route is behind the cron secret and reports its own errors', () => {
    expect(ROUTE).toContain('cronAuthorized(request)')
    expect(ROUTE).toContain("reportingErrors('cron/retry-mail'")
    expect(ROUTE).toContain("{ status: 401 }")
  })

  it('the daily run calls the job, after the webhook retries', () => {
    expect(DAILY).toContain("{ path: 'retry-mail',")
    expect(DAILY.indexOf("path: 'retry-mail'")).toBeGreaterThan(DAILY.indexOf("path: 'deliver-webhooks'"))
  })

  it('the job is on the ladder as one that sends unprompted, by rule, and writes no automation action of its own', () => {
    expect(JOBS['retry-mail']).toMatchObject({ job: 'retry-mail', rung: 'L3', basis: 'RULE', writes: [] })
    expect(JOBS['retry-mail'].says.endsWith('.')).toBe(true)
  })

  it('the held row goes when its notice goes, and holds no letter body and no address', () => {
    const model = SCHEMA.slice(SCHEMA.indexOf('model MailRetry {'), SCHEMA.indexOf('}', SCHEMA.indexOf('model MailRetry {')))
    expect(model).toContain('notificationId String       @unique')
    expect(model).toContain('onDelete: Cascade')
    expect(model).toContain('@@index([state, nextAttemptAt])')
    expect(model).not.toMatch(/body|text|html|subject|toAddress|email/i)
  })
})
