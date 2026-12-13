import { describe, it, expect, beforeAll, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { as, json, prisma, req, resetDatabase } from './harness'

const h = vi.hoisted(() => ({ caller: null as any }))
vi.mock('@/lib/api-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api-context')>()),
  getCallerContext: async () => ({ caller: h.caller, error: null }),
}))

import { POST as apply } from '@/app/api/site/[slug]/apply/route'
import { GET as questions } from '@/app/api/page-asks/route'
import { GET as profileGet, PATCH as profilePatch } from '@/app/api/me/onboarding/route'

/**
 * Legacy parity B8, B9, B10 and B15, through the routes and the record.
 * Made-up firms and people on reserved domains.
 */

const SLUG = 'parity-apply-staffing'
const s: Record<string, string> = {}
const post = (body: unknown) =>
  new NextRequest(`http://x/api/site/${SLUG}/apply`, { method: 'POST', body: JSON.stringify({ filledInMs: 6000, ...(body as object) }) })
const params = { params: Promise.resolve({ slug: SLUG }) }
const HER = 'priya@parity-apply.example'

beforeAll(async () => {
  await resetDatabase()
  process.env.NEXTAUTH_SECRET = process.env.NEXTAUTH_SECRET || 'integration-test-secret'
  const firm = await prisma.company.create({
    data: { name: 'Parity Apply Staffing', slug: SLUG, kind: 'VENDOR', currency: 'USD', domain: 'parity-apply.example', claimedAt: new Date(), siteLiveAt: new Date(), pluginsOn: ['WEBSITE'] },
  })
  s.firm = firm.id
  s.ownerRole = (await prisma.role.create({ data: { companyId: firm.id, name: 'Owner', permissions: ['*'] } })).id
  s.owner = (await prisma.person.create({ data: { name: 'Rae Owner', primaryEmail: 'rae@parity-apply.example' } })).id
  await prisma.context.create({ data: { personId: s.owner, companyId: firm.id, type: 'EMPLOYEE', roleId: s.ownerRole } })
  s.job = (await prisma.requirement.create({ data: { companyId: firm.id, title: 'Data engineer', skills: ['Spark'], openToNetwork: true, workMode: 'REMOTE' } })).id

  const her = await prisma.person.create({ data: { name: 'Priya Rao', primaryEmail: HER } })
  s.her = her.id
  await prisma.consultantProfile.create({ data: { personId: her.id, headline: 'Data engineer', skills: ['Spark'] } })
  await prisma.resume.create({
    data: { personId: her.id, label: 'Data engineer 2026', fileName: 'priya-rao.pdf', contentType: 'application/pdf', sizeBytes: 1200, textExtract: 'Priya Rao\nlinkedin.com/in/priya-rao-data\nData engineer' },
  })
}, 180_000)

