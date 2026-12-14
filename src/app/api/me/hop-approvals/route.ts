import { NextRequest, NextResponse } from 'next/server'
import { reportingErrors } from '@/lib/alerts'
import { getSessionEmail } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { hopAskLine } from '@/lib/hop-approval'

/**
 * GET /api/me/hop-approvals — where firms ask to send her, and what she said.
 *
 * Decision 215, release 2: she approves each upward hop, one named next
 * firm and one job, with an expiry. Her own session only: no firm's seat
 * reaches this route, so no firm reads or answers her asks here.
 */
export const GET = reportingErrors('me/hop-approvals GET', async (_request: NextRequest) => {
  const email = await getSessionEmail()
  const person = email ? await prisma.person.findUnique({ where: { primaryEmail: email }, select: { id: true } }) : null
  if (!person) return NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Sign in to answer for yourself.' } }, { status: 401 })
  const rows = await prisma.hopApproval.findMany({
    where: { personId: person.id },
    orderBy: { askedAt: 'desc' },
    take: 50,
    select: {
      id: true, state: true, askedAt: true, decidedAt: true, expiresAt: true, usedAt: true, toEmail: true,
      fromCompany: { select: { name: true } }, toCompany: { select: { name: true } }, requirement: { select: { title: true } },
    },
  })
  const now = new Date()
  return NextResponse.json({
    data: rows.map((r) => {
      const nextFirm = r.toCompany?.name ?? r.toEmail ?? ''
      const lapsed = r.state === 'APPROVED' && !!r.expiresAt && r.expiresAt <= now
      return {
        id: r.id,
        state: lapsed ? 'EXPIRED' : r.state,
        line: hopAskLine({ fromFirm: r.fromCompany.name, nextFirm, job: r.requirement.title }),
        fromFirm: r.fromCompany.name,
        nextFirm,
        job: r.requirement.title,
        askedAt: r.askedAt.toISOString(),
        expiresAt: r.expiresAt?.toISOString() ?? null,
        sent: !!r.usedAt,
      }
    }),
  })
})
