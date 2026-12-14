import { reportingErrors } from '@/lib/alerts'
import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { namedFirms, readScope } from '@/lib/training/course-search'
import { findCourses } from '@/lib/training/course-search-db'

/**
 * GET /api/learn/search?q=&scope=own|named|directory&firms=slug,slug
 *
 * Trainings search for anybody signed in, a firm's seat or a learner (Pax,
 * 2026-12-12): her own firms' courses, the published courses of firms she
 * names, or the full directory. Free and paid side by side, and nothing is
 * ever charged.
 */
export const GET = reportingErrors('Trainings search', async (request: NextRequest) => {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const sp = request.nextUrl.searchParams
  const scope = readScope(sp.get('scope'))
  const named = namedFirms(sp.get('firms'))
  if (scope === 'NAMED' && named.length === 0) {
    return NextResponse.json({ error: { code: 'VALIDATION', message: 'Name at least one firm to search.', field: 'firms' } }, { status: 422 })
  }
  const found = await findCourses({ personId: caller.person.id, q: (sp.get('q') ?? '').slice(0, 100), scope, named })
  return NextResponse.json({ data: { scope, found } })
})
