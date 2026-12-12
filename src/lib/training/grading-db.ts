/**
 * LearnAI projects on the record (decision 168). A learner submits her work;
 * an agent drafts a grade through the one model gateway; a person confirms
 * or returns it. Finishing the track is re-read after every confirm, so the
 * certificate waits for a person.
 */
import { prisma } from '@/lib/db'
import { callModel, type ModelDeps } from '@/lib/model-gateway/call'
import { trackOf } from './courses/index'
import { ensureCourse, saveProgress } from './learn-db'
import { readProgress } from './learn-progress'
import {
  GRADE_PURPOSE, GRADE_SKILL, PASS_MARK, checkSubmission, gradePrompt, levelOfProject, maySubmit, projectPassed,
  readGrade, readScore, rubricFor, type QueueItem, type SubmissionStatus, type SubmissionView,
} from './grading'

type Row = Awaited<ReturnType<typeof prisma.projectSubmission.findFirst>>

export function viewOf(r: NonNullable<Row>): SubmissionView {
  return {
    projectKey: r.projectKey, status: r.status as SubmissionStatus,
    answers: (r.answers && typeof r.answers === 'object' ? r.answers : {}) as Record<string, string>,
    link: r.link, score: r.score, passMark: r.passMark, agentScore: r.agentScore, agentFeedback: r.agentFeedback,
    feedback: r.feedback, returnedReason: r.returnedReason, attempts: r.attempts,
  }
}

/** The projects of this enrollment a person confirmed with a passing score. */
export async function passedProjectKeys(enrollmentId: string): Promise<Set<string>> {
  const rows = await prisma.projectSubmission.findMany({ where: { enrollmentId, status: 'CONFIRMED' }, select: { projectKey: true, status: true, score: true, passMark: true } })
  return new Set(rows.filter((r) => projectPassed({ status: r.status as SubmissionStatus, score: r.score, passMark: r.passMark })).map((r) => r.projectKey))
}

/** Her submissions on a track at a firm, as she reads them. */
export async function mySubmissions(tenantId: string, personId: string, trackKey: string): Promise<SubmissionView[]> {
  const c = await ensureCourse(tenantId, trackKey)
  if (!c) return []
  const e = await prisma.enrollment.findUnique({ where: { courseId_personId: { courseId: c.id, personId } }, select: { id: true } })
  if (!e) return []
  const rows = await prisma.projectSubmission.findMany({ where: { enrollmentId: e.id }, orderBy: { createdAt: 'asc' } })
  return rows.map(viewOf)
}

export type SubmitResult =
  | { ok: true; submission: SubmissionView; draftSays: string | null }
  | { ok: false; status: number; says: string; field?: string }

