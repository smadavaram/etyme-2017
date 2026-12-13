import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  DECLINE_COPY, DECLINE_MESSAGE_MAX, readDeclineMessage, declineRoomLeft, declinePayload, declineReason,
  declineOf, declinesByInvitation, declinedLine,
} from '@/lib/invitation-decline'

/**
 * Legacy parity B13: declining a job invitation with a short message.
 * The rules a message is read by, how it is kept and read back, and that
 * each screen and its route agree on every field.
 */
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const SCREEN = read('src/app/dashboard/invitations/page.tsx')
const JOB_PAGE = read('src/app/dashboard/requisitions/[id]/page.tsx')
const RESPOND = read('src/app/api/invitations/[id]/respond/route.ts')
const DECLINE = read('src/app/api/invitations/[id]/decline/route.ts')
const INBOX = read('src/app/api/invitations/route.ts')
const JOB = read('src/app/api/requisitions/[id]/route.ts')
const READERS = read('src/app/api/invitations/decline-read.ts')
const at = (iso: string) => new Date(iso)

describe('what a decline message may be', () => {
  it('nothing, null, blank and only line breaks are all no message', () => {
    for (const raw of [undefined, null, '', '   ', '\n\t \r\n']) expect(readDeclineMessage(raw)).toEqual({ ok: true, message: null })
  })

  it('her words are trimmed and read as one paragraph', () => {
    expect(readDeclineMessage('  Nobody at\n\nthis   rate.\t ')).toEqual({ ok: true, message: 'Nobody at this rate.' })
  })

  it('a control character becomes a space, never part of the message', () => {
    const r = readDeclineMessage(`No${String.fromCharCode(0)}one${String.fromCharCode(7)}free${String.fromCharCode(127)}now`)
    expect(r).toEqual({ ok: true, message: 'No one free now' })
  })

  it('a message of exactly the limit is taken', () => {
    const r = readDeclineMessage('a'.repeat(DECLINE_MESSAGE_MAX))
    expect(r.ok && r.message!.length).toBe(DECLINE_MESSAGE_MAX)
  })

  it('a message one over the limit is refused in a sentence and never cut', () => {
    expect(readDeclineMessage('a'.repeat(DECLINE_MESSAGE_MAX + 1))).toEqual({ ok: false, error: DECLINE_COPY.tooLong })
    expect(DECLINE_COPY.tooLong).toContain(String(DECLINE_MESSAGE_MAX))
  })

  it('the limit is counted after tidying, so padding does not use it up', () => {
    expect(readDeclineMessage(`  ${'a'.repeat(DECLINE_MESSAGE_MAX)}  \n`).ok).toBe(true)
    expect(readDeclineMessage(`${'a'.repeat(250)}     ${'b'.repeat(249)}`).ok).toBe(true)
  })

  it('anything that is not text is refused', () => {
    for (const raw of [5, true, {}, ['no'], { $ne: null }]) expect(readDeclineMessage(raw)).toEqual({ ok: false, error: DECLINE_COPY.notText })
  })

  it('markup is kept as the characters she typed, for the screen to print as text', () => {
    expect(readDeclineMessage('<b>No</b> & no')).toEqual({ ok: true, message: '<b>No</b> & no' })
  })

  it('the limit is 500 characters', () => {
    expect(DECLINE_MESSAGE_MAX).toBe(500)
  })
})

describe('the counter under the box', () => {
  it('starts at the whole limit and falls by what the reader will count', () => {
    expect(declineRoomLeft('')).toBe(DECLINE_MESSAGE_MAX)
    expect(declineRoomLeft('  four  ')).toBe(DECLINE_MESSAGE_MAX - 4)
    expect(declineRoomLeft('two  words')).toBe(DECLINE_MESSAGE_MAX - 9)
  })

  it('goes below zero by exactly how far over she is', () => {
    expect(declineRoomLeft('a'.repeat(DECLINE_MESSAGE_MAX + 7))).toBe(-7)
  })

  it('is zero or more exactly where the reader takes the message', () => {
    for (const n of [0, 1, 499, 500, 501, 900]) {
      const typed = 'a'.repeat(n)
      expect(declineRoomLeft(typed) >= 0).toBe(readDeclineMessage(typed).ok)
    }
  })
})

describe('how a decline is kept', () => {
  it('the log line names the invitation, the job and the supplier, and carries her words', () => {
    expect(declinePayload('inv1', 'job1', 'ven1', 'No.')).toEqual({ invitationId: 'inv1', requirementId: 'job1', vendorId: 'ven1', message: 'No.' })
    expect(declinePayload('inv1', 'job1', 'ven1', null).message).toBeNull()
  })

  it('the line’s reason is her words, or the stock phrase when she gave none', () => {
    expect(declineReason('No.')).toBe('No.')
    expect(declineReason(null)).toBe(DECLINE_COPY.noReason)
  })
})

