import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { trackOf } from '@/lib/training/courses/index'
import {
  PASS_MARK, MIN_ANSWER_WORDS, checkSubmission, maySubmit, projectPassed, readGrade, readScore, rubricFor, trackFinished, submissionSays, gradePrompt,
} from '@/lib/training/grading'
import { mergeProgress, EMPTY_PROGRESS } from '@/lib/training/learn-progress'
import { badgesEarned } from '@/lib/training/progress/badges'
import { learnReturnPath } from '@/lib/one-login'

const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const nonit = trackOf('non-it')!
const lv = nonit.levels[0]
const keysOf = (t: typeof nonit) => t.levels.flatMap((l) => l.chapters.flatMap((c) => c.lessons.map((x) => x.key)))
const allDone = { done: keysOf(nonit), ticks: {}, parts: {} }
const good = 'Every morning I check the fridge readings and write them down for the manager.'
const answersFor = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [String(i), good]))

describe('decision 168, amended 2026-12-07: a free lesson opens signed out; the completion needs sign-in', () => {
  it('only the completion page sends a signed-out learner to sign in and back to it', () => {
    const page = src('src/app/learn/[tenant]/[track]/[lesson]/page.tsx')
    expect(page).toMatch(/if \(step\.kind === 'complete' && !\(await getSessionEmail\(\)\)\) redirect\(lessonSignInHref\(/)
    expect(learnReturnPath('/learn/tapin/non-it/nonit-1-1-2')).toBe('/learn/tapin/non-it/nonit-1-1-2')
  })
  it('the track’s course page asks for no sign-in', () => {
    expect(src('src/app/learn/[tenant]/[track]/page.tsx')).not.toMatch(/getSessionEmail|redirect\(/)
  })
})

describe('decision 168: lessons done signed out join her record on her yes', () => {
  it('lessons done in the browser join her record, unknown keys are dropped, and nothing she had is lost', () => {
    const keys = keysOf(nonit)
    const server = { done: [keys[0]], ticks: {}, parts: {} }
    const merged = mergeProgress(server, { done: [keys[1], 'not-a-lesson'], ticks: {}, parts: { [keys[2]]: ['try'] } }, keys)
    expect(merged.done).toEqual([keys[0], keys[1]])
    expect(merged.parts).toEqual({ [keys[2]]: ['try'] })
    expect(mergeProgress(server, EMPTY_PROGRESS, keys)).toBe(server)
  })
})

describe('decision 168: submitting replaces ticking', () => {
  it('the project page has an answer box per open step and a Submit button, and no tick box', () => {
    const form = src('src/app/learn/_components/project-form.tsx')
    expect(form).toContain('data-submit-project')
    expect(form).toContain('<textarea')
    expect(form).not.toContain('type="checkbox"')
    expect(src('src/app/learn/_components/lesson-shell.tsx')).not.toMatch(/onChange=\{\(e\) => tick\(/)
  })
  it('every step needs an answer of at least the stated length, and a locked step is refused by name', () => {
    expect(checkSubmission(nonit, lv.project.key, answersFor(lv.project.checklist.length), '', allDone.done)).toMatchObject({ ok: true })
    const short = checkSubmission(nonit, lv.project.key, { ...answersFor(lv.project.checklist.length), 0: 'too short' }, '', allDone.done)
    expect(short).toMatchObject({ ok: false, field: '0' })
    if (!short.ok) expect(short.says).toContain(`at least ${MIN_ANSWER_WORDS} words`)
    const locked = checkSubmission(nonit, lv.project.key, answersFor(lv.project.checklist.length), '', [])
    expect(locked.ok).toBe(false)
    if (!locked.ok) expect(locked.says).toMatch(/Finish Chapter \d+ first/)
    expect(checkSubmission(nonit, lv.project.key, answersFor(lv.project.checklist.length), 'http://plain.example', allDone.done)).toMatchObject({ ok: false, field: 'link' })
    expect(checkSubmission(nonit, 'not-a-project', {}, '', allDone.done).ok).toBe(false)
  })
  it('the rubric is built from the project’s own checklist, one line per step', () => {
    expect(rubricFor(lv.project)).toHaveLength(lv.project.checklist.length)
    expect(gradePrompt(nonit, lv, answersFor(lv.project.checklist.length), null).prompt).toContain(lv.project.checklist[0])
  })
})

describe('decision 168: an agent grade alone never completes a course', () => {
  it('only a person’s CONFIRMED grade at or above the pass mark counts', () => {
    expect(PASS_MARK).toBe(70)
    expect(projectPassed({ status: 'AGENT_GRADED', score: null, passMark: 70 })).toBe(false)
    expect(projectPassed({ status: 'AGENT_GRADED', score: 99, passMark: 70 })).toBe(false)
    expect(projectPassed({ status: 'CONFIRMED', score: 69, passMark: 70 })).toBe(false)
    expect(projectPassed({ status: 'CONFIRMED', score: 70, passMark: 70 })).toBe(true)
  })
  it('the certificate waits for a person’s confirm and a passing score on every project', () => {
    const all = new Set(nonit.levels.map((l) => l.project.key))
    expect(trackFinished(nonit, allDone, new Set())).toBe(false)
    expect(trackFinished(nonit, allDone, new Set([lv.project.key]))).toBe(false)
    expect(trackFinished(nonit, allDone, all)).toBe(true)
    expect(trackFinished(nonit, { ...allDone, done: allDone.done.slice(1) }, all)).toBe(false)
    expect(badgesEarned(nonit, allDone, false).some((b) => b.kind === 'COURSE')).toBe(false)
    expect(badgesEarned(nonit, allDone, true).some((b) => b.kind === 'COURSE')).toBe(true)
  })
  it('only the confirm route sets CONFIRMED, and it is for Etyme staff', () => {
    const db = src('src/lib/training/grading-db.ts')
    expect((db.match(/data: \{ status: 'CONFIRMED'/g) ?? []).length).toBe(1)
    expect(db).toMatch(/export async function confirmGrade/)
    expect(src('src/app/api/superadmin/learn-grading/[id]/route.ts')).toMatch(/if \(!caller\.staff \|\| caller\.isService\)/)
  })
})

describe('decision 168: a returned project can be resubmitted', () => {
  it('she may submit when nothing is in, when it came back, or when a confirmed grade was below the pass mark; never while it waits or once it passed', () => {
    expect(maySubmit(null)).toBe(true)
    expect(maySubmit({ status: 'RETURNED', score: null, passMark: 70 })).toBe(true)
    expect(maySubmit({ status: 'CONFIRMED', score: 50, passMark: 70 })).toBe(true)
    expect(maySubmit({ status: 'SUBMITTED', score: null, passMark: 70 })).toBe(false)
    expect(maySubmit({ status: 'AGENT_GRADED', score: null, passMark: 70 })).toBe(false)
    expect(maySubmit({ status: 'CONFIRMED', score: 90, passMark: 70 })).toBe(false)
  })
  it('the learner reads her status in one plain line', () => {
    const base = { projectKey: 'p', answers: {}, link: null, passMark: 70, agentScore: null, agentFeedback: null, feedback: null, returnedReason: null, attempts: 1 }
    expect(submissionSays(null)).toBe('Not submitted yet.')
    expect(submissionSays({ ...base, status: 'SUBMITTED', score: null })).toBe('Submitted. Waiting for a grade.')
    expect(submissionSays({ ...base, status: 'AGENT_GRADED', score: null, agentScore: 80 })).toContain('waiting for a person to confirm it')
    expect(submissionSays({ ...base, status: 'RETURNED', score: null, returnedReason: 'Add the time' })).toContain('Add the time')
    expect(submissionSays({ ...base, status: 'CONFIRMED', score: 85 })).toBe('Graded 85 of 100. Passed (pass mark 70).')
  })
})

describe('decision 168: no model key means it waits for a person, and the gateway is the only model path', () => {
  it('the draft is read strictly: a score from 0 to 100 and feedback, or nothing', () => {
    expect(readGrade('{"score": 82, "feedback": "Good."}')).toEqual({ ok: true, score: 82, feedback: 'Good.' })
    expect(readGrade('{"score": 140, "feedback": "x"}').ok).toBe(false)
    expect(readGrade('a B, I think').ok).toBe(false)
    expect(readScore('85')).toBe(85)
    expect(readScore('85.5')).toBeNull()
    expect(readScore(101)).toBeNull()
  })
  it('a failed or unconfigured model leaves the work SUBMITTED for a person', () => {
    const db = src('src/lib/training/grading-db.ts')
    expect(db).toMatch(/if \(!res\.ok\) return \{ ok: false, says: `\$\{res\.says\} It waits for a person to grade\.` \}/)
  })
  it('the only model call in grading goes through callModel, under the learn.grade skill', () => {
    const db = src('src/lib/training/grading-db.ts')
    expect(db).toContain("import { callModel, type ModelDeps } from '@/lib/model-gateway/call'")
    expect(db).not.toMatch(/anthropic|openai|fetch\(/i)
    expect(src('src/lib/training/grading.ts')).toContain("GRADE_SKILL = 'learn.grade'")
  })
})

describe('decision 168: reviews only from real completers', () => {
  it('the review route admits only a COMPLETED enrollment, and COMPLETED now needs every project passed', () => {
    expect(src('src/app/api/learn/[tenant]/review/route.ts')).toMatch(/e\.status !== 'COMPLETED'/)
    expect(src('src/lib/training/learn-db.ts')).toMatch(/const complete = trackFinished\(track, progress, passed\)/)
  })
})

describe('every question a route asks, its screen has a field for (decision 168 forms)', () => {
  it('the submit form sends the track, the project, an answer per step and the link', () => {
    const form = src('src/app/learn/_components/project-form.tsx')
    for (const f of ['track: track.key', 'project: level.project.key', 'answers', 'link']) expect(form).toContain(f)
    expect(form).toMatch(/aria-invalid=\{refusal\?\.field === String\(i\)/)
    expect(form).toMatch(/aria-invalid=\{refusal\?\.field === 'link'/)
  })
  it('the grading card sends a score and notes to confirm, and a reason to return', () => {
    const page = src('src/app/dashboard/superadmin/grading/page.tsx')
    expect(page).toContain("{ action, score, feedback }")
    expect(page).toContain("{ action, reason }")
    for (const n of ['name="score"', 'name="feedback"', 'name="reason"']) expect(page).toContain(n)
  })
})

describe('decision 168: the screen can reach the rule (found by pressing Submit in a browser)', () => {
  it('a learner whose seat sees only her own work may reach her own projects route, as she reaches her progress', async () => {
    const { ANSWERS_BY_ID } = await import('@/lib/deskless-door')
    expect(Object.keys(ANSWERS_BY_ID)).toEqual(expect.arrayContaining(['learn/*/progress', 'learn/*/projects']))
  })
})