/** She submits (or resubmits) a level project. The agent's draft follows at once where a model is set up. */
export async function submitProject(
  o: { tenantId: string; personId: string; personName: string; tenantName: string; trackKey: string; projectKey: string; answers: unknown; link: unknown },
  deps: ModelDeps = {},
): Promise<SubmitResult> {
  const track = trackOf(o.trackKey)
  if (!track) return { ok: false, status: 404, says: 'That track is not written yet.' }
  const level = levelOfProject(track, o.projectKey)
  if (!level) return { ok: false, status: 422, says: 'That project is not part of this track.' }
  const c = await ensureCourse(o.tenantId, o.trackKey)
  if (!c) return { ok: false, status: 404, says: 'That track is not written yet.' }
  const e = await prisma.enrollment.findUnique({ where: { courseId_personId: { courseId: c.id, personId: o.personId } }, select: { id: true, progress: true } })
  if (!e) return { ok: false, status: 409, says: 'Start the track first: finish its lessons, then submit the project.' }
  const checked = checkSubmission(track, o.projectKey, o.answers, o.link, readProgress(e.progress).done)
  if (!checked.ok) return { ok: false, status: 422, says: checked.says, field: checked.field }
  const before = await prisma.projectSubmission.findUnique({ where: { enrollmentId_projectKey: { enrollmentId: e.id, projectKey: o.projectKey } } })
  if (!maySubmit(before ? { status: before.status as SubmissionStatus, score: before.score, passMark: before.passMark } : null)) {
    return { ok: false, status: 409, says: before?.status === 'CONFIRMED' ? 'This project already passed. Nothing to submit.' : 'This project is waiting for a grade. You can change it if it comes back to you.' }
  }
  const now = new Date()
  const fresh = { answers: checked.answers, link: checked.link, status: 'SUBMITTED' as const, submittedAt: now, passMark: PASS_MARK,
    agentScore: null, agentFeedback: null, agentModel: null, agentGradedAt: null, score: null, feedback: null, confirmedById: null, confirmedAt: null, returnedReason: null, returnedAt: null }
  const row = await prisma.projectSubmission.upsert({
    where: { enrollmentId_projectKey: { enrollmentId: e.id, projectKey: o.projectKey } },
    create: { companyId: o.tenantId, personId: o.personId, enrollmentId: e.id, trackKey: o.trackKey, levelKey: level.key, projectKey: o.projectKey, attempts: 1, ...fresh },
    update: { ...fresh, attempts: { increment: 1 } },
  })
  await prisma.automationLog.create({
    data: {
      companyId: o.tenantId, action: 'LEARNING_PROJECT_SUBMITTED',
      summary: `${o.personName} submitted the ${level.title} project of ${track.title} for a grade.`,
      reason: 'A learner submitted her project. A person confirms its grade before it counts toward finishing the track.',
      payload: { submissionId: row.id, trackKey: o.trackKey, projectKey: o.projectKey }, reversible: false,
    },
  })
  const draft = await draftGrade(row.id, { tenantId: o.tenantId, personId: o.personId }, deps)
  const after = await prisma.projectSubmission.findUniqueOrThrow({ where: { id: row.id } })
  return { ok: true, submission: viewOf(after), draftSays: draft.ok ? null : draft.says }
}

/**
 * The agent's draft, through the one model gateway (skill learn.grade, tier
 * LOW, logged and costed). With no model set up, or an unreadable answer,
 * the work stays SUBMITTED and waits for a person. It never confirms.
 */
export async function draftGrade(submissionId: string, who: { tenantId: string; personId: string }, deps: ModelDeps = {}): Promise<{ ok: true } | { ok: false; says: string }> {
  const s = await prisma.projectSubmission.findUnique({ where: { id: submissionId } })
  if (!s || s.status !== 'SUBMITTED') return { ok: false, says: 'Nothing is waiting for a draft.' }
  const track = trackOf(s.trackKey)
  const level = track ? levelOfProject(track, s.projectKey) : null
  if (!track || !level) return { ok: false, says: 'That project is not part of a written track.' }
  const { system, prompt } = gradePrompt(track, level, viewOf(s).answers, s.link)
  const res = await callModel({
    companyId: who.tenantId, personId: who.personId, skillKey: GRADE_SKILL, purpose: GRADE_PURPOSE,
    system, prompt, maxTokens: 400, record: { recordType: 'LEARN_PROJECT', recordId: s.id },
  }, deps)
  if (!res.ok) return { ok: false, says: `${res.says} It waits for a person to grade.` }
  const g = readGrade(res.text)
  if (!g.ok) return { ok: false, says: g.says }
  await prisma.projectSubmission.update({ where: { id: s.id }, data: { status: 'AGENT_GRADED', agentScore: g.score, agentFeedback: g.feedback, agentModel: res.model, agentGradedAt: new Date() } })
  return { ok: true }
}


export type { QueueItem }

