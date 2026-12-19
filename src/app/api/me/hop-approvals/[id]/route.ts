import { NextRequest, NextResponse } from 'next/server'
import { reportingErrors } from '@/lib/alerts'
import { getSessionEmail } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { answerHop } from '@/lib/hop-approval'

/**
 * POST /api/me/hop-approvals/:id { yes: boolean } — her answer to one hop.
 *
 * Decision 215, release 2: "the bench recruiter can ask, never approve for
 * her." Her own session only, and only her own row: a firm's seat, the
 * twin and a service caller never reach it. A yes lasts HOP_YES_DAYS and
 * names one next firm and one job; a no stands until she changes it.
 */
export const POST = reportingErrors('me/hop-approvals POST', async (request: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
  const email = await getSessionEmail()
  const person = email ? await prisma.person.findUnique({ where: { primaryEmail: email }, select: { id: true, name: true } }) : null
  if (!person) return NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Sign in to answer for yourself.' } }, { status: 401 })
  const { id } = await ctx.params
  const body = (await request.json().catch(() => null)) as { yes?: unknown } | null
  if (!body || typeof body.yes !== 'boolean') {
    return NextResponse.json({ error: { code: 'VALIDATION', message: 'Choose Approve or Decline.', field: 'yes' } }, { status: 422 })
  }
  const done = await answerHop(id, person.id, body.yes)
  if (!done.ok) return NextResponse.json({ error: { code: done.code, message: done.message } }, { status: done.status })
  return NextResponse.json({ data: { id: done.id, state: done.state, expiresAt: done.expiresAt, message: done.message } })
})
