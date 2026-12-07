'use client'

import { useState, type MouseEvent } from 'react'
import { AUDIENCES, DIRECTORY_WORDS as W, filterCourses, type Audience, type DirectoryCourse } from './learn-directory'
import { CONSENT_WORDS as C } from './learnai-consent-words'
import s from './learn-directory.module.css'

/**
 * The /learnai directory, drawn in the approved prototype's layout: a search
 * box and audience chips, the free flagship as one wide card, then the shelf
 * of every other real course, then the trust band. `startHref` is decided on
 * the server: a signed-out visitor goes to sign-in and back; a signed-in
 * learner goes straight in and reads "Continue".
 */
export function LearnDirectory({ courses, startHref, signedIn, offerLine, me }: {
  courses: DirectoryCourse[]
  startHref: Record<string, string>
  signedIn: boolean
  offerLine: string
  /** A signed-in visitor: her name, her email, and whether her yes to LearnAI is already on the record. */
  me?: { name: string; email: string; consented: boolean } | null
}) {
  // A signed-in person without a yes on record is asked once, on a card: on arrival, and again when she presses Start.
  const [ask, setAsk] = useState<{ course: string; next: string } | null>(me && !me.consented ? { course: 'learnai', next: '/learnai' } : null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const needsYes = !!me && !me.consented
  const onStart = (course: string, href: string) => (e: MouseEvent) => {
    if (!needsYes) return
    e.preventDefault()
    setAsk({ course, next: href })
  }
  async function yes() {
    if (!ask) return
    setBusy(true); setFailed(false)
    const r = await fetch('/api/learnai/consent', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(ask) }).catch(() => null)
    const j = r?.ok ? await r.json().catch(() => null) : null
    if (!j?.data?.next) { setBusy(false); setFailed(true); return }
    window.location.assign(j.data.next)
  }
  const [aud, setAud] = useState<Audience | null>(null)
  const [q, setQ] = useState('')
  const shown = filterCourses(courses, aud, q)
  const act = signedIn ? W.continue : W.start
  const [flag, ...shelf] = courses
  return (
    <div className={s.dir} data-directory>
      {ask && me && (
        <div className={s.consent} role="dialog" aria-modal="false" aria-labelledby="learnai-consent" data-consent-card>
          <p id="learnai-consent" className={s.consentAsk}>{C.ask(me.name, me.email)}</p>
          <p className={s.consentWhy}>{C.why}</p>
          <div className={s.consentActs}>
            <button type="button" className={s.yes} onClick={yes} disabled={busy} data-consent-yes>{C.yes}</button>
            <button type="button" className={s.chip} onClick={() => setAsk(null)} data-consent-no>{C.no}</button>
          </div>
          {failed && <p className={s.consentWhy} role="alert">{C.failed}</p>}
        </div>
      )}
      <div className={s.hero}>
        <h1 className={s.h1}>{W.heading}</h1>
        <p className={s.lead}>{W.lead}</p>
        <label className={s.search}>
          <span className={s.sr}>{W.search}</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={W.search} data-directory-search />
        </label>
        <div className={s.chips} role="group" aria-label="Who it is for">
          <button type="button" className={s.chip} aria-pressed={aud === null} onClick={() => setAud(null)}>{W.all}</button>
          {AUDIENCES.map((a) => (
            <button key={a} type="button" className={s.chip} aria-pressed={aud === a} onClick={() => setAud(a)} data-chip={a}>{a}</button>
          ))}
        </div>
      </div>

      {shown.includes(flag) && (
        <article className={s.flag} data-course={flag.key}>
          <div className={s.flagArt}>
            <span className={s.tag}><i aria-hidden />{flag.badge}</span>
            <h2 className={s.flagTitle}>{flag.title} <span>{flag.free}</span></h2>
            <p className={s.offer} data-offer>{offerLine}</p>
          </div>
          <div className={s.flagBody}>
            <div className={s.facts}>
              {flag.facts.map((f) => <div key={f.label} className={s.fact}><b>{f.value}</b><span>{f.label}</span></div>)}
            </div>
            <ul className={s.paths}>
              {flag.paths.map((p) => (
                <li key={p.key}>
                  <a className={s.path} href={startHref[p.key]} data-start={p.key} onClick={onStart(p.key, startHref[p.key])}>
                    <span><b>{p.label}</b><small>{p.line}</small><small>{p.minutes}</small></span>
                    <span className={s.go}>{act} →</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </article>
      )}

      <div className={s.shelfHead}><h2 className={s.h2}>{W.shelf}</h2><p>{shown.length} shown</p></div>
      <ul className={s.grid}>
        {shelf.filter((c) => shown.includes(c)).map((c) => (
          <li key={c.key} className={s.card} data-course={c.key}>
            <div className={s.thumb}><span className={s.badge}>{c.badge}</span><span className={s.big}>{c.title}</span></div>
            <div className={s.body}>
              <p className={s.desc}>{c.line}</p>
              <div className={s.meta}>{c.facts.map((f) => <span key={f.label}>{f.value} {f.label}</span>)}</div>
              <a className={s.btn} href={startHref[c.key]} data-start={c.key} onClick={onStart(c.key, startHref[c.key])}>{act}</a>
            </div>
          </li>
        ))}
        {shown.length === 0 && <li className={s.empty}>{W.none}</li>}
      </ul>
      {!signedIn && <p className={s.note}>{W.signIn}</p>}

      <div className={s.trust}>
        {W.trust.map((t) => <div key={t.title}><b>{t.title}</b><span>{t.line}</span></div>)}
      </div>
    </div>
  )
}
