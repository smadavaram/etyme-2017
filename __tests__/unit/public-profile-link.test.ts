import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  publicLinkState, publicLinkPath, mayAskPublic, herYesToPublic, herNoToPublic, publicLinkOnCard,
  publicProfileOf, PUBLIC_LINK_BADGE, PUBLIC_PROFILE_FORBIDDEN,
} from '@/lib/public-profile-link'
import { sectionsShown } from '@/lib/public-site/three-doors'

/** Decision 211 addition 3, read with decision 170: the public profile link. */

const day = new Date('2026-12-11T10:00:00Z')
const none = { showSkillsAt: null, showCompletionsAt: null, showPlacementsAt: null, showEducationAt: null, showCertificationsAt: null }
const src = (f: string) => readFileSync(join(process.cwd(), f), 'utf8')

describe('the badge on the firm’s candidate card', () => {
  it('a profile nobody asked about reads Private', () => {
    expect(publicLinkState({ slug: null, pageLiveAt: null, publicAskedAt: null })).toBe('PRIVATE')
    expect(PUBLIC_LINK_BADGE.PRIVATE.label).toBe('Private')
  })
  it('a profile the firm asked about reads Asked, waiting for her yes', () => {
    expect(publicLinkState({ slug: 'anu', pageLiveAt: null, publicAskedAt: day })).toBe('ASKED')
    expect(PUBLIC_LINK_BADGE.ASKED.label).toBe('Asked, waiting for her yes')
  })
  it('a profile with an address and her switch on reads Public, with its /c link', () => {
    const f = { slug: 'anu', pageLiveAt: day, publicAskedAt: null }
    expect(publicLinkState(f)).toBe('PUBLIC')
    expect(publicLinkPath(f)).toBe('/c/anu')
  })
  it('a switch on with no address is not public and carries no link', () => {
    const f = { slug: null, pageLiveAt: day, publicAskedAt: null }
    expect(publicLinkState(f)).toBe('PRIVATE')
    expect(publicLinkPath(f)).toBeNull()
  })
  it('before her yes on a record whose words are not the firm’s, the card reads only the firm’s own ask', () => {
    const p = { slug: 'anu', pageLiveAt: day, publicAskedAt: day, publicAskedByCompanyId: 'other' }
    expect(publicLinkOnCard(p, true, 'mine')).toEqual({ state: 'PRIVATE', badge: 'Private', url: null, canAsk: false })
    expect(publicLinkOnCard(p, false, 'mine').canAsk).toBe(true)
    expect(publicLinkOnCard({ ...p, publicAskedByCompanyId: 'mine' }, true, 'mine').state).toBe('ASKED')
    expect(publicLinkOnCard(p, false, 'mine').url).toBe('/c/anu')
  })
})

describe('the firm asks; it never turns the link on', () => {
  it('a private profile may be asked about', () => {
    expect(mayAskPublic({ slug: null, pageLiveAt: null, publicAskedAt: null }, 'Anu')).toEqual({ ok: true })
  })
  it('a profile already asked about is refused in a sentence, so she is not asked twice', () => {
    expect(mayAskPublic({ slug: null, pageLiveAt: null, publicAskedAt: day }, 'Anu')).toEqual({ ok: false, says: 'Anu was asked already. It waits on her yes.' })
  })
  it('a public profile is refused in a sentence', () => {
    expect(mayAskPublic({ slug: 'a', pageLiveAt: day, publicAskedAt: null }, 'Anu')).toMatchObject({ ok: false })
  })
  it('the ask route writes the ask and never writes pageLiveAt', () => {
    const r = src('src/app/api/consultants/[id]/public-link/route.ts')
    expect(r).toMatch(/publicAskedAt: now/)
    expect(r).not.toMatch(/pageLiveAt:\s*(now|new Date)/)
  })
  it('only her own session answers: the answer route reads the session, never a firm’s seat', () => {
    const r = src('src/app/api/me/public-profile/route.ts')
    expect(r).toMatch(/getSessionEmail/)
    expect(r).not.toMatch(/getCallerContext/)
  })
})

describe('her one-tap yes, and her no', () => {
  it('her yes turns the page on, keeps her address, and closes the ask', () => {
    const d = herYesToPublic({ ...none, slug: 'anu' }, 'ignored', day)
    expect(d).toMatchObject({ pageLiveAt: day, publicAskedAt: null, publicAskedByCompanyId: null })
    expect(d.slug).toBeUndefined()
  })
  it('her yes gives her an address where she had none', () => {
    expect(herYesToPublic({ ...none, slug: null }, 'anudeep-k-panchireddy', day).slug).toBe('anudeep-k-panchireddy')
  })
  it('her yes shows title, skills, experience, education and certifications, and courses stay as she set them', () => {
    const d = herYesToPublic({ ...none, slug: 'a' }, 'a', day)
    const shown = sectionsShown({ ...none, ...(d as object), pageLiveAt: day } as never)
    expect(shown).toEqual(['skills', 'placements', 'education', 'certifications'])
  })
  it('her yes keeps the day she first said yes to a section', () => {
    const earlier = new Date('2026-12-07T00:00:00Z')
    expect(herYesToPublic({ ...none, showSkillsAt: earlier, slug: 'a' }, 'a', day).showSkillsAt).toEqual(earlier)
  })
  it('her no turns the page off and closes the ask', () => {
    expect(herNoToPublic()).toEqual({ pageLiveAt: null, publicAskedAt: null, publicAskedByCompanyId: null })
  })
})

