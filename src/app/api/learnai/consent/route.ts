import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { learnTenant } from '@/lib/training/learn-read'
import { COURSE_TENANT_SLUG } from '@/lib/public-site/course-door-page'
import { recordLearnConsent, safeNext } from '@/lib/public-site/learnai-consent'

/**
 * POST /api/learnai/consent — a signed-in person's yes to "Continue to
 * LearnAI as …". Her own session, never a second sign-in (decision 137).
 * Writes the yes once on the record and answers where to go next.
 */
export async function POST(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const body = await request.json().catch(() => ({})) as { course?: unknown; next?: unknown }
  const course = typeof body.course === 'string' && /^[a-z0-9-]{1,40}$/.test(body.course) ? body.course : 'learnai'
  const site = await learnTenant(COURSE_TENANT_SLUG).catch(() => null)
  const r = await recordLearnConsent({ personId: caller.person.id, companyId: site?.id ?? null, course })
  return NextResponse.json({ data: { written: r.written, next: safeNext(body.next, COURSE_TENANT_SLUG) } })
}
