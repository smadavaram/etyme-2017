// @vitest-environment node
/**
 * "Start here", above lesson 1 of every track (Sharath, 2026-12-07: "introduce
 * Business model picture in slide 1 and give context", then "yes ... build it
 * for all four tracks", and the timeline "till 2027 or future into quantum").
 * Prototype: prototypes/lesson-1-start-here-2026-12-07.html.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { course, lessonsOf, trackOf } from '@/lib/training/courses/index'
import { LessonShell } from '@/app/learn/_components/lesson-shell'
import { START_HERE, AI_TIMELINE, FOUNDER_START_HERE } from '@/lib/training/courses/start-here'
import { namedCompanies } from '@/lib/positioning'
import type { AiTrackKey, Track } from '@/lib/training/courses/types'

const render = (track: Track, key: string) =>
  renderToStaticMarkup(createElement(LessonShell, { tenant: 't', firm: 'Firm', version: 'v', track, lessonKey: key, video: null }))
const tracks = course().tracks
const viewOf = (t: Track) => START_HERE[t.key as AiTrackKey]
const lessons = (t: Track) => lessonsOf(t).map((x) => x.lesson)
const said = (t: Track) => JSON.stringify(lessons(t)).toLowerCase()
const bare = (name: string) => name.replace(/^The /, '').split(',')[0].toLowerCase()

describe('lesson 1 of every track opens on Start here', () => {
  for (const t of tracks) {
    it(`in ${t.title}, lesson 1 opens on Meet Maple Mart before its own title, and lesson 2 does not`, () => {
      const [first, second] = lessons(t)
      const html = render(t, first.key)
      const start = html.indexOf('data-start-here')
      expect(start).toBeGreaterThan(-1)
      expect(html).toContain('Meet Maple Mart')
      expect(start).toBeLessThan(html.indexOf('<h1'))
      expect(render(t, second.key)).not.toContain('data-start-here')
    })
  }

  it('the founder course, a course of its own, opens its first lesson on Dana’s agency, never on Maple Mart, and lesson 2 does not', () => {
    // Sharath, 2026-12-08: "finish the second course ... just like the previous one".
    const founder = trackOf('founder')!
    const [first, second] = lessons(founder)
    const html = render(founder, first.key)
    expect(html.indexOf('data-start-here')).toBeGreaterThan(-1)
    expect(html.indexOf('data-start-here')).toBeLessThan(html.indexOf('<h1'))
    expect(html).toContain('Meet Dana’s agency')
    expect(html).not.toContain('Maple Mart')
    expect(html).toContain(`${founder.levels[0].title}: you start here`)
    expect(html).not.toContain('Lesson 6 word')
    expect(render(founder, second.key)).not.toContain('data-start-here')
  })
})

describe('the founder course’s Start here holds only what its own lessons already say', () => {
  const founder = trackOf('founder')!
  const text = said(founder)
  it('every person, paper, worker and client on Dana’s picture is in the founder lessons, and one is lesson 1’s', () => {
    const v = FOUNDER_START_HERE
    for (const b of v.shop.bits) expect(text, b.name).toContain(bare(b.name))
    for (const s of [...v.suppliers.items, ...v.customers.items]) expect(text, s).toContain(bare(s))
    expect(v.shop.bits.filter((b) => b.lesson1)).toHaveLength(1)
  })
  it('the five steps are the lines of the founder checklist in lesson 22, word for word and in order', () => {
    const job = FOUNDER_START_HERE.job
    const from = lessons(founder).find((l) => l.key === job.jobFrom)!
    expect(lessons(founder).indexOf(from) + 1).toBe(FOUNDER_START_HERE.labels!.endLesson)
    let at = 0
    for (const s of job.steps) {
      const i = from.example.text.indexOf(s, at)
      expect(i, s).toBeGreaterThan(-1)
      at = i
    }
  })
})

describe('the shop picture holds only what the track’s own lessons already say', () => {
  for (const t of tracks) {
    const v = viewOf(t)
    it(`in ${t.title}, every person, place, paper and supplier on the picture is in the lessons`, () => {
      const text = said(t)
      for (const b of v.shop.bits) expect(text, b.name).toContain(bare(b.name))
      for (const s of v.suppliers.items) expect(text, s).toContain(bare(s))
      expect(v.shop.bits.filter((b) => b.lesson1)).toHaveLength(1)
    })
  }
})

describe('the one job on Start here is the agent job lesson 6 teaches, word for word', () => {
  for (const t of tracks) {
    const job = viewOf(t).job
    it(`in ${t.title}, each step is a line of the lesson that brings in the word agent`, () => {
      const from = lessons(t).find((l) => l.key === job.jobFrom)!
      expect(from, job.jobFrom).toBeDefined()
      expect(from.introduces.map((w) => w.toLowerCase())).toContain('agent')
      const example = JSON.stringify(from.example).toLowerCase()
      for (const s of job.steps) expect(example, s).toContain(s.toLowerCase())
    })
  }

  it('where a step needs Milo’s yes, that is the step drawn as the yes, and it says so in its own words', () => {
    for (const t of tracks) {
      const job = viewOf(t).job
      if (job.yesStep === null) continue
      expect(job.steps[job.yesStep], t.key).toMatch(/Milo says yes/)
    }
  })
})

describe('Start here shows the three projects the learner will build', () => {
  for (const t of tracks) {
    it(`in ${t.title}, the three projects shown are the track’s own, in order, and the first says you start here`, () => {
      const html = render(t, lessons(t)[0].key)
      const road = html.slice(html.indexOf('learn-here-road'))
      let at = 0
      for (const lv of t.levels) {
        const i = road.indexOf(lv.project.title.replace(/&/g, '&amp;').replace(/'/g, '&#x27;'), at)
        expect(i, lv.project.title).toBeGreaterThan(at - 1)
        at = i
      }
      expect(road).toContain(`${t.levels[0].title}: you start here`)
    })
  }
})

describe('the timeline says what happened and marks what is ahead as expected', () => {
  const items = AI_TIMELINE.flatMap((e) => e.items.map((i) => ({ ...i, ahead: !!e.ahead })))
  const yearOf = (y: string) => (y === 'Later' ? 9999 : Number(y.slice(0, 4)))

  it('it runs in order, from the first ideas in 1950 to what is ahead', () => {
    const years = items.map((i) => yearOf(i.year))
    expect(years[0]).toBe(1950)
    expect([...years].sort((a, b) => a - b)).toEqual(years)
  })

  it('it shows the first chatbot in 1966, chat assistants opening to everyone in 2022, and agents in 2025', () => {
    expect(items.find((i) => i.year === '1966')?.word).toBe('chatbot')
    expect(items.find((i) => i.year === '2022')?.says).toMatch(/open to everyone/)
    expect(items.find((i) => i.year === '2025')?.word).toBe('agent')
  })

  it('anything after this year, 2027 and quantum computing included, sits only under “expected, not certain”', () => {
    const ahead = AI_TIMELINE.filter((e) => e.ahead)
    expect(ahead).toHaveLength(1)
    expect(ahead[0].era).toMatch(/expected, not certain/)
    for (const i of items) expect(i.ahead, i.year).toBe(yearOf(i.year) > 2026)
    expect(ahead[0].items.map((i) => i.year)).toEqual(['2027', 'Later'])
    expect(ahead[0].items[1].says).toMatch(/Quantum/)
  })

  it('exactly one point says you are here, and it is this year', () => {
    const here = items.filter((i) => i.here)
    expect(here).toHaveLength(1)
    expect(here[0].year).toBe('2026')
  })
})

describe('Start here uses the lesson’s full width', () => {
  // Found 2026-12-07 on the first laptop picture: the section first shared its name with the email box that starts a
  // track, took that box's 520-pixel cap, and drew the laptop page in its phone shape.
  it('no other style in the course shares its name, and nothing caps its width', () => {
    const css = readFileSync(join(process.cwd(), 'src/app/learn/learn.css'), 'utf8')
    const rules = css.match(/^\.learn-here \{[^}]*\}/gm) ?? []
    expect(rules).toHaveLength(1)
    expect(rules[0]).not.toMatch(/max-width/)
  })
})

describe('Start here names no real company or product', () => {
  it('nothing on the picture, the job or the timeline names a company', () => {
    expect(namedCompanies(JSON.stringify({ START_HERE, AI_TIMELINE, FOUNDER_START_HERE }))).toEqual([])
  })
})
