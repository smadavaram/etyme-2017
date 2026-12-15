import { prisma } from '@/lib/db'
import { DOOR_OFFER, featuredIn, proofLines, type DoorLearn } from './door-proof'

/**
 * Reads the record for the door's learning section. Called only where the
 * firm's Train to bench plugin is on; a dark plugin never reaches this file.
 * Counts only: no person is selected, so no name can be drawn.
 */
export async function readDoorLearn(company: { id: string; featuredCourseIds: string[] | null }): Promise<DoorLearn> {
  // The firm's own public courses, then the public courses it adopted
  // (record 133: the creator keeps the course, the learners are this firm's).
  const [own, adoptions] = await Promise.all([
    prisma.course.findMany({
      where: { companyId: company.id, isPublic: true },
      orderBy: { title: 'asc' },
      take: 50,
      select: { id: true, title: true, duration: true },
    }),
    prisma.courseAdoption.findMany({
      where: { adopterCompanyId: company.id, course: { isPublic: true } },
      take: 50,
      select: { course: { select: { id: true, title: true, duration: true } } },
    }),
  ])
  const ownIds = new Set(own.map((c) => c.id))
  const adopted = adoptions.map((a) => a.course).filter((c) => !ownIds.has(c.id)).sort((a, b) => a.title.localeCompare(b.title))
  const courses = [...own, ...adopted]
  const adoptedIds = new Set(adopted.map((c) => c.id))
  const [done, badges] = await Promise.all([
    courses.length === 0
      ? Promise.resolve([] as { courseId: string; _count: { _all: number } }[])
      : prisma.enrollment.groupBy({
          by: ['courseId'],
          where: { companyId: company.id, status: 'COMPLETED', courseId: { in: courses.map((c) => c.id) } },
          _count: { _all: true },
        }),
    prisma.learnBadge.count({ where: { companyId: company.id, revokedAt: null } }),
  ])
  const finished = new Map(done.map((d) => [d.courseId, d._count._all]))
  const available = courses.map((c) => ({ id: c.id, title: c.title, hours: c.duration ?? null, ...(adoptedIds.has(c.id) ? { adopted: true } : {}) }))
  return {
    featured: featuredIn(company.featuredCourseIds ?? [], available),
    proof: proofLines({
      completions: available.map((c) => ({ courseId: c.id, title: c.title, finished: finished.get(c.id) ?? 0 })),
      badges,
    }),
    offer: DOOR_OFFER,
  }
}
