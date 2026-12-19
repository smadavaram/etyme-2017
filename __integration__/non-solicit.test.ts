/**
 * Decision 215, release 2, piece 5: the non-solicit on a hop across
 * business layers (trigger ruled by the owner, 2026-12-13). A firm that
 * sends a candidate up to a firm with no relationship of its own with her
 * is protected: the receiving firm reads her masked and cannot open her
 * résumé until it accepts, by one click, not to go around the sender. The
 * click is recorded on the hop and on her record. It never fires where the
 * relationship already exists: the receiving firm holds her on its bench.
 */
import { describe, it, expect, beforeAll, vi } from 'vitest'
import { as, req, json, prisma, freshWorld, herYes } from './harness'
import { day } from '@/lib/seed-days'
import { POST as raiseRequisition } from '@/app/api/requisitions/route'
import { POST as distribute } from '@/app/api/requisitions/[id]/distribute/route'
import { POST as submitCandidates, GET as listSubmissions } from '@/app/api/submissions/route'
import { GET as oneSubmission } from '@/app/api/submissions/[id]/route'
import { GET as readTerms, POST as acceptTerms } from '@/app/api/submissions/[id]/non-solicit/route'
import { GET as resumeFile } from '@/app/api/resumes/[id]/file/route'
import { GET as readLength, PATCH as setLength } from '@/app/api/settings/non-solicit/route'

vi.mock('next-auth/next', () => ({ getServerSession: async () => null }))

const D = '@demo.etyme.local'
const NORTHBEND = { programme: `world-northbend-programme${D}`, hiring: `world-northbend-hiring${D}` }
const PINNACLE = `world-pinnacle${D}`
const co: Record<string, string> = {}
const it_: Record<string, any> = {}

const put = async (personId: string) => {
  as(PINNACLE)
  await herYes({ personIds: personId, fromCompanyId: co['world-pinnacle'], requirementId: it_.requisition })
  return json(await submitCandidates(req('POST', '/api/submissions', {
    requirementId: it_.requisition, personIds: [personId], rate: 3800, fromCompanyId: co['world-pinnacle'],
  })))
}
const p = (id: string) => ({ params: Promise.resolve({ id }) })

async function newCandidate(name: string, email: string) {
  const person = await prisma.person.create({ data: { name, primaryEmail: email } })
  const profile = await prisma.consultantProfile.create({
    data: { personId: person.id, skills: ['Supply planning'], location: 'Portland, OR', visibility: 'VERIFIED', workAuth: 'USC' },
  })
  await prisma.benchListing.create({
    data: { consultantId: profile.id, companyId: co['world-pinnacle'], tier: 'RETAINED', state: 'GRANTED', invitedAt: day(-20), respondedAt: day(-19), grantedAt: day(-19) },
  })
  return { personId: person.id, profileId: profile.id }
}

