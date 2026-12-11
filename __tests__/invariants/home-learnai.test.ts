/**
 * The home page's one LearnAI section (Sharath's order of 2026-12-02,
 * phase 2.3, with Pax's rulings of the same day): the free course as the
 * page's lead offer, right after Ask Etyme. Every figure is counted from
 * the course data except the owner's locked headline; the two reports are
 * cited by name, attributed and linked, never quoted, never said as Etyme's own.
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import LandingPage from '@/app/page'
import { course } from '@/lib/training/courses/index'
import { syllabusOf, SYLLABUS_PATH } from '@/lib/public-site/syllabus'
import { LEARN_TILES, LEARN_WORDS } from '@/lib/public-site/learn-tiles'
import { DOOR_ANSWERS } from '@/lib/public-site/course-door-page'
import { HomeLearnAI } from '@/lib/public-site/home-learnai'
import { HOME_LEARNAI_WORDS, CITATIONS, citationLine, homeCourseCounts } from '@/lib/public-site/home-learnai-words'
import { APPROVED_CITATIONS, namedCompanies, unverifiableClaims } from '@/lib/positioning'

vi.mock('@/lib/public-site/home-learnai-live', async () => {
  const { HomeLearnAI: H } = await import('@/lib/public-site/home-learnai')
  const { createElement: h } = await import('react')
  return { LiveHomeLearnAI: () => h(H, { entry: null }) }
})

const ROOT = process.cwd()
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
const HTML = renderToStaticMarkup(createElement(LandingPage))
const text = (h: string) => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'")
  .replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim()
// Decision 210 (§4): on the home page LearnAI is one tile and its link. The band itself is
// held below as a component (`HomeLearnAI`), rendered on its own, until Pax rules whether it goes.
const TILE_AT = HTML.indexOf('id="learnai"')
const TILE_HTML = HTML.slice(HTML.lastIndexOf('<article', TILE_AT), HTML.indexOf('</article>', TILE_AT) + '</article>'.length)
const LEARN_HTML = renderToStaticMarkup(createElement(HomeLearnAI, { entry: null }))
const LEARN = text(LEARN_HTML).replace(/ ,/g, ',')
const SYL = syllabusOf(course())

describe('The home page carries LearnAI as one tile and its link (decision 210)', () => {
  it('there is exactly one LearnAI tile on the home page, and the locked headline is said once', () => {
    expect(HTML.split('id="learnai"').length - 1).toBe(1)
    expect(TILE_HTML.startsWith('<article')).toBe(true)
    expect(text(HTML).split(LEARN_WORDS.headline).length - 1).toBe(1)
  })

  it('the tile sits with the resources, after the price and the compliance check and before the questions', () => {
    expect(TILE_AT).toBeGreaterThan(HTML.indexOf('data-public-section="resources"'))
    expect(TILE_AT).toBeLessThan(HTML.indexOf('data-public-section="faq"'))
    expect(HTML.indexOf('data-public-section="compliance-check"')).toBeLessThan(TILE_AT)
  })

  it('the tile reads "AI from Zero in 3 Hours. Free." and links to /learnai', () => {
    expect(`${LEARN_WORDS.headline} ${LEARN_WORDS.free}`).toBe('AI from Zero in 3 Hours. Free.')
    expect(text(TILE_HTML)).toContain('AI from Zero in 3 Hours. Free.')
    expect(TILE_HTML).toContain('href="/learnai"')
  })

  it('no other part of the home page pitches the course; the header’s Learn AI tab is a tab on every page, not a section', () => {
    const outside = HTML.replace(TILE_HTML, ' ').replace(/<header[\s\S]*?<\/header>/, '')
    expect(text(outside)).not.toMatch(/learn ?ai|the course|syllabus|AI from Zero|lesson/i)
    expect(outside).not.toContain('/learnai')
  })

  it('the home page no longer carries the LearnAI band, its topic tiles or its report citations', () => {
    expect(HTML).not.toContain('data-answer=')
    for (const c of CITATIONS) expect(HTML).not.toContain(c.href)
  })
})

describe('The LearnAI band, as a component: its ten locked topic tiles', () => {
  it('the ten locked topic tiles are shown in order, LLMs first and Deploy last', () => {
    expect(LEARN_TILES.map((t) => t.name)).toEqual(['LLMs', 'Agents', 'Tools', 'RAG + Data', 'Training', 'Compute', 'Cloud', 'Cost', 'Performance', 'Deploy'])
    const at = LEARN_TILES.map((t) => LEARN.indexOf(t.line))
    expect(at.every((i) => i >= 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
  })
})

describe('Every number in the LearnAI section is traced', () => {
  it('the course counts on the home page are the tracks, lessons, exercises and projects counted from the course data', () => {
    const sum = (k: 'lessonCount' | 'exerciseCount' | 'projectCount') => SYL.tracks.reduce((a, t) => a + t[k], 0)
    const line = homeCourseCounts(SYL)
    expect(line).toBe(`${SYL.tracks.length} tracks · ${sum('lessonCount')} lessons · ${sum('exerciseCount')} exercises · ${sum('projectCount')} projects`)
    expect(LEARN).toContain(line)
  })

  it('no digit is typed into the LearnAI section’s words, except the locked headline and the cited reports’ own titles and figures', () => {
    expect(Object.values(HOME_LEARNAI_WORDS).join(' ')).not.toMatch(/\d/)
    const src = read('src/lib/public-site/home-learnai.tsx').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    let bare = src
    for (let i = 0; i < 4; i++) bare = bare.replace(/\{[^{}]*\}/g, ' ')
    const jsx = [...bare.matchAll(/>([^<>]+)</g)].map((m) => m[1].trim()).filter(Boolean)
    expect(jsx.join(' ')).not.toMatch(/\d/)
    // What is left on the page once the counted line, the tiles' positions, the headline and the citations are taken out holds no digit.
    let left = LEARN.split(homeCourseCounts(SYL)).join(' ').split(`${LEARN_WORDS.headline} ${LEARN_WORDS.free}`).join(' ')
    for (const c of CITATIONS) left = left.split(c.source).join(' ').split(c.figure).join(' ')
    for (const t of LEARN_TILES) left = left.split(String(t.n).padStart(2, '0')).join(' ')
    expect(left).not.toMatch(/\d/)
  })

  it('the syllabus is linked on the door and offered as the download', () => {
    expect(LEARN_HTML).toContain('href="/learnai#syllabus"')
    expect(LEARN_HTML).toContain(`href="${SYLLABUS_PATH}"`)
    expect(LEARN).toContain(HOME_LEARNAI_WORDS.syllabusLink)
    expect(LEARN).toContain(HOME_LEARNAI_WORDS.syllabusDownload)
  })
})

describe('"What are you?" in the LearnAI band routes into the live course', () => {
  it('the home page offers the door’s own four answers, in the door’s words', () => {
    expect(LEARN).toContain('What are you?')
    for (const a of DOOR_ANSWERS) expect(LEARN, a.label).toContain(`${a.label} ${a.line}`)
  })

  it('while the course site is on, each answer links to its live track’s page, and a recruiter to the recruiter page first', () => {
    const html = renderToStaticMarkup(createElement(HomeLearnAI, { entry: { base: '/learn/tapin', live: ['kids', 'entry', 'non-it', 'it-upgrade'] } }))
    for (const a of DOOR_ANSWERS) expect(html, a.label).toContain(`href="/learn/tapin/${a.label === 'Recruiter' ? 'recruiters' : a.trackKey}" data-answer="${a.label}"`)
  })

  it('while the course site is off, or a track is not live, the answer goes to the door’s own question, never a dead link', () => {
    for (const a of DOOR_ANSWERS) expect(LEARN_HTML, a.label).toContain(`href="/learnai#what-are-you" data-answer="${a.label}"`)
    const html = renderToStaticMarkup(createElement(HomeLearnAI, { entry: { base: '/learn/tapin', live: ['kids'] } }))
    expect(html).toContain('href="/learn/tapin/kids" data-answer="Kid"')
    expect(html).toContain('href="/learnai#what-are-you" data-answer="Worker"')
  })
})

describe('Why now is two reports, attributed with their links, never our own claim', () => {
  it('each figure is attributed to the report, with its link: "According to" the report’s title, publisher and date, then the figure, never in quotation marks', () => {
    expect(APPROVED_CITATIONS).toEqual([
      '2025 Global AI Jobs Barometer (PwC, June 2025)',
      "the World Economic Forum's Future of Jobs Report 2025",
    ])
    for (const c of CITATIONS) {
      expect(APPROVED_CITATIONS as readonly string[]).toContain(c.source)
      expect(citationLine(c)).toBe(`According to ${c.source}, ${c.figure}.`)
      expect(citationLine(c)).not.toMatch(/[“”"]/)
      expect(LEARN).toContain(citationLine(c))
    }
  })

  it('every citation links to the report it is attributed to', () => {
    for (const c of CITATIONS) {
      expect(c.href).toMatch(/^https:\/\/www\.(pwc\.com|weforum\.org)\//)
      expect(LEARN_HTML).toContain(`href="${c.href}"`)
    }
    expect(CITATIONS.filter((c) => c.source.includes('PwC')).every((c) => c.href.includes('pwc.com'))).toBe(true)
    expect(CITATIONS.filter((c) => c.source.includes('World Economic Forum')).map((c) => c.href)).toEqual(['https://www.weforum.org/publications/the-future-of-jobs-report-2025/digest/'])
  })

  it('only claims that trace to their source are cited: the fifty-six percent wage premium from PwC, and AI and big data as the fastest-growing skills from the World Economic Forum', () => {
    expect(CITATIONS.map((c) => c.figure)).toEqual([
      'AI-skilled workers saw an average 56% wage premium in 2024',
      'AI and big data are the fastest-growing skills employers ask for through 2030',
    ])
    expect(LEARN).toContain("According to the World Economic Forum's Future of Jobs Report 2025, AI and big data are the fastest-growing skills employers ask for through 2030.")
  })

  it('the World Economic Forum is named on the home page only inside its approved citation, and its three untraced figures never return', () => {
    let left = text(HTML).replace(/ ,/g, ',')
    for (const c of CITATIONS) left = left.split(citationLine(c)).join(' ')
    expect(left).not.toMatch(/World Economic Forum|weforum/i)
    expect(text(HTML)).not.toMatch(/\b(?:70|63|85)\s?%/)
  })

  it('no figure from a report is said outside its attributed sentence, and no line says Etyme causes any of it', () => {
    let left = LEARN
    for (const c of CITATIONS) left = left.split(citationLine(c)).join(' ')
    expect(LEARN).not.toMatch(/[“”]/)
    expect(left).not.toMatch(/%/)
    expect(LEARN).not.toMatch(/Etyme (?:helps|delivers|gives|closes|drives|raises)|with Etyme you/i)
  })

  it('the publishers are named only inside the exact approved citation; anywhere else the positioning guard refuses them', () => {
    expect(namedCompanies(text(HTML))).toEqual([])
    expect(namedCompanies('A study by the World Economic Forum says so.')).toEqual(['world economic forum'])
    expect(namedCompanies('PwC agrees.')).toEqual(['pwc'])
    // A superlative inside an attributed citation is the report's claim, never ours; outside it the guard still refuses.
    let ours = LEARN
    for (const c of CITATIONS) ours = ours.split(citationLine(c)).join(' ')
    expect(unverifiableClaims(ours)).toEqual([])
  })

  it('the LearnAI section names no price for the course beyond "Free"', () => {
    expect(LEARN).not.toMatch(/\$|per month|a month|\bprice\b|\bcost\b(?! *what)/i)
  })
})
