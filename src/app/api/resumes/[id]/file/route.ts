import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { logAccess, recordRefusal } from '@/lib/access-log'
import { mayRead } from '@/lib/resumes'
import { resumeLinkLive, resumeLinkClosedSays, chainEndedSays } from '@/lib/resume-link'
import { chainsOpen } from '@/lib/masked-profile'
import { nonSolicitOpen, NON_SOLICIT_OPEN_SAYS } from '@/lib/non-solicit'

/**
 * GET /api/resumes/:id/file — the document itself.
 *
 * Three people may open it: the person; an agency she said yes to or
 * that employs her; and a company it was sent to with a submission, only
 * while that send's private link is live (`lib/resume-link`, decision 215:
 * it expires in seven days and can be taken back). It is never mailed.
 *
 * Every read is logged, like any other read of somebody's file.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  const { id } = await params

  const resume = await prisma.resume.findUnique({
    where: { id },
    select: {
      id: true, personId: true, fileName: true, contentType: true, bytes: true,
      url: true, storage: true,
      person: {
        select: {
          consultant: {
            // Only a bench she said yes to: an ask she has not answered,
            // or a listing a partner shared, reads no file (decision 215).
            select: { listings: { where: { revokedAt: null, state: 'GRANTED' }, select: { companyId: true } } },
          },
          // The firm that employs them, which needs no listing to hold
          // their CV — an employer does not put its own W2 on a bench.
          contexts: {
            where: { revokedAt: null, type: 'EMPLOYEE' },
            select: { companyId: true },
          },
        },
      },
      submissions: {
        select: {
          id: true, toCompanyId: true, submittedAt: true, resumeLinkUntil: true, resumeLinkRevokedAt: true,
          nonSolicitRequired: true, nonSolicitAcceptedAt: true,
          fromCompany: { select: { name: true } },
        },
      },
    },
  })

  if (!resume) {
    return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'No such CV.' } }, { status: 404 })
  }

  // A firm it was sent to opens it only while that send's link is live
  // (`lib/resume-link`): seven days, until taken back.
  const now = new Date()
  // A send across a layer closes with its chain: once the chain ends, the
  // reveal ends (the owner's ruling for the six-piece build).
  const chainOpen = await chainsOpen(resume.submissions.filter((s) => s.nonSolicitRequired).map((s) => s.id))
  const chainEnded = (s: { id: string; nonSolicitRequired: boolean }) => s.nonSolicitRequired && !chainOpen.has(s.id)
  const live = resume.submissions.filter((s) => resumeLinkLive(s, now) && !chainEnded(s))
  const read = mayRead(
    { personId: caller.person.id, companyId: caller.company?.id },
    {
      personId: resume.personId,
      listedTo: resume.person.consultant?.listings.map((l) => l.companyId) ?? [],
      employedBy: resume.person.contexts.flatMap((c) => (c.companyId ? [c.companyId] : [])),
    },
    live.map((s) => s.toCompanyId)
  )
  const closed = !read.ok && caller.company?.id
    ? resume.submissions.filter((s) => s.toCompanyId === caller.company!.id).sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime())[0]
    : undefined
  const viaLink = read.ok && !!caller.company?.id && live.some((s) => s.toCompanyId === caller.company!.id) && read.reason.includes('sent to them')
  // A hop across business layers opens only once the receiving firm has
  // accepted the non-solicit protecting the firm that sent her.
  const mine = viaLink ? live.filter((s) => s.toCompanyId === caller.company!.id) : []
  const unaccepted = viaLink && mine.every((s) => nonSolicitOpen(s)) ? mine[0] : undefined
  const allowed = closed
    ? { ok: false as const, reason: resumeLinkLive(closed, now) && chainEnded(closed) ? chainEndedSays(closed.fromCompany.name) : resumeLinkClosedSays(closed, closed.fromCompany.name) }
    : unaccepted
      ? { ok: false as const, reason: NON_SOLICIT_OPEN_SAYS(unaccepted.fromCompany.name) }
      : read

  // A read is recorded without holding the file back for it; a refusal
  // is awaited before the 403 leaves, so a frozen function cannot drop
  // the one row an auditor asks for first. This used to end in
  // `.catch(() => {})`, so a failed write vanished; both paths now report.
  const trail = {
    actorPersonId: caller.person.id,
    actorCompanyId: caller.company?.id,
    action: 'RESUME_READ' as const,
    reason: allowed.reason,
  }
  if (allowed.ok) logAccess({ ...trail, subjectId: resume.personId, allowed: true })
  else await recordRefusal([resume.personId], { ...trail, allowed: false })

  if (!allowed.ok) {
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: allowed.reason } }, { status: 403 })
  }

  if (resume.storage === 'URL' && resume.url) {
    // The firm it was sent to never gets the stored address: that would
    // outlive the link. It reads the bytes through this door.
    if (viaLink) {
      const r = await fetch(resume.url).catch(() => null)
      if (!r || !r.ok || !r.body) {
        return NextResponse.json({ error: { code: 'NO_FILE', message: 'The file could not be read. Ask the firm that sent it.' } }, { status: 502 })
      }
      return new NextResponse(r.body, {
        headers: {
          'Content-Type': resume.contentType,
          'Content-Disposition': `inline; filename="${resume.fileName.replace(/"/g, '')}"`,
          'Cache-Control': 'private, no-store',
        },
      })
    }
    return NextResponse.redirect(resume.url)
  }

  if (!resume.bytes) {
    return NextResponse.json(
      { error: { code: 'NO_FILE', message: 'The file is missing. Upload it again.' } },
      { status: 410 }
    )
  }

  return new NextResponse(new Uint8Array(resume.bytes), {
    headers: {
      'Content-Type': resume.contentType,
      // Inline: a recruiter opening a CV wants to read it, not download it.
      'Content-Disposition': `inline; filename="${resume.fileName.replace(/"/g, '')}"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
