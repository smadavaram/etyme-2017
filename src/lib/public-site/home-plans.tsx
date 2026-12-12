'use client'
import { useState } from 'react'
import { PLANS, type PlanCard } from './home-page-words'

/**
 * The plans in three audience tabs, inside the home page's price section
 * (decision 162). Every word is in `./home-page-words`. All three panels
 * are in the page, so a reader without script and every guard read the
 * same words; a tab only shows one and hides the others.
 */
const SERIF = { fontFamily: 'var(--serif)' /* decision 213: the brand kit's one headline stack */ } as const

function Card({ c }: { c: PlanCard }) {
  return (
    <article data-plan={c.h} className={`relative grid content-start gap-3 rounded-[18px] bg-etyme-raised p-6 border border-etyme-rule`}>{/* Decision 213 (item 6): one border on every card; nothing reads as recommended without words */}
      <h3 className="text-[17px] font-semibold">{c.h}</h3>
      <p className="-mt-2 text-[14px] text-etyme-muted">{c.who}</p>
      <p className="flex flex-wrap items-baseline gap-2">
        <b className="text-[34px] font-semibold leading-none tabular-nums" style={SERIF}>{c.price}</b>
        {c.unit && <span className="text-[14px] text-etyme-muted">{c.unit}</span>}
      </p>
      <p className="text-[14px] text-etyme-muted">{c.terms}</p>
      {c.unit && <a href="/signup" data-plan-ask="" className="inline-flex min-h-11 w-fit items-center justify-center rounded-full border border-etyme-ink px-5 text-[15px] font-semibold text-etyme-ink hover:bg-etyme-sunk">Start free</a>}
      {c.link && <a href={c.link.href} className="inline-flex min-h-11 items-center font-semibold text-etyme-action-press underline underline-offset-4">{c.link.t}</a>}
      {c.items.length > 0 && (
        <ul className="mt-1 grid gap-2 border-t border-etyme-rule pt-4">
          {c.items.map((i) => <li key={i} className="flex gap-2 text-[15px]"><b aria-hidden="true" className="flex-none text-etyme-verified">✓</b><span>{i}</span></li>)}
        </ul>
      )}
    </article>
  )
}

export function HomePlans() {
  const [on, setOn] = useState<string>(PLANS.tabs[0].key)
  return (
    <div className="mt-8">
      <div role="tablist" aria-label={PLANS.tabsLabel} className="inline-flex flex-wrap gap-1 rounded-full bg-etyme-sunk p-1">
        {PLANS.tabs.map((t) => (
          <button key={t.key} type="button" role="tab" id={`plan-tab-${t.key}`} aria-controls={`plan-${t.key}`} aria-selected={on === t.key}
            onClick={() => setOn(t.key)}
            className={`min-h-11 rounded-full px-4 text-[14.5px] font-semibold ${on === t.key ? 'bg-etyme-ink text-etyme-canvas' : 'text-etyme-ink hover:bg-etyme-raised'}`}>
            {t.t}
          </button>
        ))}
      </div>
      {PLANS.tabs.map((t) => (
        <div key={t.key} role="tabpanel" id={`plan-${t.key}`} aria-labelledby={`plan-tab-${t.key}`} hidden={on !== t.key}
          className={`mt-6 gap-[18px] min-[900px]:grid-cols-3 ${on === t.key ? 'grid' : 'hidden'}`}>
          {t.cards.map((c) => <Card key={c.h} c={c} />)}
        </div>
      ))}
    </div>
  )
}
