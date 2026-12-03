'use client'
import { useEffect, useState } from 'react'
import { FLOW_STEP_MS, firstLit, nextLit, type Flowchart as Chart } from '@/lib/training/courses/visuals'
import { useReducedMotion } from './video-slot'

/**
 * A small flowchart: a question, then its branches lighting up one after
 * another, once, with Replay. Under reduced motion it is the final frame,
 * still. Every word is real text, so a screen reader and a text rendering read the whole chart whether or not it animates.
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
  return (
    <figure className="learn-flow mt-4" aria-label={chart.title} data-flowchart data-lit={lit}>
      <p className="learn-flow-q">{chart.question}</p>
      <div className="learn-flow-branches">
        {chart.steps.map((s, i) => (
          <div key={s.label} className={`learn-flow-step${i < lit ? ' is-lit' : ''}`}>
            <strong>{s.label}</strong>
            <span>{s.detail}</span>
          </div>
        ))}
      </div>
      {!reduced && <button type="button" className="underline text-sm mt-2" onClick={() => setRun((r) => r + 1)}>Replay</button>}
    </figure>
  )
}
