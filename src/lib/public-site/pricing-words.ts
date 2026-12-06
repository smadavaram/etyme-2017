/**
 * The rate card, as data. Decision 155 (2026-12-04) replaced the client
 * and Starter rates of records 126, 127 and 144: the firm that hires is
 * free, suppliers pay on the supply side, and no supplier rate is stated.
 *
 * Every dollar figure here is read from `lib/money/pricing` and printed
 * through one formatter, so the page cannot say a number the arithmetic
 * does not. The one figure money's module does not hold is consulting
 * at $200 an hour (record 127); it is written once, below, and the
 * test pins it. Usage has no price until the per-tier rates are
 * approved, so the page says that and nothing else about it. Affiliate
 * terms are not on this page (record 129 is not built).
 */

import { PRICES, USAGE_SAYS } from '@/lib/money/pricing'
import type { Block } from './company'

/** Consulting, in cents an hour (record 127). Not in money's module yet. */
export const CONSULTING_HOURLY_CENTS = 20000

/** The one formatter: whole dollars print without cents, every other amount prints both places. Never rounded. */
export function dollars(cents: number): string {
  const whole = Math.trunc(cents / 100)
  const rest = cents % 100
  const head = `$${whole.toLocaleString('en-US')}`
  return rest === 0 ? head : `${head}.${String(rest).padStart(2, '0')}`
}

/** "About 15%", from the basis points money holds. */
export const PREPAY_SAYS = `About ${PRICES.prepaidUsageDiscountBp / 100}% off usage when you pay a year ahead. The discount is on usage only.`

export const PRICING_LEDE =
  'What Enterprise contingent workforce management costs, by edition, and what is not priced yet.'

export const PRICING_BLOCKS: Block[] = [
  {
    // Decision 155 (Sharath, 2026-12-04): three entries, and no supplier rate stated anywhere.
    // The 60-day free trial rides with it (Pax, 2026-12-06: "publish these prices WITH the 60-day free trial").
    id: 'editions',
    title: 'Editions',
    items: [
      { t: 'The firm that hires: free', d: 'The record is free for the firm that hires. No card, no contract — we set it up with you.' },
      { t: 'Suppliers and contractors: free to join', d: 'A supplier or contractor joins a client’s record at no cost.' },
      { t: 'Suppliers pay on the supply side', d: 'Free for 60 days. What a supplier pays after that is not on this page yet.' },
    ],
  },
  {
    id: 'usage',
    title: 'Agent actions',
    paragraphs: [USAGE_SAYS, PREPAY_SAYS],
  },
  {
    id: 'consulting',
    title: 'Consulting',
    paragraphs: [`${dollars(CONSULTING_HOURLY_CENTS)} an hour.`],
  },
]
