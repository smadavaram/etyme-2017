// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { course, trackOf, lessonsOf } from '@/lib/training/courses/index'
import { wrapKey } from '@/lib/training/courses/structure'
import { VISUALS, PRIORITY_VISUALS } from '@/lib/training/courses/visuals'
import { lookOf, chapterDone, finishesChapter, chapterDoneSays, projectBrief } from '@/lib/training/courses/lesson-ui'
import type { TrackKey, AiTrackKey } from '@/lib/training/courses/types'
import { LessonShell } from '@/app/learn/_components/lesson-shell'
import { Flowchart } from '@/app/learn/_components/flowchart'

/** Decision 158, items 0 and 9 to 13 (Sharath, 2026-12-05, relayed by Pax). */
const tracks = course().tracks
const render = (track: (typeof tracks)[number], key: string) =>
  renderToStaticMarkup(createElement(LessonShell, { tenant: 't', firm: 'Firm', version: 'v', track, lessonKey: key, video: null }))
const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const css = src('src/app/learn/learn.css')
const rule = (sel: string) => { const i = css.indexOf(`${sel} {`); return i < 0 ? '' : css.slice(i, css.indexOf('}', i)) }

describe('item 0: the shared header stays at the top of the learning pages', () => {
  it('the learning layout draws the main site header, which is sticky at the top of the window', () => {
    expect(src('src/app/learn/[tenant]/layout.tsx')).toMatch(/<SiteHeader \/>/)
    expect(src('src/lib/public-site/frame.tsx')).toMatch(/className="sticky top-0 z-40/)
  })
  it('on a phone the chapters button and the progress bar share one row held just under the header, so no empty band sits above the lesson', () => {
    const shell = src('src/app/learn/_components/lesson-shell.tsx')
    expect(shell).toMatch(/className="learn-phone-bar md:hidden"/)
    expect(shell).not.toMatch(/sticky top-0 z-10/)
    expect(css).toMatch(/@media \(max-width: 767px\) \{ \.learn-phone-bar \{ position: sticky; top: 69px;/)
  })
})

describe('item 9: diagrams in full contrast, with arrows and a real Replay button', () => {
  it('every priority picture of item 28 opens the lesson that teaches it, on every track that teaches it', () => {
    for (const [idea, where] of Object.entries(PRIORITY_VISUALS)) {
      for (const [t, k] of Object.entries(where) as [TrackKey, string][]) {
        expect(VISUALS[k], `${idea}: ${t} ${k}`).toBeDefined()
        expect(lessonsOf(trackOf(t)!).some((s) => s.lesson.key === k), `${idea}: ${t} ${k}`).toBe(true)
      }
    }
    expect(Object.keys(PRIORITY_VISUALS['one request through the connection server'])).toEqual(['it-upgrade', 'entry', 'non-it', 'kids'])
    expect(Object.keys(PRIORITY_VISUALS['tool, skill or neither'])).toEqual(['it-upgrade', 'entry', 'non-it'])
  })
  it('a track that teaches tool, skill or neither has that picture, and the Kids track, which does not teach it, has none', () => {
    for (const t of tracks) {
      const teaches = lessonsOf(t).some((s) => /needs? neither/i.test(`${s.lesson.intro} ${s.lesson.example.text}`))
      const has = Object.values(VISUALS).some((c) => c.title === 'Tool, skill, or neither') && !!PRIORITY_VISUALS['tool, skill or neither'][t.key as AiTrackKey]
      expect(has, t.key).toBe(teaches)
    }
  })
  it('every word on a new picture is a word its lesson already teaches', () => {
    for (const k of ['kids-2-5-2', 'entry-2-5-5', 'nonit-2-5-5']) {
      const t = k.startsWith('kids') ? 'kids' : k.startsWith('entry') ? 'entry' : 'non-it'
      const l = lessonsOf(trackOf(t)!).find((s) => s.lesson.key === k)!.lesson
      const text = [l.title, l.intro, l.example.text].join(' ').toLowerCase()
      for (const s of VISUALS[k].steps) expect(text, `${k} ${s.label}`).toContain(s.label.toLowerCase())
    }
  })
  it('a sequence draws one arrow between each step and the next, and a choice draws one arrow to each branch', () => {
    const seq = renderToStaticMarkup(createElement(Flowchart, { chart: VISUALS['it-2-6-4'] }))
    const steps = VISUALS['it-2-6-4'].steps.length
    expect((seq.match(/data-flow-arrow=""/g) ?? []).length).toBe(steps) // one from the question, then steps - 1 between
    expect(seq).toMatch(/data-shape="sequence"/)
    const br = renderToStaticMarkup(createElement(Flowchart, { chart: VISUALS['it-2-5-5'] }))
    expect(br).toMatch(/data-shape="branch"/)
    expect((br.match(/data-flow-arrow=""/g) ?? []).length).toBe(3)
  })
  it('a step not yet lit keeps its words in full ink: no picture fades or greys its text', () => {
    expect(rule('.learn-flow-step')).toMatch(/color: var\(--ink\)/)
    expect(rule('.learn-flow-step')).not.toMatch(/opacity/)
    expect(css).not.toMatch(/learn-flow[^{]*\{[^}]*opacity/)
    expect(css).not.toMatch(/learn-flow[^{]*\{[^}]*var\(--faint\)/)
    expect(rule('.learn-flow')).toMatch(/background: var\(--raised\)/)
  })
  it('Replay is a real button with a visible label and a focus ring, and the picture still plays once and stands still under reduced motion', () => {
    const comp = src('src/app/learn/_components/flowchart.tsx')
    expect(comp).toMatch(/<button type="button" className="learn-replay" onClick=\{[^}]*\}><span aria-hidden="true">↻<\/span>Replay<\/button>/)
    expect(rule('.learn-replay')).toMatch(/min-height: 44px/)
    expect(css).toMatch(/\.learn-replay:focus-visible \{ outline: 2px solid/)
    expect(comp).toMatch(/if \(reduced\) \{ setLit\(firstLit\(n, true\)\); return \}/)
    expect(comp).toMatch(/if \(x >= n\) clearInterval\(t\)/)
  })
})

describe('item 10: the Kids track looks friendlier, by a flag on the track', () => {
  it('the Kids track carries the friendly look and every other track the standard one', () => {
    for (const t of tracks) expect(lookOf(t), t.key).toBe(t.key === 'kids' ? 'friendly' : 'standard')
  })
  it('the same lesson page and track page draw both looks, marked by the flag, never by a second copy of the pages', () => {
    const kids = trackOf('kids')!
    expect(render(kids, lessonsOf(kids)[0].lesson.key)).toMatch(/data-look="friendly"/)
    const it2 = trackOf('it-upgrade')!
    expect(render(it2, lessonsOf(it2)[0].lesson.key)).toMatch(/data-look="standard"/)
    expect(src('src/app/learn/[tenant]/[track]/page.tsx')).toMatch(/data-look=\{lookOf\(t\)\}/)
  })
  it('the friendly look is larger type, rounder corners and the brand kit warm accent, with the firm accent left on links and the bar', () => {
    expect(css).toMatch(/\[data-look="friendly"\] \{[^}]*font-size: 18px/)
    expect(css).toMatch(/\[data-look="friendly"\][^{]*\.learn-try[^{]*\{ border-radius: 22px; \}/)
    expect(css).toMatch(/--learn-kid-wash: var\(--orange-wash\)/)
    expect(css).not.toMatch(/\[data-look="friendly"\][^{]*\{[^}]*--learn-accent/)
  })
})

describe('item 11: a project is a real page', () => {
  it('a project page says what you build, the steps, what done looks like, where it sits in the level and what comes next', () => {
    for (const t of tracks) for (const lv of t.levels) {
      const b = projectBrief(t, lv)
      expect(b.title).toBe(lv.project.title)
      expect(b.builds).toContain(lv.title)
      for (const c of lv.chapters) expect(b.builds).toContain(c.title)
      expect(b.steps).toEqual(lv.project.checklist)
      expect(b.done).toContain(`all ${lv.project.checklist.length} steps answered in your own words, submitted, and a passing grade a person confirmed`)
      expect(b.place).toContain(`closes the ${lv.title} level`)
      expect(b.next.key).toBe(wrapKey(t, lv))
    }
  })
  it('the project screen draws each part under its own heading, with numbered steps and a link to the wrap-up', () => {
    const t = trackOf('it-upgrade')!
    const lv = t.levels[1]
    const html = render(t, lv.project.key)
    for (const h of ['What you build', 'Steps', 'What done looks like']) expect(html).toContain(`>${h}</h2>`)
    for (const p of ['place', 'builds', 'steps', 'done', 'next']) expect(html).toContain(`data-project="${p}"`)
    expect(html).toContain(`href="/learn/t/it-upgrade/${wrapKey(t, lv)}"`)
    expect(html).toContain('Sign in to submit this project.')
  })
})

describe('item 12: the lesson column uses the width of the page', () => {
  it('the lesson column takes all the width beside the chapters, with prose at a readable measure and examples and pictures at full width', () => {
    const shell = src('src/app/learn/_components/lesson-shell.tsx')
    expect(shell).toMatch(/lg:grid-cols-\[260px_minmax\(0,1fr\)\]/)
    expect(shell).toMatch(/<p className="learn-prose mt-3">\{l\.intro\}<\/p>/)
    expect(rule('.learn-prose')).toMatch(/max-width: 68ch/)
    expect(rule('.learn-example')).not.toMatch(/max-width: \d/)
    expect(rule('.learn-flow')).not.toMatch(/max-width/)
  })
})

describe('item 13: a chapter done is acknowledged, and its recap carries a tick', () => {
  const kids = trackOf('kids')!
  const ch = kids.levels[0].chapters[0]
  const keys = ch.lessons.map((l) => l.key)
  it('a chapter is done only when every one of its lessons is done', () => {
    expect(chapterDone(keys.slice(0, -1), ch)).toBe(false)
    expect(chapterDone(keys, ch)).toBe(true)
    expect(chapterDone([], { ...ch, lessons: [] })).toBe(false)
  })
  it('the lesson that completes a chapter says so once, and a lesson already done or in another chapter never does', () => {
    expect(finishesChapter(keys.slice(0, -1), keys[keys.length - 1], ch)).toBe(true)
    expect(finishesChapter(keys.slice(1), keys[0], ch)).toBe(true)
    expect(finishesChapter(keys, keys[0], ch)).toBe(false)
    expect(finishesChapter(keys.slice(0, -2), keys[keys.length - 2], ch)).toBe(false)
    expect(finishesChapter(keys.slice(0, -1), kids.levels[0].chapters[1].lessons[0].key, ch)).toBe(false)
  })
  it('the acknowledgement is one calm sentence naming the chapter and its lessons, faded in once, with no confetti and nothing looping', () => {
    expect(chapterDoneSays(1, ch)).toBe(`Chapter 1 done: ${ch.title}. You finished all ${ch.lessons.length} lessons.`)
    const shell = src('src/app/learn/_components/lesson-shell.tsx')
    expect(shell).toMatch(/className="learn-moment learn-fade" role="status"/)
    expect(shell).not.toMatch(/confetti/i)
    expect(css).not.toMatch(/learn-moment[^{]*\{[^}]*animation/)
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\n\s+\.learn-root \*, .*animation: none !important/)
  })
  it('the sidebar ticks a chapter recap once the chapter is done, and the recap page says the chapter is done', () => {
    const shell = src('src/app/learn/_components/lesson-shell.tsx')
    expect(shell).toMatch(/icon=\{chapterDone\(progress\.done, chapterOf\(ch\.key\)\) \? '✓'/)
    expect(shell).toMatch(/\{chapterDone\(progress\.done, step\.chapter\) && <p className="learn-ok/)
    // Nothing done yet: no recap carries the tick.
    expect(render(kids, `${ch.key}-recap`)).not.toMatch(/data-recap-done="yes"/)
  })
})
