import { NextRequest, NextResponse } from 'next/server'
import { reportingErrors } from '@/lib/alerts'
import { prisma } from '@/lib/db'
import { readHop, hopAskLine, answerHop, HOP_YES_DAYS } from '@/lib/hop-approval'

/**
 * GET  /api/hop-approval/:token — what she is asked
 * POST /api/hop-approval/:token — her answer { yes: boolean }
 *
 * Her link, for someone with no sign-in (decision 215, release 2). The
 * token names one ask and nothing else. GET only reads: a mail scanner
 * opening the link must never answer for her.
 */
async function load(token: string) {
  const id = readHop(token)
  if (!id) return null
  return prisma.hopApproval.findUnique({
    where: { id },
    select: {
      id: true, personId: true, state: true, expiresAt: true, usedAt: true, toEmail: true,
      fromCompany: { select: { name: true } }, toCompany: { select: { name: true } }, requirement: { select: { title: true } },
    },
  })
}

const gone = () => NextResponse.json({ error: { code: 'NOT_FOUND', message: 'This link does not work. Ask the firm to send it again.' } }, { status: 404 })

export const GET = reportingErrors('hop-approval GET', async (_r: NextRequest, ctx: { params: Promise<{ token: string }> }) => {
  const row = await load((await ctx.params).token)
  if (!row) return gone()
  const now = new Date()
  const state = row.usedAt ? 'SENT' : row.state === 'APPROVED' && row.expiresAt && row.expiresAt <= now ? 'EXPIRED' : row.state
  return NextResponse.json({
    data: {
      line: hopAskLine({ fromFirm: row.fromCompany.name, nextFirm: row.toCompany?.name ?? row.toEmail ?? 'the next firm', job: row.requirement.title }),
      state,
      yesDays: HOP_YES_DAYS,
      expiresAt: row.expiresAt?.toISOString() ?? null,
    },
  })
})

export const POST = reportingErrors('hop-approval POST', async (request: NextRequest, ctx: { params: Promise<{ token: string }> }) => {
  const row = await load((await ctx.params).token)
  if (!row) return gone()
  const body = (await request.json().catch(() => null)) as { yes?: unknown } | null
  if (!body || typeof body.yes !== 'boolean') {
    return NextResponse.json({ error: { code: 'VALIDATION', message: 'Choose Approve or Decline.', field: 'yes' } }, { status: 422 })
  }
  const done = await answerHop(row.id, row.personId, body.yes)
  if (!done.ok) return NextResponse.json({ error: { code: done.code, message: done.message } }, { status: done.status })
  return NextResponse.json({ data: { state: done.state, expiresAt: done.expiresAt, message: done.message } })
})
