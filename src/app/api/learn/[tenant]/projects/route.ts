import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { learnTenant } from '@/lib/training/learn-read'
import { mySubmissions, submitProject } from '@/lib/training/grading-db'

const NOT_FOUND = { error: { code: 'NOT_FOUND', message: 'There is no learning site at this address.' } }

/**
 * GET and POST /api/learn/:tenant/projects (decision 168)
 *
 * A signed-in learner's own project submissions on one track, and her
 * submit. The work is hers; an agent drafts a grade, and a person confirms
 * it before the project counts toward finishing the track.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ tenant: string }> }) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const { tenant } = await params
  const t = await learnTenant(tenant)
  if (!t) return NextResponse.json(NOT_FOUND, { status: 404 })
  const track = new URL(request.url).searchParams.get('track') ?? ''
  return NextResponse.json({ data: { submissions: await mySubmissions(t.id, caller.person.id, track) } }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ tenant: string }> }) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const { tenant } = await params
  const t = await learnTenant(tenant)
  if (!t) return NextResponse.json(NOT_FOUND, { status: 404 })
  const body = await request.json().catch(() => ({}))
  if (typeof body.track !== 'string' || typeof body.project !== 'string') {
    return NextResponse.json({ error: { code: 'VALIDATION', message: 'Say which track and which project.' } }, { status: 422 })
  }
  const r = await submitProject({ tenantId: t.id, tenantName: t.name, personId: caller.person.id, personName: caller.person.name, trackKey: body.track, projectKey: body.project, answers: body.answers, link: body.link })
  if (!r.ok) return NextResponse.json({ error: { code: r.status === 422 ? 'VALIDATION' : 'REFUSED', message: r.says, ...(r.field ? { field: r.field } : {}) } }, { status: r.status })
  return NextResponse.json({ data: { submission: r.submission, draftSays: r.draftSays } }, { status: 201 })
}
