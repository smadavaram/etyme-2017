import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, freshWorld } from './harness'
import { NextRequest } from 'next/server'
import { GET as openIndex } from '@/app/api/shared/[token]/route'
import { GET as openDocument } from '@/app/api/shared/[token]/document/[id]/route'

/**
 * Audit 2026-12-09: the shared-documents index linked each file to
 * /api/shared/<token>/document/<id>, and no such page existed, so every
 * shared file opened a 404 and its read was never recorded.
 */
const at = (path: string) => new NextRequest(new URL(path, 'http://localhost'), { headers: { 'user-agent': 'test' } })
const w: Record<string, string> = {}

beforeAll(async () => {
  await freshWorld()
  const person = await prisma.person.findFirstOrThrow({ select: { id: true } })
  const company = await prisma.company.findFirstOrThrow({ select: { id: true } })
  const v = await prisma.verification.create({ data: { personId: person.id, type: 'I9_EVERIFY', uploadedById: person.id }, select: { id: true } })
  const doc = await prisma.verificationDoc.create({
    data: { verificationId: v.id, fileName: 'i9.pdf', fileUrl: 'held', bytes: Buffer.from('%PDF-1.4 test'), contentType: 'application/pdf', sizeBytes: 13 },
    select: { id: true },
  })
  const share = await prisma.documentShare.create({
    data: {
      companyId: company.id, recipientEmail: 'counsel@law-office.example', purpose: 'Visa filing', subjectPersonId: person.id,
      token: 'share-token-test-1', expiresAt: new Date(Date.now() + 7 * 86_400_000), createdById: person.id,
      items: { create: [{ kind: 'VERIFICATION_DOC', refId: doc.id, label: 'Form I-9' }] },
    },
    select: { id: true, items: { select: { id: true } } },
  })
  Object.assign(w, { personId: person.id, shareId: share.id, itemId: share.items[0].id })
})

describe('a shared document', () => {
  it('every link on the shared index opens a real page that returns the file', async () => {
    const index = await (await openIndex(at('/api/shared/share-token-test-1'), { params: Promise.resolve({ token: 'share-token-test-1' }) })).json()
    const href = index.data.documents[0].href as string
    expect(href).toBe(`/api/shared/share-token-test-1/document/${w.itemId}`)
    const res = await openDocument(at(href), { params: Promise.resolve({ token: 'share-token-test-1', id: w.itemId }) })
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('application/pdf')
    expect(Buffer.from(await res.arrayBuffer()).toString()).toContain('%PDF')
  })
  it('opening a shared file writes the read on the person’s own record and on the share', async () => {
    const logs = await prisma.accessLog.count({ where: { subjectId: w.personId, action: 'SHARED_DOCUMENTS_OPENED', reason: { contains: 'Form I-9 opened by' } } })
    expect(logs).toBeGreaterThan(0)
    expect(await prisma.documentShareAccess.count({ where: { shareId: w.shareId, itemId: w.itemId } })).toBe(1)
  })
  it('a document that is not on the share reads as not found and writes nothing', async () => {
    const before = await prisma.documentShareAccess.count({ where: { shareId: w.shareId } })
    const res = await openDocument(at('/x'), { params: Promise.resolve({ token: 'share-token-test-1', id: 'not-on-this-share' }) })
    expect(res.status).toBe(404)
    expect(await prisma.documentShareAccess.count({ where: { shareId: w.shareId } })).toBe(before)
  })
  it('a withdrawn share opens no file', async () => {
    await prisma.documentShare.update({ where: { id: w.shareId }, data: { revokedAt: new Date() } })
    const res = await openDocument(at('/x'), { params: Promise.resolve({ token: 'share-token-test-1', id: w.itemId }) })
    expect(res.status).toBe(410)
  })
})
