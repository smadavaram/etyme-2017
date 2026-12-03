'use client'

import { useEffect, useState } from 'react'
import { ASK } from './home-page-words'
import type { HomeSample } from './home-sample'

/**
 * The home page's Ask Etyme panel (approved design, 2026-11-18). Four
 * sample questions over Tapin's own record, each answered with the counts
 * behind it (`./home-sample`, read when the page renders). Counts only.
 * Where the record could not be read the panel says so and shows no
 * figure. The Ask panel is told which question a role card points at
 * through the `etyme:ask` event. Nothing here calls the network.
 */

const GELASIO = { fontFamily: 'var(--font-gelasio), Georgia, serif' } as const

export function HomeAsk({ sample, startOn = 'timesheets' }: { sample: HomeSample; startOn?: string }) {
  const [key, setKey] = useState(startOn)
  useEffect(() => {
    const on = (e: Event) => setKey(String((e as CustomEvent).detail))
    window.addEventListener('etyme:ask', on)
    return () => window.removeEventListener('etyme:ask', on)
  }, [])
  const q = sample.questions.find((x) => x.key === key) ?? sample.questions[0]
  const grid = 'flex justify-between gap-3 px-4 py-2.5 text-[14.5px]'

  return (
    <div className="mt-8 overflow-hidden rounded-[22px] border border-etyme-rule bg-etyme-raised">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-etyme-rule bg-etyme-surface px-5 py-4">
        <span className="text-[20px] font-semibold" style={GELASIO}>{ASK.title}</span>
        <span className="whitespace-nowrap rounded-full bg-etyme-ink px-3 py-1.5 text-[12.5px] font-bold uppercase tracking-[0.04em] text-etyme-canvas">{ASK.tag}</span>
      </div>
      <p className={`px-5 pt-3.5 text-[14.5px] text-etyme-muted ${q ? '' : 'pb-6'}`}>{sample.context}</p>

      {q && (
        <>
          <div role="group" aria-label="Sample questions" className="flex flex-wrap gap-2.5 px-5 pb-1 pt-4">
            {sample.questions.map((x) => (
              <button
                key={x.key}
                type="button"
                data-q={x.key}
                aria-pressed={x.key === q.key}
                onClick={() => setKey(x.key)}
                className={`min-h-11 rounded-full border px-4 py-2 text-left text-[14.5px] font-semibold ${x.key === q.key ? 'border-etyme-action bg-etyme-action text-white' : 'border-etyme-rule bg-etyme-canvas text-etyme-ink hover:border-etyme-action'}`}
              >
                {x.question}
              </button>
            ))}
          </div>

          <div id="answer" aria-live="polite" className="px-5 pb-6 pt-4">
            <p className="mb-1.5 text-[26px] leading-tight sm:text-[30px]" style={GELASIO}>{q.lead} <span className="text-etyme-action-press">{q.rest}</span></p>
            <p className="mb-4 max-w-[640px] text-[15.5px] text-etyme-muted">{q.note}</p>
            <div role="table" aria-label="Record behind the answer" className="overflow-hidden rounded-xl border border-etyme-rule">
              <div role="row" className={`${grid} bg-etyme-surface text-[12.5px] font-bold uppercase tracking-[0.06em] text-etyme-muted`}>
                <span>{q.head[0]}</span><span className="text-right">{q.head[1]}</span>
              </div>
              {q.rows.map((r) => (
                <div key={r[0]} role="row" className={`${grid} border-t border-etyme-rule`}>
                  <span className="min-w-0">{r[0]}</span>
                  <span className="text-right tabular-nums">{r[1]}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

/** A role card's link: opens the question that role cares about, then scrolls to the panel. */
export function RoleLink({ label, ask }: { label: string; ask: string }) {
  return (
    <a
      href="#ask"
      data-ask={ask}
      onClick={() => window.dispatchEvent(new CustomEvent('etyme:ask', { detail: ask }))}
      className="mt-4 inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-etyme-action-press hover:underline"
    >
      {label} <span aria-hidden="true">→</span>
    </a>
  )
}
