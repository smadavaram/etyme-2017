import { SEAT_TIERS } from '@/lib/money/pricing-flow'
import { dollars, PRICING_OFFER, PRICING_ASK, PRICING_TERMS_LINK } from './pricing-words'
import type { Block } from './company'
import { SERIF } from './grid'

/**
 * /pricing's tiers as cards (decision 213, item 1): a tier badge, the seats,
 * the price, the one free offer, and the one ask on every card. The card's
 * ask is an outlined button; the violet fill is kept for the single Start
 * free under the cards. The block's other lines read as a checked list.
 */
const CHECK = <path d="M20 6 9 17l-5-5" />

export function PricingTierCards({ block }: { block: Block }) {
  const rest = (block.items ?? []).filter((i) => !/^Tier \d/.test(i.t) && !i.t.startsWith('Free for'))
  return (
    <div className="mt-6">
      <ul className="grid gap-[18px] min-[860px]:grid-cols-3">
        {SEAT_TIERS.map((t) => (
          <li key={t.key} data-tier-card="" className="flex flex-col gap-3 rounded-[18px] border border-etyme-rule bg-etyme-raised p-6">
            <span className="w-fit rounded-full bg-etyme-ink px-3 py-1 text-[13px] font-semibold text-etyme-canvas">{t.name}</span>
            <p className="text-[15px] text-etyme-muted">{`Up to ${t.maxSeats} team seats`}</p>
            <p className="flex items-baseline gap-2">
              <b className="text-[38px] font-semibold leading-none tabular-nums text-etyme-ink" style={SERIF}>{dollars(t.priceCents)}</b>
              <span className="text-[14px] text-etyme-muted">a month</span>
            </p>
            <p className="flex items-center gap-2 text-[14px] text-etyme-ink">
              <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="flex-none text-etyme-verified">{CHECK}</svg>
              {PRICING_OFFER}
            </p>
            <a data-tier-ask="" href={PRICING_ASK.href} className="mt-auto inline-flex min-h-11 items-center justify-center rounded-full border border-etyme-ink px-5 text-[15px] font-semibold text-etyme-ink hover:bg-etyme-sunk">{PRICING_ASK.t}</a>
          </li>
        ))}
      </ul>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        {rest.map((i) => (
          <li key={i.t} className="flex gap-2.5">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 flex-none text-etyme-verified">{CHECK}</svg>
            <span><b className="block text-[16px] font-semibold text-etyme-ink">{i.t}</b><span className="text-[15px] text-etyme-muted">{i.d}</span></span>
          </li>
        ))}
      </ul>
      <a href={PRICING_ASK.href} className="mt-8 inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full bg-etyme-action px-6 py-3 text-[16px] font-semibold text-white hover:opacity-90">{PRICING_ASK.t}</a>
      <p className="mt-4 text-[14px]"><a href={PRICING_TERMS_LINK.href} className="font-semibold text-etyme-action-press underline underline-offset-4">{PRICING_TERMS_LINK.t}</a></p>
    </div>
  )
}
