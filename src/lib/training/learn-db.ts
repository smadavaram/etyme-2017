import { prisma } from '@/lib/db'
import { notify } from '@/lib/notify'
import { trackOf, lessonsOf, course, COURSE_SLUG } from './courses/index'
import { readProgress, markDone, markPart, setTick, mergeProgress, type LearnProgress, type LessonPart } from './learn-progress'
import { pathNext } from './paths/state'
import { recordWeek } from './progress/streak'
import { badgesEarned } from './progress/badges'
import { completeAssignments } from './assignment-db'
import { mayTick } from './courses/lesson-ui'
import { trackFinished, projectPassed, type SubmissionStatus } from './grading'

export const courseSlugFor = (track: string): string => `${COURSE_SLUG}:${track}`

/** The tenant's own course row for a track, made on first use. Free; no price is ever written. */
export async function ensureCourse(tenantId: string, trackKey: string) {
  const track = trackOf(trackKey)
  if (!track) return null
  const slug = courseSlugFor(trackKey)
  const found = await prisma.course.findFirst({ where: { companyId: tenantId, slug }, select: { id: true, title: true } })
  if (found) return found
  return prisma.course.create({
    data: { companyId: tenantId, slug, trackKey, title: track.key === 'founder' ? track.title : `${course().title} — ${track.title}`, category: 'AI_UPSKILLING', isPublic: false },
    select: { id: true, title: true },
  })
}

/** A lesson move: with a part, one half passed; without one, she marked the lesson done herself (item 14). */
export type ProgressMove = { lessonKey?: string; part?: LessonPart; tick?: { project: string; item: string; on: boolean }; merge?: LearnProgress }

/**
 * A signed-in worker's progress, written to her own enrollment at the firm
 * and, on the last lesson, her completion and the ledger. Her path (if the
 * mentor said yes) starts with her first lesson and completes with the track.
 */
