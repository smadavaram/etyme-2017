// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { course, trackOf } from '@/lib/training/courses/index'
import { projectStepLock, mayTick, PROJECT_HONEST } from '@/lib/training/courses/lesson-ui'
import { shapeGaps } from '@/lib/training/courses/shape'
import { LessonShell } from '@/app/learn/_components/lesson-shell'

/** P-006 (tester, 2026-12-06): project steps open in chapter order, and nothing pretends to grade them. */
const nonit = trackOf('non-it')!
const simple = nonit.levels[0]
const medium = nonit.levels[1]
const lessonsOfChapter = (lv: typeof simple, i: number) => lv.chapters[i].lessons.map((l) => l.key)
const stepIn = (lv: typeof simple, ci: number) => lv.project.stepChapters.indexOf(ci)

describe('a project step unlocks only after its chapter is done', () => {
  it('a project step unlocks only after its chapter is done', () => {
    const s = stepIn(simple, 1)
    expect(projectStepLock(nonit, simple, s, []).open).toBe(false)
    expect(projectStepLock(nonit, simple, s, lessonsOfChapter(simple, 1)).open).toBe(true)
  })
  it('a step tied to Chapter 2 stays locked while the learner is still in Chapter 1, even with Chapter 1 finished', () => {
    const done = lessonsOfChapter(simple, 0)
    expect(projectStepLock(nonit, simple, stepIn(simple, 0), done).open).toBe(true)
    expect(projectStepLock(nonit, simple, stepIn(simple, 1), done).open).toBe(false)
    expect(projectStepLock(nonit, simple, stepIn(simple, 2), done).open).toBe(false)
  })
  it('a chapter with one lesson left still keeps its steps locked', () => {
    const done = lessonsOfChapter(simple, 2).slice(0, -1)
    expect(projectStepLock(nonit, simple, stepIn(simple, 2), done).open).toBe(false)
  })
  it('the route refuses to tick a locked step, and taking a tick off is always allowed', () => {
    const item = simple.project.checklist[stepIn(simple, 2)]
    expect(mayTick(nonit, simple.project.key, item, true, [])).toBe(false)
    expect(mayTick(nonit, simple.project.key, item, false, [])).toBe(true)
    expect(mayTick(nonit, simple.project.key, item, true, lessonsOfChapter(simple, 2))).toBe(true)
    expect(mayTick(nonit, simple.project.key, 'a step no project has', true, lessonsOfChapter(simple, 2))).toBe(false)
  })
  it('the progress route goes through the same gate before it writes a tick', () => {
    expect(readFileSync(join(process.cwd(), 'src/lib/training/learn-db.ts'), 'utf8')).toMatch(/o\.move\.tick && mayTick\(/)
  })
  it('every project step in every track is tied to one chapter of its own level', () => {
    for (const t of course().tracks) {
      expect(shapeGaps(t).filter((g) => g.includes('project step'))).toEqual([])
      for (const lv of t.levels) for (const ci of lv.chapters.keys()) expect(lv.project.stepChapters.includes(ci) || lv.project.stepChapters.length === 0).toBe(true)
    }
  })
})

describe('a locked step says which chapter to finish', () => {
  it('a locked step says which chapter to finish', () => {
    expect(projectStepLock(nonit, simple, stepIn(simple, 1), [])).toEqual({ open: false, chapter: 2, says: 'Finish Chapter 2 first' })
  })
  it('the chapter is numbered across the whole track, as the sidebar numbers it', () => {
    const lock = projectStepLock(nonit, medium, stepIn(medium, 2), [])
    expect(lock).toEqual({ open: false, chapter: 6, says: 'Finish Chapter 6 first' })
  })
  it('the project page shows a lock and the badge in place of the box, and keeps the line that nobody grades the project', () => {
    const html = renderToStaticMarkup(createElement(LessonShell, { tenant: 't', firm: 'Firm', version: 'v', track: nonit, lessonKey: simple.project.key, video: null }))
    expect(html).toContain('data-step-locked="2"')
    expect(html).toContain('Finish Chapter 2 first')
    expect(html).toContain('Finish Chapter 3 first')
    expect(html).not.toContain('type="checkbox"')
    expect(html).toContain('Nobody reviews this project yet')
    expect(PROJECT_HONEST.visitor).toMatch(/no mark or grade comes back/)
  })
})
