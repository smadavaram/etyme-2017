import { prisma } from '@/lib/db'
import { trackOf } from './courses/index'
import { assignedTo, standingAt } from './assignment-db'
import { personTraining, type PersonTraining } from './person-record'

/**
 * Reads one person's training for her firm's profile view. The firm reads
 * its own rows; from other firms, only finished tracks she showed (her yes
 * on the credential, not taken back).
 */
export async function personTrainingAt(o: { companyId: string; firmName: string; firmSlug: string; personId: string; now: Date }): Promise<PersonTraining> {
  const [assignments, enrollments, paths, shown] = await Promise.all([
    assignedTo(o.companyId, o.personId),
    prisma.enrollment.findMany({
      where: { personId: o.personId, OR: [{ companyId: o.companyId }, { companyId: null, course: { companyId: o.companyId } }] },
      select: { status: true, enrolledAt: true, completedAt: true, trackKey: true, course: { select: { title: true } }, certifications: { select: { title: true, issuedAt: true, expiresAt: true } } },
    }),
    prisma.learningPath.findMany({
      where: { companyId: o.companyId, personId: o.personId },
      select: { state: true, sourceLabel: true, createdAt: true, completedAt: true, dueOn: true, course: { select: { title: true } } },
    }),
    prisma.learnCredential.findMany({
      where: { shownAt: { not: null }, revokedAt: null, enrollment: { personId: o.personId, status: 'COMPLETED' } },
      select: { verificationCode: true, company: { select: { name: true, slug: true } }, enrollment: { select: { trackKey: true, completedAt: true, course: { select: { title: true } } } } },
    }),
  ])
  return personTraining({
    firmName: o.firmName,
    firmSlug: o.firmSlug,
    assignments,
    enrollments: enrollments.map((e) => ({ courseTitle: e.course.title, trackKey: e.trackKey, status: e.status, enrolledAt: e.enrolledAt, completedAt: e.completedAt })),
    paths: paths.map((p) => ({ state: p.state, sourceLabel: p.sourceLabel, trackTitle: p.course?.title ?? null, createdAt: p.createdAt, completedAt: p.completedAt, dueOn: p.dueOn })),
    certifications: enrollments.flatMap((e) => e.certifications),
    shown: shown.map((s) => ({
      title: (s.enrollment.trackKey && trackOf(s.enrollment.trackKey)?.title) || s.enrollment.course.title,
      firmName: s.company.name, firmSlug: s.company.slug, completedAt: s.enrollment.completedAt, code: s.verificationCode,
    })),
  }, o.now)
}

/**
 * Whether the firm may read her training at all: she holds a seat here or
 * has any listing with the firm that she has not withdrawn. Assigning asks
 * more (a seat or a GRANTED listing, record 137).
 */
export async function onFirmRecord(companyId: string, personId: string): Promise<{ name: string; mayAssign: boolean } | null> {
  const standing = await standingAt(companyId, personId)
  if (standing) return { name: standing.name, mayAssign: true }
  const p = await prisma.person.findFirst({
    where: { id: personId, consultant: { listings: { some: { companyId, revokedAt: null } } } },
    select: { name: true },
  })
  return p ? { name: p.name, mayAssign: false } : null
}
