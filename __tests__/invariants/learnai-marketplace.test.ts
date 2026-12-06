/**
 * /learnai as the AI training marketplace (record 152, Sharath's yes of
 * 2026-12-06): a shelf of real trainings, the free course as its first card
 * and the one way in, and how a company publishes its own.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const findMany = vi.fn()
const db = vi.hoisted(() => ({ down: false }))
vi.mock('@/lib/db', () => ({
  prisma: { course: { findMany: (...a: unknown[]) => (db.down ? Promise.reject(new Error('database down')) : findMany(...a)) } },
}))

import { flagshipCard, cardOf, marketShelf, type PublishedRow } from '@/lib/public-site/market-shelf-read'
import { MARKET, PUBLISH } from '@/lib/public-site/market-words'
import { amount } from '@/lib/money-display'
import { COURSE_SALE } from '@/lib/money/pricing'
import { LEARN_WORDS } from '@/lib/public-site/learn-tiles'

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const PAGE = read('src/app/(site)/learnai/page.tsx')
const SHELF = read('src/lib/public-site/market-shelf.tsx')

const row = (over: Partial<PublishedRow> = {}): PublishedRow => ({
  id: 'c1', title: 'Prompts that work', description: 'Five habits behind good answers.', category: 'AI_UPSKILLING',
  duration: 3, price: null, currency: 'USD', company: { name: 'Halden Learning', slug: 'halden' }, _count: { enrollments: 0 }, ...over,
})

beforeEach(() => { findMany.mockReset(); db.down = false })

describe('The shelf shows real trainings, and the free course first', () => {
  it('the free course is the first card on the shelf, named by its locked headline, and it opens the page’s one way in', async () => {
    findMany.mockResolvedValue([row()])
    const shelf = await marketShelf()
    expect(shelf[0]).toEqual(flagshipCard())
    expect(shelf[0].title).toBe(LEARN_WORDS.headline.replace(/\.$/, ''))
    expect(shelf[0].href).toBe('#what-are-you')
    expect(shelf[0].free).toBe(true)
  })

  it('the shelf reads only public trainings of real companies with Training on, and never a demo company or a census sandbox', async () => {
    findMany.mockResolvedValue([])
    await marketShelf()
    const where = findMany.mock.calls[0][0].where
    expect(where.isPublic).toBe(true)
    expect(where.company).toEqual({ isDemo: false, isCensusSandbox: false, coursesHiddenOnStorefront: false, pluginsOn: { has: 'TRAIN_TO_BENCH' } })
  })

  it('a failed read leaves the free course alone on the shelf, never a broken page', async () => {
    db.down = true
    const shelf = await marketShelf()
    expect(shelf).toEqual([flagshipCard()])
  })

  it('a training with no price reads Free, and a priced one is written by the one money formatter in its own currency', () => {
    expect(cardOf(row()).price).toBe(MARKET.free)
    expect(cardOf(row()).free).toBe(true)
    const paid = cardOf(row({ price: 4900, currency: 'USD' }))
    expect(paid.price).toBe(amount(4900, 'USD'))
    expect(paid.free).toBe(false)
  })

  it('a card counts its learners only when there are some, and carries no rating at all', () => {
    expect(cardOf(row()).learners).toBeNull()
    expect(cardOf(row({ _count: { enrollments: 12 } })).learners).toBe(12)
    expect(Object.keys(cardOf(row()))).not.toContain('rating')
  })

  it('a card names the company that published it and links to that company’s own page', () => {
    const c = cardOf(row())
    expect(c.by).toBe('Halden Learning')
    expect(c.href).toBe('/site/halden')
  })
})

describe('Publishing a training, and what it earns', () => {
  it('the publish section says the decided share and date, read from the pricing file, and that nothing is charged yet', () => {
    const text = PUBLISH.money.join(' ')
    expect(text).toContain(`${COURSE_SALE.etymeShareBp / 100}%`)
    expect(text).toContain('March 1, 2027')
    expect(text).toMatch(/Paid enrollment is not live yet\. Nothing is charged until it is\./)
  })

  it('the marketplace words never say creator or video, so nothing reads as somebody else’s course', () => {
    for (const f of ['src/lib/public-site/market-words.ts', 'src/lib/public-site/market-shelf.tsx', 'src/lib/public-site/market-publish.tsx']) {
      expect(read(f), f).not.toMatch(/creator|video/i)
    }
  })

  it('the marketplace never says desk or program office', () => {
    const words = JSON.stringify({ MARKET, PUBLISH })
    expect(words).not.toMatch(/\bdesks?\b|program office/i)
  })
})

describe('The page reads in order, with one way in', () => {
  it('the marketplace heading is the page’s only h1, and the free course follows it as a section', () => {
    expect(PAGE).toContain('<h1 id="market-heading"')
    expect(PAGE).not.toContain('headingLevel="h1"')
    expect(PAGE.indexOf('<MarketShelf')).toBeLessThan(PAGE.indexOf('<LearnSection'))
  })

  it('the free course section goes straight on to What are you, then publishing, then the whole syllabus', () => {
    const at = (s: string) => PAGE.indexOf(s)
    expect(at('<LearnSection')).toBeLessThan(at('id="what-are-you"'))
    expect(at('id="what-are-you"')).toBeLessThan(at('id="publish"'))
    expect(at('id="publish"')).toBeLessThan(at('id="syllabus"'))
  })

  it('the shelf in the browser imports nothing from the server: only its words, its styles and React', () => {
    const imports = [...SHELF.matchAll(/from '([^']+)'/g)].map((m) => m[1])
    expect(imports).toEqual(['react', './market-words', './market-shelf.module.css'])
  })
})
