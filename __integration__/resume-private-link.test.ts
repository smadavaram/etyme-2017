/**
 * Decision 215, release 2, piece 4: a résumé leaves Etyme only as a
 * private link. The firm a submission went to opens it, signed in, for
 * seven days; she or the firm that sent her can take it back; only the
 * sender sends it again, and not after she took it back herself; every
 * open, refusal and move is on her record. An ask she has not answered
 * reads no file.
 */
import { describe, it, expect, beforeAll, vi } from 'vitest'

vi.mock('next-auth/next', () => ({ getServerSession: async () => null }))
import { as, req, json, freshWorld, prisma } from './harness'
import { GET as resumeFile } from '@/app/api/resumes/[id]/file/route'
import { POST as moveLink } from '@/app/api/submissions/[id]/resume-link/route'
import { GET as listSubmissions } from '@/app/api/submissions/route'
import { GET as myPipeline } from '@/app/api/me/pipeline/route'

const FIRM = 'world-brightmoor@demo.etyme.local'
let firmId = ''
let personId = ''
let herEmail = ''
let clientId = ''
let clientEmail = ''
let clientName = ''
let resumeId = ''
let submissionId = ''

const open = () => resumeFile(req('GET', `/api/resumes/${resumeId}/file`), { params: Promise.resolve({ id: resumeId }) })
const move = (m: string) => moveLink(req('POST', `/api/submissions/${submissionId}/resume-link`, { move: m }), { params: Promise.resolve({ id: submissionId }) })
const trail = () => prisma.accessLog.findMany({
  where: { subjectId: personId, action: { in: ['RESUME_READ', 'RESUME_LINK_MOVED'] } },
  select: { action: true, allowed: true, actorCompanyId: true, reason: true },
  orderBy: { at: 'asc' },
})
// The access log is written without waiting on an allowed read.
const settle = () => new Promise((r) => setTimeout(r, 150))

beforeAll(async () => {
  await freshWorld()
  const l = await prisma.benchListing.findFirstOrThrow({
    where: { company: { slug: 'world-brightmoor' }, state: 'GRANTED', revokedAt: null },
    select: { companyId: true, consultant: { select: { personId: true, person: { select: { primaryEmail: true } } } } },
  })
  firmId = l.companyId; personId = l.consultant.personId; herEmail = l.consultant.person.primaryEmail
  const client = await prisma.company.findFirstOrThrow({
    where: { slug: { startsWith: 'world-' }, id: { not: firmId }, requirements: { some: {} }, benchListings: { none: { consultant: { personId } } } },
    select: { id: true, slug: true, name: true, requirements: { take: 1, select: { id: true } } },
  })
  clientId = client.id; clientEmail = `${client.slug}@demo.etyme.local`; clientName = client.name
  resumeId = (await prisma.resume.create({
    data: { personId, label: 'Main', fileName: 'cv.pdf', contentType: 'application/pdf', sizeBytes: 12, bytes: Buffer.from('%PDF-1.4 cv') },
    select: { id: true },
  })).id
  submissionId = (await prisma.submission.create({
    data: {
      requirementId: client.requirements[0].id, personId, fromCompanyId: firmId, toCompanyId: clientId,
      kind: 'BENCH', rate: 90, status: 'SUBMITTED', resumeId,
      resumeLinkUntil: new Date(Date.now() + 7 * 86_400_000),
    },
    select: { id: true },
  })).id
}, 600_000)

