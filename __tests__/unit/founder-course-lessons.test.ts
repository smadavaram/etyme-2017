import { describe, it, expect } from 'vitest'
import { FOUNDER_TRACK, FOUNDER_TRY_SAMPLES, CHAPTER_SECTION } from '@/lib/training/courses/founder'
import { trackOf, lessonsOf, course, allLessonKeys } from '@/lib/training/courses/index'
import { courseIsOpen, trackIsOpen, OPENING_CARDS } from '@/lib/training/courses/opening'
import { shapeGaps, lessonGaps, termGaps, wordsOf } from '@/lib/training/courses/shape'
import { evaluateTryIt } from '@/lib/training/courses/try-it'
import { lessonMinutes, trackMinutes, aboutTime } from '@/lib/training/courses/duration'
import { checkSubmission, PASS_MARK, rubricFor } from '@/lib/training/grading'
import { SECTIONS } from '@/lib/training/founder-workbook'

/**
 * Decision 171: the founder course's lessons, as Pax approved the list on
 * 2026-12-06 (22 lessons, 8 chapters, 3 graded projects). Gate 2 of the
 * validation pipeline (decision 173).
 */
const lessons = lessonsOf(FOUNDER_TRACK).map((f) => f.lesson)
const text = wordsOf(FOUNDER_TRACK)

describe('the founder course lessons (decision 171)', () => {
  it('has the 22 approved lessons in 8 chapters and 3 projects', () => {
    expect(lessons).toHaveLength(22)
    expect(FOUNDER_TRACK.levels.flatMap((lv) => lv.chapters)).toHaveLength(8)
    expect(FOUNDER_TRACK.levels.map((lv) => lv.project.title)).toEqual(['A niche with evidence', 'A freedom number and profit sheet', 'A live portal'])
  })

  it('every lesson has an intro, an example, a try-it with rules and an exercise with one right answer', () => {
    expect(lessonGaps(FOUNDER_TRACK)).toEqual([])
    expect(termGaps(FOUNDER_TRACK)).toEqual([])
    expect(shapeGaps(FOUNDER_TRACK).filter((g) => !/chapters, not three/.test(g))).toEqual([])
  })

  it('every try-it accepts its right sample and refuses its wrong one', () => {
    for (const l of lessons) {
      const s = FOUNDER_TRY_SAMPLES[l.key]
      expect(s, l.key).toBeDefined()
      expect(evaluateTryIt(l, s.right).passed, `${l.key} right: ${s.right}`).toBe(true)
      expect(evaluateTryIt(l, s.wrong).passed, `${l.key} wrong: ${s.wrong}`).toBe(false)
    }
  })

  it('no exercise question, right answer or try-it prompt is repeated', () => {
    const qs = lessons.map((l) => l.exercise.question)
    const rights = lessons.map((l) => l.exercise.choices[l.exercise.correctIndex])
    const prompts = lessons.map((l) => l.tryIt.prompt)
    expect(new Set(qs).size).toBe(qs.length)
    expect(new Set(rights).size).toBe(rights.length)
    expect(new Set(prompts).size).toBe(prompts.length)
  })

  it('promises no income or result anywhere', () => {
    expect(text).not.toMatch(/\b(guarantee[ds]?|you will (earn|make)|make \$|six figures|get rich|passive income|replace your income in)\b/i)
  })

  it('names no real company', () => {
    expect(text).not.toMatch(/\b(LinkedIn|Indeed|Upwork|Fiverr|Google|Microsoft|Amazon|Salesforce|Workday|SAP|Oracle|Stripe|AppSumo|Infosys|Accenture)\b/)
  })

  it('every figure in a worked example is labeled as an example', () => {
    for (const l of lessons) {
      if (/\d[\d,]* dollars/.test(l.example.text)) expect(l.example.text, l.key).toMatch(/example/i)
    }
  })

  it('lesson 5.2 names both flow splits: 3% buyer and 1% seller on owned work, 2% and 2% on work Etyme brought', () => {
    const l = lessons.find((x) => x.key === 'founder-2-5-2')!
    const all = `${l.intro}\n${l.example.text}`
    expect(all).toMatch(/3% to the buyer and 1% to the seller|3% buyer, 1% seller/)
    expect(all).toMatch(/2% each|2% buyer, 2% seller/)
    expect(all).not.toMatch(/\bthe 2%(?! each)/)
  })

  it('each chapter ends in a workbook section the engine has, or the portal step', () => {
    for (const lv of FOUNDER_TRACK.levels) for (const ch of lv.chapters) {
      const sec = CHAPTER_SECTION[ch.key]
      expect(sec, ch.key).toBeDefined()
      expect([...SECTIONS, 'portal']).toContain(sec)
    }
  })

  it('every lesson has a computed length, and the course total is their sum', () => {
    for (const l of lessons) expect(lessonMinutes(l)).toBeGreaterThan(0)
    expect(trackMinutes(FOUNDER_TRACK)).toBe(lessons.reduce((n, l) => n + lessonMinutes(l), 0))
    expect(aboutTime(trackMinutes(FOUNDER_TRACK))).toMatch(/^about /)
  })

  it('each project is graded against a rubric with the pass mark of 70', () => {
    expect(PASS_MARK).toBe(70)
    for (const lv of FOUNDER_TRACK.levels) expect(rubricFor(lv.project)).toHaveLength(lv.project.checklist.length)
  })

  it('a project cannot be submitted before its chapters are done', () => {
    const p1 = FOUNDER_TRACK.levels[0].project
    const answers = Object.fromEntries(p1.checklist.map((_, i) => [String(i), 'Data engineering for banks, with three real buyer answers written down word for word']))
    const none = checkSubmission(FOUNDER_TRACK, p1.key, answers, null, [])
    expect(none.ok).toBe(false)
    const done = lessonsOf(FOUNDER_TRACK).filter((f) => f.level === FOUNDER_TRACK.levels[0].title).map((f) => f.lesson.key)
    expect(checkSubmission(FOUNDER_TRACK, p1.key, answers, null, done).ok).toBe(true)
  })

  it('is its own course: found by key, open on the learning pages, never an AI track or a door answer', () => {
    expect(trackOf('founder')).toBe(FOUNDER_TRACK)
    expect(courseIsOpen('founder')).toBe(true)
    expect(trackIsOpen('founder')).toBe(false)
    expect(OPENING_CARDS.map((c) => c.track)).not.toContain('founder')
    expect(course().tracks.map((t) => t.key)).not.toContain('founder')
    expect(allLessonKeys().some((k) => k.startsWith('founder-'))).toBe(false)
  })
})
