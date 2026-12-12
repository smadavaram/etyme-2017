import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  candidateProfileHref, profileFromSubmission, PROFILE_KEPT_BY_SUPPLIER_SAYS,
} from '@/lib/candidate-onboarding/profile-from-submission'
import {
  confirmedBody, parseReading, READ_FIELDS, READ_FIELD_LABELS, READING_BADGE,
} from '@/lib/candidate-onboarding/resume-reading'

const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

describe('decision 211 addition 2 item 3: every submission links to the one candidate profile', () => {
  it('the firm that put her forward opens her one candidate record from the submission', () => {
    expect(profileFromSubmission({ personId: 'p1', fromCompanyId: 'tec' }, 'tec')).toEqual({ href: '/dashboard/consultants?person=p1' })
  })
  it('the firm she was sent to is told who keeps her profile, and gets no link into another firm’s record', () => {
    expect(profileFromSubmission({ personId: 'p1', fromCompanyId: 'tec' }, 'client')).toEqual({ says: PROFILE_KEPT_BY_SUPPLIER_SAYS })
  })
  it('a reader with no company gets no link', () => {
    expect('href' in profileFromSubmission({ personId: 'p1', fromCompanyId: 'tec' }, null)).toBe(false)
  })
  it('the profile address carries the person safely', () => {
    expect(candidateProfileHref('a b')).toBe('/dashboard/consultants?person=a%20b')
  })
  it('every row on the submissions list has a Profile link to its submission page', () => {
    const page = src('src/app/dashboard/submissions/page.tsx')
    expect(page).toMatch(/href=\{`\/dashboard\/submissions\/\$\{row\.id\}`( as Route)?\}[\s\S]{0,200}Profile/)
  })
  it('the submission page reads its one route and offers Open profile from the route’s link', () => {
    const page = src('src/app/dashboard/submissions/[id]/page.tsx')
    expect(page).toContain('fetch(`/api/submissions/${id}`)')
    expect(page).toContain('Open profile')
    expect(src('src/app/api/submissions/[id]/route.ts')).toContain('profileFromSubmission(')
  })
  it('the Candidates page opens the record named by ?person=', () => {
    expect(src('src/app/dashboard/consultants/page.tsx')).toContain("searchParams.get('person')")
  })
})

describe('decision 211 addition 2 item 2: what was read is confirmed on a card before it is written', () => {
  it('the title is read from the model’s answer', () => {
    expect(parseReading('{"headline":" Java developer "}').headline).toBe('Java developer')
  })
  it('the location is read from the model’s answer', () => {
    expect(parseReading('{"location":"Dallas, Texas"}').location).toBe('Dallas, Texas')
  })
  it('the skills are read as a list, each kept once and keeping its spaces', () => {
    expect(parseReading('{"skills":["Spring Boot","Spring Boot"," SQL ",3]}').skills).toEqual(['Spring Boot', 'SQL'])
  })
  it('an answer that is not the shape asked for proposes nothing', () => {
    expect(parseReading('I could not read it')).toEqual({})
    expect(parseReading('{"rate": 90, "ssn": "x"}')).toEqual({})
  })
  // Decision 212 (2026-12-11) adds search terms, NAICS codes and industries
  // served to the reading; the list stays exact, so nothing else is proposed.
  it('only the three profile lines and decision 212’s three may be proposed, each with its screen label', () => {
    expect([...READ_FIELDS]).toEqual(['headline', 'location', 'skills', 'searchTerms', 'naicsCodes', 'industriesServed'])
    expect(READ_FIELD_LABELS).toEqual({
      headline: 'Title', location: 'Location', skills: 'Skills',
      searchTerms: 'Search terms', naicsCodes: 'NAICS code', industriesServed: 'Industries served',
    })
  })
  it('nothing is saved unless a person ticked at least one line', () => {
    expect(confirmedBody({ confirmed: {} }).ok).toBe(false)
    expect(confirmedBody(null).ok).toBe(false)
  })
  it('only the ticked lines are written, in the proposal’s shape', () => {
    const c = confirmedBody({ confirmed: { headline: 'Java developer', rate: 99 } })
    expect(c).toEqual({ ok: true, data: { headline: 'Java developer' } })
  })
  it('with no keys the card badge says the reading is waiting', () => {
    expect(READING_BADGE.WAITING).toMatch(/waiting/i)
    expect(READING_BADGE.ASK_HER).toMatch(/her yes/i)
  })
})

describe('decision 211 item 2: every question the reading route asks, its screen has a field for', () => {
  const route = src('src/app/api/consultants/[id]/resume-reading/route.ts')
  const record = src('src/app/dashboard/consultants/page.tsx')
  it('the record reads the résumé from the route and saves only the confirmed lines to it', () => {
    expect(record).toContain('/resume-reading`, { method: \'POST\' }')
    expect(record).toContain("method: 'PATCH'")
    expect(record).toContain('JSON.stringify({ confirmed })')
    expect(route).toContain('confirmedBody(')
  })
  it('the route asks her yes, the company switch and the keys before any model is called', () => {
    expect(route.indexOf('mayReadResume(')).toBeLessThan(route.indexOf('callModel('))
    expect(route).toContain('resumeReadYesAt')
    expect(route).toContain('modelOnFor(')
    expect(route).toContain('modelSetUpHere(')
  })
  it('her page offers her own yes, and turning it off, by the field her route reads', () => {
    expect(src('src/app/dashboard/my-page/onboarding-panel.tsx')).toContain('resumeReadYes: !data.resumeReadYes')
    expect(src('src/app/api/me/onboarding/route.ts')).toContain("typeof body.resumeReadYes === 'boolean'")
  })
})