describe('a résumé leaves only as a private link', () => {
  it('the firm it was sent to opens the file while the link is live, and the open is on her record', async () => {
    as(clientEmail)
    const r = await open()
    expect(r.status).toBe(200)
    expect(r.headers.get('cache-control')).toBe('private, no-store')
    expect(Buffer.from(await r.arrayBuffer()).toString()).toBe('%PDF-1.4 cv')
    await settle()
    expect((await trail()).some((t) => t.action === 'RESUME_READ' && t.allowed && t.actorCompanyId === clientId)).toBe(true)
  })

  it('after seven days it is refused with a sentence naming the firm to ask, and the refusal is recorded', async () => {
    await prisma.submission.update({ where: { id: submissionId }, data: { resumeLinkUntil: new Date(Date.now() - 1000) } })
    as(clientEmail)
    const r = await json(await open())
    expect(r.status).toBe(403)
    expect(r.body.error.message).toMatch(/^The link to this résumé ran out on .+\. Ask .+ to send it again\.$/)
    expect((await trail()).some((t) => t.action === 'RESUME_READ' && !t.allowed && t.actorCompanyId === clientId)).toBe(true)
  })

  it('the firm that sent her sends it again for seven days, and the client opens it once more', async () => {
    as(FIRM)
    const r = await json(await move('RENEW'))
    expect(r.status).toBe(200)
    expect(r.body.says).toContain(`${clientName} can open the résumé until`)
    as(clientEmail)
    expect((await open()).status).toBe(200)
  })

  it('she takes it back; the client is refused at once and the firm cannot send it again', async () => {
    as(herEmail)
    const r = await json(await move('REVOKE'))
    expect(r.status).toBe(200)
    as(clientEmail)
    const shut = await json(await open())
    expect(shut.status).toBe(403)
    expect(shut.body.error.message).toMatch(/^The link to this résumé was taken back on /)
    as(FIRM)
    const again = await json(await move('RENEW'))
    expect(again.status).toBe(403)
    expect(again.body.error.code).toBe('SHE_TOOK_IT_BACK')
    const moves = (await trail()).filter((t) => t.action === 'RESUME_LINK_MOVED')
    expect(moves.map((m) => m.allowed)).toEqual([true, true, false])
  })

  it('she may not send it again herself, and the client may not move the link at all', async () => {
    as(herEmail)
    expect((await json(await move('RENEW'))).status).toBe(403)
    as(clientEmail)
    expect((await json(await move('REVOKE'))).status).toBe(404)
  })

  it('the firm that sent her can take it back too', async () => {
    await prisma.submission.update({ where: { id: submissionId }, data: { resumeLinkRevokedAt: null, resumeLinkRevokedById: null, resumeLinkUntil: new Date(Date.now() + 86_400_000) } })
    as(FIRM)
    expect((await json(await move('REVOKE'))).status).toBe(200)
    as(clientEmail)
    expect((await open()).status).toBe(403)
    // Her own firm still holds her CV: the link governs the client only.
    as(FIRM)
    expect((await open()).status).toBe(200)
  })

  it('the firm and she each read the link on their own screen, with only the buttons they may press', async () => {
    as(FIRM)
    const sent = await json(await listSubmissions(req('GET', '/api/submissions?direction=sent&limit=100')))
    const row = (sent.body.data.submissions as any[]).find((x) => x.id === submissionId)
    expect(row.resumeLink).toMatchObject({ state: 'TAKEN_BACK', mayTakeBack: false, maySendAgain: true })
    expect(row.resumeLink.says).toContain('Your firm took the résumé link back')
    as(herEmail)
    const mine = await json(await myPipeline(req('GET', '/api/me/pipeline')))
    const hers = (mine.body.data.submissions as any[]).find((x) => x.id === submissionId)
    expect(hers.resumeLink).toMatchObject({ state: 'TAKEN_BACK', mayTakeBack: false, maySendAgain: false })
    // Sent again by the firm: she sees it open and may take it back; the firm may not send it twice.
    as(FIRM)
    expect((await json(await move('RENEW'))).status).toBe(200)
    as(herEmail)
    const again = await json(await myPipeline(req('GET', '/api/me/pipeline')))
    const open_ = (again.body.data.submissions as any[]).find((x) => x.id === submissionId)
    expect(open_.resumeLink).toMatchObject({ state: 'OPEN', mayTakeBack: true, maySendAgain: false })
    expect(open_.resumeLink.says).toContain(`${clientName} can open your résumé until`)
    as(clientEmail)
    const theirs = await json(await listSubmissions(req('GET', '/api/submissions?direction=received&limit=100')))
    const seen = (theirs.body.data.submissions as any[]).find((x) => x.id === submissionId)
    if (seen) expect(seen.resumeLink).toBeNull()
  })

  it('a firm whose ask she has not answered reads no file', async () => {
    const other = await prisma.company.findFirstOrThrow({
      where: { slug: { startsWith: 'world-' }, id: { notIn: [firmId, clientId] } },
      select: { id: true, slug: true },
    })
    const consultant = await prisma.consultantProfile.findFirstOrThrow({ where: { personId }, select: { id: true } })
    await prisma.benchListing.deleteMany({ where: { companyId: other.id, consultantId: consultant.id } })
    await prisma.benchListing.create({ data: { companyId: other.id, consultantId: consultant.id, state: 'INVITED', tier: 'MARKETING' } as any })
    as(`${other.slug}@demo.etyme.local`)
    expect((await open()).status).toBe(403)
  })
})