describe('how a decline is read back', () => {
  it('a line carrying a message is read from the message, with the moment it was written', () => {
    expect(declineOf({ reason: 'ignored', payload: { invitationId: 'i', message: 'Her words.' }, at: at('2026-12-01T10:00:00Z') }))
      .toEqual({ message: 'Her words.', at: '2026-12-01T10:00:00.000Z' })
  })

  it('a line carrying a null message said nothing, whatever its reason holds', () => {
    expect(declineOf({ reason: 'Something else', payload: { invitationId: 'i', message: null }, at: at('2026-12-01T10:00:00Z') }).message).toBeNull()
  })

  it('an older line with no message key is read from its reason', () => {
    expect(declineOf({ reason: ' Nobody free. ', payload: { invitationId: 'i' }, at: at('2026-11-01T10:00:00Z') }).message).toBe('Nobody free.')
  })

  it('an older line holding either stock phrase for no reason said nothing', () => {
    for (const stock of ['No reason given', 'No reason was given.', '', null]) {
      expect(declineOf({ reason: stock, payload: { invitationId: 'i' }, at: at('2026-11-01T10:00:00Z') }).message).toBeNull()
    }
  })

  it('a message that is not text in the log is read as none, never printed', () => {
    for (const bad of [5, {}, ['x'], true]) {
      expect(declineOf({ reason: 'r', payload: { invitationId: 'i', message: bad }, at: at('2026-11-01T10:00:00Z') }).message).toBeNull()
    }
  })

  it('a payload that is not an object reads as an older line', () => {
    for (const payload of [null, 'text', 7, ['a']]) {
      expect(declineOf({ reason: 'Said so.', payload, at: at('2026-11-01T10:00:00Z') }).message).toBe('Said so.')
    }
  })

  it('an over-long line from the log is shown only up to the limit', () => {
    expect(declineOf({ reason: null, payload: { message: 'z'.repeat(900) }, at: at('2026-11-01T10:00:00Z') }).message!.length).toBe(DECLINE_MESSAGE_MAX)
  })

  it('declines are keyed by invitation, and the latest line for one invitation wins whatever order they arrive in', () => {
    const rows = [
      { reason: null, payload: { invitationId: 'a', message: 'second' }, at: at('2026-12-02T00:00:00Z') },
      { reason: null, payload: { invitationId: 'b', message: 'only' }, at: at('2026-12-01T00:00:00Z') },
      { reason: null, payload: { invitationId: 'a', message: 'first' }, at: at('2026-12-01T00:00:00Z') },
    ]
    const m = declinesByInvitation(rows)
    expect([...m.keys()].sort()).toEqual(['a', 'b'])
    expect(m.get('a')!.message).toBe('second')
    expect(m.get('b')!.message).toBe('only')
    expect(rows[0].payload.message).toBe('second')
  })

  it('a line that names no invitation is shown on no row', () => {
    const m = declinesByInvitation([
      { reason: 'x', payload: { requirementId: 'job' }, at: at('2026-12-01T00:00:00Z') },
      { reason: 'x', payload: { invitationId: 7 }, at: at('2026-12-01T00:00:00Z') },
      { reason: 'x', payload: null, at: at('2026-12-01T00:00:00Z') },
    ])
    expect(m.size).toBe(0)
  })

  it('the line beside the message says who declined in the reader’s terms', () => {
    expect(declinedLine('CLIENT', 'Dec 3, 2026')).toBe('Declined on Dec 3, 2026.')
    expect(declinedLine('SUPPLIER', 'Dec 3, 2026')).toBe('You declined on Dec 3, 2026.')
  })
})

describe('the words a person reads', () => {
  const words = Object.values(DECLINE_COPY).join(' ')
  it('say the message is optional and who will read it', () => {
    expect(DECLINE_COPY.help).toContain('Optional')
    expect(DECLINE_COPY.help).toContain('The client reads it on the job')
    expect(DECLINE_COPY.help).toContain(String(DECLINE_MESSAGE_MAX))
  })
  it('use no dash as punctuation and none of the words the product does not say', () => {
    expect(words).not.toMatch(/—|–/)
    expect(words).not.toMatch(/\bdesk\b|program office/i)
  })
})