/** The grading queue: work waiting for a person. Graded blind: the firm, never the learner's name. */
export async function gradingQueue(): Promise<QueueItem[]> {
  const rows = await prisma.projectSubmission.findMany({ where: { status: { in: ['SUBMITTED', 'AGENT_GRADED'] } }, orderBy: { submittedAt: 'asc' }, take: 100 })
  const firms = await prisma.company.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.companyId))] } }, select: { id: true, name: true } })
  const firmOf = new Map(firms.map((f) => [f.id, f.name]))
  const out: QueueItem[] = []
  for (const r of rows) {
    const track = trackOf(r.trackKey)
    const level = track ? levelOfProject(track, r.projectKey) : null
    if (!track || !level) continue
    const a = viewOf(r).answers
    out.push({
      id: r.id, firm: firmOf.get(r.companyId) ?? 'A firm', trackTitle: track.title, levelTitle: level.title, projectTitle: level.project.title,
      status: r.status as SubmissionStatus, submittedAt: r.submittedAt?.toISOString() ?? null, attempts: r.attempts,
      steps: level.project.checklist.map((step, i) => ({ step, answer: a[String(i)] ?? '' })), rubric: rubricFor(level.project), link: r.link,
      agentScore: r.agentScore, agentFeedback: r.agentFeedback, passMark: r.passMark,
    })
  }
  return out
}

export type GradeResult = { ok: true; status: SubmissionStatus; finished: boolean } | { ok: false; status: number; says: string; field?: string }

/** A person confirms a score (her own, or the agent's draft as it stands). Finishing the track is re-read at once. */
export async function confirmGrade(o: { id: string; graderId: string; score: unknown; feedback: unknown }): Promise<GradeResult> {
  const s = await prisma.projectSubmission.findUnique({ where: { id: o.id } })
  if (!s) return { ok: false, status: 404, says: 'That submission is not here.' }
  if (s.status !== 'SUBMITTED' && s.status !== 'AGENT_GRADED') return { ok: false, status: 409, says: 'That submission is not waiting for a grade.' }
  if (s.personId === o.graderId) return { ok: false, status: 403, says: 'Nobody grades their own work. Another person confirms it.' }
  const score = readScore(o.score)
  if (score === null) return { ok: false, status: 422, says: 'Give a score from 0 to 100.', field: 'score' }
  const feedback = typeof o.feedback === 'string' && o.feedback.trim() ? o.feedback.trim().slice(0, 800) : s.agentFeedback
  await prisma.projectSubmission.update({ where: { id: s.id }, data: { status: 'CONFIRMED', score, feedback, confirmedById: o.graderId, confirmedAt: new Date() } })
  const finished = await refreshFinish(s.enrollmentId)
  return { ok: true, status: 'CONFIRMED', finished }
}

/** A person returns the work with a reason; she changes it and submits again. */
export async function returnSubmission(o: { id: string; graderId: string; reason: unknown }): Promise<GradeResult> {
  const s = await prisma.projectSubmission.findUnique({ where: { id: o.id } })
  if (!s) return { ok: false, status: 404, says: 'That submission is not here.' }
  if (s.status !== 'SUBMITTED' && s.status !== 'AGENT_GRADED') return { ok: false, status: 409, says: 'That submission is not waiting for a grade.' }
  if (s.personId === o.graderId) return { ok: false, status: 403, says: 'Nobody grades their own work. Another person returns it.' }
  const reason = typeof o.reason === 'string' ? o.reason.trim() : ''
  if (reason.split(/\s+/).filter(Boolean).length < 3) return { ok: false, status: 422, says: 'Say in a sentence what she should change.', field: 'reason' }
  await prisma.projectSubmission.update({ where: { id: s.id }, data: { status: 'RETURNED', returnedReason: reason.slice(0, 500), returnedAt: new Date() } })
  return { ok: true, status: 'RETURNED', finished: false }
}

/** Re-read finishing for one enrollment after a grade: the same writer as a lesson, with no move. */
async function refreshFinish(enrollmentId: string): Promise<boolean> {
  // The course's own learning site, which for an adopted course is its creator's; the enrollment keeps the adopter's record.
  const e = await prisma.enrollment.findUnique({ where: { id: enrollmentId }, select: { personId: true, trackKey: true, status: true, person: { select: { name: true } }, course: { select: { companyId: true, company: { select: { name: true } } } } } })
  if (!e || !e.trackKey) return false
  const r = await saveProgress({ tenantId: e.course.companyId, tenantName: e.course.company.name, trackKey: e.trackKey, personId: e.personId, personName: e.person.name, move: {} })
  return r.ok ? r.complete : false
}
