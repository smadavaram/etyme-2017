/**
 * The /pricing page, as data. Decision 210 (§1, 2026-12-10) replaced
 * decision 169's copy: one tier system by team seats after 60 free days, no
 * per-seat charge, no Tier 4, workers, clients and viewers free, AI bought
 * in the app, implementation priced separately (no number: its shape is not
 * ruled), and the partner program under the Etyme brand. Every figure is
 * read from the money modules and printed through one formatter, so the page
 * cannot say a number the arithmetic does not.
 */

import { PRICING as P, SEAT_TIERS } from '@/lib/money/pricing-flow'
import { AFFILIATE_TERMS as A, PAYOUT_MINIMUM_CENTS } from '@/lib/money/affiliate-commission'
import type { Block } from './company'

/** The one formatter: whole dollars print without cents, every other amount prints both places. Never rounded. */
export function dollars(cents: number): string {
  const whole = Math.trunc(cents / 100)
  const rest = cents % 100
  const head = `$${whole.toLocaleString('en-US')}`
  return rest === 0 ? head : `${head}.${String(rest).padStart(2, '0')}`
}

export const PRICING_LEDE = 'What contingent workforce management costs: one price for your team, by seats. Workers never pay.'

/** Decision 213 (item 2): the one free story, word for word, on every page that states it. */
export const PRICING_OFFER = `Free for ${P.freeDays} days. No card, no contract.`

/** Decision 213 (item 6): the one ask, the same words as the home page's; every tier card carries it. */
export const PRICING_ASK = { t: 'Start free', href: '/signup' } as const

/** Decision 213 (item 5): the fees and cancellation terms, linked from /pricing and the footer. */
export const PRICING_TERMS_LINK = { t: 'Fees and cancellation', href: '/terms#fees' } as const

const pct = (bp: number) => `${bp / 100}%`

/**
 * Decision 210 (§1): the tiers, as short lines. Supersedes decision 169's
 * seats, flow and credit lines.
 */
export const PRICING_BLOCKS: Block[] = [
  {
    id: 'tiers',
    title: 'What you pay',
    items: [
      ...SEAT_TIERS.map((t) => ({ t: `${t.name}: ${dollars(t.priceCents)} a month`, d: `Up to ${t.maxSeats} team seats.` })),
      { t: `Free for ${P.freeDays} days`, d: 'No card, no contract.' },
      { t: 'Workers, clients and viewers: free', d: 'They are never seats.' },
      { t: 'AI: prepaid bundles', d: 'Bought in the app. Never in the tier price.' },
      { t: 'Implementation: priced separately', d: 'Ask us before you start.' },
    ],
  },
  {
    id: 'paying',
    title: 'How you pay',
    items: [
      { t: 'A payment link for every charge', d: 'No card is kept on file.' },
      { t: 'A receipt on your record', d: 'Every payment lands on your usage page.' },
    ],
  },
  {
    id: 'affiliates',
    title: 'Partners',
    items: [
      { t: `${A.firstYearBp / 100}% for ${A.firstYearMonths} months`, d: 'Of net earnings from a firm you bring.' },
      { t: `${A.afterBp / 100}% after that`, d: 'For as long as you stay active.' },
      { t: `Paid out from ${dollars(PAYOUT_MINIMUM_CENTS)}`, d: 'One referral per firm. The first valid one counts.' },
    ],
  },
]