export async function saveProgress(o: { tenantId: string; tenantName: string; trackKey: string; personId: string; personName: string; move: ProgressMove }) {
  const track = trackOf(o.trackKey)
  if (!track) return { ok: false as const, message: 'That track is not written yet.' }
  const c = await ensureCourse(o.tenantId, o.trackKey)
  if (!c) return { ok: false as const, message: 'That track is not written yet.' }
  const keys = lessonsOf(track).map((l) => l.lesson.key)
  const existing = await prisma.enrollment.findUnique({ where: { courseId_personId: { courseId: c.id, personId: o.personId } } })
  let progress: LearnProgress = readProgress(existing?.progress)
  if (o.move.lessonKey) progress = o.move.part ? markPart(progress, o.move.lessonKey, o.move.part, keys) : markDone(progress, o.move.lessonKey, keys)
  // A step whose chapter is not done yet cannot be ticked here either (P-006): the screen's lock is not the only door.
  if (o.move.tick && mayTick(track, o.move.tick.project, o.move.tick.item, o.move.tick.on, progress.done)) progress = setTick(progress, o.move.tick.project, o.move.tick.item, o.move.tick.on)
  // Progress kept in her browser before she signed in (decision 168): merged in, never lost silently.
  if (o.move.merge) progress = mergeProgress(progress, o.move.merge, keys)
  // Finishing (decision 168): every lesson done and every level project confirmed by a person with a passing score.
  const subs = existing ? await prisma.projectSubmission.findMany({ where: { enrollmentId: existing.id, status: 'CONFIRMED' }, select: { projectKey: true, status: true, score: true, passMark: true } }) : []
  const passed = new Set(subs.filter((s) => projectPassed({ status: s.status as SubmissionStatus, score: s.score, passMark: s.passMark })).map((s) => s.projectKey))
  const complete = trackFinished(track, progress, passed)
  const wasComplete = existing?.status === 'COMPLETED'
  const status = wasComplete || complete ? 'COMPLETED' : 'IN_PROGRESS'
  const now = new Date()
  const row = await prisma.enrollment.upsert({
    where: { courseId_personId: { courseId: c.id, personId: o.personId } },
    create: { courseId: c.id, personId: o.personId, companyId: o.tenantId, trackKey: o.trackKey, status, progress: progress as object, activityWeeks: recordWeek([], now), completedAt: complete ? now : null },
    update: { status, progress: progress as object, activityWeeks: recordWeek(existing?.activityWeeks ?? [], now), ...(complete && !wasComplete ? { completedAt: now } : {}), companyId: existing?.companyId ?? o.tenantId, trackKey: o.trackKey },
    select: { id: true, status: true },
  })
  // Badges: one per level and one for the course, written once to her own record; a second write finds the row and changes nothing.
  for (const b of badgesEarned(track, progress, complete || wasComplete)) {
    await prisma.learnBadge.upsert({
      where: { enrollmentId_kind_levelKey: { enrollmentId: row.id, kind: b.kind, levelKey: b.levelKey } },
      create: { companyId: o.tenantId, personId: o.personId, enrollmentId: row.id, courseId: c.id, kind: b.kind, levelKey: b.levelKey },
      update: {},
    })
  }
  // Her path: the mentor's yes already made it hers. Starting and finishing follow the lessons.
  // An adopted course's path lives at the adopter, tied to this enrollment, so it is found by the enrollment too.
  const path = await prisma.learningPath.findFirst({ where: { personId: o.personId, state: { in: ['APPROVED', 'ACTIVE'] }, OR: [{ companyId: o.tenantId, courseId: c.id }, { companyId: o.tenantId, course: { trackKey: o.trackKey } }, ...(existing ? [{ enrollmentId: existing.id }] : [])] }, orderBy: { createdAt: 'desc' } })
  if (path) {
    const move = complete ? (path.state === 'APPROVED' ? 'start' : 'complete') : 'start'
    const n = pathNext(path.state, move)
    if (n.ok) await prisma.learningPath.update({ where: { id: path.id }, data: { state: n.state, ...(n.state === 'COMPLETE' ? { completedAt: now } : {}) } })
    if (complete) {
      const cur = await prisma.learningPath.findUniqueOrThrow({ where: { id: path.id }, select: { state: true } })
      const fin = cur.state === 'COMPLETE' ? null : pathNext(cur.state, 'complete')
      if (fin?.ok) await prisma.learningPath.update({ where: { id: path.id }, data: { state: fin.state, completedAt: now } })
      // Her mentor hears the path is finished (decision 181: notified, not a queue card), once, whichever step finished it.
      const done = (await prisma.learningPath.findUniqueOrThrow({ where: { id: path.id }, select: { state: true } })).state === 'COMPLETE'
      if (done && path.mentorPersonId) await notify({ personId: path.mentorPersonId, companyId: path.companyId, type: 'SYSTEM', title: 'Trainings: a path is finished', body: `${o.personName} finished the path ${path.sourceLabel ?? c.title}.`, entityId: path.id, data: { kind: 'TRAINING_COMPLETED', personId: o.personId, href: '/dashboard/training' } })
    }
  }
  // Training an Owner assigned to her here: finished lessons close it on the firm's record (record 137 correction).
  await completeAssignments({ companyId: o.tenantId, personId: o.personId, personName: o.personName, trackKey: o.trackKey, done: progress.done })
  if (complete && !wasComplete) {
    // An adopted course's completion lives on the adopter's record, and its adopter hears of it.
    const adopted = existing?.adoptionId ? await prisma.courseAdoption.findUnique({ where: { id: existing.adoptionId }, select: { adopterCompanyId: true, adoptedByPersonId: true } }) : null
    if (adopted) await notify({ personId: adopted.adoptedByPersonId, companyId: adopted.adopterCompanyId, type: 'SYSTEM', title: 'Trainings: an adopted course is finished', body: `${o.personName} finished ${c.title}.`, entityId: row.id, data: { kind: 'TRAINING_COMPLETED', personId: o.personId, href: '/dashboard/training' } })
    // The ledger line goes where the record is: the adopter's for an adopted course, so its creator never reads her name.
    const recordFirm = adopted ? adopted.adopterCompanyId : o.tenantId
    const recordName = adopted ? (await prisma.company.findUnique({ where: { id: recordFirm }, select: { name: true } }))?.name ?? o.tenantName : o.tenantName
    await prisma.automationLog.create({
      data: {
        companyId: recordFirm, action: 'LEARNING_COMPLETED',
        summary: `${o.personName} finished ${c.title}. It is on her record at ${recordName}.`,
        reason: 'A signed-in worker finished every lesson of a track and a person confirmed a passing grade on every project, so the completion is written to her own enrollment.',
        payload: { enrollmentId: row.id, personId: o.personId, trackKey: o.trackKey }, reversible: false,
      },
    })
  }
  return { ok: true as const, progress, complete, enrollmentId: row.id, courseId: c.id }
}

