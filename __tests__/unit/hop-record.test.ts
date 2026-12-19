import { describe, it, expect } from 'vitest'
import { hopGaps, hopLine, type HopRead } from '@/lib/hop-record'

const at = new Date('2026-12-03T15:00:00Z')
const hop = (o: Partial<HopRead> = {}): HopRead => ({
  hop: 2, submissionId: 's', fromCompanyId: 'a', from: 'Layer One', toCompanyId: 'b', to: 'Layer Two', sentAt: at,
  sender: { via: 'PERSON', by: 'Robin Seat', byId: 'p1', at },
  candidate: { via: 'HER_YES', by: null, byId: 'her', at },
  receiverNeeded: false, receiver: null, missing: [], waiting: [], ...o,
})

describe('which approvals a hop is missing, and which it is waiting on', () => {
  it('a hop with the sender and her yes, and no non-solicit, misses nothing', () => {
    expect(hopGaps({ sender: 1, candidate: 1, receiverNeeded: false, receiverAccepted: false, receiver: null })).toEqual({ missing: [], waiting: [] })
  })
  it('a hop with no sender or no yes on the record names each one as missing', () => {
    expect(hopGaps({ sender: null, candidate: null, receiverNeeded: false, receiverAccepted: false, receiver: null }).missing).toEqual(['SENDER', 'CANDIDATE'])
  })
  it('a non-solicit not accepted yet is the hop waiting, not a gap', () => {
    expect(hopGaps({ sender: 1, candidate: 1, receiverNeeded: true, receiverAccepted: false, receiver: null })).toEqual({ missing: [], waiting: ['RECEIVER'] })
  })
  it('a non-solicit accepted with no approval on the record is a gap', () => {
    expect(hopGaps({ sender: 1, candidate: 1, receiverNeeded: true, receiverAccepted: true, receiver: null })).toEqual({ missing: ['RECEIVER'], waiting: [] })
  })
})

describe('how one hop reads in plain words', () => {
  it('names the hop number, both firms, who approved and her yes, never her name', () => {
    const line = hopLine(hop())
    expect(line).toMatch(/^Hop 2: Layer One sent the candidate to Layer Two on /)
    expect(line).toContain('Robin Seat approved it on')
    expect(line).toContain('The candidate said yes on')
  })
  it('says how a firm approved when no person did', () => {
    expect(hopLine(hop({ sender: { via: 'NETWORK_OFFER', by: null, byId: null, at } }))).toContain('Layer One approved it on its standing offer to its network')
  })
  it('names her employer as her consent where her employer sent her', () => {
    expect(hopLine(hop({ candidate: { via: 'EMPLOYMENT', by: null, byId: null, at } }))).toContain("The candidate's consent: as her employer.")
  })
  it('names what is not on the record, and what the hop waits on', () => {
    const line = hopLine(hop({ candidate: null, missing: ['CANDIDATE'], receiverNeeded: true, waiting: ['RECEIVER'] }))
    expect(line).toContain("Not on the record: the candidate's yes.")
    expect(line).toContain('Waiting on Layer Two to accept the non-solicit.')
  })
})
