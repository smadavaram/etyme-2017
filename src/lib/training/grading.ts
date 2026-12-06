/**
 * LearnAI projects: submitted, graded, confirmed (decision 168, 2026-12-06).
 *
 * Pure. A learner submits her written work for a level project, one answer
 * per checklist step. An agent drafts a score and feedback against the
 * project's rubric; only a person confirms a score or returns the work. A
 * project counts toward finishing the course only when a person confirmed it
 * with a score at or above the pass mark. An agent's draft alone never does.
 */
import type { Level, Project, Track } from './courses/types'
import { projectStepLock } from './courses/lesson-ui'
import { isComplete, type LearnProgress } from './learn-progress'

/** The pass mark, out of 100. One place. */
export const PASS_MARK = 70
/** The fewest words an answer to one step may have. */
export const MIN_ANSWER_WORDS = 8
/** The skill the agent's draft is called under, through the model gateway. */
export const GRADE_SKILL = 'learn.grade'
export const GRADE_PURPOSE = 'A draft score and feedback for a LearnAI project, for a person to confirm'

export type SubmissionStatus = 'DRAFT' | 'SUBMITTED' | 'AGENT_GRADED' | 'CONFIRMED' | 'RETURNED'

export interface SubmissionView {
  projectKey: string
  status: SubmissionStatus
  answers: Record<string, string>
  link: string | null
  score: number | null
  passMark: number
  agentScore: number | null
  agentFeedback: string | null
  feedback: string | null
  returnedReason: string | null
  attempts: number
}

/** What the grader reads for each step. Kept beside the checklist it is built from. */
export function rubricFor(project: Project): string[] {
  return project.checklist.map((step, i) =>
    `Step ${i + 1} (${step}): the answer does what the step asks, with a concrete example from the learner's own work or day, in her own words.`)
}

const words = (s: string): number => s.trim().split(/\s+/).filter(Boolean).length

export function levelOfProject(track: Track, projectKey: string): Level | null {
  return track.levels.find((lv) => lv.project.key === projectKey) ?? null
}

export type Checked =
  | { ok: true; answers: Record<string, string>; link: string | null }
  | { ok: false; says: string; field?: string }

/**
 * The one gate a submission passes, on the screen and at the route alike.
 * Every step answered in at least MIN_ANSWER_WORDS words, each step's chapter
 * finished (the chapter locks stay as pacing, P-006), and a link, if given,
 * an https address.
 */
export function checkSubmission(track: Track, projectKey: string, raw: unknown, rawLink: unknown, done: readonly string[]): Checked {
  const level = levelOfProject(track, projectKey)
  if (!level) return { ok: false, says: 'That project is not part of this track.' }
  const given = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const answers: Record<string, string> = {}
  for (let i = 0; i < level.project.checklist.length; i++) {
    const lock = projectStepLock(track, level, i, done)
    if (!lock.open) return { ok: false, says: `Step ${i + 1} opens when you finish Chapter ${lock.chapter}. ${lock.says}.`, field: String(i) }
    const a = typeof given[String(i)] === 'string' ? (given[String(i)] as string).trim() : ''
    if (words(a) < MIN_ANSWER_WORDS) return { ok: false, says: `Write at least ${MIN_ANSWER_WORDS} words for step ${i + 1}: ${level.project.checklist[i]}.`, field: String(i) }
    if (a.length > 4000) return { ok: false, says: `Step ${i + 1} is too long. Keep it under 4,000 characters.`, field: String(i) }
    answers[String(i)] = a
  }
  let link: string | null = null
  if (typeof rawLink === 'string' && rawLink.trim()) {
    const l = rawLink.trim()
    if (!/^https:\/\/[^\s]+$/i.test(l) || l.length > 500) return { ok: false, says: 'A link starts with https:// and has no spaces.', field: 'link' }
    link = l
  }
  return { ok: true, answers, link }
}

/** May she submit (or resubmit) now? Not while it waits for a grade, and not once it passed. */
export function maySubmit(s: { status: SubmissionStatus; score: number | null; passMark: number } | null): boolean {
  if (!s) return true
  if (s.status === 'DRAFT' || s.status === 'RETURNED') return true
  return s.status === 'CONFIRMED' && !projectPassed(s)
}

