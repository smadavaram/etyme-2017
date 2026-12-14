import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { hasPermission } from '@/lib/permissions'
import { reportingErrors } from '@/lib/alerts'
import { NAICS_LIST, naicsSays, readTermsEdit, termsSavedSays } from '@/lib/naics'

/**
 * GET   /api/requirements/:id/terms — a job's NAICS codes and industries
 * PATCH /api/requirements/:id/terms — change them
 *
 * Decision 212. A job's code says what kind of work it is, and matches the
 * people who hold that code. Industries served is kept apart and is never
 * a code. A job keeps its words in its own description, so it has no
 * search terms of its own.
 *
 * A job is its own company's: another firm's job is answered exactly as an
 * id that does not exist (decision 61). Changing it takes the right to
 * change job requests.
 */

async function ownJob(request: NextRequest, id: string, write: boolean) {
  const { caller, error } = await getCallerContext(request)
  if (error) return { job: null, error }
  const job = await prisma.requirement.findUnique({
    where: { id },
    select: { id: true, companyId: true, naicsCodes: true, industriesServed: true },
  })
  if (!job || !caller.company || job.companyId !== caller.company.id) {
    return { job: null, error: NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Requirement not found' } }, { status: 404 }) }
  }
  if (write && !hasPermission(caller.permissions, 'requirements.write')) {
    return {
      job: null,
      error: NextResponse.json(
        { error: { code: 'FORBIDDEN', message: 'Your role cannot change a job request. Ask whoever raises job requests at your company.' } },
        { status: 403 }
      ),
    }
  }
  return { job, error: null }
}

function shape(j: { naicsCodes: string[]; industriesServed: string[] }) {
  return {
    naicsCodes: j.naicsCodes.map((code) => ({ code, says: naicsSays(code) ?? code })),
    industriesServed: j.industriesServed,
  }
}

export const GET = reportingErrors('Job NAICS codes', async function get(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { job, error } = await ownJob(request, id, false)
  if (error) return error
  return NextResponse.json({ data: { ...shape(job!), naicsList: NAICS_LIST } })
})

export const PATCH = reportingErrors('Job NAICS codes', async function patch(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { job, error } = await ownJob(request, id, true)
  if (error) return error

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: { code: 'VALIDATION', message: 'Send the NAICS codes or industries served to save.' } }, { status: 422 })
  }
  if (body?.searchTerms !== undefined) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', field: 'searchTerms', message: 'A job is found by its own description, so it has no search terms. Put the words in the description.' } },
      { status: 422 }
    )
  }
  const terms = readTermsEdit(body ?? {})
  if (!terms.ok) {
    return NextResponse.json({ error: { code: 'VALIDATION', message: terms.says, field: terms.field } }, { status: 422 })
  }
  const said = termsSavedSays(terms.data)
  if (said.length === 0) {
    return NextResponse.json({ error: { code: 'VALIDATION', message: 'Nothing to save. Send NAICS codes or industries served.' } }, { status: 422 })
  }
  const saved = await prisma.requirement.update({
    where: { id: job!.id },
    data: { naicsCodes: terms.data.naicsCodes, industriesServed: terms.data.industriesServed },
    select: { naicsCodes: true, industriesServed: true },
  })
  return NextResponse.json({ data: shape(saved), said })
})
