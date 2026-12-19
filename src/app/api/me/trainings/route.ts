import { pluginHref } from '@/lib/plugin-registry'
import { reportingErrors } from '@/lib/alerts'
import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { isOn } from '@/lib/plugins'
import { firmsOf } from '@/lib/training/course-search-db'

/**
 * GET /api/me/trainings
 *
 * The signed-in person's Trainings, for the entry on her own dashboard
 * (Pax, 2026-12-12, the learner loop): each firm whose learning site she
 * can open (a seat or a granted listing there, or a course she joined
 * there), with what is open for her, and the address that opens it on the
 * same sign-in. Her own rows only.
 */
export const GET = reportingErrors('Your trainings', async (request: NextRequest) => {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const me = caller.person.id
  const own = await firmsOf(me)
  const joined = await prisma.enrollment.findMany({ where: { personId: me }, select: { companyId: true, status: true, course: { select: { companyId: true } } } })
  const ids = [...new Set([...own, ...joined.map((e) => e.companyId ?? e.course.companyId)])]
  const firms = await prisma.company.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, slug: true, pluginsOn: true } })
  const [assigned, paths] = await Promise.all([
    prisma.trainingAssignment.groupBy({ by: ['companyId'], where: { personId: me, completedAt: null, companyId: { in: ids } }, _count: { _all: true } }),
    prisma.learningPath.groupBy({ by: ['companyId'], where: { personId: me, state: { in: ['APPROVED', 'ACTIVE'] }, companyId: { in: ids } }, _count: { _all: true } }),
  ])
  const n = (rows: { companyId: string; _count: { _all: number } }[], id: string) => rows.find((r) => r.companyId === id)?._count._all ?? 0
  const sites = firms.filter((f) => isOn(f.pluginsOn, 'TRAIN_TO_BENCH')).map((f) => {
    const mine = joined.filter((e) => (e.companyId ?? e.course.companyId) === f.id)
    return {
      firm: f.name, slug: f.slug, href: pluginHref('TRAIN_TO_BENCH', `/${f.slug}/home`),
      assigned: n(assigned, f.id), paths: n(paths, f.id),
      inProgress: mine.filter((e) => e.status === 'IN_PROGRESS' || e.status === 'ENROLLED').length,
      finished: mine.filter((e) => e.status === 'COMPLETED').length,
    }
  }).sort((a, b) => (b.assigned + b.paths) - (a.assigned + a.paths) || a.firm.localeCompare(b.firm))
  return NextResponse.json({ data: { sites, searchHref: sites[0] ? `${sites[0].href}#search` : '/learnai' } })
})
