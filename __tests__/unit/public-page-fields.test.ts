import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { publicPageOf, PUBLIC_PAGE_FIELDS, type PublicPageInput } from '@/lib/public-profile-link'

/**
 * The public candidate profile carries the six safe fields only (Pax,
 * 2026-12-13): name, title, skills, experience, education, certifications.
 * One test per field, then what never reaches it, then the firm's screen.
 */

const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const ALL = ['skills', 'placements', 'education', 'certifications', 'completions']

// A full record, with a value in every place a leak could come from.
const full = {
  portfolio: {
    name: 'Avery Example',
    headline: 'Java Developer',
    intro: 'Call me on 555 010 7788 any evening.',
    location: 'Lakeview Heights',
    availability: 'Available now',
    skills: [{ skill: 'java', years: 6 }],
    engagements: [{ role: 'Backend engineer', skills: ['java'], lasted: '2 years', sector: 'Healthcare', location: 'Lakeview Heights', current: false }],
    training: [{ title: 'Spring basics', when: 'May 2026' }],
    verified: ['Background check'],
    totalYears: 6,
  },
  photoUrl: 'https://example.invalid/me.jpg',
  completions: [{ title: 'Spring basics' }],
  shown: ALL,
  education: ['BSc in Computing, Example University, 2015'],
  certifications: [{ name: 'Cloud Practitioner', standing: 'Verified' as const }],
  rate: 9_700, phone: '+1 555 010 7788', email: 'avery@example.invalid', workAuth: 'H-1B', notes: 'Prefers remote',
}
const out = publicPageOf(full as unknown as PublicPageInput)
const text = JSON.stringify(out)

describe('the six safe fields, one by one', () => {
  it('name', () => expect(out.name).toBe('Avery Example'))
  it('title', () => expect(out.title).toBe('Java Developer'))
  it('a blank title reads as none', () => expect(publicPageOf({ ...full, portfolio: { ...full.portfolio, headline: '  ' } }).title).toBeNull())
  it('skills, with years', () => expect(out.skills).toEqual([{ skill: 'java', years: 6 }]))
  it('experience, by sector, with total years', () => {
    expect(out.experience).toEqual({ totalYears: 6, engagements: [{ role: 'Backend engineer', lasted: '2 years', current: false, sector: 'Healthcare', skills: ['java'] }] })
  })
  it('education', () => expect(out.education).toEqual(['BSc in Computing, Example University, 2015']))
  it('certifications, each with its standing', () => expect(out.certifications).toEqual([{ name: 'Cloud Practitioner', standing: 'Verified' }]))
  it('nothing else: exactly the six keys', () => expect(Object.keys(out).sort()).toEqual([...PUBLIC_PAGE_FIELDS].sort()))
})

describe('never on the public page', () => {
  it('no rate', () => expect(text).not.toMatch(/9700|rate/i))
  it('no phone', () => expect(text).not.toContain('555 010 7788'))
  it('no email', () => expect(text).not.toContain('@example.invalid'))
  it('no work authorization', () => expect(text).not.toContain('H-1B'))
  it('no notes', () => expect(text).not.toContain('Prefers remote'))
  it('not her free-text intro', () => expect(text).not.toContain('Call me'))
  it('not her location, not where the work was done', () => expect(text).not.toContain('Lakeview'))
  it('not her availability', () => expect(text).not.toContain('Available now'))
  it('not her photo', () => expect(text).not.toContain('me.jpg'))
  it('not the separate course list, nor which checks she passed', () => {
    expect(text).not.toContain('Spring basics')
    expect(text).not.toContain('Background check')
  })
})

describe('a section shows only while she shows it (decision 170)', () => {
  const none = publicPageOf({ ...full, shown: [] })
  it('with every section off, only her name and title remain', () => {
    expect(none).toEqual({ name: 'Avery Example', title: 'Java Developer', skills: null, experience: null, education: null, certifications: null })
  })
  it('each section is its own switch', () => {
    expect(publicPageOf({ ...full, shown: ['skills'] }).skills).not.toBeNull()
    expect(publicPageOf({ ...full, shown: ['skills'] }).experience).toBeNull()
    expect(publicPageOf({ ...full, shown: ['placements'] }).experience).not.toBeNull()
    expect(publicPageOf({ ...full, shown: ['education'] }).education).not.toBeNull()
    expect(publicPageOf({ ...full, shown: ['certifications'] }).certifications).not.toBeNull()
  })
})

describe('the page and its data address both go through the six fields', () => {
  const page = src('src/app/c/[slug]/page.tsx')
  const api = src('src/app/api/c/[slug]/route.ts')
  it('the page draws from publicPageOf only, and never her intro, location, availability or photo', () => {
    expect(page).toMatch(/publicPageOf\(r\)/)
    expect(page).not.toMatch(/\.intro\b|\.location\b|\.availability\b|photoUrl|\.completions\b/)
  })
  it('the data address sends publicPageOf and nothing else', () => {
    expect(api).toMatch(/data: publicPageOf\(r\)/)
    expect(api).not.toMatch(/\.intro\b|\.location\b|\.availability\b|photoUrl|\.completions\b/)
  })
  it('both are read fresh on every request, so a withdrawn yes is never served from a cache', () => {
    expect(page).toMatch(/export const dynamic = 'force-dynamic'/)
    expect(api).toMatch(/export const dynamic = 'force-dynamic'/)
    expect(api).toMatch(/'Cache-Control': 'no-store'/)
  })
  it('the page title in search results carries no intro or availability', () => {
    expect(page).not.toMatch(/description:/)
  })
})

describe('the firm’s profile screen: the link and Copy link only with her yes', () => {
  const screen = src('src/app/dashboard/consultants/page.tsx')
  it('the link and Copy link are drawn only while the link is public', () => {
    expect(screen).toMatch(/link\.state === 'PUBLIC' && link\.url && \(/)
    expect(screen).toMatch(/onClick=\{copy\}>Copy link</)
  })
  it('the row sits on the candidate’s record', () => expect(screen).toMatch(/<PublicLinkRow consultant=\{consultant\}/))
})
