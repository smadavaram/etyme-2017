'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  LEARN_TILES, LEARN_WORDS, TILE_NEXT, tileDelayMs, finaleDelayMs, tileDoorHref,
} from './learn-tiles'
import { TileGlyph } from './learn-icons'
import { TYPE, SERIF, CTA_PRIMARY, CTA_LINK } from './grid'
import s from './learn-section.module.css'

/**
 * The Learn section, built once and placed wherever the free course is
 * offered: the door at /learnai and the home page.
 *
 * It plays once, when it scrolls into view: a line draws across, the ten
 * tiles light in order, and it lands on "Course complete". It never
 * loops. A visitor who asks for less motion gets the
 * finished picture at once, with nothing moving. Every tile and the
 * closing card are on the page from the first paint, only faint, so
 * nothing below the section moves when it plays.
 *
 * The call to action is the caller's: on /learnai it continues into "What
 * are you?" below, on the home page it links to /learnai and nothing is
 * collected there.
 */
export interface LearnSectionProps {
  cta: { label: string; href: string }
  /** A plain link instead of the filled button, where the page's one filled button is elsewhere (the home page, 2026-12-04). */
  plainCta?: boolean
  /** The door's own page has one h1; anywhere else the heading is an h2. */
  headingLevel?: 'h1' | 'h2'
  /** The section's anchor, where a page links to it (the home page's is "learnai"). */
  id?: string
  /** The eyebrow's second half; the home page says "The course", so "free" stands only in the headline. */
  eyebrowStrong?: string
  /** What the caller adds under the call to action, inside the same section. */
  children?: ReactNode
  /**
   * On the one public grid (`./grid`): the stage starts on the container's
   * left line instead of centering at 880px, and the heading and the action
   * row carry the marks the alignment check measures. The home page sets it.
   */
  onGrid?: boolean
  /** On home only: the tiles and the complete bar span the whole grid column, as wide as the Ask Etyme card (F2, 2026-12-03). */
  wide?: boolean
  /** The one factual offer line under the headline. Held for the owner's words: null draws nothing. */
  offerLine?: string | null
}

const REDUCED = '(prefers-reduced-motion: reduce)'

export function LearnSection({ cta, plainCta = false, headingLevel = 'h2', id, eyebrowStrong = LEARN_WORDS.eyebrowStrong, children, onGrid = false, wide = false, offerLine = null }: LearnSectionProps) {
  const root = useRef<HTMLElement>(null)
  const [started, setStarted] = useState(false)
  const [run, setRun] = useState(0)
  const [lit, setLit] = useState(0)
  const [reduced, setReduced] = useState(false)
  const Heading = headingLevel
  // One level under the section's heading, so no h3 comes before the page's h2 (Pax, Phase 5 ruling d).
  const Sub = headingLevel === 'h1' ? 'h2' : 'h3'

  // Start once, when the section is on screen.
  useEffect(() => {
    const quiet = typeof window.matchMedia === 'function' && window.matchMedia(REDUCED).matches
    setReduced(quiet)
    if (quiet) { setLit(LEARN_TILES.length); return }
    const el = root.current
    if (!el || typeof IntersectionObserver === 'undefined') { setStarted(true); return }
    const watch = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setStarted(true); watch.disconnect() }
    }, { threshold: 0.25 })
    watch.observe(el)
    return () => watch.disconnect()
  }, [])

  // Light the tiles in order, at the moment each begins to rise.
  useEffect(() => {
    if (!started || reduced) return
    setLit(0)
    const timers = LEARN_TILES.map((_, i) => setTimeout(() => setLit(i + 1), tileDelayMs(i)))
    return () => timers.forEach(clearTimeout)
  }, [started, reduced, run])

  const playing = started && !reduced

  return (
    <section ref={root} id={id} className={s.section} aria-label={`${LEARN_WORDS.eyebrow}: ${LEARN_WORDS.headline} ${LEARN_WORDS.free}`}>
      {/* Without a script nothing would ever light, so the finished picture is shown. */}
      <noscript>
        <style>{`.${s.tile},.${s.finale}{opacity:1;transform:none}.${s.fill}{width:100%}.${s.replay}{display:none}`}</style>
      </noscript>
      <div key={run} className={`${s.stage} ${onGrid ? s.onGrid : ''} ${wide ? s.wide : ''} ${playing ? s.play : ''}`}>
        <p className={onGrid ? `${TYPE.eyebrow} text-etyme-muted [&_b]:text-etyme-action-press` : s.eyebrow}>{LEARN_WORDS.eyebrow} · <b>{eyebrowStrong}</b></p>
        {/* On the grid the headline is the grid's one heading scale; the locked words do not move. */}
        <Heading className={onGrid ? `${TYPE.heading} mb-2 text-balance` : s.title} style={onGrid ? SERIF : undefined} data-grid-heading={onGrid ? '' : undefined}>{LEARN_WORDS.headline} <span className={s.free}>{LEARN_WORDS.free}</span></Heading>
        {offerLine && <p data-offer-line="" className={`${TYPE.lead} mb-2`}>{offerLine}</p>}
        <p className={s.lede}>{LEARN_WORDS.lede}</p>

        <div className={s.track} aria-hidden="true"><div className={s.fill} /></div>

        <ol className={s.grid}>
          {LEARN_TILES.map((t, i) => (
            <li key={t.key} className={`${s.tile} ${i < lit ? s.on : ''}`}
              style={playing ? { animationDelay: `${tileDelayMs(i)}ms` } : undefined}>
              <div className={s.n}>{String(t.n).padStart(2, '0')}</div>
              <span className={s.ic}><TileGlyph name={t.key} /></span>
              <Sub className={s.tileName}>{t.name}</Sub>
              <p className={s.tileLine}>{t.line}</p>
              {/* The next step into the real course: the door picks the track, then opens that track's lesson for this topic. */}
              <a className={s.tileNext} href={tileDoorHref(t.key)} data-topic={t.key} aria-label={`${TILE_NEXT}: ${t.name}`}>{TILE_NEXT} →</a>
            </li>
          ))}
        </ol>

        <div className={s.finale} style={playing ? { animationDelay: `${finaleDelayMs()}ms` } : undefined}>
          <div className={s.badge}>
            <Sub className={s.done}>{LEARN_WORDS.finaleDoneTitle}</Sub>
            <p>{LEARN_WORDS.finaleDoneLine}</p>
          </div>
        </div>
      </div>

      <div className={s.controls} data-grid-cta={onGrid ? '' : undefined}>
        <a className={onGrid ? (plainCta ? `${CTA_LINK} text-etyme-action-press` : CTA_PRIMARY) : s.cta} href={cta.href}>{cta.label}</a>
        {started && (
          <button type="button" className={s.replay} onClick={() => { setLit(0); setRun((r) => r + 1) }}>
            {LEARN_WORDS.replay}
          </button>
        )}
      </div>
      {children}
    </section>
  )
}
