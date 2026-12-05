/**
 * Every Learn AI tile leads into the real course (Sharath, 2026-12-02,
 * ruling 3): its link goes to the door with the topic, the door asks
 * "What are you?", and then opens the first lesson on that track where the
 * topic is taught. The lesson is read from the course data's `introduces`,
 * never typed, and the door-to-lesson check walks every tile link.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { LEARN_TILES, tileDoorHref, TILE_NEXT, type TileIcon } from '@/lib/public-site/learn-tiles'
import { tileLessonIn, topicOf, TILE_TERMS } from '@/lib/public-site/tile-lessons'
import { LearnSection } from '@/lib/public-site/learn-section'
import { OPENING_CARDS } from '@/lib/training/courses/opening'
import { course, trackOf, lessonsOf } from '@/lib/training/courses/index'
import { walkDoorToLesson, type PageGet } from '@/lib/public-site/door-to-lesson'

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const LIVE = OPENING_CARDS.filter((c) => c.live).map((c) => c.track)
const tile = (k: TileIcon) => LEARN_TILES.find((t) => t.key === k)!
const lessonFor = (track: string, k: TileIcon) => tileLessonIn(track, k)!

/** Per tile, the title of the lesson it opens on each track, as the course data holds it today. */
const EXPECTED: Record<TileIcon, Record<string, string>> = {
  llm: { kids: 'The model: where the answer comes from', entry: 'The model: where the answer comes from', 'non-it': 'The model: where the answer comes from', 'it-upgrade': 'The model: where the words come from' },
  agents: { kids: 'An agent: a helper that does the steps', entry: 'An agent: a helper that does the steps', 'non-it': 'An agent: a helper that does the steps', 'it-upgrade': 'An agent: a helper that does the steps' },
  mcp: { kids: 'One helper in front of each system', entry: 'One shared way to connect', 'non-it': 'One crate size every rack takes', 'it-upgrade': 'One shared way to connect' },
  rag: { kids: 'Finding the how-to card first', entry: 'Finding Maple Mart’s own words first', 'non-it': 'Reading the produce binder before answering', 'it-upgrade': 'Looking it up before answering' },
  training: { kids: 'What a model is given to learn from', entry: 'A model copies its examples, mistakes too', 'non-it': 'A model learns what its examples show', 'it-upgrade': 'Examples teach everything in them' },
  compute: { kids: 'Two kinds of chip in one computer', entry: 'Two kinds of computer chip', 'non-it': 'Two kinds of chip, two kinds of work', 'it-upgrade': 'The chips that do the math' },
  cloud: { kids: 'Every ask goes through the AI gateway', entry: 'One door for every model call', 'non-it': 'Every call through the same door', 'it-upgrade': 'One door for every model call' },
  cost: { kids: 'Each agent\'s token limit for the day', entry: 'Counting what each call spends', 'non-it': 'Paying by the word, not by the question', 'it-upgrade': 'Counting what each call spends' },
  performance: { kids: 'An opening that matches word for word', entry: 'Same start first, new part last', 'non-it': 'Keeping the part that never changes', 'it-upgrade': 'Stable first, changing last' },
  deploy: { kids: 'The Friday questions start to miss', entry: 'Change with nobody changing anything', 'non-it': 'Worse, with nobody changing anything', 'it-upgrade': 'What changes without a code change' },
}

const SENTENCE: Record<TileIcon, string> = {
  llm: 'the LLMs tile opens the lesson that introduces the model, on every live track',
  agents: 'the Agents tile opens the lesson that introduces the agent, on every live track',
  mcp: 'the Tools tile opens the lesson that introduces one shared way to connect every tool, on every live track',
  rag: 'the RAG + Data tile opens the lesson where the helper looks things up before answering, on every live track',
  training: 'the Training tile opens the first lesson on what a model learns from its examples, on every live track',
  compute: 'the Compute tile opens the lesson on the chips underneath, on every live track',
  cloud: 'the Cloud tile opens the lesson on the AI gateway, the door every model call leaves through, because no lesson teaches cloud by name',
  cost: 'the Cost tile opens the lesson that introduces the token, what each call spends, on every live track',
  performance: 'the Performance tile opens the lesson on prompt caching, faster answers from a stable start, on every live track',
  deploy: 'the Deploy tile opens the first lesson on keeping it running, drift, on every live track',
}

describe('Every Learn AI tile opens the first lesson that teaches its topic, per track', () => {
  for (const t of LEARN_TILES) {
    it(SENTENCE[t.key], () => {
      for (const track of LIVE) {
        const l = lessonFor(track, t.key)
        expect(l, `${t.name} on ${track}`).not.toBeNull()
        expect(l.title, `${t.name} on ${track}`).toBe(EXPECTED[t.key][track])
        // It is the first lesson on the track that introduces one of the tile's terms.
        const all = lessonsOf(trackOf(track)!)
        const first = all.find((x) => x.lesson.introduces.some((i) => TILE_TERMS[t.key].includes(i)))!
        expect(l.key).toBe(first.lesson.key)
      }
    })
  }

  it('every live track has a lesson for every tile, so no tile link is a dead end', () => {
    for (const t of LEARN_TILES) for (const track of LIVE) expect(tileLessonIn(track, t.key), `${t.name} on ${track}`).not.toBeNull()
    expect(LIVE.length).toBe(course().tracks.filter((x) => !x.placeholder).length)
  })

  it('a topic that names no tile is ignored, so a made-up link opens the plain door', () => {
    expect(topicOf('nonsense')).toBeNull()
    expect(topicOf(undefined)).toBeNull()
    expect(topicOf(['rag'])).toBe('rag')
    for (const t of LEARN_TILES) expect(topicOf(t.key)).toBe(t.key)
  })
})

