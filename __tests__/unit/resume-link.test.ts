import { describe, it, expect } from 'vitest'
import {
  RESUME_LINK_DAYS, resumeLinkEnds, resumeLinkUntilFrom, resumeLinkLive, resumeLinkClosedSays, mayMoveLink,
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
