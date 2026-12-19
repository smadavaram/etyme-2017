import { describe, it, expect } from 'vitest'
import {
  RESUME_LINK_DAYS, resumeLinkEnds, resumeLinkUntilFrom, resumeLinkLive, resumeLinkClosedSays, mayMoveLink, resumeLinkView,
} from '@/lib/resume-link'

const DAY = 86_400_000
const sent = new Date('2026-12-01T12:00:00Z')

describe('a résumé leaves only as a private link (decision 215)', () => {
  it('lasts seven days', () => {
    expect(RESUME_LINK_DAYS).toBe(7)
    expect(resumeLinkUntilFrom(sent).getTime()).toBe(sent.getTime() + 7 * DAY)
  })

  it('a send from before the rule ends seven days from the send', () => {
    expect(resumeLinkEnds({ submittedAt: sent, resumeLinkUntil: null }).getTime()).toBe(sent.getTime() + 7 * DAY)
    const until = new Date(sent.getTime() + 2 * DAY)
    expect(resumeLinkEnds({ submittedAt: sent, resumeLinkUntil: until })).toBe(until)
  })

  it('is live until it ends, and never once taken back', () => {
    const link = { submittedAt: sent, resumeLinkUntil: new Date(sent.getTime() + 7 * DAY), resumeLinkRevokedAt: null }
    expect(resumeLinkLive(link, new Date(sent.getTime() + 6 * DAY))).toBe(true)
    expect(resumeLinkLive(link, new Date(sent.getTime() + 7 * DAY))).toBe(false)
    expect(resumeLinkLive({ ...link, resumeLinkRevokedAt: sent }, sent)).toBe(false)
  })

  it('says why it is closed and whom to ask', () => {
    const link = { submittedAt: sent, resumeLinkUntil: null, resumeLinkRevokedAt: null }
    expect(resumeLinkClosedSays(link, 'Example Staffing')).toMatch(/^The link to this résumé ran out on .+\. Ask Example Staffing to send it again\.$/)
    expect(resumeLinkClosedSays({ ...link, resumeLinkRevokedAt: sent }, 'Example Staffing')).toMatch(/^The link to this résumé was taken back on /)
  })

  it('she takes it back; only the sender sends it again, and not after she took it back', () => {
    const none = { isHer: false, isSender: false, revokedByHer: false }
    expect(mayMoveLink({ move: 'REVOKE', ...none })).toMatchObject({ ok: false, code: 'NOT_FOUND' })
    expect(mayMoveLink({ move: 'REVOKE', ...none, isHer: true })).toEqual({ ok: true })
    expect(mayMoveLink({ move: 'RENEW', ...none, isHer: true })).toMatchObject({ ok: false, code: 'FORBIDDEN' })
    expect(mayMoveLink({ move: 'REVOKE', ...none, isSender: true })).toEqual({ ok: true })
    expect(mayMoveLink({ move: 'RENEW', ...none, isSender: true })).toEqual({ ok: true })
    expect(mayMoveLink({ move: 'RENEW', ...none, isSender: true, revokedByHer: true })).toMatchObject({ ok: false, code: 'SHE_TOOK_IT_BACK' })
  })
})

describe('how a sent résumé link reads, and which buttons it draws', () => {
  const now = new Date('2026-12-14T12:00:00Z')
  const base = { personId: 'her', submittedAt: new Date('2026-12-12T12:00:00Z'), resumeLinkUntil: new Date('2026-12-19T12:00:00Z'), resumeLinkRevokedAt: null, resumeLinkRevokedById: null }
  const names = { to: 'Northbend', sender: 'Pinnacle' }

  it('open: she and the sender may take it back; nobody sends it again', () => {
    const her = resumeLinkView(base, now, 'HER', names)
    expect(her).toMatchObject({ state: 'OPEN', mayTakeBack: true, maySendAgain: false })
    expect(her.says).toContain('Northbend can open your résumé until')
    expect(resumeLinkView(base, now, 'SENDER', names)).toMatchObject({ state: 'OPEN', mayTakeBack: true, maySendAgain: false })
  })

  it('ran out: only the sender may send it again', () => {
    const out = { ...base, resumeLinkUntil: new Date('2026-12-13T12:00:00Z') }
    expect(resumeLinkView(out, now, 'HER', names)).toMatchObject({ state: 'RAN_OUT', mayTakeBack: false, maySendAgain: false })
    expect(resumeLinkView(out, now, 'SENDER', names)).toMatchObject({ state: 'RAN_OUT', maySendAgain: true })
  })

  it('taken back by her: nobody sends it again', () => {
    const back = { ...base, resumeLinkRevokedAt: now, resumeLinkRevokedById: 'her' }
    expect(resumeLinkView(back, now, 'SENDER', names)).toMatchObject({ state: 'TAKEN_BACK', maySendAgain: false })
    expect(resumeLinkView(back, now, 'HER', names).says).toContain('You took the résumé link back')
  })

  it('taken back by the sender: the sender may send it again; a role that cannot put candidates forward draws no button', () => {
    const back = { ...base, resumeLinkRevokedAt: now, resumeLinkRevokedById: 'recruiter' }
    expect(resumeLinkView(back, now, 'SENDER', names).maySendAgain).toBe(true)
    expect(resumeLinkView(back, now, 'SENDER', names, false).maySendAgain).toBe(false)
    expect(resumeLinkView(base, now, 'SENDER', names, false).mayTakeBack).toBe(false)
  })
})