describe('the supplier’s screen: every field has its rule', () => {
  it('the box is a text area named for what the route reads, labeled and helped from the one place the words live', () => {
    expect(SCREEN).toContain('label={DECLINE_COPY.label}')
    expect(SCREEN).toContain('help={DECLINE_COPY.help}')
    // The example is a literal on the screen, where the rule on made-up examples reads it.
    expect(SCREEN).toContain('placeholder="No available purchasing analysts at this rate"')
    expect(SCREEN).toMatch(/<Textarea\s+autoFocus\s+name="reason"/)
  })

  it('the box shows the refusal the route would give, before anything is sent', () => {
    expect(SCREEN).toContain('const said = readDeclineMessage(reason)')
    expect(SCREEN).toContain('error={said.ok ? undefined : said.error}')
    expect(SCREEN).toContain("if (action === 'decline' && !said.ok) { setError(said.error); return }")
  })

  it('the counter says how many characters are left, or how far over, and is announced', () => {
    expect(SCREEN).toContain('const roomLeft = declineRoomLeft(reason)')
    expect(SCREEN).toContain('`${roomLeft} of ${DECLINE_MESSAGE_MAX} characters left`')
    expect(SCREEN).toContain('`${-roomLeft} over the ${DECLINE_MESSAGE_MAX} allowed`')
    expect(SCREEN).toContain('aria-live="polite"')
  })

  it('the send button is off while the message is too long, and says why', () => {
    expect(SCREEN).toContain('disabled={!said.ok} whyDisabled={said.ok ? null : said.error}')
    expect(SCREEN).toContain('{DECLINE_COPY.send}')
  })

  it('a refused send leaves the box open with her words in it', () => {
    const act = SCREEN.slice(SCREEN.indexOf('async function act('), SCREEN.indexOf('return (', SCREEN.indexOf('async function act(')))
    expect(act.indexOf('setDeclining(false)')).toBeLessThan(act.indexOf('catch'))
    expect(act.slice(act.indexOf('catch'))).not.toContain('setDeclining(false)')
    expect(act).not.toContain("setReason('')")
  })

  it('a declined card shows the day and her own words back, or that she sent none', () => {
    expect(SCREEN).toContain("inv.status === 'DECLINED' && inv.declined &&")
    expect(SCREEN).toContain("declinedLine('SUPPLIER', dayOfMomentFor(new Date(inv.declined.at), readerZone()))")
    expect(SCREEN).toContain('“{inv.declined.message}”')
    expect(SCREEN).toContain('{DECLINE_COPY.none}')
  })

  it('her words are printed as text, never as markup', () => {
    expect(SCREEN).not.toContain('dangerouslySetInnerHTML')
    expect(JOB_PAGE.slice(JOB_PAGE.indexOf('data-decline-message') - 400, JOB_PAGE.indexOf('data-decline-message') + 600)).not.toContain('dangerouslySetInnerHTML')
  })
})

describe('the client’s job page', () => {
  it('shows the message on the declined supplier’s row, with the day, or that none was sent', () => {
    expect(JOB_PAGE).toContain("i.status === 'DECLINED' && i.declined &&")
    expect(JOB_PAGE).toContain("declinedLine('CLIENT', dayOfMomentFor(new Date(i.declined.at), readerZone()))")
    expect(JOB_PAGE).toContain('“{i.declined.message}”')
    expect(JOB_PAGE).toContain('{DECLINE_COPY.none}')
  })

  it('a long message wraps inside its row', () => {
    const block = JOB_PAGE.slice(JOB_PAGE.indexOf('data-decline-message') - 120, JOB_PAGE.indexOf('data-decline-message'))
    expect(block).toContain('break-words')
  })
})

describe('each screen and its route agree', () => {
  it('the supplier’s screen sends the action and the message under the names the route reads', () => {
    expect(SCREEN).toContain('body: JSON.stringify({ action, reason })')
    expect(RESPOND).toContain('const { action, reason } = body ?? {}')
    expect(RESPOND).toContain("readDeclineMessage(action === 'decline' ? reason : undefined)")
  })

  it('the route refuses a bad message before it looks anything up or writes', () => {
    expect(RESPOND.indexOf('readDeclineMessage(')).toBeLessThan(RESPOND.indexOf('prisma.requirementInvitation.findUnique'))
    expect(RESPOND).toContain("{ error: { code: 'VALIDATION', message: said.error, field: 'reason' } }")
  })

  it('both decline doors write the same line through the same two rules', () => {
    for (const door of [RESPOND, DECLINE]) {
      expect(door).toContain('declinePayload(')
      expect(door).toContain('declineReason(')
      expect(door).toContain("'INVITATION_DECLINED'")
    }
  })

  it('the inbox gives each declined card the field the screen reads, and only from lines this firm wrote', () => {
    expect(INBOX).toContain('declinesBySupplier(caller.company.id,')
    expect(INBOX).toContain("declined: d.status === 'DECLINED' ? (declines.get(d.id) ?? null) : null")
    expect(INBOX).toContain('invitations: shown,')
    expect(SCREEN).toContain('declined?: { message: string | null; at: string } | null')
  })

  it('the job route gives each declined row the field the job page reads, for this job of this company only', () => {
    expect(JOB).toContain('declinesForJob(req.companyId, req.id)')
    expect(JOB).toContain("declined: i.status === 'DECLINED' ? (declines.get(i.id) ?? null) : null")
    expect(JOB_PAGE).toContain('declined?: { message: string | null; at: string } | null')
  })

  it('each reader is narrowed in the query itself: the client by its job, the supplier by its own id', () => {
    expect(READERS).toContain("payload: { path: ['requirementId'], equals: requirementId }")
    expect(READERS).toContain('companyId: clientCompanyId,')
    expect(READERS).toContain("payload: { path: ['vendorId'], equals: supplierCompanyId }")
    expect(READERS.match(/action: 'INVITATION_DECLINED'/g)).toHaveLength(2)
  })

  it('the readers select only what a decline is read from', () => {
    expect(READERS.match(/select: \{ reason: true, payload: true, at: true \}/g)).toHaveLength(2)
  })
})
