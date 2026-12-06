'use client'

import { useState } from 'react'
import { PLANS, type PlanCard } from './home-page-words'

/**
 * The plans on the home page (record 152), one tab per buyer. Every panel
 * is drawn on the server and the tabs only show one at a time, so a reader
 * without script, and the guards, read every plan. One filled button per
 * panel: the featured plan's; every other action is a plain link.
 */
const GELASIO = { fontFamily: 'var(--font-gelasio), Georgia, serif' } as const

function Card({ c }: { c: PlanCard }) {
  return (
    <article className={`relative flex flex-col gap-3 rounded-[18px] border bg-etyme-raised px-6 pb-6 ${c.featured ? 'border-2 border-etyme-action pt-12 shadow-[0_8px_20px_rgba(31,30,29,.08),0_24px_56px_rgba(31,30,29,.10)]' : 'border-etyme-rule pt-6'}`}>
      {c.flag && <p className="absolute inset-x-0 top-0 rounded-t-[16px] bg-etyme-action px-3 py-2 text-center text-[13px] font-semibold text-white">{c.flag}</p>}
      <h3 className="text-[18px] font-semibold text-etyme-ink">{c.name}</h3>
      <p className="-mt-2 text-[14.5px] text-etyme-muted">{c.who}</p>
      <p className="flex flex-wrap items-baseline gap-2">
        <strong className="text-[34px] font-semibold leading-none text-etyme-ink" style={GELASIO}>{c.price}</strong>
        {c.unit && <span className="text-[14.5px] text-etyme-muted">{c.unit}</span>}
      </p>
      <p className="text-[14.5px] text-etyme-ink/85">{c.terms}</p>
      <div>
        {c.featured
          ? <a href={c.action.href} className="inline-flex min-h-11 items-center justify-center rounded-full bg-etyme-action px-6 py-3 text-[16px] font-semibold text-white hover:opacity-90">{c.action.t}</a>
          : <a href={c.action.href} className="inline-flex min-h-11 items-center text-[16px] font-semibold text-etyme-action-press underline underline-offset-4 hover:opacity-90">{c.action.t}</a>}
      </div>
      <ul className="mt-1 grid gap-2 border-t border-etyme-rule pt-4">
        {c.points.map((pt) => (
          <li key={pt} className="flex items-start gap-2.5 text-[15px] text-etyme-ink/85"><b aria-hidden="true" className="flex-none text-etyme-action-press">✓</b><span>{pt}</span></li>
        ))}
      </ul>
    </article>
  )
}

export function HomePlans() {
  const [on, setOn] = useState<string>(PLANS.tabs[0].key)
  return (
    <div>
      <div role="tablist" aria-label={PLANS.tabsLabel} className="mt-7 inline-flex flex-wrap gap-1 rounded-full bg-etyme-sunk p-1">
        {PLANS.tabs.map((t) => (
          <button key={t.key} id={`plan-tab-${t.key}`} role="tab" type="button" aria-selected={on === t.key} aria-controls={`plan-panel-${t.key}`}
            onClick={() => setOn(t.key)}
            className={`min-h-11 rounded-full px-5 text-[15px] font-semibold ${on === t.key ? 'bg-etyme-action text-white' : 'text-etyme-ink/80 hover:text-etyme-ink'}`}>
            {t.label}
          </button>
        ))}
      </div>
      {PLANS.tabs.map((t) => (
        <div key={t.key} id={`plan-panel-${t.key}`} role="tabpanel" aria-labelledby={`plan-tab-${t.key}`} hidden={on !== t.key}
          className={`mt-6 items-stretch gap-[18px] min-[900px]:grid-cols-3 ${on === t.key ? 'grid' : 'hidden'}`}>
          {t.cards.map((c) => <Card key={c.name} c={c} />)}
        </div>
      ))}
    </div>
  )
}
