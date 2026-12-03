'use client'

import { useState } from 'react'
import { trackOf } from '@/lib/training/courses/index'
import { COURSE_TENANT_SLUG } from '@/lib/public-site/course-door-page'
import {
  PLACEMENT_WORDS as W, firstLessonOf, lessonHref, liveLevels, placeFrom, placementQuestions,
  type Placement, type PlacementAnswers,
} from '@/lib/public-site/placement-check'
import s from './door.module.css'

export const PLACEMENT_ENDPOINT = '/api/market/course-door/placement'

/**
 * "Where are you starting?" (decision 151). The questions are the track's
 * own lesson exercises; the result shows at once, with no email and no
 * sign-in. The route is told afterwards: it writes her answers to her
 * record only when she is signed in, and nothing for a visitor.
 * `onAnswers` hands the answers up, so they can go with her lead if she
 * then ticks the yes and leaves her email.
 */
export function PlacementForm({ trackKey, base, onAnswers }: {
  trackKey: string; base: string; onAnswers: (a: PlacementAnswers | null) => void
}) {
  const track = trackOf(trackKey)
  const [answers, setAnswers] = useState<PlacementAnswers>({})
  const [placed, setPlaced] = useState<Placement | null>(null)
  const [kept, setKept] = useState<boolean | null>(null)
  if (!track) return null
  const questions = placementQuestions(track)
  const levels = liveLevels(track)
  const href = (level: (typeof levels)[number]['key']) => lessonHref(base, COURSE_TENANT_SLUG, track.key, firstLessonOf(track, level)!)

  function see(e: React.FormEvent) {
    e.preventDefault()
    const p = placeFrom(track!, answers)
    setPlaced(p)
    onAnswers(answers)
    setKept(null)
    fetch(PLACEMENT_ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ track: track!.key, answers }) })
      .then((r) => r.json()).then((j) => setKept(j?.data?.kept === true)).catch(() => setKept(false))
  }

  if (placed) {
    const at = levels.findIndex((l) => l.key === placed.level)
    return (
      <div className={s.panel} role="status">
        <h3 className={s.h3}>{W.result(placed.levelTitle)}</h3>
        <p className={s.p}>{placed.why}</p>
        <a className={s.primary} href={href(placed.level)}>{W.open}</a>
        {levels.slice(0, at).map((l) => (
          <a key={l.key} className={s.link} href={href(l.key)}>{W.earlier}: {l.title}</a>
        ))}
        {levels.slice(at + 1).map((l) => (
          <a key={l.key} className={s.link} href={href(l.key)}>{W.moveUp} {l.title}</a>
        ))}
        {kept !== null && <p className={s.small}>{kept ? W.kept : W.notKept}</p>}
        <button type="button" className={s.link} onClick={() => { setPlaced(null); onAnswers(null) }}>Answer again</button>
      </div>
    )
  }

  return (
    <form className={s.panel} onSubmit={see}>
      <h3 className={s.h3}>{W.heading}</h3>
      <p className={s.small}>{W.hint}</p>
      {questions.map((q, i) => (
        <fieldset key={q.lessonKey} className={s.question}>
          <legend className={s.label}>{i + 1}. {q.question}</legend>
          {q.choices.map((c, ci) => (
            <label key={ci} className={s.check}>
              <input type="radio" name={q.lessonKey} checked={answers[q.lessonKey] === ci}
                onChange={() => setAnswers({ ...answers, [q.lessonKey]: ci })} />
              <span>{c}</span>
            </label>
          ))}
        </fieldset>
      ))}
      <button type="submit" className={s.primary}>{W.see}</button>
      <a className={s.link} href={href(levels[0].key)}>{W.skip}</a>
    </form>
  )
}
