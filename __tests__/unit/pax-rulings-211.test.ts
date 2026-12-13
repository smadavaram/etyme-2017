import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { publicCertifications, publicAskedSays, publicProfileLetter } from '@/lib/public-profile-link'
import { jobRequestBody, readJobRequestExtras, sourcePartnerOptions, type JobRequestTyped } from '@/lib/job-request-body'
import { typedOnly } from '@/lib/consultant-portfolio/before-her-yes'

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const schema = read('prisma/schema.prisma')
const publicPage = read('src/app/c/[slug]/page.tsx')
const publicApi = read('src/app/api/c/[slug]/route.ts')
const askRoute = read('src/app/api/consultants/[id]/public-link/route.ts')
const candidates = read('src/app/dashboard/consultants/page.tsx')
const jobPage = read('src/app/dashboard/requirements/page.tsx')
const jobRoute = read('src/app/api/requirements/route.ts')
const listRoute = read('src/app/api/consultants/route.ts')
const editRoute = read('src/app/api/consultants/[id]/route.ts')
const benchAsk = read('src/lib/consultant-portfolio/bench-ask.ts')

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? filesUnder(p) : /\.(ts|tsx)$/.test(f) ? [p] : []
  })
}

// ── Ruling 2: Verified only after a person examined the paper ─────────
describe('ruling 2: a certification reads Verified only when a person examined the paper', () => {
  it('a certification she typed herself reads Self-reported', () => {
    expect(publicCertifications({ issued: [], typedByHer: [{ name: 'AWS Solutions Architect' }] }))
      .toEqual([{ name: 'AWS Solutions Architect', standing: 'Self-reported' }])
  })
  it('a certificate a person confirmed and issued reads Verified', () => {
    expect(publicCertifications({ issued: ['AI from Zero'], typedByHer: [] }))
      .toEqual([{ name: 'AI from Zero', standing: 'Verified' }])
  })
  it('a typed certification with the same name as an issued one is listed once, as Verified', () => {
    expect(publicCertifications({ issued: ['AI from Zero'], typedByHer: [{ name: ' AI from Zero ' }] }))
      .toEqual([{ name: 'AI from Zero', standing: 'Verified' }])
  })
  it('nothing typed and nothing issued is an empty list', () => {
    expect(publicCertifications({ issued: [], typedByHer: null })).toEqual([])
  })
  it('the public page prints each certification\'s standing beside its name', () => {
    expect(publicPage).toMatch(/c\.standing/)
    expect(publicPage).toMatch(/data-cert-standing/)
  })
  it('the public page never says verified on its own words', () => {
    expect(publicPage).not.toMatch(/>\s*Verified\s*</)
  })
  it('the public reader sends each certification with its standing', () => {
    // Through the six-field reader the page uses too (Pax, 2026-12-13).
    expect(publicApi).toMatch(/data: publicPageOf\(r\)/)
    expect(read('src/lib/public-profile-link.ts')).toMatch(/certifications: show\('certifications'\) \? r\.certifications\.map\(\(c\) => \(\{ name: c\.name, standing: c\.standing \}\)\)/)
  })
})

// ── Ruling 3: one email per ask, said only when it left ──────────────
describe('ruling 3: a public-profile ask sends her one email when email can leave', () => {
  it('the screen says she was emailed only when the send returned SENT', () => {
    expect(publicAskedSays('Priya', 'SENT')).toMatch(/emailed/)
    expect(publicAskedSays('Priya', 'NOT_SENT')).not.toMatch(/was emailed/)
    expect(publicAskedSays('Priya', 'NO_MAIL')).not.toMatch(/was emailed/)
  })
  it('a send that did not leave says she sees the ask on her page', () => {
    expect(publicAskedSays('Priya', 'NOT_SENT')).toMatch(/did not leave/)
  })
  it('where email is not set up the sentence says so', () => {
    expect(publicAskedSays('Priya', 'NO_MAIL')).toMatch(/Email is not set up here/)
  })
  it('every answer still says her profile stays private until her yes', () => {
    for (const m of ['SENT', 'NOT_SENT', 'NO_MAIL'] as const) expect(publicAskedSays('Priya', m)).toMatch(/private until her yes/)
  })
  it('the letter greets her by name, names the firm and never names her rate, phone or work authorization as shown', () => {
    const l = publicProfileLetter({ firm: 'Tapin', name: 'Priya', signInUrl: 'https://x.example/login' })
    expect(l.subject).toMatch(/Tapin/)
    expect(l.body).toMatch(/Hello Priya/)
    expect(l.body).toMatch(/Never your rate, phone, email or work authorization/)
  })
  it('the route sends only when mailLeaves() is true, beside the in-app notice', () => {
    expect(askRoute).toMatch(/if \(mailLeaves\(\) && her\?\.primaryEmail\)/)
    expect(askRoute).toMatch(/notification\.create/)
  })
  it('the route reads SENT from the send before it says emailed', () => {
    expect(askRoute).toMatch(/sent\?\.state === 'SENT' \? 'SENT' : 'NOT_SENT'/)
    expect(askRoute).toMatch(/message: publicAskedSays\(name, mail\)/)
  })
  it('no reminder: only the ask route sends the public-profile letter', () => {
    const senders = filesUnder(join(process.cwd(), 'src')).filter((f) => /'public-profile-request'/.test(readFileSync(f, 'utf8')))
    expect(senders.map((f) => f.replace(process.cwd() + '/', ''))).toEqual(['src/app/api/consultants/[id]/public-link/route.ts'])
  })
  it('the record\'s screen prints the route\'s own sentence', () => {
    expect(candidates).toMatch(/setSaid\(\{ text: out\.data\.message, ok: true \}\)/)
  })
})

