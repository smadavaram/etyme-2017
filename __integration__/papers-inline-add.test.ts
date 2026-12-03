import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { POST as addConsultant } from '@/app/api/consultants/route'
import { POST as filePetition } from '@/app/api/compliance/petitions/route'
import { POST as documents } from '@/app/api/documents/route'

/**
 * D-007 rows 25 and 26 (decision 151): a person added inline beside the
 * petition picker or the document request picker is asked onto the bench
 * and is not on the books until her yes. Neither route starts anything
 * for her before it.
 */

const OWNER = 'world-brightmoor@demo.etyme.local'
let personId = ''

beforeAll(async () => {
  await freshWorld()
  as(OWNER)
  const added = await json(await addConsultant(req('POST', '/api/consultants', { name: 'Isolde Farrowmere', email: 'isolde.farrowmere@papers.example', forPlacement: true }) as any))
  expect(added.status, JSON.stringify(added.body)).toBe(201)
  expect(added.body.data.listing.status).not.toBe('GRANTED')
  personId = added.body.data.consultant.personId as string
}, 600_000)

describe('a person added from a papers picker waits on her own yes', () => {
  it('no petition can be filed for a person added inline before she says yes', async () => {
    as(OWNER)
    const r = await json(await filePetition(req('POST', '/api/compliance/petitions', { personId, type: 'H1B', country: 'US' }) as any))
    expect(r.status, JSON.stringify(r.body)).toBe(403)
    expect(await prisma.visaPetition.count({ where: { personId } })).toBe(0)
  })

  it('no document request can be made of a person added inline before she says yes', async () => {
    as(OWNER)
    const t = await json(await documents(req('POST', '/api/documents', { type: 'template', name: 'Non-disclosure agreement', audience: 'CANDIDATE', needsSignature: true }) as any))
    expect(t.status, JSON.stringify(t.body)).toBeLessThan(300)
    const templateId = t.body.data?.template?.id ?? t.body.data?.id
    const r = await json(await documents(req('POST', '/api/documents', { type: 'instance', templateId, subjectType: 'PERSON', subjectId: personId }) as any))
    expect(r.status, JSON.stringify(r.body)).toBe(409)
    expect(await prisma.docInstance.count({ where: { subjectType: 'PERSON', subjectId: personId } })).toBe(0)
  })
})
