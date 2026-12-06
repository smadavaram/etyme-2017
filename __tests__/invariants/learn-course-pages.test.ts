// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { course, lessonsOf } from '@/lib/training/courses/index'
import { stepsOf, stepByKey, recapOf, projectDone, exampleView, firstSentence, COMPLETE_KEY } from '@/lib/training/courses/structure'
import { VISUALS, nextLit, firstLit } from '@/lib/training/courses/visuals'
import { videoSlotWords } from '@/lib/training/courses/shape'
import { LessonShell } from '@/app/learn/_components/lesson-shell'
import { EMPTY_PROGRESS, setTick } from '@/lib/training/learn-progress'

/** Course QA round 1, part A (Pax, on Sharath's "fix it all", 2026-12-03). */
const tracks = course().tracks
const render = (track: (typeof tracks)[number], key: string) =>
  renderToStaticMarkup(createElement(LessonShell, { tenant: 't', firm: 'Firm', version: 'v', track, lessonKey: key, video: null }))
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ')

describe('a lesson page carries only its own lesson', () => {
  it('no lesson page shows any level project checklist', () => {
    for (const t of tracks) for (const { lesson } of lessonsOf(t)) {
      const page = text(render(t, lesson.key))
      for (const lv of t.levels) for (const item of lv.project.checklist) expect(page.includes(item), `${lesson.key} shows "${item}"`).toBe(false)
    }
  })

  it('no lesson page says Video coming while no lesson has a video', () => {
    for (const t of tracks) for (const { lesson } of lessonsOf(t)) expect(text(render(t, lesson.key)), lesson.key).not.toContain('Video coming')
  })

  it('a lesson with no video draws no video slot at all', () => {
    expect(videoSlotWords(null)).toBeNull()
    expect(videoSlotWords({ sourceUrl: 'https://example.invalid/v.mp4' })).toBe('Watch the video')
  })
})

describe('level projects', () => {
  it('every level project has a page a learner can open', () => {
    for (const t of tracks) for (const lv of t.levels) {
      expect(stepByKey(t, lv.project.key)?.kind, lv.project.key).toBe('project')
      const page = text(render(t, lv.project.key))
      expect(page).toContain(`Project: ${lv.project.title}`)
      for (const item of lv.project.checklist) expect(page).toContain(item)
    }
  })

  it('a level project comes right after the last chapter recap of its level', () => {
    for (const t of tracks) {
      const steps = stepsOf(t)
      for (const lv of t.levels) {
        const i = steps.findIndex((s) => s.key === lv.project.key)
        expect(steps[i - 1].kind).toBe('recap')
        expect(steps[i + 1].kind).toBe('wrap')
      }
    }
  })

  it('a project is done only when every item on its checklist is ticked, in the same store as the ticks', () => {
    const lv = tracks[0].levels[0]
    let p = EMPTY_PROGRESS
    expect(projectDone(p, lv)).toBe(false)
    for (const item of lv.project.checklist.slice(0, -1)) p = setTick(p, lv.project.key, item, true)
    expect(projectDone(p, lv)).toBe(false)
    p = setTick(p, lv.project.key, lv.project.checklist[lv.project.checklist.length - 1], true)
    expect(projectDone(p, lv)).toBe(true)
  })

  it('a project page offers only its own level checklist', () => {
    for (const t of tracks) for (const lv of t.levels) {
      const page = text(render(t, lv.project.key))
      for (const other of t.levels.filter((o) => o !== lv)) for (const item of other.project.checklist) if (!lv.project.checklist.includes(item)) expect(page.includes(item), `${lv.project.key} shows ${other.project.key}`).toBe(false)
    }
  })
})

describe('recaps, wrap-ups and the end of the track', () => {
  it('every page key in a track is unique, so every page has one address', () => {
    for (const t of tracks) { const keys = stepsOf(t).map((s) => s.key); expect(new Set(keys).size).toBe(keys.length) }
  })

  it('every chapter ends with a recap built from its own lessons', () => {
    for (const t of tracks) for (const lv of t.levels) for (const ch of lv.chapters) {
      const r = recapOf(ch)
      expect(r.map((x) => x.title)).toEqual(ch.lessons.map((l) => l.title))
      for (const [n, x] of r.entries()) expect(ch.lessons[n].intro.startsWith(x.point), ch.key).toBe(true)
      expect(text(render(t, `${ch.key}-recap`))).toContain(`Chapter recap: ${ch.title}`)
    }
  })

  it('a recap point is the first sentence of the lesson intro', () => {
    expect(firstSentence('A connection server is small. It sits in front.')).toBe('A connection server is small.')
  })

  it('every level ends with a wrap-up page', () => {
    for (const t of tracks) for (const lv of t.levels) {
      const wrap = stepsOf(t).find((s) => s.kind === 'wrap' && s.level === lv)
      expect(wrap, lv.key).toBeDefined()
      expect(text(render(t, wrap!.key))).toContain(`${lv.title} level: wrap-up`)
    }
  })

  it('every track ends on a completion page that lists what the door said you would be good at', () => {
    for (const t of tracks) {
      const steps = stepsOf(t)
      expect(steps[steps.length - 1].key).toBe(COMPLETE_KEY)
      const page = text(render(t, COMPLETE_KEY))
      for (const g of t.goodAt) expect(page).toContain(g)
    }
  })
})