/** The prompt for the agent's draft. The work is the learner's own; the gateway masks names. */
export function gradePrompt(track: Track, level: Level, answers: Record<string, string>, link: string | null): { system: string; prompt: string } {
  const rubric = rubricFor(level.project)
  const system =
    'You draft a grade for a learner’s project in a plain-English AI course. A person confirms every grade; yours is a draft. ' +
    'Score 0 to 100 against the rubric, weighting each step equally. Be fair and specific. ' +
    'Answer with JSON only: {"score": <integer 0-100>, "feedback": "<at most 80 words, plain English, what is good and what to fix>"}.'
  const prompt = [
    `Course track: ${track.title}. Level: ${level.title}. Project: ${level.project.title}.`,
    'Rubric:',
    ...rubric.map((r) => `- ${r}`),
    'The learner’s answers:',
    ...level.project.checklist.map((step, i) => `Step ${i + 1} (${step}):\n${answers[String(i)] ?? ''}`),
    link ? `A link she gave: ${link}` : 'No link given.',
  ].join('\n')
  return { system, prompt }
}

export type ReadGrade = { ok: true; score: number; feedback: string } | { ok: false; says: string }

/** Reads the agent's answer. Anything outside the shape is refused, never guessed. */
export function readGrade(text: string): ReadGrade {
  const m = text.match(/\{[\s\S]*\}/)
  if (!m) return { ok: false, says: 'The draft grade was not readable, so it waits for a person.' }
  let o: unknown
  try { o = JSON.parse(m[0]) } catch { return { ok: false, says: 'The draft grade was not readable, so it waits for a person.' } }
  const r = o as { score?: unknown; feedback?: unknown }
  if (typeof r.score !== 'number' || !Number.isInteger(r.score) || r.score < 0 || r.score > 100) return { ok: false, says: 'The draft grade had no score from 0 to 100, so it waits for a person.' }
  if (typeof r.feedback !== 'string' || !r.feedback.trim()) return { ok: false, says: 'The draft grade had no feedback, so it waits for a person.' }
  return { ok: true, score: r.score, feedback: r.feedback.trim().slice(0, 800) }
}

/** A person's score, as the grader types it. */
export function readScore(raw: unknown): number | null {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() ? Number(raw) : NaN
  return Number.isInteger(n) && n >= 0 && n <= 100 ? n : null
}

/** The one reader: does this project count toward finishing? A person confirmed it, at or above the pass mark. */
export function projectPassed(s: { status: SubmissionStatus; score: number | null; passMark: number } | null | undefined): boolean {
  return !!s && s.status === 'CONFIRMED' && s.score !== null && s.score >= s.passMark
}

/**
 * The one reader of finishing a track: every lesson done, and every level
 * project confirmed by a person with a passing score.
 */
export function trackFinished(track: Track, progress: LearnProgress, passed: ReadonlySet<string>): boolean {
  const keys = track.levels.flatMap((lv) => lv.chapters.flatMap((c) => c.lessons.map((l) => l.key)))
  return isComplete(progress, keys) && track.levels.every((lv) => passed.has(lv.project.key))
}

/** What the learner reads about her project, in one line. */
export function submissionSays(s: SubmissionView | null): string {
  if (!s || s.status === 'DRAFT') return 'Not submitted yet.'
  if (s.status === 'SUBMITTED') return 'Submitted. Waiting for a grade.'
  if (s.status === 'AGENT_GRADED') return `Submitted. A draft grade of ${s.agentScore} is waiting for a person to confirm it.`
  if (s.status === 'RETURNED') return `Returned to you: ${s.returnedReason ?? 'see the notes'}. Change your answers and submit again.`
  return projectPassed(s) ? `Graded ${s.score} of 100. Passed (pass mark ${s.passMark}).` : `Graded ${s.score} of 100. Below the pass mark of ${s.passMark}. Change your answers and submit again.`
}

/** One project in the grading queue, as a person reads it. */
export interface QueueItem {
  id: string
  firm: string
  trackTitle: string
  levelTitle: string
  projectTitle: string
  status: SubmissionStatus
  submittedAt: string | null
  attempts: number
  steps: { step: string; answer: string }[]
  rubric: string[]
  link: string | null
  agentScore: number | null
  agentFeedback: string | null
  passMark: number
}