describe('The tile’s link goes through the door, so the track is chosen before the lesson', () => {
  it('each tile on the Learn section, on the home page and on /learnai, links to the door with its topic, down at "What are you?"', () => {
    const html = renderToStaticMarkup(createElement(LearnSection, { cta: { label: 'x', href: '/learnai' } }))
    for (const t of LEARN_TILES) {
      expect(tileDoorHref(t.key)).toBe(`/learnai?topic=${t.key}#what-are-you`)
      expect(html, t.name).toContain(`href="${tileDoorHref(t.key)}"`)
    }
    expect(html.split(`>${TILE_NEXT} →<`).length - 1).toBe(LEARN_TILES.length)
  })

  it('the door reads the topic from the link and, once the track is picked, opens that track’s lesson for it as the one filled button', () => {
    const page = read('src/app/(site)/learnai/page.tsx')
    expect(page).toContain('topicOf(searchParams?.topic)')
    expect(page).toContain('<DoorForm entry={entry} topic={topic} />')
    const form = read('src/app/(site)/learnai/door-form.tsx')
    expect(form).toContain('tileLessonIn(trackKeyFor(who, inIT), tile.key)')
    // Only on a live track: no link where the track is not live or the course site is off.
    expect(form).toContain('who && tile && startHref ?')
    expect(form).toContain('href={lessonHref(entry.base, trackKey, topicLesson.key)}')
  })
})

// ── The door-to-lesson check walks every tile link ──────────────────

const ORIGIN = 'https://door.example'
function site(over: Record<string, { status: number; text: string }> = {}): PageGet {
  const first = (k: string) => lessonsOf(trackOf(k)!)[0].lesson
  const door = renderToStaticMarkup(createElement(LearnSection, { cta: { label: 'x', href: '#what-are-you' } })) +
    LIVE.map((k) => `<a href="/learn/tapin/${k}">x</a>`).join('')
  const pages: Record<string, { status: number; text: string }> = { [`${ORIGIN}/learnai`]: { status: 200, text: door } }
  for (const t of LEARN_TILES) pages[`${ORIGIN}${tileDoorHref(t.key).split('#')[0]}`] = { status: 200, text: door }
  for (const k of LIVE) {
    const tr = trackOf(k)!
    pages[`${ORIGIN}/learn/tapin/${k}`] = { status: 200, text: `<a href="/learn/tapin/${k}/${first(k).key}">s</a>` }
    for (const l of lessonsOf(tr)) pages[`${ORIGIN}/learn/tapin/${k}/${l.lesson.key}`] = { status: 200, text: `<h1>${l.lesson.title.replace(/&/g, '&amp;').replace(/'/g, '&#x27;').replace(/"/g, '&quot;')}</h1>` }
  }
  Object.assign(pages, over)
  return async (url) => pages[url] ?? { status: 404, text: 'not found' }
}

describe('the door-to-lesson check walks every tile link', () => {
  it('with every tile’s lesson opening on every live track, the walk passes and reports one tile step per tile and track', async () => {
    const w = await walkDoorToLesson(site(), ORIGIN, '/learn/tapin', { tiles: true })
    expect(w.ok, w.says).toBe(true)
    expect(w.steps.filter((s) => s.step === 'tile' && s.track)).toHaveLength(LEARN_TILES.length * LIVE.length)
  })

  it('a tile whose lesson does not open fails at the tile step, naming the tile and the track', async () => {
    const l = lessonFor('kids', 'cost')
    const w = await walkDoorToLesson(site({ [`${ORIGIN}/learn/tapin/kids/${l.key}`]: { status: 404, text: '' } }), ORIGIN, '/learn/tapin', { tiles: true })
    expect(w.ok).toBe(false)
    expect(w.says).toContain("The Cost tile's lesson on the kids track answered 404, not 200.")
  })

  it('a door that does not draw a tile’s link fails at the tile step for that tile', async () => {
    const plain = LIVE.map((k) => `<a href="/learn/tapin/${k}">x</a>`).join('')
    const w = await walkDoorToLesson(site({ [`${ORIGIN}/learnai`]: { status: 200, text: plain } }), ORIGIN, '/learn/tapin', { tiles: true })
    expect(w.ok).toBe(false)
    expect(w.says).toContain(`The door does not draw the LLMs tile's link (${tileDoorHref('llm')}).`)
  })

  it('the health page’s short walk leaves the tiles out, and the course door’s own check walks them', async () => {
    const w = await walkDoorToLesson(site(), ORIGIN, '/learn/tapin')
    expect(w.steps.some((s) => s.step === 'tile')).toBe(false)
    expect(read('src/app/api/market/course-door/check/route.ts')).toContain('{ tiles: true }')
  })
})
