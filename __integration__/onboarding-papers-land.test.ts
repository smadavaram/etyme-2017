/**
 * Decision 215, release 2: document upload in onboarding fixed.
 *
 * A candidate a firm is onboarding files her papers on her own page. Until
 * 2026-12-13 a paper she filed there stayed on her own page alone: no
 * contract line asked for it, so the firm that asked her to onboard never
 * saw it. Now it lands on her record at that firm, as arrived and not
 * examined, with its file behind the firm's logged paperwork door, and
 * only while she holds her yes to that firm.
 */
import { describe, it, expect, beforeAll, vi } from 'vitest'

vi.mock('next-auth/next', () => ({ getServerSession: async () => null }))
import { as, req, json, freshWorld, prisma } from './harness'
import { GET as candidates } from '@/app/api/consultants/route'
import { POST as askOnboarding } from '@/app/api/consultants/[id]/onboarding/route'
import { POST as herOnboarding } from '@/app/api/me/onboarding/route'
import { POST as herDocs } from '@/app/api/me/onboarding/documents/route'
import { POST as resumesPost, GET as resumesGet } from '@/app/api/me/resumes/route'
import { PUT as ownPaper } from '@/app/api/me/papers/route'
import { GET as paperFile } from '@/app/api/documents/[id]/file/route'

const FIRM = 'world-brightmoor@demo.etyme.local'
let profileId = ''
let personId = ''
let herEmail = ''
let herName = ''
let listingId = ''
let firmId = ''

function upload(fields: Record<string, string>, file: { name: string; type: string; text: string }) {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  fd.set('file', new File([file.text], file.name, { type: file.type }))
  return new Request('http://localhost/x', { method: 'PUT', body: fd }) as any
}
const paper = (key: string, text: string) =>
  upload({ key, about: 'ME', issuer: 'Example Board', number: 'A1', validUntil: '2028-01-01', year: '2015', qualification: 'BSc' }, { name: `${key.toLowerCase()}.pdf`, type: 'application/pdf', text: `%PDF-1.4 ${text}` })

async function rowAtFirm() {
  as(FIRM)
  const c = await json(await candidates(req('GET', '/api/consultants?limit=200')))
  return (c.body.data.consultants as any[]).find((x) => x.id === profileId)
}
const atFirm = () => prisma.docInstance.findMany({
  where: { template: { companyId: firmId }, subjectType: 'PERSON', subjectId: personId },
  select: { id: true, status: true, examinedAt: true, template: { select: { name: true } }, file: { select: { bytes: true } } },
})

beforeAll(async () => {
  await freshWorld()
  const l = await prisma.benchListing.findFirstOrThrow({
    where: { company: { slug: 'world-brightmoor' }, state: 'GRANTED', revokedAt: null },
    select: { id: true, companyId: true, consultant: { select: { id: true, personId: true, person: { select: { primaryEmail: true, name: true } } } } },
  })
  profileId = l.consultant.id; personId = l.consultant.personId; listingId = l.id; firmId = l.companyId
  herEmail = l.consultant.person.primaryEmail; herName = l.consultant.person.name
}, 600_000)

describe('her onboarding papers land on her record at the firm', () => {
  it('before her yes to onboarding, a paper she files stays with her and the firm sees nothing', async () => {
    as(FIRM)
    const a = await askOnboarding(req('POST', `/api/consultants/${profileId}/onboarding`), { params: Promise.resolve({ id: profileId }) })
    expect(a.status).toBe(200)
    as(herEmail)
    const p = await json(await ownPaper(paper('CERTIFICATION', 'before')))
    expect(p.status).toBe(201)
    expect(p.body.data.sentTo).toBeNull()
    expect(await atFirm()).toHaveLength(0)
    expect((await rowAtFirm()).documents).toBeNull()
  })

  it('after her yes, every document she sends lands on her record at the firm', async () => {
    as(herEmail)
    expect((await herOnboarding(req('POST', '/api/me/onboarding', { accept: true }))).status).toBe(200)

    const fd = new FormData(); fd.set('file', new File(['CV text'], 'cv.txt', { type: 'text/plain' }))
    expect((await resumesPost(new Request('http://localhost/x', { method: 'POST', body: fd }) as any)).status).toBe(200)

    const [first, ...rest] = herName.split(' ')
    const last = rest.join(' ') || first
    const s1 = await herDocs(req('POST', '/api/me/onboarding/documents', {
      kind: 'I9_SECTION1', firstName: first, lastName: last, address: '1 Main St', city: 'Denver', state: 'CO', zip: '80202',
      status: 'CITIZEN', signature: `${first} ${last}`, attest: true,
    }))
    expect(s1.status).toBe(200)
    const bgc = await herDocs(req('POST', '/api/me/onboarding/documents', { kind: 'BGC_CONSENT', signature: herName, consent: true }))
    expect(bgc.status).toBe(200)

    const cert = await json(await ownPaper(paper('PROFESSIONAL_LICENSE', 'license-bytes')))
    expect(cert.status).toBe(201)
    expect(cert.body.data.sentTo?.firmId).toBe(firmId)
    expect(cert.body.data.says).toContain('It went to')

    const papers = await atFirm()
    expect(papers).toHaveLength(1)
    expect(papers[0].status).toBe('UPLOADED')
    expect(papers[0].examinedAt).toBeNull()
    expect(Buffer.from(papers[0].file!.bytes).toString()).toContain('license-bytes')

    const row = await rowAtFirm()
    expect(row.documents.i9Done).toBe(true)
    expect(row.documents.consentDone).toBe(true)
    expect(row.documents.papers).toEqual([
      { id: papers[0].id, name: papers[0].template.name, examined: false, url: `/api/documents/${papers[0].id}/file` },
    ])

    as(FIRM)
    const r = await json(await resumesGet(req('GET', `/api/me/resumes?personId=${personId}`)))
    expect(r.body.data.versions.some((v: any) => v.isCurrent && v.fileName === 'cv.txt')).toBe(true)
  })

  it('the firm opens the file through its logged paperwork door', async () => {
    const [p] = await atFirm()
    as(FIRM)
    const before = await prisma.accessLog.count({ where: { subjectId: personId } })
    const res = await paperFile(req('GET', `/api/documents/${p.id}/file`) as any, { params: Promise.resolve({ id: p.id }) })
    expect(res.status).toBe(200)
    expect(Buffer.from(await res.arrayBuffer()).toString()).toContain('license-bytes')
    expect(await prisma.accessLog.count({ where: { subjectId: personId } })).toBeGreaterThan(before)
  })

  it('the same file sent twice is one paper at the firm', async () => {
    as(herEmail)
    expect((await ownPaper(paper('PROFESSIONAL_LICENSE', 'license-bytes'))).status).toBe(201)
    expect(await atFirm()).toHaveLength(1)
  })

  it('once she takes back her yes to the firm, nothing new reaches it', async () => {
    await prisma.benchListing.update({ where: { id: listingId }, data: { revokedAt: new Date() } })
    as(herEmail)
    const p = await json(await ownPaper(paper('DEGREE', 'after-withdrawal')))
    expect(p.status).toBe(201)
    expect(p.body.data.sentTo).toBeNull()
    expect(await atFirm()).toHaveLength(1)
  })
})
