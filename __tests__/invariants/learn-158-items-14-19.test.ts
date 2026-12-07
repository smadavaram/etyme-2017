// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { course, trackOf, lessonsOf } from '@/lib/training/courses/index'
import { EMPTY_PROGRESS, markPart, markDone, lessonDone, lessonsDone, percentDone, isComplete, partsOf, readProgress, DONE_RULE } from '@/lib/training/learn-progress'
import { evaluateTryIt, checkExercise, missedIn, holds, sameAnswer, stem } from '@/lib/training/courses/try-it'
import { chapterLabel, lessonNumber, PROJECT_HONEST } from '@/lib/training/courses/lesson-ui'
import { COMPLETION_WORDS } from '@/lib/public-site/course-door-page'
import { LessonShell } from '@/app/learn/_components/lesson-shell'
import type { Lesson } from '@/lib/training/courses/types'

/** Decision 158, items 14 to 19 (Sharath, 2026-12-05, relayed by Pax). */
const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const it1 = trackOf('it-upgrade')!
const keys = lessonsOf(it1).map((l) => l.lesson.key)
const render = (trackKey: string, key: string) =>
  renderToStaticMarkup(createElement(LessonShell, { tenant: 't', firm: 'Firm', version: 'v', track: trackOf(trackKey)!, lessonKey: key, video: null }))
const lesson = (k: string): Lesson => course().tracks.flatMap((t) => lessonsOf(t)).find((l) => l.lesson.key === k)!.lesson

