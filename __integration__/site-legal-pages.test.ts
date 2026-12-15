import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, resetDatabase } from './harness'
import { GET as readLegal, PATCH as saveLegal } from '@/app/api/settings/site-legal/route'
import { readSiteLegal } from '@/lib/public-site/site-legal-read'
import { standardLegalText } from '@/lib/public-site/site-legal'

/** Every firm's own Terms and Privacy (Sharath, 2026-12-15), against the local test database. Every name is a sample. */

const OWNER = 'legal-owner@firm.example'
const ADMIN = 'legal-admin@firm.example'
const OTHER = 'legal-owner@other.example'
const s: Record<string, string> = {}
const save = async (email: string, body: unknown) => { as(email); return json(await saveLegal(req('PATCH', '/api/settings/site-legal', body))) }
const read = async (email: string) => { as(email); return json(await readLegal(req('GET', '/api/settings/site-legal'))) }

describe('a firm\'s Terms and Privacy pages, kept on its own record', () => {
  beforeAll(async () => {
    await resetDatabase()
    for (const [key, name, slug, ownerEmail, adminEmail] of [
      ['firm', 'Quillbrook Staffing', 'quillbrook-legal', OWNER, ADMIN],
      ['other', 'Harrowgate Talent', 'harrowgate-legal', OTHER, null],
    ] as const) {
      const firm = await prisma.company.create({ data: { name, slug, kind: 'VENDOR', currency: 'USD' } })
      s[key] = firm.id
      const owner = await prisma.role.create({ data: { companyId: firm.id, name: 'Owner', permissions: ['*'], isDefault: true } })
      const people: [string, string, string][] = [[ownerEmail, `${name} Owner`, owner.id]]
      if (adminEmail) {
        const admin = await prisma.role.create({ data: { companyId: firm.id, name: 'Admin', permissions: ['settings.read'], isDefault: false } })
        people.push([adminEmail, `${name} Admin`, admin.id])
      }
      for (const [email, pname, roleId] of people) {
        const p = await prisma.person.create({ data: { name: pname, primaryEmail: email } })
        s[email] = p.id
        await prisma.context.create({ data: { personId: p.id, type: 'EMPLOYEE', companyId: firm.id, roleId } })
      }
    }
  }, 240_000)

  it('a firm that never touched them still has both pages, on the standard text with its own name', async () => {
    for (const kind of ['TERMS', 'PRIVACY'] as const) {
      const page = await readSiteLegal('quillbrook-legal', 'Quillbrook Staffing', kind)
      expect(page).toMatchObject({ isStandard: true, version: null, body: standardLegalText(kind, 'Quillbrook Staffing') })
    }
    expect(await prisma.siteLegalText.count()).toBe(0)
  })

  it('an Admin reads both pages but cannot save them', async () => {
    const r = await read(ADMIN)
    expect(r.status).toBe(200)
    expect(r.body.data.canSet).toBe(false)
    expect(r.body.data.pages.map((p: any) => [p.kind, p.isStandard, p.href])).toEqual([
      ['TERMS', true, '/site/quillbrook-legal/terms'], ['PRIVACY', true, '/site/quillbrook-legal/privacy'],
    ])
    expect((await save(ADMIN, { kind: 'TERMS', body: 'Admin words.' })).status).toBe(403)
    expect(await prisma.siteLegalText.count()).toBe(0)
  })

  it('the Owner saves the firm\'s own text: version 1, who and when, an Event, and the door shows it', async () => {
    const r = await save(OWNER, { kind: 'TERMS', body: 'Our own terms.' })
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(r.body.data.saved).toEqual({ kind: 'TERMS', version: 1 })
    const row = await prisma.siteLegalText.findFirstOrThrow({ where: { companyId: s.firm, kind: 'TERMS' } })
    expect(row).toMatchObject({ version: 1, body: 'Our own terms.', writtenById: s[OWNER] })
    expect(await prisma.event.count({ where: { companyId: s.firm, type: 'site.legal_saved' } })).toBe(1)
    expect(await readSiteLegal('quillbrook-legal', 'Quillbrook Staffing', 'TERMS')).toMatchObject({ isStandard: false, body: 'Our own terms.' })
    // Privacy is untouched and still on the standard text.
    expect((await readSiteLegal('quillbrook-legal', 'Quillbrook Staffing', 'PRIVACY')).isStandard).toBe(true)
  })

  it('a second save is version 2; version 1 is kept, word for word', async () => {
    expect((await save(OWNER, { kind: 'TERMS', body: 'Our revised terms.' })).status).toBe(200)
    const rows = await prisma.siteLegalText.findMany({ where: { companyId: s.firm, kind: 'TERMS' }, orderBy: { version: 'asc' } })
    expect(rows.map((r) => [r.version, r.body])).toEqual([[1, 'Our own terms.'], [2, 'Our revised terms.']])
    const r = await read(OWNER)
    const terms = r.body.data.pages.find((p: any) => p.kind === 'TERMS')
    expect(terms.body).toBe('Our revised terms.')
    expect(terms.versions.map((v: any) => [v.version, v.writtenBy])).toEqual([[2, 'Quillbrook Staffing Owner'], [1, 'Quillbrook Staffing Owner']])
  })

  it('going back to the standard text is a version too, and the firm\'s earlier text is still kept', async () => {
    expect((await save(OWNER, { kind: 'TERMS', body: null })).status).toBe(200)
    expect(await prisma.siteLegalText.count({ where: { companyId: s.firm, kind: 'TERMS' } })).toBe(3)
    expect((await readSiteLegal('quillbrook-legal', 'Quillbrook Staffing', 'TERMS')).isStandard).toBe(true)
  })

  it('an empty page or an unknown kind is refused in a sentence and nothing is saved', async () => {
    const before = await prisma.siteLegalText.count()
    expect((await save(OWNER, { kind: 'TERMS', body: '   ' })).status).toBe(422)
    expect((await save(OWNER, { kind: 'COOKIES', body: 'x' })).status).toBe(422)
    expect(await prisma.siteLegalText.count()).toBe(before)
  })

  it('one firm\'s text never shows on another firm\'s door, and its Owner cannot reach it', async () => {
    expect((await readSiteLegal('harrowgate-legal', 'Harrowgate Talent', 'TERMS')).isStandard).toBe(true)
    const r = await read(OTHER)
    expect(r.body.data.pages.every((p: any) => p.versions.length === 0)).toBe(true)
  })
})
