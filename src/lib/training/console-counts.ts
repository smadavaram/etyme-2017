import { prisma } from '@/lib/db'

/**
 * The trainings console above all firms (181 §6, ruling #3): counts only.
 * Etyme's staff see how many courses each firm runs, how many people
 * enrolled, finished and chose to show a completion. Never a learner's
 * name or answer, never a trainer's earnings (138: staff screens are
 * metadata only), and nothing here edits a firm's content.
 */
export interface FirmTrainingCounts {
  firm: string
  courses: number
  /** Courses this firm made from another firm's course (kept as history). */
  fromAnotherFirm: number
  enrolled: number
  finished: number
  /** Completions the learner chose to show, and has not taken down. */
  shown: number
}

export interface TrainingConsole { firms: FirmTrainingCounts[]; total: Omit<FirmTrainingCounts, 'firm'> }

type Row = { companyId: string }

/** Pure: fold the rows into per-firm counts, largest first, and the platform total. */
export function foldTrainingCounts(o: {
  names: Map<string, string>
  courses: (Row & { adopted: boolean })[]
  enrolments: (Row & { finished: boolean })[]
  shown: Row[]
}): TrainingConsole {
  const by = new Map<string, FirmTrainingCounts>()
  const at = (id: string): FirmTrainingCounts => {
    let f = by.get(id)
    if (!f) { f = { firm: o.names.get(id) ?? 'A firm no longer listed', courses: 0, fromAnotherFirm: 0, enrolled: 0, finished: 0, shown: 0 }; by.set(id, f) }
    return f
  }
  for (const c of o.courses) { const f = at(c.companyId); f.courses++; if (c.adopted) f.fromAnotherFirm++ }
  for (const e of o.enrolments) { const f = at(e.companyId); f.enrolled++; if (e.finished) f.finished++ }
  for (const s of o.shown) at(s.companyId).shown++
  const firms = [...by.values()].sort((a, b) => b.enrolled - a.enrolled || b.courses - a.courses || a.firm.localeCompare(b.firm))
  const total = firms.reduce((t, f) => ({ courses: t.courses + f.courses, fromAnotherFirm: t.fromAnotherFirm + f.fromAnotherFirm, enrolled: t.enrolled + f.enrolled, finished: t.finished + f.finished, shown: t.shown + f.shown }),
    { courses: 0, fromAnotherFirm: 0, enrolled: 0, finished: 0, shown: 0 })
  return { firms, total }
}

/** The one read: ids, flags and firm names only. No learner, no answer, no price. */
export async function trainingConsole(): Promise<TrainingConsole> {
  const [courses, enrolments, shown] = await Promise.all([
    prisma.course.findMany({ select: { companyId: true, sourceCompanyId: true } }),
    prisma.enrollment.findMany({ where: { companyId: { not: null } }, select: { companyId: true, status: true, course: { select: { companyId: true } } } }),
    prisma.learnCredential.findMany({ where: { shownAt: { not: null }, revokedAt: null }, select: { companyId: true } }),
  ])
  const ids = new Set<string>([...courses.map((c) => c.companyId), ...enrolments.map((e) => e.companyId ?? e.course.companyId), ...shown.map((s) => s.companyId)])
  const firms = await prisma.company.findMany({ where: { id: { in: [...ids] } }, select: { id: true, name: true } })
  return foldTrainingCounts({
    names: new Map(firms.map((f) => [f.id, f.name])),
    courses: courses.map((c) => ({ companyId: c.companyId, adopted: !!c.sourceCompanyId })),
    enrolments: enrolments.map((e) => ({ companyId: e.companyId ?? e.course.companyId, finished: e.status === 'COMPLETED' })),
    shown,
  })
}