describe('parity B8: Apply keeps what she said about her start, rate, years and work type', () => {
  it('an application with every optional answer is one record at the firm carrying each of them', async () => {
    const day = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10)
    const res = await apply(post({
      requirementId: s.job, name: 'Lee Applicant', email: 'lee@parity-apply.example', consent: true,
      availableFrom: day, expectedRate: '85.50', rateCurrency: 'USD', yearsTotal: '12', yearsRelevant: '7', workType: 'REMOTE',
    }), params)
    expect(res.status, JSON.stringify(await res.clone().json())).toBe(200)
    const row = await prisma.pageAsk.findFirst({ where: { requirementId: s.job, replyTo: 'lee@parity-apply.example' } })
    expect(row).toMatchObject({
      companyId: s.firm, name: 'Lee Applicant', expectedRateCents: 8550, expectedRateCurrency: 'USD',
      yearsTotal: 12, yearsRelevant: 7, workType: 'REMOTE',
    })
    expect(row!.availableFrom?.toISOString().slice(0, 10)).toBe(day)
    expect(row!.consentAt).not.toBeNull()
  })

  it('an application with only her name and email still goes through, with every optional answer empty', async () => {
    const res = await apply(post({ requirementId: s.job, name: 'Sam Plain', email: 'sam@parity-apply.example', consent: true }), params)
    expect(res.status).toBe(200)
    const row = await prisma.pageAsk.findFirst({ where: { replyTo: 'sam@parity-apply.example' } })
    expect(row).toMatchObject({ availableFrom: null, expectedRateCents: null, expectedRateCurrency: null, yearsTotal: null, yearsRelevant: null, workType: null })
  })

  it('a wrong optional answer is refused in a sentence naming its field, and nothing is written', async () => {
    const before = await prisma.pageAsk.count()
    const res = await apply(post({ requirementId: s.job, name: 'Kit Wrong', email: 'kit@parity-apply.example', consent: true, yearsTotal: '3', yearsRelevant: '9' }), params)
    expect(res.status).toBe(422)
    expect((await res.json()).error).toMatchObject({ code: 'VALIDATION', field: 'yearsRelevant' })
    expect(await prisma.pageAsk.count()).toBe(before)
    expect(await prisma.person.count({ where: { primaryEmail: 'kit@parity-apply.example' } })).toBe(0)
  })

  it('the firm’s Questions list returns what she said on the application, and nothing on one that said none', async () => {
    h.caller = {
      person: { id: s.owner, name: 'Rae Owner', primaryEmail: 'rae@parity-apply.example', timezone: null },
      company: { id: s.firm, name: 'Parity Apply Staffing', kind: 'VENDOR' },
      context: { id: 'ctx-owner', type: 'VENDOR', companyId: s.firm, roleId: s.ownerRole },
      permissions: ['*'], isService: false,
    }
    const body = await (await questions(new NextRequest('http://x/api/page-asks'))).json()
    const rows: any[] = body.data?.asks ?? body.data ?? []
    const lee = rows.find((r) => r.replyTo === 'lee@parity-apply.example')
    expect(lee.applied).toMatchObject({ expectedRateCents: 8550, expectedRateCurrency: 'USD', yearsTotal: 12, yearsRelevant: 7, workType: 'REMOTE' })
    expect(rows.find((r) => r.replyTo === 'sam@parity-apply.example').applied).toBeNull()
  })
})