describe('the non-solicit on a hop across business layers', () => {
  beforeAll(async () => {
    await freshWorld()
    for (const slug of ['world-northbend', 'world-pinnacle']) {
      co[slug] = (await prisma.company.findUniqueOrThrow({ where: { slug } })).id
    }
    it_.wren = await newCandidate('Wren Layerfield', 'wren.layer@seed.etyme.invalid')
    it_.ash = await newCandidate('Ash Heldfast', 'ash.held@seed.etyme.invalid')
    // Northbend already holds Ash on its own bench, by her yes.
    await prisma.benchListing.create({
      data: { consultantId: it_.ash.profileId, companyId: co['world-northbend'], tier: 'RETAINED', state: 'GRANTED', invitedAt: day(-30), respondedAt: day(-29), grantedAt: day(-29) },
    })
    it_.resume = (await prisma.resume.create({
      data: { personId: it_.wren.personId, label: 'Main', fileName: 'cv.pdf', contentType: 'application/pdf', sizeBytes: 12, bytes: Buffer.from('%PDF-1.4 cv'), currentKey: it_.wren.personId },
      select: { id: true },
    })).id

    const cc = await prisma.costCenter.findFirstOrThrow({ where: { companyId: co['world-northbend'], code: { startsWith: 'APPS-' } } })
    as(NORTHBEND.hiring)
    const r = await json(await raiseRequisition(req('POST', '/api/requisitions', {
      title: 'Supply planning analyst', skills: ['Supply planning'],
      location: 'Beaverton, OR', billMin: 3200, billMax: 4000, months: 6, headcount: 2, hoursPerWeek: 40,
      costCenterId: cc.id, neededBy: day(7).toISOString(),
    })))
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    it_.requisition = r.body.data.requisition.id
    as(NORTHBEND.programme)
    const sent = await json(await distribute(req('POST', `/api/requisitions/${it_.requisition}/distribute`, {
      vendors: [{ companyId: co['world-pinnacle'], payMin: 3200, payMax: 3900 }],
    }), p(it_.requisition)))
    expect(sent.body?.error, JSON.stringify(sent.body)).toBeUndefined()
  }, 240_000)

  it('a hop up to a firm with no relationship with her carries the non-solicit', async () => {
    const r = await put(it_.wren.personId)
    expect(r.body.data.results[0].status, JSON.stringify(r.body.data.results[0])).toBe('created')
    const s = await prisma.submission.findFirstOrThrow({
      where: { requirementId: it_.requisition, personId: it_.wren.personId },
      select: { id: true, nonSolicitRequired: true, nonSolicitAcceptedAt: true, resumeId: true, toCompanyId: true },
    })
    expect(s.nonSolicitRequired).toBe(true)
    expect(s.nonSolicitAcceptedAt).toBeNull()
    it_.sub = s.id
    it_.receiver = s.toCompanyId
    it_.receiverEmail = (await prisma.company.findUniqueOrThrow({ where: { id: s.toCompanyId }, select: { slug: true } })).slug + D
  })

  it('never on a hop to a firm that already holds her', async () => {
    const r = await put(it_.ash.personId)
    expect(r.body.data.results[0].status, JSON.stringify(r.body.data.results[0])).toBe('created')
    const s = await prisma.submission.findFirstOrThrow({ where: { requirementId: it_.requisition, personId: it_.ash.personId } })
    if (s.toCompanyId === co['world-northbend']) expect(s.nonSolicitRequired).toBe(false)
    else expect(s.nonSolicitRequired).toBe(true)
  })

  it('the receiving firm reads her masked, with the terms, and her résumé does not open', async () => {
    as(it_.receiverEmail)
    const list = await json(await listSubmissions(req('GET', '/api/submissions?direction=received&limit=100')))
    const row = (list.body.data.submissions as any[]).find((x) => x.id === it_.sub)
    expect(row, JSON.stringify(list.body).slice(0, 400)).toBeDefined()
    expect(row.person.name).toBe('A consultant at Pinnacle Resourcing')
    expect(JSON.stringify(row), JSON.stringify(row)).not.toContain('Wren')
    expect(row.nonSolicit.open).toBe(true)
    expect(row.nonSolicit.terms).toContain('except through Pinnacle Resourcing')
    expect(row.nonSolicit.terms).toContain('for 12 months from the day it was sent')
    const one = await json(await oneSubmission(req('GET', `/api/submissions/${it_.sub}`), p(it_.sub)))
    expect(one.body.data.person.name).toBe('A consultant at Pinnacle Resourcing')
    const file = await json(await resumeFile(req('GET', `/api/resumes/${it_.resume}/file`), p(it_.resume)))
    expect(file.status).toBe(403)
    expect(file.body.error.message).toContain('Accept the non-solicit protecting Pinnacle Resourcing')
    expect(row.award.says).not.toContain('Wren')
  })

  it('the firm that sent her reads her by name and cannot accept for the other side', async () => {
    as(PINNACLE)
    const list = await json(await listSubmissions(req('GET', '/api/submissions?direction=sent&limit=100')))
    const row = (list.body.data.submissions as any[]).find((x) => x.id === it_.sub)
    expect(row.person.name).toBe('Wren Layerfield')
    expect(row.nonSolicit).toBeNull()
    expect((await json(await acceptTerms(req('POST', `/api/submissions/${it_.sub}/non-solicit`, { accept: true }), p(it_.sub)))).status).toBe(404)
  })

  it('one click accepts it, recorded on the hop and on her record; then her name and résumé open', async () => {
    as(it_.receiverEmail)
    const terms = await json(await readTerms(req('GET', `/api/submissions/${it_.sub}/non-solicit`), p(it_.sub)))
    expect(terms.body.required).toBe(true)
    expect((await json(await acceptTerms(req('POST', `/api/submissions/${it_.sub}/non-solicit`, {}), p(it_.sub)))).status).toBe(400)
    const ok = await json(await acceptTerms(req('POST', `/api/submissions/${it_.sub}/non-solicit`, { accept: true }), p(it_.sub)))
    expect(ok.status).toBe(200)
    const s = await prisma.submission.findUniqueOrThrow({ where: { id: it_.sub } })
    expect(s.nonSolicitAcceptedAt).not.toBeNull()
    expect(s.nonSolicitAcceptedById).not.toBeNull()
    const log = await prisma.accessLog.findFirst({ where: { subjectId: it_.wren.personId, action: 'NON_SOLICIT_ACCEPTED', allowed: true } })
    expect(log?.reason).toContain('protecting Pinnacle Resourcing')
    const list = await json(await listSubmissions(req('GET', '/api/submissions?direction=received&limit=100')))
    const row = (list.body.data.submissions as any[]).find((x) => x.id === it_.sub)
    expect(row.person.name).toBe('Wren Layerfield')
    expect(row.nonSolicit.open).toBe(false)
    const again = await json(await acceptTerms(req('POST', `/api/submissions/${it_.sub}/non-solicit`, { accept: true }), p(it_.sub)))
    expect(again.body.already).toBe(true)
  })

  it('each firm sets how long its non-solicit lasts: 12 months by default, any length or no end date, a note past 24, never a block', async () => {
    as(PINNACLE)
    const now = await json(await readLength(req('GET', '/api/settings/non-solicit')))
    expect(now.body.data.months).toBe(12)
    expect(now.body.data.warning).toBeNull()
    const bad = await json(await setLength(req('PATCH', '/api/settings/non-solicit', { months: 0 })))
    expect(bad.status).toBe(422)
    const long = await json(await setLength(req('PATCH', '/api/settings/non-solicit', { months: 30 })))
    expect(long.status, JSON.stringify(long.body)).toBe(200)
    expect(long.body.data.months).toBe(30)
    expect(long.body.data.warning).toContain('a court there may hold a term past 24 months to a shorter one')
    expect((await prisma.company.findUniqueOrThrow({ where: { id: co['world-pinnacle'] } })).nonSolicitMonths).toBe(30)
    const forever = await json(await setLength(req('PATCH', '/api/settings/non-solicit', { months: null })))
    expect(forever.status, JSON.stringify(forever.body)).toBe(200)
    expect(forever.body.data.noEndDate).toBe(true)
    expect(forever.body.data.warning).toContain('has no end date, as you set it')
    const big = await json(await setLength(req('PATCH', '/api/settings/non-solicit', { months: 240 })))
    expect(big.body.data.months).toBe(240)
    await setLength(req('PATCH', '/api/settings/non-solicit', { months: 30 }))
    // It is each firm's own: the other firm still reads its 12.
    as(it_.receiverEmail)
    expect((await json(await readLength(req('GET', '/api/settings/non-solicit')))).body.data.months).toBe(12)
  })

  it('the length is copied onto each submission when sent; a later change never moves terms already sent', async () => {
    const elm = await newCandidate('Elm Lengthway', 'elm.length@seed.etyme.invalid')
    const r = await put(elm.personId)
    expect(r.body.data.results[0].status, JSON.stringify(r.body.data.results[0])).toBe('created')
    const s = await prisma.submission.findFirstOrThrow({ where: { requirementId: it_.requisition, personId: elm.personId } })
    expect(s.nonSolicitMonths).toBe(30)
    as(PINNACLE)
    await setLength(req('PATCH', '/api/settings/non-solicit', { months: 12 }))
    as(it_.receiverEmail)
    const one = await json(await oneSubmission(req('GET', `/api/submissions/${s.id}`), p(s.id)))
    expect(one.body.data.nonSolicit.terms).toContain('for 30 months from the day it was sent')
  })

  it('where the work is in a state that may not enforce it, the sending firm gets a suggestion, logged once, and nothing changes', async () => {
    const cc = await prisma.costCenter.findFirstOrThrow({ where: { companyId: co['world-northbend'], code: { startsWith: 'APPS-' } } })
    as(NORTHBEND.hiring)
    const r = await json(await raiseRequisition(req('POST', '/api/requisitions', {
      title: 'Demand planner', skills: ['Supply planning'],
      location: 'Fresno, CA', billMin: 3200, billMax: 4000, months: 6, headcount: 1, hoursPerWeek: 40,
      costCenterId: cc.id, neededBy: day(7).toISOString(),
    })))
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    const caJob = r.body.data.requisition.id
    as(NORTHBEND.programme)
    await distribute(req('POST', `/api/requisitions/${caJob}/distribute`, { vendors: [{ companyId: co['world-pinnacle'], payMin: 3200, payMax: 3900 }] }), p(caJob))
    const oak = await newCandidate('Oak Statewise', 'oak.state@seed.etyme.invalid')
    as(PINNACLE)
    await herYes({ personIds: oak.personId, fromCompanyId: co['world-pinnacle'], requirementId: caJob })
    const made = await json(await submitCandidates(req('POST', '/api/submissions', { requirementId: caJob, personIds: [oak.personId], rate: 3800, fromCompanyId: co['world-pinnacle'] })))
    expect(made.body.data.results[0].status, JSON.stringify(made.body.data.results[0])).toBe('created')
    const s = await prisma.submission.findFirstOrThrow({ where: { requirementId: caJob, personId: oak.personId } })
    expect(s.nonSolicitRequired).toBe(true)

    const months = (await prisma.company.findUniqueOrThrow({ where: { id: co['world-pinnacle'] } })).nonSolicitMonths
    const list = await json(await listSubmissions(req('GET', '/api/submissions?direction=sent&limit=200')))
    const row = (list.body.data.submissions as any[]).find((x) => x.id === s.id)
    expect(row.nonSolicitSuggestion).toContain('for work in California')
    const other = (list.body.data.submissions as any[]).find((x) => x.id === it_.sub)
    expect(other.nonSolicitSuggestion).toBeNull()
    const settings = await json(await readLength(req('GET', '/api/settings/non-solicit')))
    expect(settings.body.data.stateSuggestions.map((x: any) => x.state)).toEqual(['CA'])
    expect(settings.body.data.months).toBe(months)
    const logs = await prisma.automationLog.count({ where: { companyId: co['world-pinnacle'], action: 'NON_SOLICIT_STATE_SUGGESTED' } })
    expect(logs).toBe(1)
    // The receiving firm sees no suggestion; it is the sender's to act on.
    as(it_.receiverEmail)
    const theirs = await json(await listSubmissions(req('GET', '/api/submissions?direction=received&limit=200')))
    const seen = (theirs.body.data.submissions as any[]).find((x) => x.id === s.id)
    if (seen) expect(seen.nonSolicitSuggestion).toBeNull()
  })

  it('for a remote job, the candidate\'s home state decides the suggestion; with no state anywhere, nothing shows', async () => {
    const cc = await prisma.costCenter.findFirstOrThrow({ where: { companyId: co['world-northbend'], code: { startsWith: 'APPS-' } } })
    as(NORTHBEND.hiring)
    const r = await json(await raiseRequisition(req('POST', '/api/requisitions', {
      title: 'Remote supply analyst', skills: ['Supply planning'],
      location: 'Remote', billMin: 3200, billMax: 4000, months: 6, headcount: 2, hoursPerWeek: 40,
      costCenterId: cc.id, neededBy: day(7).toISOString(),
    })))
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    const job = r.body.data.requisition.id
    as(NORTHBEND.programme)
    await distribute(req('POST', `/api/requisitions/${job}/distribute`, { vendors: [{ companyId: co['world-pinnacle'], payMin: 3200, payMax: 3900 }] }), p(job))
    const home = await newCandidate('Bay Homestate', 'bay.home@seed.etyme.invalid')
    await prisma.consultantProfile.update({ where: { id: home.profileId }, data: { location: 'Oakland, CA' } })
    const nowhere = await newCandidate('Fen Noplace', 'fen.noplace@seed.etyme.invalid')
    await prisma.consultantProfile.update({ where: { id: nowhere.profileId }, data: { location: 'Remote' } })
    as(PINNACLE)
    for (const c of [home, nowhere]) {
      await herYes({ personIds: c.personId, fromCompanyId: co['world-pinnacle'], requirementId: job })
      const made = await json(await submitCandidates(req('POST', '/api/submissions', { requirementId: job, personIds: [c.personId], rate: 3800, fromCompanyId: co['world-pinnacle'] })))
      expect(made.body.data.results[0].status, JSON.stringify(made.body.data.results[0])).toBe('created')
    }
    const list = await json(await listSubmissions(req('GET', `/api/submissions?direction=sent&limit=200&requirementId=${job}`)))
    const rows = list.body.data.submissions as any[]
    const byName = (n: string) => rows.find((x) => x.person.name === n)
    expect(byName('Bay Homestate').nonSolicitSuggestion).toContain('for work in California')
    expect(byName('Fen Noplace').nonSolicitSuggestion).toBeNull()
    expect(JSON.stringify(byName('Bay Homestate').person)).not.toContain('Oakland')
  })

  it('the reveal lasts for the life of the submission chain, then closes: masked again and no résumé', async () => {
    as(it_.receiverEmail)
    const open = await json(await oneSubmission(req('GET', `/api/submissions/${it_.sub}`), p(it_.sub)))
    expect(open.body.data.person.name).toBe('Wren Layerfield')
    expect((await resumeFile(req('GET', `/api/resumes/${it_.resume}/file`), p(it_.resume))).status).toBe(200)

    const before = await prisma.submission.findUniqueOrThrow({ where: { id: it_.sub }, select: { status: true } })
    await prisma.submission.update({ where: { id: it_.sub }, data: { status: 'REJECTED' } })
    try {
      const list = await json(await listSubmissions(req('GET', '/api/submissions?direction=received&limit=100')))
      const row = (list.body.data.submissions as any[]).find((x) => x.id === it_.sub)
      expect(row.person.name).toBe('A consultant at Pinnacle Resourcing')
      expect(JSON.stringify(row)).not.toContain('Wren')
      const one = await json(await oneSubmission(req('GET', `/api/submissions/${it_.sub}`), p(it_.sub)))
      expect(one.body.data.person.name).toBe('A consultant at Pinnacle Resourcing')
      const file = await json(await resumeFile(req('GET', `/api/resumes/${it_.resume}/file`), p(it_.resume)))
      expect(file.status).toBe(403)
      expect(file.body.error.message).toContain('This submission has ended')
      // The firm that sent her still reads her by name: the reveal it closed was the other firm's.
      as(PINNACLE)
      const sent = await json(await listSubmissions(req('GET', '/api/submissions?direction=sent&limit=100')))
      expect((sent.body.data.submissions as any[]).find((x) => x.id === it_.sub).person.name).toBe('Wren Layerfield')
    } finally {
      await prisma.submission.update({ where: { id: it_.sub }, data: { status: before.status } })
    }
  })
})
