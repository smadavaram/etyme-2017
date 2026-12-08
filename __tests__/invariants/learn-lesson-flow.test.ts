// @vitest-environment node
/**
 * The lesson flow Sharath approved on 2026-12-07 ("love this", then "the whole
 * course need to flow like this"), from prototypes/lesson-visual-cues-2026-12-07.html.
 * Each line below is one thing he can see on any lesson page.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { course, lessonsOf, trackOf } from '@/lib/training/courses/index'
import { FOUNDER_TRACK } from '@/lib/training/courses/founder'
import { stepsOf, type Step } from '@/lib/training/courses/structure'
import { LessonShell, barOf } from '@/app/learn/_components/lesson-shell'
import type { Track } from '@/lib/training/courses/types'
import type { LearnProgress } from '@/lib/training/learn-progress'

const render = (track: Track, key: string) =>
  renderToStaticMarkup(createElement(LessonShell, { tenant: 't', firm: 'Firm', version: 'v', track, lessonKey: key, video: null }))
const css = readFileSync(join(process.cwd(), 'src/app/learn/learn.css'), 'utf8')
const shell = readFileSync(join(process.cwd(), 'src/app/learn/_components/lesson-shell.tsx'), 'utf8')
const it1 = trackOf('it-upgrade')!
const lessonStep = (t: Track, key: string) => stepsOf(t).find((s): s is Extract<Step, { kind: 'lesson' }> => s.kind === 'lesson' && s.key === key)!
const noProgress = { done: [] } as unknown as LearnProgress

describe('a lesson reads in numbered parts, then hands the learner a turn', () => {
  it('the page reads 1 Read, then 2 Example, then Your turn, in that order', () => {
    const html = render(it1, 'it-1-1-3')
    const read = html.indexOf('>1</span>Read<')
    const example = html.indexOf('>2</span>Example<')
    const turn = html.indexOf('>Your turn<')
    expect(read).toBeGreaterThan(-1)
    expect(example).toBeGreaterThan(read)
    expect(turn).toBeGreaterThan(example)
  })

  it('the words a lesson brings in are shown as chips under its title, before the reading starts', () => {
    const l = lessonsOf(it1).map((x) => x.lesson).find((x) => x.introduces.length > 0)!
    const html = render(it1, l.key)
    const chips = html.indexOf('data-new-words')
    expect(chips).toBeGreaterThan(-1)
    expect(chips).toBeLessThan(html.indexOf('>1</span>Read<'))
    for (const w of l.introduces) expect(html).toContain(`New word: ${w}`)
  })

  it('Your turn holds Try it yourself and then the Exercise, each with its own tick box, and a fresh page counts 0 of 2 done', () => {
    const html = render(it1, 'it-1-1-3')
    const turn = html.slice(html.indexOf('data-your-turn'))
    expect(turn.indexOf('>Try it yourself<')).toBeLessThan(turn.indexOf('>Exercise<'))
    expect(turn.match(/class="learn-task" data-task-done="no"/g)).toHaveLength(2)
    expect(turn).toContain('0 of 2 done')
  })

  it('a task’s tick box turns green only when that task is done', () => {
    expect(css).toMatch(/\.learn-task\[data-task-done="yes"\] \.learn-tick \{[^}]*background: var\(--green-p\)/)
    expect(shell).toContain("data-task-done={tried ? 'yes' : 'no'}")
    expect(shell).toContain("data-task-done={answered ? 'yes' : 'no'}")
  })
})

describe('the bar at the foot says where the learner is', () => {
  it('it shows Previous, one dot for each lesson in the chapter with this one marked, the chapter and lesson number, and Next', () => {
    const step = lessonStep(it1, 'it-1-1-3')
    const html = render(it1, 'it-1-1-3')
    const bar = html.slice(html.indexOf('data-lesson-bar'))
    expect(bar).toContain('Previous')
    expect(bar).toContain('Next')
    expect(bar.match(/<i class="[^"]*"><\/i>/g)).toHaveLength(step.chapter.lessons.length)
    expect(bar.match(/class="is-here"/g)).toHaveLength(1)
    expect(bar).toMatch(/Chapter 1 · Lesson \d+ of \d+/)
  })

  it('a lesson already done shows as a filled dot, and the one being read is the wide one', () => {
    const step = lessonStep(it1, 'it-1-1-3')
    const first = step.chapter.lessons[0].key
    const v = barOf(it1, step, { done: [first] } as unknown as LearnProgress, '/p', '/n')
    expect(v.dots[0]).toBe(true)
    expect(v.at).toBe(step.chapter.lessons.findIndex((x) => x.key === 'it-1-1-3'))
    expect(css).toMatch(/\.learn-dots i\.is-done \{[^}]*var\(--green-p\)/)
    expect(css).toMatch(/\.learn-dots i\.is-here \{[^}]*width: 28px/)
  })

  it('the very first lesson has no Previous link, and nothing is marked done on a fresh start', () => {
    const first = stepsOf(it1).find((s): s is Extract<Step, { kind: 'lesson' }> => s.kind === 'lesson')!
    const v = barOf(it1, first, noProgress, null, '/n')
    expect(v.prev).toBeNull()
    expect(v.dots.every((d) => !d)).toBe(true)
  })

  it('Next becomes the filled Next lesson button only once the lesson is done', () => {
    expect(shell).toContain("className={`learn-next${done ? ' is-go' : ''}`}")
    expect(shell).toContain("{done ? 'Next lesson' : 'Next'}")
    expect(css).toMatch(/\.learn-next\.is-go \{[^}]*background: var\(--learn-accent, var\(--violet\)\)/)
  })

  it('on a phone, where Previous and Next show only an arrow, a screen reader still hears Previous lesson and Next lesson', () => {
    const bar = render(it1, 'it-1-1-3').split('data-lesson-bar')[1]
    expect(bar).toContain('aria-label="Previous lesson"')
    expect(bar).toContain('aria-label="Next lesson"')
    expect(css).toMatch(/@media \(max-width: 560px\) \{ \.learn-bar-word \{ display: none; \} \}/)
  })

  it('on a phone the bar stays at the bottom of the screen and leaves room for the phone’s home bar', () => {
    expect(css).toMatch(/\.learn-lessonbar \{[^}]*position: sticky; bottom: 0;[^}]*env\(safe-area-inset-bottom/)
    expect(css).toMatch(/\.learn-lessonbar a \{[^}]*min-height: 44px/)
  })
})

describe('typing never happens under a bar', () => {
  // Sharath, 2026-12-07, on a phone: "I cannot type answers above the Run field". The bar at the foot sat over the answer box,
  // and when the keyboard opened the phone scrolled the box to the bottom edge, under the bar, so his words went in out of sight.
  it('while the answer box has the cursor, the bar at the foot steps aside, so the keyboard and the box have the screen', () => {
    expect(css).toContain('.learn-lesson:has(textarea:focus) .learn-lessonbar { display: none; }')
    expect(shell).toMatch(/className="learn-lesson[^"]*"/)
  })

  it('the page always scrolls a box clear of the bar at the foot, and on a phone clear of the chapters row at the top too', () => {
    expect(css).toContain('html:has([data-lesson-bar]) { scroll-padding-bottom: 96px; }')
    expect(css).toMatch(/@media \(max-width: 767px\) \{ html:has\(\[data-lesson-bar\]\) \{ scroll-padding-top: 130px; \} \}/)
  })
})

describe('the look is bold and takes the firm’s own color', () => {
  it('the drawing and the example sit in boxes with a dark outline and a flat shadow', () => {
    expect(css).toMatch(/\.learn-flow, \.learn-example \{ border: 2px solid var\(--ink\); box-shadow: 4px 4px 0 var\(--ink\)/)
  })

  it('the Run button and the Your turn header are filled with the firm’s own color, and Etyme’s violet where it has none', () => {
    expect(css).toMatch(/\.learn-run \{ background: var\(--learn-accent, var\(--violet\)\)/)
    expect(css).toMatch(/\.learn-turn-head \{[^}]*background: var\(--learn-accent, var\(--violet\)\)/)
  })
})

describe('the whole course flows the same way', () => {
  it('every lesson in every track, and in the founder course, draws the numbered parts, Your turn and the bar, with one dot per lesson in its chapter', () => {
    let n = 0
    for (const t of [...course().tracks, FOUNDER_TRACK]) {
      for (const s of stepsOf(t)) {
        if (s.kind !== 'lesson') continue
        const html = render(t, s.key)
        expect(html, s.key).toContain('>1</span>Read<')
        expect(html, s.key).toContain('data-your-turn')
        const bar = html.slice(html.indexOf('data-lesson-bar'))
        expect(bar.match(/<i class="[^"]*"><\/i>/g), s.key).toHaveLength(s.chapter.lessons.length)
        n++
      }
    }
    expect(n).toBeGreaterThan(200)
  })
})