describe('the public page shows the interview profile and nothing else', () => {
  const full = {
    name: 'Anudeep K. Panchireddy',
    headline: 'Java Developer',
    skills: ['Java', 'Spring Boot'],
    education: [{ qualification: 'B.Tech', fieldOfStudy: 'Computer Science', institution: 'JNTU', year: 2015, quote: 'B.Tech CS, JNTU 2015, anu@example.com' }],
    certifications: [{ name: 'AWS Solutions Architect', standing: 'Self-reported' as const }, { name: ' AWS Solutions Architect ', standing: 'Self-reported' as const }],
    rate: '$85/hr',
    phone: '+1 555 0100',
    email: 'anu@example.com',
    workAuth: 'H-1B',
    notes: 'Prefers remote; strong on interviews',
  }
  const out = publicProfileOf(full)
  const text = JSON.stringify(out)

  it('it shows her name', () => expect(out.name).toBe('Anudeep K. Panchireddy'))
  it('it shows her title', () => expect(out.title).toBe('Java Developer'))
  it('it shows her skills', () => expect(out.skills).toEqual(['Java', 'Spring Boot']))
  it('it shows her education as a line, without the résumé quote it came from', () => {
    expect(out.education).toEqual(['B.Tech in Computer Science, JNTU, 2015'])
  })
  it('it shows each certification once', () => expect(out.certifications).toEqual([{ name: 'AWS Solutions Architect', standing: 'Self-reported' }]))
  it('it never shows a rate', () => { expect(text).not.toContain('$85'); expect(text).not.toMatch(/\/hr/) })
  it('it never shows her phone', () => expect(text).not.toContain('555 0100'))
  it('it never shows her email', () => expect(text).not.toContain('@'))
  it('it never shows her work authorization', () => expect(text).not.toContain('H-1B'))
  it('it never shows the firm’s notes', () => expect(text).not.toContain('Prefers remote'))
  it('the forbidden list names rate, phone, email, work authorization and notes', () => {
    expect([...PUBLIC_PROFILE_FORBIDDEN]).toEqual(['rate', 'phone', 'email', 'workAuth', 'notes'])
    for (const k of PUBLIC_PROFILE_FORBIDDEN) expect(Object.keys(out)).not.toContain(k)
  })
  it('education the résumé was never read for shows no lines', () => {
    expect(publicProfileOf({ ...full, education: null }).education).toEqual([])
  })
  it('the /c page reads education and certifications only through the allow-list, and draws both sections', () => {
    expect(src('src/lib/public-site/three-doors-db.ts')).toMatch(/publicProfileOf\(/)
    const page = src('src/app/c/[slug]/page.tsx')
    expect(page).toMatch(/title="Education"/)
    expect(page).toMatch(/title="Certifications"/)
    expect(page).toMatch(/title="Experience"/)
    expect(page).not.toMatch(/workAuth|phone|primaryEmail|rateFloor|firmNotes/)
  })
})

describe('every question a route asks, its screen has a field for (screen to route)', () => {
  it('her answer route refuses without yes, and her panel sends yes on both buttons', () => {
    expect(src('src/app/api/me/public-profile/route.ts')).toMatch(/field: 'yes'/)
    const panel = src('src/app/dashboard/my-page/public-profile-panel.tsx')
    expect(panel).toMatch(/JSON\.stringify\(\{ yes \}\)/)
    expect(panel).toMatch(/answer\(true\)/)
    expect(panel).toMatch(/answer\(false\)/)
    expect(panel).toMatch(/'\/api\/me\/public-profile'/)
  })
  it('the record’s Ask to make public button calls the ask route, which asks for no field', () => {
    const page = src('src/app/dashboard/consultants/page.tsx')
    expect(page).toMatch(/\/api\/consultants\/\$\{consultant\.id\}\/public-link/)
    expect(page).toMatch(/Ask to make public/)
    expect(page).toMatch(/Copy link/)
    expect(src('src/app/api/consultants/[id]/public-link/route.ts')).not.toMatch(/request\.json\(/)
  })
  it('the firm’s list carries the badge from the route', () => {
    expect(src('src/app/api/consultants/route.ts')).toMatch(/publicLink: publicLinkOnCard\(/)
    expect(src('src/app/dashboard/consultants/page.tsx')).toMatch(/label: 'Public link'/)
  })
})
