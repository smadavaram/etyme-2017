import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { sectionsShown, SECTION_CONSENT_FROM } from '@/lib/public-site/three-doors'
import * as link from '@/lib/public-profile-link'
import { publicCertifications } from '@/lib/public-profile-link'
import { factsOfAsk, herOnboarding, onboardingOnCard } from '@/lib/candidate-onboarding/onboarding-request'
import { firmStanding, beforeHerYesSays } from '@/app/api/consultants/[id]/firm-door'

/**
 * Decision 211, the independent review of the built package. Each sentence
 * is a defect the review confirmed, written to fail before its fix.
 */

const root = process.cwd()
const src = (p: string) => readFileSync(join(root, p), 'utf8')
const day = new Date('2026-12-11T10:00:00Z')
const none = { showSkillsAt: null, showCompletionsAt: null, showPlacementsAt: null, showEducationAt: null, showCertificationsAt: null }

describe('her public page shows nothing she did not say yes to', () => {
  it('a page turned on before section consent keeps its three old sections, and never gains education or certifications without her yes', () => {
    const before = new Date(SECTION_CONSENT_FROM.getTime() - 86_400_000)
    expect(sectionsShown({ ...none, pageLiveAt: before })).toEqual(['skills', 'completions', 'placements'])
  })
  it('her first change on such a page stamps only the three old sections, so education stays private', () => {
    expect(src('src/app/api/me/page-sections/route.ts')).toMatch(/shown\.includes\(s\)/)
    const before = new Date(SECTION_CONSENT_FROM.getTime() - 86_400_000)
    expect(sectionsShown({ ...none, pageLiveAt: before })).not.toContain('education')
    expect(sectionsShown({ ...none, pageLiveAt: before })).not.toContain('certifications')
  })
})

