import { describe, it, expect } from 'vitest'
import {
  CLIENT_FIELDS, NEVER_TO_CLIENT, profileForClient, consentStands, clientAddress, clientEmail,
  experienceSays, certificationSays, NO_CONSENT_SAYS,
} from '@/lib/candidate-to-client'

/**
 * Duet package 2 (decisions 214 and 215): what a client off Etyme reads
 * about a candidate, and the email that carries the private link.
 */

const record = {
  name: 'Avery Lindqvist',
  headline: 'Senior data engineer',
  skills: ['SQL', ' Spark ', ''],
  experience: [{ title: 'Data engineer', company: 'Brackenmoor Freight', from: '2019', to: '2023' }, { company: 'no title' }],
  education: [{ quote: 'BS Computer Science, State University, 2015', institution: 'State University', qualification: 'BS', fieldOfStudy: 'Computer Science', year: 2015 }],
  certifications: [{ name: 'Cloud Architect', issuer: 'Cloud Guild', year: 2022 }, { issuer: 'no name' }],
  // On her record, never for a client:
  rate: 9500, phone: '555-0100', email: 'avery@example.test', workAuthorization: 'H1B', notes: 'asks for remote',
}

describe('the profile a client off Etyme reads', () => {
  const p = profileForClient(record)

  it('holds the six NDA-safe fields and nothing else', () => {
    expect(Object.keys(p)).toEqual(['name', 'title', 'skills', 'experience', 'education', 'certifications'])
    expect([...CLIENT_FIELDS]).toEqual(Object.keys(p))
    for (const never of NEVER_TO_CLIENT) expect(JSON.stringify(p)).not.toContain(String((record as Record<string, unknown>)[never]))
  })

  it('reads each field into lines a person can read', () => {
    expect(p.title).toBe('Senior data engineer')
    expect(p.skills).toEqual(['SQL', 'Spark'])
    expect(p.experience.map(experienceSays)).toEqual(['Data engineer, at Brackenmoor Freight, 2019 to 2023'])
    expect(p.education).toEqual(['BS in Computer Science, State University, 2015'])
    expect(p.certifications.map(certificationSays)).toEqual(['Cloud Architect, Cloud Guild, 2022'])
  })

  it('shows empty sections, not a fault, when her record holds none', () => {
    const empty = profileForClient({ name: 'A', headline: null, skills: [], experience: null, education: null, certifications: 'x' })
    expect(empty).toEqual({ name: 'A', title: null, skills: [], experience: [], education: [], certifications: [] })
  })
})

describe('her yes comes first', () => {
  const now = new Date('2026-12-12T00:00:00Z')
  const later = new Date('2026-12-20T00:00:00Z')
  it('stands only when she said yes, it is held or asked, not ended and not run out', () => {
    expect(consentStands({ consentedAt: now, endedAt: null, expiresAt: later, state: 'HELD' }, now)).toBe(true)
    expect(consentStands({ consentedAt: now, endedAt: null, expiresAt: later, state: 'REQUESTED' }, now)).toBe(true)
    expect(consentStands({ consentedAt: null, endedAt: null, expiresAt: later, state: 'HELD' }, now)).toBe(false)
    expect(consentStands({ consentedAt: now, endedAt: now, expiresAt: later, state: 'HELD' }, now)).toBe(false)
    expect(consentStands({ consentedAt: now, endedAt: null, expiresAt: now, state: 'HELD' }, now)).toBe(false)
    expect(consentStands({ consentedAt: now, endedAt: null, expiresAt: later, state: 'DECLINED' }, now)).toBe(false)
    expect(consentStands(null, now)).toBe(false)
  })
  it('says plainly that nothing was sent', () => {
    expect(NO_CONSENT_SAYS('Avery Lindqvist', 'Harbor Clinic')).toBe('Avery Lindqvist has not said yes to being put forward to Harbor Clinic, or that yes has run out. Ask them first; nothing was sent.')
  })
})

describe('the email', () => {
  const words = { candidateName: 'Avery Lindqvist', jobTitle: 'Data engineer', firmName: 'Tellisford Solutions', senderName: 'Morgan Pell', expiresAt: new Date('2026-12-26T12:00:00Z') }

  it('carries the private link, its end date and who represents her, and no rate', () => {
    const m = clientEmail({ ...words, link: 'https://app.etyme.test/shared/abc' })
    expect(m.subject).toBe('Avery Lindqvist for Data engineer, from Tellisford Solutions')
    expect(m.text).toContain('https://app.etyme.test/shared/abc')
    expect(m.text).toContain('The link works until December 26, 2026.')
    expect(m.text).toContain('Please do not forward it.')
    expect(m.text).toContain('is represented to you by Tellisford Solutions for this role')
    expect(m.text).not.toMatch(/\$|per hour|\/hr/)
  })

  it('says in the draft where the link will go before it is made', () => {
    expect(clientEmail({ ...words, link: null }).text).toContain('[a private link, made when you press Send]')
  })

  it('takes one address and refuses anything else', () => {
    expect(clientAddress(' Hiring@Harbor.Example ')).toBe('hiring@harbor.example')
    expect(clientAddress('a@b.c, d@e.f')).toBeNull()
    expect(clientAddress('Name <a@b.c>')).toBeNull()
    expect(clientAddress('')).toBeNull()
    expect(clientAddress(7)).toBeNull()
  })
})
