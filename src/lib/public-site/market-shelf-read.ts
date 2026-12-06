import { prisma } from '@/lib/db'
import { amount } from '@/lib/money-display'
import { course } from '@/lib/training/courses/index'
import { syllabusOf, courseFigures } from '@/lib/public-site/syllabus'
import { LEARN_WORDS } from '@/lib/public-site/learn-tiles'
import { MARKET, TOPIC_WORDS, OTHER_TOPIC, type MarketCard } from './market-words'

export type { MarketCard }

/**
 * The shelf on /learnai (record 152), read from the record each visit.
 *
 * The free course is the first card, its figures counted from the course
 * data, and it opens the page's one way in ("What are you?"), never a
 * second door. After it, every training a company on Etyme has made
 * public, where its Training plugin is on and it has not hidden courses
 * from its storefront. A demo company and a census sandbox are never on
 * the shelf: a visitor never meets a sandbox. A card links to the
 * publishing company's own page, where its courses already live.
 */


/** Pure. The free course's own card, from the course data. */
export function flagshipCard(): MarketCard {
  const syl = syllabusOf(course())
  return {
    key: 'ai-from-zero',
    title: LEARN_WORDS.headline.replace(/\.$/, ''),
    line: courseFigures(syl),
    by: MARKET.flagshipBy,
    topic: MARKET.flagshipTopic,
    price: MARKET.free,
    free: true,
    learners: null,
    hours: null,
    href: '#what-are-you',
    flagship: true,
  }
}

export interface PublishedRow {
  id: string
  title: string
  description: string | null
  category: string | null
  duration: number | null
  price: number | null
  currency: string
  company: { name: string; slug: string | null }
  _count: { enrollments: number }
}

/** Pure. One published course as a card. A course with no price is free. */
export function cardOf(r: PublishedRow): MarketCard {
  const free = r.price == null || r.price <= 0
  return {
    key: r.id,
    title: r.title,
    line: r.description?.trim() ?? '',
    by: r.company.name,
    topic: (r.category && TOPIC_WORDS[r.category]) || OTHER_TOPIC,
    price: free ? MARKET.free : amount(r.price, r.currency),
    free,
    learners: r._count.enrollments > 0 ? r._count.enrollments : null,
    hours: r.duration && r.duration > 0 ? r.duration : null,
    href: r.company.slug ? `/site/${r.company.slug}` : '#publish',
    flagship: false,
  }
}

/** Every public course a real company has put on its storefront, most learners first. */
export async function publishedTrainings(): Promise<MarketCard[]> {
  const rows = await prisma.course.findMany({
    where: {
      isPublic: true,
      company: { isDemo: false, isCensusSandbox: false, coursesHiddenOnStorefront: false, pluginsOn: { has: 'TRAIN_TO_BENCH' } },
    },
    orderBy: [{ enrollments: { _count: 'desc' } }, { title: 'asc' }],
    take: 60,
    select: {
      id: true, title: true, description: true, category: true, duration: true, price: true, currency: true,
      company: { select: { name: true, slug: true } },
      _count: { select: { enrollments: true } },
    },
  })
  return rows.map(cardOf)
}

/** The whole shelf. A failed read leaves the free course alone on it, never a broken page. */
export async function marketShelf(): Promise<MarketCard[]> {
  const rest = await publishedTrainings().catch((e) => {
    console.error('learnai: the published trainings read failed; the shelf shows the free course alone', e)
    return [] as MarketCard[]
  })
  return [flagshipCard(), ...rest]
}