describe('item 14: progress counts lessons actually completed', () => {
  it('the rule is said once: a lesson is done when its try-it passes and its exercise is answered right, or when she marks it done', () => {
    expect(DONE_RULE).toBe('A lesson is done when you pass its try-it and answer its exercise right, or when you mark it done yourself.')
  })
  it('a right exercise answer alone does not finish a lesson', () => {
    const p = markPart(EMPTY_PROGRESS, keys[0], 'exercise', keys)
    expect(lessonDone(p, keys[0])).toBe(false)
    expect(percentDone(p, keys)).toBe(0)
    expect(partsOf(p, keys[0])).toEqual(['exercise'])
  })
  it('a passed try-it alone does not finish a lesson', () => {
    expect(lessonDone(markPart(EMPTY_PROGRESS, keys[0], 'try', keys), keys[0])).toBe(false)
  })
  it('a passed try-it and a right exercise answer finish the lesson, in either order and on different visits', () => {
    const a = markPart(markPart(EMPTY_PROGRESS, keys[0], 'try', keys), keys[0], 'exercise', keys)
    const b = readProgress(JSON.parse(JSON.stringify(markPart(EMPTY_PROGRESS, keys[0], 'exercise', keys))))
    const b2 = markPart(b, keys[0], 'try', keys)
    expect(lessonDone(a, keys[0])).toBe(true)
    expect(lessonDone(b2, keys[0])).toBe(true)
    expect(lessonsDone(a, keys)).toBe(1)
  })
  it('marking a lesson done herself finishes it at once', () => {
    expect(lessonDone(markDone(EMPTY_PROGRESS, keys[0], keys), keys[0])).toBe(true)
  })
  it('a lesson finished under the older rule stays done, and a key from no track never counts', () => {
    const old = readProgress({ done: [keys[0], 'not-a-lesson'], ticks: {} })
    expect(lessonsDone(old, keys)).toBe(1)
    expect(markPart(old, 'not-a-lesson', 'try', keys)).toBe(old)
  })
  it('the track is complete only when every lesson is done by the rule', () => {
    let p = EMPTY_PROGRESS
    for (const k of keys) p = markPart(p, k, 'exercise', keys)
    expect(isComplete(p, keys)).toBe(false)
    for (const k of keys) p = markPart(p, k, 'try', keys)
    expect(isComplete(p, keys)).toBe(true)
  })
  it('every progress display reads the one reader, never the raw list', () => {
    for (const f of ['src/app/learn/_components/lesson-shell.tsx', 'src/app/learn/_components/track-progress.tsx', 'src/app/learn/_components/micro-home.tsx', 'src/lib/training/progress/read.ts']) {
      expect(src(f), f).not.toMatch(/progress\.done\.includes|p\.done\.length \//)
    }
    // Decision 168: finishing reads the one finishing rule (lessons, and every project a person confirmed as passed).
    expect(src('src/app/learn/_components/lesson-shell.tsx')).toMatch(/trackFinished\(track, progress, passed\)/)
  })
  it('a signed-in learner sends which half she passed, and the server applies the same rule', () => {
    expect(src('src/app/api/learn/[tenant]/progress/route.ts')).toMatch(/body\.part === 'try' \|\| body\.part === 'exercise'/)
    expect(src('src/lib/training/learn-db.ts')).toMatch(/o\.move\.part \? markPart\(/)
  })
  it('a lesson page says the rule, shows both halves and offers "Mark this lesson done"', () => {
    const h = render('it-upgrade', keys[0])
    expect(h).toContain(DONE_RULE)
    expect(h).toContain('data-part="try"')
    expect(h).toContain('data-part="exercise"')
    expect(h).toContain('Mark this lesson done')
  })
})

describe('item 15: a try-it accepts a right answer said in other words', () => {
  it('a word is read with its endings: steps, step, stepping', () => {
    expect(stem('steps')).toBe(stem('step'))
    expect(stem('reading')).toBe(stem('reads'))
    expect(stem('deciding')).toBe(stem('decides'))
  })
  it('a listed word of the same meaning passes where the lesson names another', () => {
    expect(holds('An agent carries out the tasks for you', 'steps')).toBe(true)
    expect(holds('Milo gives the go-ahead', 'yes')).toBe(true)
  })
  it('a number word reads as its digit', () => {
    expect(holds('step one', '1')).toBe(true)
  })
  it('an exact answer forgives case, a leading "the", a full stop and an ending', () => {
    expect(sameAnswer('The software.', 'software')).toBe(true)
    expect(sameAnswer('fact', 'facts')).toBe(true)
    expect(sameAnswer('one', '1')).toBe(true)
    expect(sameAnswer('a model', 'software')).toBe(false)
  })
  it('no model is called: the checker imports nothing but the course data', () => {
    const s = src('src/lib/training/courses/try-it.ts')
    expect(s.match(/^import .* from '([^']+)'/gm)).toEqual(["import type { Lesson, TryRule } from './types'", "import { SYNONYMS } from './synonyms'"])
  })
})

describe('item 16: wrong answers explain the learner\'s own error and say try again', () => {
  const l = lesson('it-1-1-6')
  it('a short text is told its own word count and the floor', () => {
    const r = evaluateTryIt(l, 'An agent does steps')
    expect(r.passed).toBe(false)
    expect(r.lines.find((x) => !x.ok)!.mine).toBe('Your text has 4 words; it needs at least 6.')
    expect(r.output).toContain('Change your answer and press Run again.')
  })
  it('a missing word is named, with the note that a word of the same meaning also passes', () => {
    const r = evaluateTryIt(l, 'An agent is a very nice friendly helper')
    expect(r.lines[0].mine).toMatch(/^Your text uses none of "steps" or "job"/)
  })
  it('each kind of check says what in her text missed', () => {
    expect(missedIn({ kind: 'maxWords', value: 3, says: '' }, 'one two three four')).toBe('Your text has 4 words; it can have at most 3.')
    expect(missedIn({ kind: 'isQuestion', says: '' }, 'the shop is open')).toMatch(/reads as a statement/)
    expect(missedIn({ kind: 'equals', value: 'facts', says: '' }, 'rules')).toBe('You typed "rules". That is not the answer this one wants.')
    expect(missedIn({ kind: 'containsAny', values: ['1', '2'], says: '' }, 'none')).toBe('Your text has no number in it.')
  })
  it('a passed line carries no correction', () => {
    expect(evaluateTryIt(l, 'An agent does the steps of a small job for you.').lines.every((x) => !x.mine)).toBe(true)
  })
  it('a wrong pick says why that choice is wrong, from the lesson\'s own reason for it, then "Try another answer."', () => {
    const e = checkExercise(l, 0)
    expect(e.right).toBe(false)
    expect(e.says).toBe('Not quite. A screen only shows a number. It does not act, so the first question is already no. Try another answer.')
  })
  it('where a lesson has no reason per choice, a wrong pick names the choice and frames the shared reason as a correction', () => {
    const m = lesson('it-1-1-2')
    const wrong = m.exercise.correctIndex === 0 ? 1 : 0
    expect(checkExercise(m, wrong).says).toBe(`Not quite: "${m.exercise.choices[wrong]}" is not the answer. Think again about this: ${m.exercise.reason} Try another answer.`)
  })
  it('chapter 1 lesson 6 says plainly what an agent is in IT, Entry and Non-IT, and no longer forces a keyword', () => {
    for (const k of ['it-1-1-6', 'entry-1-1-6', 'nonit-1-1-6']) {
      const x = lesson(k)
      expect(x.intro).toMatch(/^A chatbot answers you and stops\. An agent is a helper that does not just answer: it does steps for you\./)
      expect(x.intro).toMatch(/It works in a loop: it picks a step, a tool (carries the step out|does that step), it reads what happened, and it picks again\./)
      expect(x.intro).toContain('If all three answers are yes, it is an agent.')
      expect(x.intro).not.toMatch(/the software (runs|does) it/)
      expect(x.tryIt.prompt).toBe('In one sentence of at least six words, say what an agent does that a plain answer does not.')
      expect(x.exercise.whyNot).toHaveLength(3)
    }
  })
})

describe('item 17: the track-complete page keeps the door\'s promise', () => {
  const shell = src('src/app/learn/_components/lesson-shell.tsx')
  it('the door promises a completion on her own record with a link to give', () => {
    expect(COMPLETION_WORDS.lead).toBe('When you finish, the completion is written on your own record. Anyone you give the link to can look it up there.')
  })
  it('signed in, the page says the completion is on her record and offers its page and a link to share', () => {
    expect(shell).toContain('Your completion is written on your own record. It names the course, the track and the month you finished.')
    expect(shell).toMatch(/complete && signedIn && <CredentialPanel/)
    expect(src('src/app/learn/_components/credential-panel.tsx')).toContain('Share on LinkedIn')
  })
  it('signed out, the page says to sign in to finish, and that lessons done in this browser are kept (decision 168)', () => {
    expect(shell).toContain('Sign in to finish the track.')
    expect(shell).toContain('Lessons you finished in this browser are kept when you sign in.')
  })
  it('the complete page never calls it a certification or a certificate, and never says the page is live before her yes', () => {
    expect(shell).not.toMatch(/certif/i)
    expect(shell).not.toContain('credential page live')
  })
})

describe('item 18: a project page says honestly what happens to the work (superseded by decision 168: graded)', () => {
  it('the page says the project is submitted, an agent drafts a grade and a person confirms it', () => {
    expect(PROJECT_HONEST.signedIn).toBe('Answer each step from your own work, then submit it. An agent drafts a grade, and a person confirms it. The project counts once a person confirms a passing grade.')
    const h = render('it-upgrade', it1.levels[0].project.key)
    expect(h).toContain('a person confirms it')
    // The mentor route approves learning paths; grading lives in the Superadmin queue, not here.
    expect(src('src/app/learn/[tenant]/mentor/page.tsx')).not.toMatch(/project/i)
  })
})

describe('item 19: chapters numbered, Kids chapter 4 counted right, no filler on the home hub', () => {
  it('the sidebar names each chapter with its number across the track', () => {
    expect(chapterLabel(1, 'From answering to doing')).toBe('1. From answering to doing')
    const h = render('it-upgrade', keys[0])
    const all = it1.levels.flatMap((l) => l.chapters)
    all.forEach((c, i) => expect(h).toContain(`${i + 1}. ${c.title}`))
  })
  it('the Kids bridge lesson is not numbered, so chapter 4 counts from lesson 1 at kids-2-4-1, as its key says', () => {
    const ch4 = trackOf('kids')!.levels[1].chapters[0]
    expect(lessonNumber(ch4, 'kids-2-4-0')).toBeNull()
    expect(lessonNumber(ch4, 'kids-2-4-1')).toEqual({ n: 1, of: ch4.lessons.length - 1 })
    expect(render('kids', 'kids-2-4-0')).toContain('Bridge into this chapter')
    expect(render('kids', 'kids-2-4-1')).toContain(`Lesson 1 of ${ch4.lessons.length - 1}`)
  })
  it('in every other chapter of every track, a lesson\'s number is the last part of its key', () => {
    for (const t of course().tracks) for (const chapter of t.levels.flatMap((lv) => lv.chapters)) for (const l of chapter.lessons) {
      const n = lessonNumber(chapter, l.key)
      if (n) expect(n.n, l.key).toBe(Number(l.key.split('-').pop()))
    }
  })
  it('the learner home draws no "not named yet" or "nothing is due" filler', () => {
    const h = src('src/app/learn/_components/micro-home.tsx')
    expect(h).not.toContain('Not named yet')
    expect(h).toMatch(/due\.on && /)
    expect(h).toMatch(/focus\.path\?\.mentorName && /)
  })
})
