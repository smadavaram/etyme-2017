import { prisma } from '@/lib/db'
import { isOn } from '@/lib/plugins'
import { COURSE_TENANT_SLUG } from '@/lib/public-site/course-door-page'
import { isFree, searchCourses, type Found, type Scope } from './course-search'

/** The firms a person belongs to for training: a seat there, or a listing she granted. */
export async function firmsOf(personId: string): Promise<string[]> {
  const p = await prisma.person.findUnique({
    where: { id: personId },
    select: {
      contexts: { where: { revokedAt: null, companyId: { not: null } }, select: { companyId: true } },
      consultant: { select: { listings: { where: { state: 'GRANTED', revokedAt: null }, select: { companyId: true } } } },
    },
  })
  if (!p) return []
  return [...new Set([...p.contexts.map((c) => c.companyId!), ...(p.consultant?.listings ?? []).map((l) => l.companyId)])]
}

export async function findCourses(o: { personId: string; q: string; scope: Scope; named: string[] }): Promise<Found[]> {
  const own = await firmsOf(o.personId)
  const shelf = await prisma.company.findUnique({ where: { slug: COURSE_TENANT_SLUG }, select: { id: true } })
  const where =
    o.scope === 'OWN' ? { companyId: { in: own } }
    : o.scope === 'NAMED' ? { company: { slug: { in: o.named } } }
    : { OR: [{ companyId: { in: own } }, { isPublic: true }, ...(shelf ? [{ companyId: shelf.id }] : [])] }
  const rows = await prisma.course.findMany({
    where, take: 500,
    select: { id: true, title: true, description: true, category: true, trackKey: true, price: true, isPublic: true, company: { select: { id: true, name: true, slug: true, pluginsOn: true } } },
  })
  const mine = await prisma.enrollment.findMany({ where: { personId: o.personId, courseId: { in: rows.map((r) => r.id) } }, select: { courseId: true, status: true } })
  return searchCourses(
    rows.map((r) => ({ ...r, firm: { id: r.company.id, name: r.company.name, slug: r.company.slug, open: isOn(r.company.pluginsOn, 'TRAIN_TO_BENCH') } })),
    { q: o.q, scope: o.scope, own: new Set(own), named: new Set(o.named), shelfFirmId: shelf?.id ?? null, enrolled: new Map(mine.map((m) => [m.courseId, m.status])) },
  )
}

/**
 * A course a learner may join (Pax, 2026-12-12): its firm's Trainings are on,
 * and it is published, one of her own firms', or on the LearnAI shelf.
 * Answers whether it is free, never its amount.
 */
export async function courseToJoin(personId: string, courseId: string) {
  const c = await prisma.course.findUnique({ where: { id: courseId }, select: { id: true, title: true, trackKey: true, price: true, isPublic: true, companyId: true, company: { select: { name: true, slug: true, pluginsOn: true } } } })
  if (!c || !isOn(c.company.pluginsOn, 'TRAIN_TO_BENCH')) return null
  const own = await firmsOf(personId)
  if (!(c.isPublic || own.includes(c.companyId) || c.company.slug === COURSE_TENANT_SLUG)) return null
  return { id: c.id, title: c.title, trackKey: c.trackKey, companyId: c.companyId, firmSlug: c.company.slug, free: isFree(c) }
}
