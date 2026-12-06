/**
 * The /pricing page, as data. Decision 169 (2026-12-06) replaced decision
 * 155's copy and decision 163: seats after 60 free days, 2% + 2% on money
 * through Etyme, prepaid credits, workers never charged, every charge a
 * payment link, affiliates active. Every figure is read from the money
 * modules and printed through one formatter, so the page cannot say a
 * number the arithmetic does not.
 */

import { PRICING as P } from '@/lib/money/pricing-flow'
import { AFFILIATE_TERMS, PAYOUT_MINIMUM_CENTS } from '@/lib/money/affiliate-commission'
import type { Block } from './company'

/** The one formatter: whole dollars print without cents, every other amount prints both places. Never rounded. */
export function dollars(cents: number): string {
  const whole = Math.trunc(cents / 100)
  const rest = cents % 100
  const head = `$${whole.toLocaleString('en-US')}`
  return rest === 0 ? head : `${head}.${String(rest).padStart(2, '0')}`
}

export const PRICING_LEDE = 'What Enterprise contingent workforce management costs: seats, a flow charge and prepaid credits. Workers never pay.'

const pct = (bp: number) => `${bp / 100}%`

/**
 * Decision 169 (Sharath via Pax, 2026-12-06): the complete flow, as short
 * lines. Supersedes decision 155's copy and decision 163. Every figure is
 * read from `lib/money/pricing-flow` and printed through `dollars`.
 */
export const PRICING_BLOCKS: Block[] = [
  {
    id: 'flow',
    title: 'What you pay',
    items: [
      { t: `Team seats: ${dollars(P.seatCentsPerMonth)} a month each`, d: `Admins and users only, after ${P.freeDays} days free.` },
      { t: `Buyer: ${pct(P.flowBuyerBp)}`, d: 'On money paid through Etyme.' },
      { t: `Seller: ${pct(P.flowSellerBp)}`, d: 'On money received through Etyme.' },
      { t: `Credits: ${dollars(P.creditMinimumCents)} minimum`, d: 'Prepaid, for agent actions. Or a package, or your own AI key.' },
      { t: 'Workers: never charged', d: 'Consultants and workers are never seats.' },
    ],
  },
  {
    id: 'paying',
    title: 'How you pay',
    items: [
      { t: 'A payment link for every charge', d: 'No card is kept on file.' },
      { t: 'A receipt on your record', d: 'Every payment lands on your usage page.' },
      { t: 'Empty credits stop the agent', d: 'You get a top-up link. Nothing is billed afterward.' },
    ],
  },
  {
    id: 'affiliates',
    title: 'Affiliates',
    items: [
      { t: `${AFFILIATE_TERMS.firstYearBp / 100}% for ${AFFILIATE_TERMS.firstYearMonths} paid months`, d: 'Of a referred firm’s subscription.' },
      { t: `${AFFILIATE_TERMS.afterBp / 100}% after that`, d: 'For as long as the firm pays.' },
      { t: `Paid out from ${dollars(PAYOUT_MINIMUM_CENTS)}`, d: 'One referral per firm. The first valid one counts.' },
    ],
  },
]