describe('her public certifications are hers, never the name of a paper on file', () => {
  it('a certification Etyme issued her and one she typed both show, each once', () => {
    expect(publicCertifications({ issued: ['Data Engineering'], typedByHer: [{ name: 'AWS Solutions Architect' }, { name: ' Data Engineering ' }] }))
      .toEqual([{ name: 'Data Engineering', standing: 'Verified' }, { name: 'AWS Solutions Architect', standing: 'Self-reported' }])
  })
  it('a list she never typed adds nothing', () => {
    expect(publicCertifications({ issued: [], typedByHer: null })).toEqual([])
  })
  it('no paper’s name is read for the public page: a naturalization certificate or a driver’s license never shows', () => {
    expect((link as Record<string, unknown>).isCertificationPaper).toBeUndefined()
    const reader = src('src/lib/public-site/three-doors-db.ts')
    expect(reader).not.toMatch(/docInstance/)
    expect(reader).toMatch(/publicCertifications\(/)
  })
})

describe('a firm that does not know her, or that she has not answered, gets no further', () => {
  it('a firm with no seat for her and no listing is a stranger', () => {
    expect(firmStanding({ seatHere: false, hasLiveListing: false, onlyTyped: false })).toBe('STRANGER')
  })
  it('a firm whose bench invitation she has not answered stands before her yes', () => {
    expect(firmStanding({ seatHere: false, hasLiveListing: true, onlyTyped: true })).toBe('BEFORE_HER_YES')
  })
  it('a firm that employs her, or that she said yes to, knows her', () => {
    expect(firmStanding({ seatHere: true, hasLiveListing: false, onlyTyped: false })).toBe('KNOWS_HER')
    expect(firmStanding({ seatHere: false, hasLiveListing: true, onlyTyped: false })).toBe('KNOWS_HER')
  })
  it('the sentence before her yes names her as the firm typed her and says nothing about her record', () => {
    const says = beforeHerYesSays('P. Rao', 'Tellisford')
    expect(says).toMatch(/P\. Rao/)
    expect(says).toMatch(/Tellisford/)
    expect(says).not.toMatch(/public|asked already|résumé/i)
  })
  for (const route of ['public-link', 'onboarding', 'resume-reading']) {
    it(`the ${route} route goes through the one firm door and answers a stranger as a record that does not exist`, () => {
      const r = src(`src/app/api/consultants/[id]/${route}/route.ts`)
      expect(r).toMatch(/firmDoor\(/)
      expect(r).not.toMatch(/is not one of/)
    })
  }
  it('the firm door logs a stranger’s try before it answers, and never sends her name', () => {
    const d = src('src/app/api/consultants/[id]/firm-door.ts')
    expect(d).toMatch(/await recordRefusal\(/)
    expect(d).toMatch(/firmReadsAt\(/)
    expect(d).toMatch(/status: 404/)
  })
  it('asking her to go public and reading her résumé are refused before her yes, whatever her page or another firm’s ask says', () => {
    for (const route of ['public-link', 'resume-reading']) {
      const r = src(`src/app/api/consultants/[id]/${route}/route.ts`)
      expect(r).toMatch(/BEFORE_HER_YES/)
    }
    const r = src('src/app/api/consultants/[id]/public-link/route.ts')
    expect(r.indexOf('BEFORE_HER_YES')).toBeLessThan(r.indexOf('mayAskPublic('))
  })
})

describe('what a firm confirms from a reading never rewrites her own record', () => {
  const r = src('src/app/api/consultants/[id]/resume-reading/route.ts')
  const patch = r.slice(r.indexOf('export const PATCH'))
  it('saving the confirmed lines asks for her yes again, so a yes she took back stops the write', () => {
    expect(patch).toMatch(/resumeReadYesAt/)
  })
  it('saving goes where a firm’s edit goes: her record only while it is the firm’s to keep, else the firm’s own listing', () => {
    expect(patch).toMatch(/profileEditPlan\(/)
    expect(patch).toMatch(/firmViewPatch\(/)
    expect(patch).toMatch(/plan\.profile/)
    expect(patch).toMatch(/plan\.listing/)
  })
  it('a refused save is logged before it is answered', () => {
    expect(patch).toMatch(/await recordRefusal\(/)
  })
})

describe('each firm’s onboarding ask is its own, and a second firm never wipes the first', () => {
  const a = { companyId: 'firm-a', askedAt: day, acceptedAt: day }
  const b = { companyId: 'firm-b', askedAt: new Date(day.getTime() + 60_000), acceptedAt: null }
  it('after she accepted the first firm, a second firm’s ask leaves the first firm reading accepted', () => {
    const asks = [a, b]
    expect(onboardingOnCard(factsOfAsk(asks.find((x) => x.companyId === 'firm-a')), 'firm-a').state).toBe('ACCEPTED')
    expect(onboardingOnCard(factsOfAsk(asks.find((x) => x.companyId === 'firm-b')), 'firm-b').state).toBe('ASKED')
  })
  it('a firm with no ask of its own reads Not started', () => {
    expect(onboardingOnCard(factsOfAsk(undefined), 'firm-c').state).toBe('NOT_ASKED')
  })
  it('she is shown the open ask to answer, and keeps her documents open from the one she accepted', () => {
    const hers = herOnboarding([a, b])
    expect(hers.state).toBe('ASKED')
    expect(hers.open?.companyId).toBe('firm-b')
    expect(hers.accepted).toBe(true)
  })
  it('with every ask answered she reads accepted, and with none she reads not asked', () => {
    expect(herOnboarding([a])).toMatchObject({ state: 'ACCEPTED', accepted: true, open: null })
    expect(herOnboarding([])).toMatchObject({ state: 'NOT_ASKED', accepted: false, open: null })
  })
  it('her Accept answers one ask, the oldest still open', () => {
    const older = { companyId: 'firm-c', askedAt: new Date(day.getTime() - 60_000), acceptedAt: null }
    expect(herOnboarding([b, older]).open?.companyId).toBe('firm-c')
  })
  it('the record keeps one ask per firm and person, and the request writes only its own', () => {
    const schema = src('prisma/schema.prisma')
    const model = schema.slice(schema.indexOf('model OnboardingAsk {'))
    expect(model.slice(0, model.indexOf('\n}'))).toMatch(/@@unique\(\[consultantId, companyId\]\)/)
    const route = src('src/app/api/consultants/[id]/onboarding/route.ts')
    expect(route).toMatch(/onboardingAsk\.upsert/)
    expect(route).not.toMatch(/consultantProfile\.update/)
    expect(schema).not.toMatch(/onboardingAskedByCompanyId/)
  })
  it('her page shows her documents once any firm’s onboarding is accepted', () => {
    expect(src('src/app/dashboard/my-page/onboarding-panel.tsx')).toMatch(/data\.accepted && <DocumentsPanel/)
  })
})

describe('one submission is read by the same seats that read the list', () => {
  it('a seat that reads submissions only by an Owner’s grant reads one submission only inside that grant', () => {
    const r = src('src/app/api/submissions/[id]/route.ts')
    expect(r).toMatch(/reachFor\(caller, 'submissions\.read'\)/)
    expect(r).toMatch(/submissionsWhere\(/)
  })
})

describe('a button is drawn only where its route will take it', () => {
  it('before her yes the record offers no Ask to make public, because the route refuses it', () => {
    const screen = src('src/app/dashboard/consultants/page.tsx')
    expect(screen).toMatch(/link\.canAsk !== false/)
    expect(link.publicLinkOnCard({ slug: null, pageLiveAt: null, publicAskedAt: null, publicAskedByCompanyId: null }, true, 'mine').canAsk).toBe(false)
  })
})

describe('the public link carries the interview profile only (decision 211 addition 3)', () => {
  it('the page draws no right-to-work, background-check or drug-screening check: her yes named none of them', () => {
    const page = src('src/app/c/[slug]/page.tsx')
    expect(page).not.toMatch(/p\.verified/)
    expect(page).not.toMatch(/Checks that are current/)
  })
  it('the page’s data address sends no checks either', () => {
    const api = src('src/app/api/c/[slug]/route.ts')
    expect(api).not.toMatch(/verified/)
    expect(api).not.toMatch(/data: portfolio \}/)
  })
  it('the page’s data address sends a section only while she shows it, as the page does', () => {
    // Both read through the six-field reader (Pax, 2026-12-13), which holds the switches.
    const api = src('src/app/api/c/[slug]/route.ts')
    expect(api).toMatch(/resumeOf\(/)
    expect(api).toMatch(/publicPageOf\(r\)/)
    expect(src('src/app/c/[slug]/page.tsx')).toMatch(/publicPageOf\(r\)/)
    const reader = src('src/lib/public-profile-link.ts')
    for (const s of ['skills', 'placements', 'education', 'certifications']) expect(reader).toMatch(new RegExp(`show\\('${s}'\\)`))
  })
})

/**
 * The independent review of Pax's rulings 2 to 5 (2026-12-11). Each
 * sentence is a defect the review confirmed, written to fail before its fix.
 */
describe('ruling 2: a certificate that has expired never reads Verified', () => {
  const issued = [
    { title: 'AI from Zero', expiresAt: null },
    { title: 'Forklift Safety', expiresAt: new Date('2026-12-01T00:00:00Z') },
    { title: 'Data Engineering', expiresAt: new Date('2027-06-01T00:00:00Z') },
  ]
  it('an issued certificate past its expiry date is not counted as issued', () => {
    expect(link.issuedInForce(issued, day)).toEqual(['AI from Zero', 'Data Engineering'])
  })
  it('an expired certificate she also typed herself reads Self-reported, never Verified', () => {
    expect(publicCertifications({ issued: link.issuedInForce(issued, day), typedByHer: [{ name: 'Forklift Safety' }] }))
      .toContainEqual({ name: 'Forklift Safety', standing: 'Self-reported' })
  })
  it('the public page reads each issued certificate with its expiry date', () => {
    const db = src('src/lib/public-site/three-doors-db.ts')
    expect(db).toMatch(/select: \{ title: true, expiresAt: true \}/)
    expect(db).toMatch(/issuedInForce\(certs, new Date\(\)\)/)
  })
})

describe('ruling 3: two clicks at once still send her one notice and one email', () => {
  const route = src('src/app/api/consultants/[id]/public-link/route.ts')
  it('the ask is claimed only where no ask waits and the page is not public', () => {
    expect(link.publicAskClaim('prof_1')).toEqual({ id: 'prof_1', publicAskedAt: null, OR: [{ slug: null }, { pageLiveAt: null }] })
  })
  it('the route claims the ask in one conditional write before it tells her anything', () => {
    expect(route).toMatch(/updateMany\(\{ where: publicAskClaim\(profile\.id\)/)
    expect(route.indexOf('publicAskClaim(profile.id)')).toBeLessThan(route.indexOf('notification.create'))
    expect(route.indexOf('publicAskClaim(profile.id)')).toBeLessThan(route.indexOf('sendEmailNow('))
  })
  it('the click that lost the claim is refused and sends nothing', () => {
    expect(route).toMatch(/claimed\.count === 0/)
  })
  it('where email can leave but she has no address, the screen does not say email is not set up', () => {
    expect(link.publicAskedSays('Priya', 'NO_ADDRESS')).not.toMatch(/not set up/)
    expect(link.publicAskedSays('Priya', 'NO_ADDRESS')).not.toMatch(/emailed/)
    expect(link.publicAskedSays('Priya', 'NO_ADDRESS')).toMatch(/private until her yes/)
  })
})
