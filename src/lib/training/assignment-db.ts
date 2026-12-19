import { prisma } from '@/lib/db'
import { notify } from '@/lib/notify'
import { trackOf, lessonsOf, course } from './courses/index'
import { readProgress } from './learn-progress'
import { assignmentDone, lessonsAssigned, mayAssignTo, type Standing } from './assignment'

/**
 * Training assignments against the record (record 137 correction). Every
 * assignment and its completion is a row on the firm's record and a ledger
 * row, attributed to the person who acted. Nothing here sends an email.
 */

/** Where a person stands with the firm: a seat here, or a listing she granted here. */
export async function standingAt(companyId: string, personId: string): Promise<Standing | null> {
  const p = await prisma.person.findUnique({
    where: { id: personId },
    select: {
      name: true,
      contexts: { where: { companyId, revokedAt: null }, select: { id: true }, take: 1 },
      consultant: { select: { listings: { where: { companyId, state: 'GRANTED', revokedAt: null }, select: { id: true }, take: 1 } } },
    },
  })
  if (!p) return null
  const holdsSeat = p.contexts.length > 0
  const grantedListing = (p.consultant?.listings.length ?? 0) > 0
  return holdsSeat || grantedListing ? { name: p.name, holdsSeat, grantedListing } : null
}

/** Who the firm may assign: its own seats and consultants who granted it a listing. */
export async function assignablePeople(companyId: string) {
  const rows = await prisma.person.findMany({
    where: { OR: [
      { contexts: { some: { companyId, revokedAt: null } } },
      { consultant: { listings: { some: { companyId, state: 'GRANTED', revokedAt: null } } } },
    ] },
    select: { id: true, name: true, contexts: { where: { companyId, revokedAt: null }, select: { id: true }, take: 1 } },
    orderBy: { name: 'asc' },
  })
  return rows.map((r) => ({ personId: r.id, name: r.name, why: r.contexts.length ? 'Holds a seat here' : 'On your bench' }))
}

function describe(trackKey: string, lessonKey: string | null) {
  const t = trackOf(trackKey)
  if (!t) return null
  const lessons = lessonsOf(t)
  const keys = lessonsAssigned(lessons.map((l) => l.lesson.key), lessonKey)
  if (keys.length === 0) return null
  const title = lessonKey ? `${lessons.find((l) => l.lesson.key === lessonKey)!.lesson.title} (${t.title})` : t.title
  return { title, keys }
}

async function doneAt(companyId: string, personId: string, trackKey: string): Promise<string[]> {
  const rows = await prisma.enrollment.findMany({ where: { personId, companyId, trackKey }, select: { progress: true } })
  return [...new Set(rows.flatMap((r) => readProgress(r.progress).done))]
}

export type AssignResult =
  | { ok: true; id: string; title: string; complete: boolean }
  | { ok: false; status: 404 | 409 | 422; code: string; message: string }

export async function assignTraining(o: { companyId: string; firmName: string; personId: string; trackKey: string; lessonKey: string | null; byId: string; byName: string }): Promise<AssignResult> {
  const what = describe(o.trackKey, o.lessonKey)
  if (!what) return { ok: false, status: 422, code: 'NO_TRACK', message: 'That track or lesson is not in the course.' }
  const standing = await standingAt(o.companyId, o.personId)
  const may = mayAssignTo(standing, o.firmName)
  if (!may.ok) return { ok: false, status: 404, code: 'NOT_ON_RECORD', message: may.message }
  const open = await prisma.trainingAssignment.findFirst({ where: { companyId: o.companyId, personId: o.personId, trackKey: o.trackKey, lessonKey: o.lessonKey, completedAt: null }, select: { id: true } })
  if (open) return { ok: false, status: 409, code: 'ALREADY_ASSIGNED', message: `${standing!.name} already has ${what.title} assigned.` }
  // A lesson she already finished here counts: the assignment is complete the moment it is made.
  const complete = assignmentDone(what.keys, await doneAt(o.companyId, o.personId, o.trackKey))
  const now = new Date()
  const row = await prisma.trainingAssignment.create({
    data: { companyId: o.companyId, personId: o.personId, trackKey: o.trackKey, lessonKey: o.lessonKey, assignedById: o.byId, assignedAt: now, completedAt: complete ? now : null },
    select: { id: true },
  })
  await prisma.automationLog.create({
    data: {
      companyId: o.companyId, action: 'TRAINING_ASSIGNED',
      summary: `${o.byName} assigned ${what.title} to ${standing!.name}.${complete ? ' She had already finished it, so it is complete.' : ''}`,
      reason: 'A person at the firm assigned training to somebody on its own record.',
      payload: { assignmentId: row.id, personId: o.personId, trackKey: o.trackKey, lessonKey: o.lessonKey, byPersonId: o.byId }, reversible: false,
    },
  })
  return { ok: true, id: row.id, title: what.title, complete }
}

