import { describe, it, expect } from 'vitest'
import { contractClearance } from '@/lib/contract-clearance'

/**
 * Lane papers, Dec 20 first release (P1, P3): the start reads lapsed
 * cover and a missing right to work as a block, a renewal on file lifts
 * the block, and the refusal is one sentence a person can act on.
 */

const on = new Date('2026-12-09T12:00:00Z')
const inDays = (n: number) => new Date(on.getTime() + n * 86_400_000)
const cert = (type: string, expiresAt: Date | null, extra: Record<string, unknown> = {}) =>
  ({ type, status: 'CLEAR', expiresAt, verifiedAt: on, ...extra })
const clear = (type: string, expiresAt: Date | null = null) => ({ type, status: 'CLEAR', expiresAt })
const insured = [cert('INSURANCE_GL', inDays(200)), cert('INSURANCE_WC', inDays(200))]

const verdict = (person: ReturnType<typeof clear>[], cover: ReturnType<typeof cert>[] = insured) =>
  contractClearance({
    personName: 'Priya Ramesh', personVerifications: person,
    supplierName: 'Tecwyn', supplierCertificates: cover,
    clientName: 'Harlow Health', on,
    extraHeld: [{ key: 'NDA', expiresAt: null, accepted: true }],
  })

const fine = [clear('I9_EVERIFY'), clear('BACKGROUND_CHECK', inDays(300))]

describe('P1: lapsed supplier insurance blocks a start, and a renewal lifts it', () => {
  it('a workers’ compensation certificate that lapsed yesterday blocks the start', () => {
    const v = verdict(fine, [cert('INSURANCE_GL', inDays(200)), cert('INSURANCE_WC', inDays(-1))])
    expect(v.outcome).toBe('BLOCK')
    expect(v.cover.outcome).toBe('BLOCK')
  })

  it('a renewed certificate on file beside the lapsed one lets the start go ahead', () => {
    const v = verdict(fine, [
      cert('INSURANCE_GL', inDays(-5)), cert('INSURANCE_GL', inDays(360), { validFrom: inDays(-5) }),
      cert('INSURANCE_WC', inDays(200)),
    ])
    expect(v.cover.outcome).not.toBe('BLOCK')
    expect(v.outcome).not.toBe('BLOCK')
  })

  it('a renewal whose cover begins next month does not lift the block today', () => {
    const v = verdict(fine, [
      cert('INSURANCE_GL', inDays(-5)), cert('INSURANCE_GL', inDays(400), { validFrom: inDays(30) }),
      cert('INSURANCE_WC', inDays(200)),
    ])
    expect(v.cover.outcome).toBe('BLOCK')
  })

  it('the lapsed-cover refusal names the day it lapsed and asks for the renewal', () => {
    const v = verdict(fine, [cert('INSURANCE_GL', inDays(-3)), cert('INSURANCE_WC', inDays(200))])
    expect(v.says).toContain('lapsed on Dec 6, 2026')
    expect(v.fix).toMatch(/Ask Tecwyn for the renewed certificate/)
    expect(v.fix).not.toMatch(/submission/i)
  })
})

describe('P3: nobody starts without the I-9 or right to work', () => {
  it('a person with no I-9 cannot start, and the sentence names the I-9 and the person', () => {
    const v = verdict([clear('BACKGROUND_CHECK', inDays(300))])
    expect(v.outcome).toBe('BLOCK')
    expect(v.says).toMatch(/Priya Ramesh/)
    expect(v.says).toMatch(/I-9/)
  })

  for (const status of ['FAILED', 'FLAGGED']) {
    it(`an I-9 recorded as ${status} is not on file, so the start is still refused`, () => {
      const v = verdict([{ type: 'I9_EVERIFY', status, expiresAt: null }, clear('BACKGROUND_CHECK', inDays(300))])
      expect(v.outcome).toBe('BLOCK')
    })
  }

  it('an I-9 refused today beside an older clear I-9 refuses the start, because the newest answer stands', () => {
    const v = verdict([
      { type: 'I9_EVERIFY', status: 'CLEAR', expiresAt: null, verifiedAt: inDays(-365) },
      { type: 'I9_EVERIFY', status: 'FAILED', expiresAt: null, verifiedAt: on },
      clear('BACKGROUND_CHECK', inDays(300)),
    ] as never)
    expect(v.outcome).toBe('BLOCK')
  })

  it('a clear I-9 recorded after an older refused one lets the start go ahead', () => {
    const v = verdict([
      { type: 'I9_EVERIFY', status: 'FAILED', expiresAt: null, verifiedAt: inDays(-30) },
      { type: 'I9_EVERIFY', status: 'CLEAR', expiresAt: null, verifiedAt: on },
      clear('BACKGROUND_CHECK', inDays(300)),
    ] as never)
    expect(v.outcome).not.toBe('BLOCK')
  })

  it('a missing I-9 is listed as the person’s own blocking paper, not a warning', () => {
    const v = verdict([clear('BACKGROUND_CHECK', inDays(300))])
    expect(v.blocking.map((b) => b.key)).toContain('I9_EVERIFY')
  })
})
