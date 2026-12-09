import { reportingErrors } from '@/lib/alerts'
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { recordAccess } from '@/lib/access-log'
import { checkShare } from '@/lib/document-share'

/**
 * GET /api/shared/:token/document/:id — one shared file, for the outside
 * recipient. The index at /api/shared/:token links here; until 2026-12-09
 * this door did not exist and every link opened a 404 (audit, 2026-12-09).
 *
 * The token is the credential, as for the index. An unknown token, a
 * withdrawn or expired share, and a document that is not on this share all
 * read the same from outside. Every open is recorded twice before a byte
 * goes out: on the share (`DocumentShareAccess`, with the item) and on the
 * person's own record (`AccessLog`), so a file that cannot be recorded is
 * not handed over.
 */
export const GET = reportingErrors('shared/document GET', async (request: NextRequest, { params }: { params: Promise<{ token: string; id: string }> }) => {
  const { token, id } = await params
  const missing = NextResponse.json({ error: { code: 'NOT_FOUND', message: 'This link is not valid.' } }, { status: 404 })

  const share = await prisma.documentShare.findUnique({
    where: { token },
    select: { id: true, companyId: true, subjectPersonId: true, recipientEmail: true, purpose: true, expiresAt: true, revokedAt: true, items: { where: { id }, select: { id: true, kind: true, refId: true, label: true } } },
  })
  if (!share) return missing
  const verdict = checkShare({ expiresAt: share.expiresAt, revokedAt: share.revokedAt }, new Date())
  if (!verdict.readable) return NextResponse.json({ error: { code: verdict.state, message: verdict.message } }, { status: 410 })
  const item = share.items[0]
  if (!item) return missing

  const file = await fileOf(item.kind, item.refId)
  if (!file) return NextResponse.json({ error: { code: 'NOT_FOUND', message: `${item.label} is not held as a file yet. Ask whoever sent this link.` } }, { status: 404 })

  await prisma.documentShareAccess.create({
    data: {
      shareId: share.id,
      itemId: item.id,
      ipAddress: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
      userAgent: request.headers.get('user-agent')?.slice(0, 200) ?? null,
    },
  })
  if (share.subjectPersonId) {
    await recordAccess([share.subjectPersonId], {
      actorCompanyId: share.companyId,
      action: 'SHARED_DOCUMENTS_OPENED',
      reason: `${item.label} opened by ${share.recipientEmail} — ${share.purpose}`,
    })
  }

  if ('url' in file) return NextResponse.redirect(file.url, 302)
  return new NextResponse(new Uint8Array(file.bytes), {
    headers: {
      'Content-Type': file.contentType ?? 'application/octet-stream',
      'Content-Disposition': `inline; filename="${file.fileName.replace(/["\r\n]/g, '')}"`,
      'Cache-Control': 'no-store',
    },
  })
})

type Held = { bytes: Uint8Array; contentType: string | null; fileName: string } | { url: string }
const webUrl = (u: string | null | undefined): Held | null => (u && /^https:\/\//.test(u) ? { url: u } : null)

/** The file behind a shared item, by its kind: the bytes where Etyme holds them, else the stored address. */
async function fileOf(kind: string, refId: string): Promise<Held | null> {
  if (kind === 'DOC_INSTANCE') {
    const d = await prisma.docInstance.findUnique({ where: { id: refId }, select: { signedFileUrl: true, fileName: true, file: { select: { bytes: true, contentType: true, fileName: true } } } })
    if (!d) return null
    if (d.file?.bytes) return { bytes: d.file.bytes, contentType: d.file.contentType ?? null, fileName: d.file.fileName }
    return webUrl(d.signedFileUrl)
  }
  if (kind === 'VERIFICATION_DOC') {
    const d = await prisma.verificationDoc.findUnique({ where: { id: refId }, select: { bytes: true, contentType: true, fileName: true, fileUrl: true } })
    if (!d) return null
    if (d.bytes) return { bytes: d.bytes, contentType: d.contentType, fileName: d.fileName }
    return webUrl(d.fileUrl)
  }
  if (kind === 'VISA_DOCUMENT') {
    const d = await prisma.visaDocument.findUnique({ where: { id: refId }, select: { fileUrl: true } })
    return webUrl(d?.fileUrl)
  }
  return null
}
