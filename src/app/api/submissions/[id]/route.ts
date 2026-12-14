import { NextRequest, NextResponse } from 'next/server'
import { namesFor, nonSolicitOpen, nonSolicitTerms } from '@/lib/non-solicit'
import { prisma } from '@/lib/db'
import { reportingErrors } from '@/lib/alerts'
import { getCallerContext } from '@/lib/api-context'
import { accessActor, logAccess } from '@/lib/access-log'
import { profileFromSubmission } from '@/lib/candidate-onboarding/profile-from-submission'
import { reachFor, submissionsWhere } from '@/app/api/requisitions/grant-reach'

/**
 * GET /api/submissions/:id — one submission, and the way to her profile.
 *
 * Decision 211 addition 2 item 3: every submission links to the one
 * candidate profile, and the firm that put her forward opens it from here.
 * Read by the firm that sent it and the firm it was sent to; anybody else
 * reads 404, since confirming a submission exists elsewhere is itself a leak.
 */
export const GET = reportingErrors('submissions/[id] GET', async (request: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const { id } = await params
  const companyId = caller.company?.id ?? ''

  // A seat that reads submissions only by an Owner's grant reads one only
  // inside that grant, as the list does (`submissionsWhere`).
  const ownRole = caller.rolePermissions ?? caller.permissions
  const narrowed: object[] = []
  if (!['*', 'submissions.read', 'submissions.create'].some((p) => ownRole.includes(p))) {
    const granted = await reachFor(caller, 'submissions.read')
    const inGrant = granted.scope === 'UNIT' || granted.scope === 'PERSON' ? submissionsWhere(granted, caller.person.id) : null
    if (inGrant) narrowed.push(inGrant)
  }

  const s = await prisma.submission.findFirst({
    where: { id, OR: [{ fromCompanyId: companyId }, { toCompanyId: companyId }], AND: narrowed },
    select: {
      id: true, status: true, personId: true, fromCompanyId: true, toCompanyId: true, submittedAt: true,
      nonSolicitRequired: true, nonSolicitAcceptedAt: true, nonSolicitMonths: true,
      person: { select: { name: true } },
      requirement: { select: { id: true, title: true } },
      fromCompany: { select: { name: true } },
      toCompany: { select: { name: true } },
    },
  })
  if (!s) return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'No submission by that id.' } }, { status: 404 })

  logAccess({ subjectId: s.personId, ...accessActor(caller), action: 'PROFILE_VIEW', allowed: true, reason: `Opened her submission to "${s.requirement.title}"` })
  const profile = profileFromSubmission(s, companyId)
  const nameOf = await namesFor(companyId, [s])
  return NextResponse.json({
    data: {
      id: s.id,
      status: s.status,
      submittedAt: s.submittedAt,
      // Masked to the firm she was sent up to until it accepts the
      // non-solicit protecting the firm that sent her, and again once the
      // chain ends (decision 215; `namesFor`).
      person: { id: s.personId, name: nameOf(s, s.person.name, s.fromCompany.name) },
      nonSolicit: s.toCompanyId === companyId && s.nonSolicitRequired
        ? { open: nonSolicitOpen(s), terms: nonSolicitTerms(s.fromCompany.name, s.nonSolicitMonths) }
        : null,
      job: s.requirement,
      from: s.fromCompany.name,
      to: s.toCompany.name,
      profile,
    },
  })
})
