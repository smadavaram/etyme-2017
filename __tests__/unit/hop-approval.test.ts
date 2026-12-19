import { describe, it, expect, beforeEach } from 'vitest'
import {
  HOP_YES_DAYS, hopVerdict, hopYesUntil, hopSays, hopAskLine, signHop, readHop, hopUrl, hopAskMail,
} from '@/lib/hop-approval'
import { signInvite } from '@/lib/bench-invite'

/**
 * Decision 215, release 2: she approves each upward hop, for one named
 * next firm and one job, with an expiry; the recruiter asks, never
 * approves for her.
 */

const NOW = new Date('2026-12-13T12:00:00Z')
const LATER = new Date('2026-12-20T12:00:00Z')
const EARLIER = new Date('2026-12-01T12:00:00Z')
const names = { person: 'Ada Example', fromFirm: 'Bench Co', nextFirm: 'Prime Co', job: 'Data engineer' }

beforeEach(() => {
  process.env.NEXTAUTH_SECRET = 'test-secret-for-hop-links'
  process.env.NEXTAUTH_URL = 'https://etyme.example'
})

describe('hopVerdict: whether this hop may go now', () => {
  it('no row: not asked yet', () => {
    expect(hopVerdict(null, NOW)).toEqual({ ok: false, code: 'HOP_NOT_ASKED', id: null })
  })
  it('an approval that has not run out: goes, carrying the row', () => {
    expect(hopVerdict({ id: 'h1', state: 'APPROVED', expiresAt: LATER }, NOW)).toEqual({ ok: true, id: 'h1' })
  })
  it('an approval that has run out: asked again', () => {
    expect(hopVerdict({ id: 'h1', state: 'APPROVED', expiresAt: EARLIER }, NOW)).toEqual({ ok: false, code: 'HOP_NOT_ASKED', id: 'h1' })
  })
  it('an approval with no end date never counts', () => {
    expect(hopVerdict({ id: 'h1', state: 'APPROVED', expiresAt: null }, NOW).ok).toBe(false)
  })
  it('an approval ending this very moment has run out', () => {
    expect(hopVerdict({ id: 'h1', state: 'APPROVED', expiresAt: NOW }, NOW).ok).toBe(false)
  })
  it('her no stands', () => {
    expect(hopVerdict({ id: 'h1', state: 'DECLINED', expiresAt: null }, NOW)).toEqual({ ok: false, code: 'HOP_DECLINED', id: 'h1' })
  })
  it('a pending ask is still pending', () => {
    expect(hopVerdict({ id: 'h1', state: 'ASKED', expiresAt: null }, NOW)).toEqual({ ok: false, code: 'HOP_ASKED', id: 'h1' })
  })
})

describe('hopYesUntil: how long her yes lasts', () => {
  it(`is ${HOP_YES_DAYS} days`, () => {
    expect(HOP_YES_DAYS).toBe(14)
    expect(hopYesUntil(NOW).toISOString()).toBe('2026-12-27T12:00:00.000Z')
  })
})

describe('what the firm sending reads', () => {
  it('after her no', () => {
    expect(hopSays('HOP_DECLINED', names)).toBe('Ada Example said no to being sent to Prime Co for Data engineer.')
  })
  it('while she is asked', () => {
    expect(hopSays('HOP_ASKED', names)).toBe('Ada Example has been asked to approve being sent to Prime Co for Data engineer. Send again once they say yes.')
  })
})

describe('what she reads', () => {
  it('names the firm asking, the next firm and the job', () => {
    expect(hopAskLine(names)).toBe('Bench Co asks to send you to Prime Co for Data engineer.')
  })
  it('the mail carries her link, the one firm, the one job and how long a yes lasts', () => {
    const m = hopAskMail(names, 'https://etyme.example/hop-approval/T')
    expect(m.subject).toBe('Bench Co asks to send you to Prime Co')
    expect(m.body).toContain('Hi Ada,')
    expect(m.body).toContain('Bench Co asks to send you to Prime Co for Data engineer.')
    expect(m.body).toContain('Nothing is sent until you say yes.')
    expect(m.body).toContain('14 days')
    expect(m.body).toContain('https://etyme.example/hop-approval/T')
  })
})

describe('her link stands in for a sign-in, for one ask only', () => {
  it('carries the ask and reads it back', () => {
    expect(readHop(signHop('ask-1'))).toBe('ask-1')
  })
  it('refuses a token with the ask swapped after signing', () => {
    const [, sig] = signHop('ask-1').split('.')
    const body = Buffer.from('HOP_APPROVAL:ask-2').toString('base64url')
    expect(readHop(`${body}.${sig}`)).toBeNull()
  })
  it('refuses another kind of signed link', () => {
    expect(readHop(signInvite('ask-1'))).toBeNull()
  })
  it('refuses nothing and junk', () => {
    expect(readHop(null)).toBeNull()
    expect(readHop('')).toBeNull()
    expect(readHop('not.a-token')).toBeNull()
  })
  it('refuses everything with no signing secret', () => {
    const t = signHop('ask-1')
    delete process.env.NEXTAUTH_SECRET
    expect(readHop(t)).toBeNull()
  })
  it('builds the link on the deployment address', () => {
    expect(hopUrl('ask-1')).toMatch(/^https:\/\/etyme\.example\/hop-approval\/.+\..+$/)
  })
  it('builds no link with no signing secret', () => {
    delete process.env.NEXTAUTH_SECRET
    expect(hopUrl('ask-1')).toBe('')
  })
})

describe('NEED_HER_EMAIL_SAYS (answering a job asks her first, Pax 2026-12-15)', () => {
  it('names her and says her email is how she is asked before anything goes', async () => {
    const { NEED_HER_EMAIL_SAYS } = await import('@/lib/hop-approval')
    const says = NEED_HER_EMAIL_SAYS('Rowan Vale')
    expect(says).toContain('Rowan Vale')
    expect(says).toMatch(/say yes before anything is sent in their name/)
    expect(says).toMatch(/email is how they are asked/)
  })
})
