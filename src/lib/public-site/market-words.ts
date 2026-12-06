import { COURSE_SALE } from '@/lib/money/pricing'

/**
 * The words of /learnai as the AI training marketplace (record 152): the
 * shelf of trainings, the free course as its first card, and the way a
 * company publishes its own. Every figure on a card is read from the
 * course data or the course record; the only numbers written here are the
 * decided share and date, read from `lib/money/pricing`.
 */

const saleDay = new Date(`${COURSE_SALE.sellerKeepsAllUntil}T00:00:00Z`)
  .toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const etymeShare = `${COURSE_SALE.etymeShareBp / 100}%`

export const MARKET = {
  eyebrow: 'Learn AI',
  heading: 'AI trainings, free and paid',
  lede: 'Learn from companies on Etyme. Every training you finish is written to your record.',
  searchLabel: 'Search trainings',
  searchHint: 'Search trainings: agents, recruiting, prompts, data',
  topicsLabel: 'Topics',
  all: 'All',
  free: 'Free',
  by: 'By',
  shelfHeading: 'Trainings',
  shown: (n: number) => (n === 1 ? 'One training' : `${n} trainings`),
  empty: 'No training matches that yet.',
  learners: (n: number) => (n === 1 ? 'One learner' : `${n} learners`),
  hours: (n: number) => (n === 1 ? 'One hour' : `${n} hours`),
  see: 'See this training',
  flagshipBy: 'Etyme',
  flagshipTopic: 'Start here',
  flagshipGo: 'Choose your path',
  publishLink: 'Publish a training',
  firstOnShelf: 'More trainings appear here as companies on Etyme publish them.',
} as const

export const PUBLISH = {
  heading: 'Teach what you know. Earn money or a name.',
  lede: 'Publish a training from your company on Etyme. Keep it free to grow your learners, or set a price.',
  moneyHeading: 'Earn money',
  money: [
    'Set a price for your training, or keep it free.',
    `Your company keeps every dollar of a sale until ${saleDay}.`,
    `After that, Etyme keeps ${etymeShare} of each sale.`,
    'Paid enrollment is not live yet. Nothing is charged until it is.',
  ],
  nameHeading: 'Earn a name',
  name: [
    'Your company is named on the card of every training it publishes.',
    'The people learning from you are counted on the card.',
    'Every finish is written to the learner’s own record.',
  ],
  stepsHeading: 'Three steps',
  steps: [
    'Open your company on Etyme.',
    'Your Owner turns on Training, then you add the course.',
    'Make it public, and it appears on this shelf.',
  ],
  button: 'Open your company',
  href: '/signup',
} as const

/** The course record's categories, in the words a learner reads. */
export const TOPIC_WORDS: Readonly<Record<string, string>> = {
  AI_UPSKILLING: 'AI skills',
  TECH: 'Technical',
  COMPLIANCE: 'Compliance',
  SOFT_SKILLS: 'Working with people',
  CERTIFICATION: 'Certification',
}
export const OTHER_TOPIC = 'Other'

/** One card on the shelf, as the server reads it and the browser filters it. */
export interface MarketCard {
  key: string
  title: string
  line: string
  by: string
  topic: string
  /** The price as the one formatter writes it, or the word Free. */
  price: string
  free: boolean
  learners: number | null
  hours: number | null
  href: string
  flagship: boolean
}
