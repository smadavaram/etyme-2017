'use client'
import { Fragment, useEffect, useState } from 'react'
import { FLOW_STEP_MS, firstLit, nextLit, type Flowchart as Chart } from '@/lib/training/courses/visuals'
import { useReducedMotion } from './video-slot'

/** One arrow, drawn in ink. It points down on a phone and turns to point right where the steps sit in a row. */
const Arrow = () => (
  <svg className="learn-flow-arrow" data-flow-arrow="" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
    <path d="M12 3v15M6 12l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

/**
 * A small flowchart: a question, then its steps lighting up one after
 * another, once, with Replay. Under reduced motion it is the final frame,
 * still. Every word is real text in full ink, lit or not (decision 158,
 * item 9): lighting adds a border and a tint, never fades the words.
 * A sequence draws an arrow between each step and the next; a choice
 * (`branch`) draws one arrow from the question to each branch.
 */
export function Flowchart({ chart }: { chart: Chart }) {
  const reduced = useReducedMotion()
  const n = chart.steps.length
  const [lit, setLit] = useState(() => firstLit(n, true))
  const [run, setRun] = useState(0)
  useEffect(() => {
    if (reduced) { setLit(firstLit(n, true)); return }
    setLit(firstLit(n, false))
    const t = setInterval(() => setLit((i) => { const x = nextLit(i, n); if (x >= n) clearInterval(t); return x }), FLOW_STEP_MS)
    return () => clearInterval(t)
  }, [reduced, n, run])
  const step = (s: Chart['steps'][number], i: number) => (
    <div className={`learn-flow-step${i < lit ? ' is-lit' : ''}`} data-flow-step="">
      <strong>{s.label}</strong>
      <span>{s.detail}</span>
    </div>
  )
  return (
    <figure className="learn-flow mt-4" aria-label={chart.title} data-flowchart data-lit={lit} data-shape={chart.branch ? 'branch' : 'sequence'} data-steps={n}>
      <figcaption className="learn-flow-title">{chart.title}</figcaption>
      <p className="learn-flow-q">{chart.question}</p>
      {chart.branch ? (
        <div className="learn-flow-branches">
          {chart.steps.map((s, i) => <div key={s.label} className="learn-flow-branch"><Arrow />{step(s, i)}</div>)}
        </div>
      ) : (
        <>
          <div className="learn-flow-lead"><Arrow /></div>
          <div className="learn-flow-seq">
            {chart.steps.map((s, i) => <Fragment key={s.label}>{i > 0 && <Arrow />}{step(s, i)}</Fragment>)}
          </div>
        </>
      )}
      {!reduced && <button type="button" className="learn-replay" onClick={() => setRun((r) => r + 1)}><span aria-hidden="true">↻</span>Replay</button>}
    </figure>
  )
}