describe('examples read top to bottom', () => {
  it('a two-column example is drawn as a table with one row per line', () => {
    const v = exampleView({ mono: true, text: 'Left head     Right head\n  a thing    its pair\n  another    its match' })
    expect(v).toEqual({ kind: 'table', head: ['Left head', 'Right head'], rows: [['a thing', 'its pair'], ['another', 'its match']] })
  })

  it('a drawing with arrows keeps its shape and is never split into columns', () => {
    expect(exampleView({ mono: true, text: 'a  -->  b\nc  -->  d' }).kind).toBe('drawing')
  })

  it('the Etyme example in Non-IT chapter 3 reads as pairs, not run-on text', () => {
    const t = tracks.find((x) => x.key === 'non-it')!
    const page = render(t, 'nonit-1-3-6')
    expect(page).toContain('data-example-table')
    expect(text(page)).toContain('hours on the team’s weekly list a timesheet she files')
  })

  it('no example is drawn as wrapping text that can break its columns', () => {
    for (const t of tracks) for (const { lesson } of lessonsOf(t)) {
      const html = render(t, lesson.key)
      if (lesson.example.mono) expect(html.includes('data-example-table') || html.includes('learn-drawing'), lesson.key).toBe(true)
    }
  })
})

describe('where a learner is, and what finishing gives her (Pax, item 27)', () => {
  it('every lesson page has a title and says its chapter of nine and its lesson of the chapter', () => {
    for (const t of tracks) {
      const chapters = t.levels.flatMap((lv) => lv.chapters)
      chapters.forEach((ch, c) => ch.lessons.forEach((l) => {
        expect(l.title.trim(), l.key).not.toBe('')
        const page = text(render(t, l.key))
        // A bridge lesson is not numbered (decision 158, item 19); the rest count from 1 without it.
        const numbered = ch.lessons.filter((x) => x.kind !== 'bridge')
        const n = numbered.indexOf(l)
        expect(page, l.key).toContain(n < 0 ? `Chapter ${c + 1} of ${chapters.length} · Bridge into this chapter` : `Chapter ${c + 1} of ${chapters.length} · Lesson ${n + 1} of ${numbered.length}`)
        expect(page).toContain(l.title)
      }))
    }
  })

  it('every level wrap-up carries a bridge to the next level, and the last one to the end of the track', () => {
    for (const t of tracks) t.levels.forEach((lv, i) => {
      const wrap = stepsOf(t).find((s) => s.kind === 'wrap' && s.level === lv)!
      const page = text(render(t, wrap.key))
      expect(page).toContain(t.levels[i + 1] ? `Next comes the ${t.levels[i + 1].title} level` : 'Next is the end of the track')
    })
  })

  it('the completion page ticks off the promised outcomes and names the badge and credential page once every lesson is done', () => {
    const t = tracks[0]
    expect(text(render(t, COMPLETE_KEY))).toContain('Finish every lesson and pass every project (a person confirms the grade, pass mark 70) to tick these off')
    const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../src/app/learn/_components/lesson-shell.tsx'), 'utf8')
    expect(src).toContain('Your completion is written on your own record.')
    expect(src).toMatch(/complete \? '✓ ' : '○ '\}\{g\}/)
  })
})

describe('the tool, skill or neither flowchart (Pax, item 28)', () => {
  const fs = require('node:fs') as typeof import('node:fs')
  const comp = fs.readFileSync(require('node:path').join(__dirname, '../../src/app/learn/_components/flowchart.tsx'), 'utf8')
  const it2 = tracks.find((t) => t.key === 'it-upgrade')!

  it('the flowchart plays once and stops on its last step, never looping', () => {
    let lit = firstLit(3, false)
    for (let n = 0; n < 10; n++) lit = nextLit(lit, 3)
    expect(lit).toBe(3)
  })

  it('the flowchart has a Replay control', () => {
    expect(comp).toContain('>Replay</button>')
  })

  it('under reduced motion the flowchart is its final frame, still', () => {
    expect(firstLit(3, true)).toBe(3)
    expect(comp).toMatch(/if \(reduced\) \{ setLit\(firstLit\(n, true\)\); return \}/)
  })

  it('the flowchart is drawn before the lesson text, and the lesson text is unchanged and still complete', () => {
    const lesson = lessonsOf(it2).find((l) => l.lesson.key === 'it-2-5-5')!.lesson
    expect(lesson.intro.startsWith('Tools give the agent a way in, not Maple Mart’s way of doing a job.')).toBe(true)
    const page = text(render(it2, 'it-2-5-5'))
    expect(page.indexOf('Tool, skill, or neither') >= 0 || page.indexOf(VISUALS['it-2-5-5'].question) >= 0).toBe(true)
    expect(page.indexOf(VISUALS['it-2-5-5'].question)).toBeLessThan(page.indexOf(lesson.intro.slice(0, 40)))
    for (const s of VISUALS['it-2-5-5'].steps) expect(page).toContain(s.detail)
    expect(page).toContain('needs neither')
  })
})