// ── Ruling 4: source partner is a pick from Companies ────────────────
const typed: JobRequestTyped = {
  title: 'Java Developer', skills: 'Java Developer', location: '', billMin: '', billMax: '', months: '',
  marginClass: '', rateVisible: false, description: '', workAuthRequired: '', sourcePartnerCompanyId: 'co_corvane',
}
describe('ruling 4: the source partner is picked from the firm\'s Companies, never typed', () => {
  it('the form sends the picked company\'s id', () => {
    expect(jobRequestBody(typed, { billMin: null, billMax: null }).sourcePartnerCompanyId).toBe('co_corvane')
  })
  it('no pick sends no source partner', () => {
    expect(jobRequestBody({ ...typed, sourcePartnerCompanyId: '' }, { billMin: null, billMax: null }).sourcePartnerCompanyId).toBeNull()
  })
  it('the form sends no free-text source partner', () => {
    expect(jobRequestBody(typed, { billMin: null, billMax: null })).not.toHaveProperty('sourcePartner')
  })
  it('the route accepts a company on the firm\'s Companies list', () => {
    const r = readJobRequestExtras({ sourcePartnerCompanyId: 'co_corvane' }, new Set(['co_corvane']))
    expect(r).toMatchObject({ ok: true, sourcePartnerCompanyId: 'co_corvane' })
  })
  it('the route refuses a company not on the firm\'s Companies list, naming the field', () => {
    const r = readJobRequestExtras({ sourcePartnerCompanyId: 'co_stranger' }, new Set(['co_corvane']))
    expect(r.ok).toBe(false); if (!r.ok) { expect(r.field).toBe('sourcePartnerCompanyId'); expect(r.message).toMatch(/Companies/) }
  })
  it('free text sent as a source partner is refused, never guessed into a company', () => {
    const r = readJobRequestExtras({ sourcePartner: 'Corvane Packaging' }, new Set(['co_corvane']))
    expect(r.ok).toBe(false); if (!r.ok) expect(r.field).toBe('sourcePartnerCompanyId')
  })
  it('the picker offers the firm\'s Companies by name, None first, never its own firm', () => {
    const opts = sourcePartnerOptions([{ id: 'co_me', name: 'Tapin' }, { id: 'co_corvane', name: 'Corvane Packaging' }], 'co_me')
    expect(opts).toEqual([{ value: '', label: 'None' }, { value: 'co_corvane', label: 'Corvane Packaging' }])
  })
  it('the form draws the source partner as a pick, not a text box', () => {
    expect(jobPage).toMatch(/<Field label="Source partner">\s*<Select/)
    expect(jobPage).not.toMatch(/form\.sourcePartner\b(?!CompanyId)/)
  })
  it('the form reads the picker from the firm\'s Companies list', () => {
    expect(jobPage).toMatch(/fetch\('\/api\/companies\?records=1'\)/)
  })
  it('the route checks the pick against the same Companies list', () => {
    expect(jobRoute).toMatch(/companiesOnList\(/)
    expect(jobRoute).toMatch(/sourcePartnerCompanyId: extras\.sourcePartnerCompanyId/)
  })
  it('the job holds the partner by id with a relation, and no free-text column', () => {
    expect(schema).toMatch(/sourcePartnerCompanyId String\?/)
    expect(schema).toMatch(/@relation\("requirementSourcePartner"/)
    expect(schema).not.toMatch(/^\s*sourcePartner\s+String\?/m)
  })
})

// ── Ruling 5: the phone a firm reads before her yes ──────────────────
const listing = { firmName: 'Priya K', firmHeadline: null, firmSkills: [], firmLocation: null, firmNotes: null, firmPhone: '+1 555 0100' }
describe('ruling 5: before her yes a firm reads only a phone it typed itself', () => {
  it('before her yes the firm reads the phone it typed on its own listing', () => {
    expect(typedOnly(listing, 'p@x.example').phone).toBe('+1 555 0100')
  })
  it('before her yes a firm that typed no phone reads none', () => {
    expect(typedOnly({ ...listing, firmPhone: null }, 'p@x.example').phone).toBeNull()
  })
  it('the list reads the typed phone before her yes and her own after', () => {
    expect(listRoute).toMatch(/phone: typed \? typed\.phone : p\.phone \?\? null/)
  })
  it('the list reads the firm\'s typed phone from its listing', () => {
    expect(listRoute).toMatch(/firmPhone: true/)
  })
  it('the listing keeps a phone column of the firm\'s own', () => {
    expect(schema).toMatch(/firmPhone\s+String\?/)
  })
  it('asking onto the bench keeps the phone the firm typed on its listing', () => {
    expect(benchAsk).toMatch(/firmPhone:/)
  })
  it('a firm changing the phone on a record it keeps writes it to its listing too', () => {
    expect(editRoute).toMatch(/firmPhone: updateData\.phone/)
  })
})
