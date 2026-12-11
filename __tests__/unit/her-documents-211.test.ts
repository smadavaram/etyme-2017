import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  CONSENT_FIELDS, consentBody, consentOf, docBadges, docsOnCard, maySubmitSection1, section1Body, SECTION1_FIELDS,
} from '@/lib/candidate-onboarding/her-documents'

const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const today = '2026-12-11'
const good = {
  lastName: 'Rao', firstName: 'Priya', otherLastNames: '', address: '1 Main St', city: 'Dallas', state: 'tx', zip: '75201',
  status: 'CITIZEN', uscisNumber: '', workUntil: '', signature: 'Priya Rao', attest: true,
}
const refusedOn = (b: Record<string, unknown>) => { const r = section1Body(b, today); return r.ok ? null : r.field }

describe('decision 211: her documents from her onboarding page', () => {
  it('a complete Section 1 from a citizen is accepted and keeps no immigration number', () => {
    const r = section1Body(good, today)
    expect(r.ok).toBe(true)
    expect(r.ok && r.data.state).toBe('TX')
    expect(r.ok && r.data.uscisLast4).toBeNull()
  })
  it('Section 1 refuses without her last name', () => expect(refusedOn({ ...good, lastName: '' })).toBe('lastName'))
  it('Section 1 refuses without her first name', () => expect(refusedOn({ ...good, firstName: ' ' })).toBe('firstName'))
  it('other last names used may be left empty', () => expect(refusedOn({ ...good, otherLastNames: '' })).toBeNull())
  it('Section 1 refuses without her street address', () => expect(refusedOn({ ...good, address: '' })).toBe('address'))
  it('Section 1 refuses without her city', () => expect(refusedOn({ ...good, city: '' })).toBe('city'))
  it('Section 1 refuses a state that is not a two-letter code', () => expect(refusedOn({ ...good, state: 'Texas' })).toBe('state'))
  it('Section 1 refuses a ZIP code that is not five digits', () => expect(refusedOn({ ...good, zip: '752' })).toBe('zip'))
  it('Section 1 refuses when she has not chosen which of the four she is', () => expect(refusedOn({ ...good, status: '' })).toBe('status'))
  it('a permanent resident gives her USCIS number, and only its last four are kept', () => {
    expect(refusedOn({ ...good, status: 'PERMANENT_RESIDENT' })).toBe('uscisNumber')
    const r = section1Body({ ...good, status: 'PERMANENT_RESIDENT', uscisNumber: 'A123456789' }, today)
    expect(r.ok && r.data.uscisLast4).toBe('6789')
  })
  it('a noncitizen authorized to work gives the date her authorization ends, or N/A, and never a past date', () => {
    const b = { ...good, status: 'AUTHORIZED_ALIEN', uscisNumber: '123456789' }
    expect(refusedOn({ ...b, workUntil: '' })).toBe('workUntil')
    expect(refusedOn({ ...b, workUntil: '2020-01-01' })).toBe('workUntil')
    expect(refusedOn({ ...b, workUntil: 'N/A' })).toBeNull()
    expect(refusedOn({ ...b, workUntil: '2028-05-01' })).toBeNull()
  })
  it('Section 1 refuses a signature that is not the name above', () => expect(refusedOn({ ...good, signature: 'Someone Else' })).toBe('signature'))
  it('Section 1 refuses without the attestation ticked', () => expect(refusedOn({ ...good, attest: false })).toBe('attest'))
  it('Section 1 is closed to her once the employer has completed Section 2', () => {
    expect(maySubmitSection1({ section2CompletedAt: new Date() }).ok).toBe(false)
    expect(maySubmitSection1(null).ok).toBe(true)
  })
  it('Section 1 never asks a date of birth, a social security number or anything of the employer’s Section 2', () => {
    const labels = SECTION1_FIELDS.map((f) => f.label).join(' ')
    expect(labels).not.toMatch(/birth|social security|SSN|Section 2|employer/i)
  })
  it('background consent needs her own name as signature and the box ticked', () => {
    expect(consentBody({ signature: '', consent: true }, 'Priya Rao')).toMatchObject({ ok: false, field: 'signature' })
    expect(consentBody({ signature: 'Pat Lee', consent: true }, 'Priya Rao')).toMatchObject({ ok: false, field: 'signature' })
    expect(consentBody({ signature: 'Priya Rao', consent: false }, 'Priya Rao')).toMatchObject({ ok: false, field: 'consent' })
    expect(consentBody({ signature: 'priya rao', consent: true }, 'Priya Rao')).toMatchObject({ ok: true })
  })
  it('consent is read from the background-check row and is never a verdict', () => {
    expect(consentOf([{ result: { outcome: 'CLEAR' } }])).toBeNull()
    expect(consentOf([{ result: { consent: { at: '2026-12-11T00:00:00Z', signedName: 'Priya Rao' } } }])?.signedName).toBe('Priya Rao')
    const route = src('src/app/api/me/onboarding/documents/route.ts')
    expect(route).not.toMatch(/hrDecision:|provider:|status: 'CLEAR'/)
  })
  it('the badges read done or missing for Section 1 and consent', () => {
    expect(docBadges({ section1CompletedAt: null, consentAt: null }).i9.label).toBe('I-9 Section 1 missing')
    expect(docBadges({ section1CompletedAt: new Date(), consentAt: new Date() }).consent.label).toBe('Background consent given')
  })
  it('the firm’s card shows her document badges only after her yes to its onboarding', () => {
    expect(docsOnCard('ASKED', { section1CompletedAt: new Date(), consentAt: null })).toBeNull()
    expect(docsOnCard('ACCEPTED', { section1CompletedAt: new Date(), consentAt: null })).toMatchObject({ i9Done: true, consentDone: false })
  })
  it('her Section 1 submission sets the date the 207 start gate reads', () => {
    expect(src('src/app/api/me/onboarding/documents/route.ts')).toMatch(/section1CompletedAt: now/)
    expect(src('src/app/api/contracts/[id]/activate/start-facts.ts')).toMatch(/section1CompletedAt/)
  })
})

describe('every question her documents route asks, her screen has a field for', () => {
  const screen = src('src/app/dashboard/my-page/documents-panel.tsx')
  for (const f of SECTION1_FIELDS) {
    it(`the Section 1 form offers "${f.label}"`, () => expect(screen).toMatch(new RegExp(`'${f.key}'`)))
  }
  for (const f of CONSENT_FIELDS) {
    it(`the consent form offers "${f.label}"`, () => expect(screen).toMatch(new RegExp(`'${f.key}'`)))
  }
  it('the screen posts both kinds the route takes, and links to upload a paper', () => {
    expect(screen).toMatch(/kind: 'I9_SECTION1'/)
    expect(screen).toMatch(/kind: 'BGC_CONSENT'/)
    expect(screen).toMatch(/Upload a paper/)
  })
})
