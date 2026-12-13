import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { hasPermission, askTheDesk } from '@/lib/permissions'
import { prisma } from '@/lib/db'
import { reportingErrors } from '@/lib/alerts'
import {
  NON_SOLICIT_DEFAULT_MONTHS, NON_SOLICIT_MIN_MONTHS, NON_SOLICIT_WARN_PAST_MONTHS,
  nonSolicitWarning, readNonSolicitMonths, workStateCode, nonSolicitStateSuggestion, logStateSuggestionShown,
} from '@/lib/non-solicit'

/**
 * GET   /api/settings/non-solicit — how long this firm's non-solicit lasts
 * PATCH /api/settings/non-solicit { months } — change it; months null or "none" is no end date
 *
 * The length is the sending firm's to set, 12 months unless it says
 * otherwise, with no upper limit and no end date allowed (Sharath,
 * 2026-12-13). Past 24 months, or with no end date, the answer carries a
 * note for information only: some states limit how long they enforce one. Any seat of the firm may read it; only the settings desk may
 * change it. A change applies to submissions sent from then on; terms a
 * firm already accepted keep the length they were sent with.
 */

async function guard(request: NextRequest, change: boolean) {
  const { caller, error } = await getCallerContext(request)
  if (error) return { caller: null, error }
  if (!caller.company) {
    return {
      caller: null,
      error: NextResponse.json(
        { error: { code: 'NO_COMPANY', message: 'A non-solicit is set by a firm, and you are not signed in at one.' } },
        { status: 403 }
      ),
    }
  }
  if (change && !hasPermission(caller.permissions, 'settings.manage')) {
    return {
      caller: null,
      error: NextResponse.json(
        {
          error: {
            code: 'FORBIDDEN',
            message: askTheDesk({ doing: 'Changing how long this firm’s non-solicit lasts', needs: 'settings.manage', kind: caller.company?.kind, companyName: caller.company?.name }),
          },
        },
        { status: 403 }
      ),
    }
  }
  return { caller, error: null }
}

function view(months: number | null) {
  return {
    months,
    noEndDate: months === null,
    defaultMonths: NON_SOLICIT_DEFAULT_MONTHS,
    minMonths: NON_SOLICIT_MIN_MONTHS,
    warnPastMonths: NON_SOLICIT_WARN_PAST_MONTHS,
    warning: nonSolicitWarning(months),
  }
}

export const GET = reportingErrors('Non-solicit length read', async function get(request: NextRequest) {
  const { caller, error } = await guard(request, false)
  if (error) return error
  const companyId = caller!.company!.id
  const firm = await prisma.company.findUniqueOrThrow({ where: { id: companyId }, select: { nonSolicitMonths: true } })
  // Where the firm's own non-solicits are for work in a state that may not
  // enforce them: a suggestion per state, never a block (Sharath, 2026-12-13).
  const sent = await prisma.submission.findMany({
    where: { fromCompanyId: companyId, nonSolicitRequired: true },
    select: { requirement: { select: { location: true, site: { select: { state: true } } } }, person: { select: { consultant: { select: { location: true } } } } },
    take: 2000,
  })
  const counts = new Map<string, number>()
  for (const x of sent) {
    const code = workStateCode(x.requirement.site?.state, x.requirement.location, x.person.consultant?.location)
    if (code && nonSolicitStateSuggestion(code)) counts.set(code, (counts.get(code) ?? 0) + 1)
  }
  const stateSuggestions = Array.from(counts, ([state, n]) => ({ state, submissions: n, says: nonSolicitStateSuggestion(state, n)! }))
  if (stateSuggestions.length) await logStateSuggestionShown(prisma, companyId, stateSuggestions.map((x) => x.state), 'settings')
  return NextResponse.json({ data: { ...view(firm.nonSolicitMonths), stateSuggestions } })
})

export const PATCH = reportingErrors('Non-solicit length set', async function patch(request: NextRequest) {
  const { caller, error } = await guard(request, true)
  if (error) return error
  const body = await request.json().catch(() => ({}))
  const read = readNonSolicitMonths(body.months)
  if (!read.ok) {
    return NextResponse.json({ error: { code: 'VALIDATION', message: read.message, field: 'months' } }, { status: 422 })
  }
  await prisma.company.update({ where: { id: caller!.company!.id }, data: { nonSolicitMonths: read.months } })
  return NextResponse.json({
    data: {
      ...view(read.months),
      message: 'Saved. Submissions you send from now on carry this length; terms already accepted keep theirs.',
    },
  })
})