describe('parity B9, B10 and B15: her own profile route keeps the new fields', () => {
  it('her experience rows are saved with employer, months and what she did, and read back as rows', async () => {
    as(HER)
    const res = await profilePatch(req('PATCH', '/api/me/onboarding', {
      experience: [
        { title: 'Data Engineer', company: 'Harbor Mills', from: '2020-01', to: '2023-06', description: 'Built the nightly load.' },
        { title: '', company: '', from: '', to: '', description: '' },
      ],
    }))
    expect(res.status, JSON.stringify(await res.clone().json())).toBe(200)
    const stored = await prisma.consultantProfile.findUnique({ where: { personId: s.her }, select: { experience: true } })
    expect(stored!.experience).toEqual([{ title: 'Data Engineer', company: 'Harbor Mills', from: '2020-01', to: '2023-06', description: 'Built the nightly load.' }])
    const back = (await json(res)).body.data.profile.experience
    expect(back).toEqual([{ title: 'Data Engineer', company: 'Harbor Mills', from: '2020-01', to: '2023-06', description: 'Built the nightly load.' }])
  })

  it('a role that ends before it starts is refused and her stored experience is left as it was', async () => {
    as(HER)
    const res = await profilePatch(req('PATCH', '/api/me/onboarding', { experience: [{ title: 'Analyst', from: '2023-05', to: '2021-01' }] }))
    expect(res.status).toBe(422)
    const stored = await prisma.consultantProfile.findUnique({ where: { personId: s.her }, select: { experience: true } })
    expect((stored!.experience as any[])[0].title).toBe('Data Engineer')
  })

  it('a certificate is saved with its issuer and dates and reads self-reported until a paper from that issuer is on file', async () => {
    as(HER)
    const res = await profilePatch(req('PATCH', '/api/me/onboarding', {
      certifications: [{ name: 'Cloud Architect', issuer: 'Northbend Institute', issued: '2024-03-09', expires: '2027-03-09' }],
    }))
    expect(res.status, JSON.stringify(await res.clone().json())).toBe(200)
    const first = (await json(res)).body.data.profile.certifications
    expect(first).toEqual([{ name: 'Cloud Architect', issuer: 'Northbend Institute', issued: '2024-03-09', expires: '2027-03-09', proof: 'NONE' }])

    await prisma.verification.create({ data: { personId: s.her, type: 'CERTIFICATION', status: 'PENDING', provider: 'Northbend Institute', uploadedById: s.her } })
    const arrived = (await json(await profileGet(req('GET', '/api/me/onboarding')))).body.data.profile.certifications
    expect(arrived[0].proof).toBe('NOT_EXAMINED')

    await prisma.verification.updateMany({ where: { personId: s.her, type: 'CERTIFICATION' }, data: { status: 'CLEAR' } })
    expect((await json(await profileGet(req('GET', '/api/me/onboarding')))).body.data.profile.certifications[0].proof).toBe('EXAMINED')
  })

  it('a LinkedIn address in her résumé is offered as a suggestion and is not saved by reading it', async () => {
    as(HER)
    const data = (await json(await profileGet(req('GET', '/api/me/onboarding')))).body.data
    expect(data.suggested.linkedinUrl).toBe('https://www.linkedin.com/in/priya-rao-data')
    expect(data.profile.linkedinUrl).toBe('')
    expect((await prisma.consultantProfile.findUnique({ where: { personId: s.her }, select: { linkedinUrl: true } }))!.linkedinUrl).toBeNull()
  })

  it('her time zone, relocation, work type and LinkedIn are saved on her own record and read back', async () => {
    as(HER)
    const res = await profilePatch(req('PATCH', '/api/me/onboarding', {
      timezone: 'America/Denver', relocation: 'no', workType: 'HYBRID', linkedinUrl: 'linkedin.com/in/priya-rao?trk=x',
    }))
    expect(res.status, JSON.stringify(await res.clone().json())).toBe(200)
    const profile = (await json(res)).body.data.profile
    expect(profile).toMatchObject({ timezone: 'America/Denver', relocation: 'no', workType: 'HYBRID', linkedinUrl: 'https://www.linkedin.com/in/priya-rao' })
    expect(await prisma.person.findUnique({ where: { id: s.her }, select: { timezone: true } })).toEqual({ timezone: 'America/Denver' })
    expect(await prisma.consultantProfile.findUnique({ where: { personId: s.her }, select: { openToRelocation: true, workType: true, linkedinUrl: true } }))
      .toEqual({ openToRelocation: false, workType: 'HYBRID', linkedinUrl: 'https://www.linkedin.com/in/priya-rao' })
  })

  it('a wrong time zone is refused under its own field and nothing changes', async () => {
    as(HER)
    const res = await profilePatch(req('PATCH', '/api/me/onboarding', { timezone: 'Nowhere/Land' }))
    expect(res.status).toBe(422)
    expect((await res.json()).error.field).toBe('timezone')
    expect(await prisma.person.findUnique({ where: { id: s.her }, select: { timezone: true } })).toEqual({ timezone: 'America/Denver' })
  })

  it('a blank answer clears relocation, work type and LinkedIn, and a saved LinkedIn is never replaced by a suggestion', async () => {
    as(HER)
    const saved = (await json(await profileGet(req('GET', '/api/me/onboarding')))).body.data
    expect(saved.suggested.linkedinUrl).toBeNull()
    const res = await profilePatch(req('PATCH', '/api/me/onboarding', { relocation: '', workType: '', linkedinUrl: '' }))
    expect(res.status).toBe(200)
    expect(await prisma.consultantProfile.findUnique({ where: { personId: s.her }, select: { openToRelocation: true, workType: true, linkedinUrl: true } }))
      .toEqual({ openToRelocation: null, workType: null, linkedinUrl: null })
  })

  it('a firm’s seat that calls this route writes only its own profile, never hers', async () => {
    as('rae@parity-apply.example')
    const res = await profilePatch(req('PATCH', '/api/me/onboarding', { workType: 'REMOTE' }))
    expect(res.status).toBe(200)
    expect((await prisma.consultantProfile.findUnique({ where: { personId: s.owner }, select: { workType: true } }))?.workType).toBe('REMOTE')
    expect((await prisma.consultantProfile.findUnique({ where: { personId: s.her }, select: { workType: true } }))!.workType).toBeNull()
  })
})