/** What is assigned to one person at one firm, open first. */
export async function assignedTo(companyId: string, personId: string) {
  const rows = await prisma.trainingAssignment.findMany({ where: { companyId, personId }, orderBy: [{ completedAt: { sort: 'asc', nulls: 'first' } }, { assignedAt: 'asc' }] })
  return rows.flatMap((r) => {
    const what = describe(r.trackKey, r.lessonKey)
    if (!what) return []
    const href = r.lessonKey ? `${r.trackKey}/${r.lessonKey}` : r.trackKey
    return [{ id: r.id, title: what.title, trackKey: r.trackKey, lessonKey: r.lessonKey, href, assignedOn: r.assignedAt.toISOString().slice(0, 10), completedOn: r.completedAt?.toISOString().slice(0, 10) ?? null }]
  })
}

/** Every assignment at the firm, for the manage page, with the person's name. */
export async function assignmentsAt(companyId: string) {
  const rows = await prisma.trainingAssignment.findMany({ where: { companyId }, include: { person: { select: { name: true } } }, orderBy: { assignedAt: 'desc' } })
  return rows.flatMap((r) => {
    const what = describe(r.trackKey, r.lessonKey)
    return what ? [{ id: r.id, name: r.person.name, title: what.title, assignedOn: r.assignedAt.toISOString().slice(0, 10), completedOn: r.completedAt?.toISOString().slice(0, 10) ?? null }] : []
  })
}

/** After a progress write: every open assignment on that track whose lessons are all done is marked complete, and the ledger says so. */
export async function completeAssignments(o: { companyId: string; personId: string; personName: string; trackKey: string; done: string[] }): Promise<number> {
  const open = await prisma.trainingAssignment.findMany({ where: { companyId: o.companyId, personId: o.personId, trackKey: o.trackKey, completedAt: null } })
  let n = 0
  for (const a of open) {
    const what = describe(a.trackKey, a.lessonKey)
    if (!what || !assignmentDone(what.keys, o.done)) continue
    const now = new Date()
    const r = await prisma.trainingAssignment.updateMany({ where: { id: a.id, completedAt: null }, data: { completedAt: now } })
    if (r.count === 0) continue
    n++
    await prisma.automationLog.create({
      data: {
        companyId: o.companyId, action: 'TRAINING_ASSIGNMENT_COMPLETED',
        summary: `${o.personName} finished ${what.title}, which was assigned to her.`,
        reason: 'She finished every lesson the assignment names, so it is complete on the firm’s record.',
        payload: { assignmentId: a.id, personId: o.personId, trackKey: a.trackKey, lessonKey: a.lessonKey }, reversible: false,
      },
    })
    // The core notifies, never embeds (decision 181): whoever assigned it hears it is finished.
    await notify({
      personId: a.assignedById, companyId: o.companyId, type: 'SYSTEM',
      title: 'Trainings: an assignment is finished', body: `${o.personName} finished ${what.title}.`,
      entityId: a.id, data: { kind: 'TRAINING_COMPLETED', personId: o.personId, href: '/dashboard/training' },
    })
  }
  return n
}

/** The tracks an Owner may pick from, with their lessons. */
export function assignableTracks() {
  return course().tracks.map((t) => ({ key: t.key, title: t.title, lessons: lessonsOf(t).map((l) => ({ key: l.lesson.key, title: l.lesson.title })) }))
}
