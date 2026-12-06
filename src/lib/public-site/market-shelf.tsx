'use client'

import { useMemo, useState } from 'react'
import { MARKET, type MarketCard } from './market-words'
import s from './market-shelf.module.css'

/**
 * The shelf on /learnai (record 152): a search box, one chip per topic the
 * shelf actually holds, and the cards. Everything a card says was read on
 * the server; this file only filters what it was given. The free course is
 * always the first card and always shown, so the one way in is never
 * filtered away.
 */
export function MarketShelf({ cards }: { cards: MarketCard[] }) {
  const [q, setQ] = useState('')
  const [topic, setTopic] = useState<string>(MARKET.all)

  const topics = useMemo(() => {
    const seen: string[] = []
    for (const c of cards) if (!c.flagship && !seen.includes(c.topic)) seen.push(c.topic)
    return [MARKET.all, MARKET.free, ...seen]
  }, [cards])

  const shown = cards.filter((c) => {
    if (c.flagship) return true
    const inTopic = topic === MARKET.all || (topic === MARKET.free ? c.free : c.topic === topic)
    const needle = q.trim().toLowerCase()
    const inQuery = !needle || `${c.title} ${c.line} ${c.by} ${c.topic}`.toLowerCase().includes(needle)
    return inTopic && inQuery
  })
  const others = shown.filter((c) => !c.flagship)

  return (
    <div className={s.shelf}>
      <label className={s.search}>
        <span className={s.hidden}>{MARKET.searchLabel}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true" className={s.glass}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
        <input id="market-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={MARKET.searchHint} className={s.input} />
      </label>
      <div className={s.chips} role="group" aria-label={MARKET.topicsLabel}>
        {topics.map((t) => (
          <button key={t} type="button" aria-pressed={t === topic} className={s.chip} onClick={() => setTopic(t)}>{t}</button>
        ))}
      </div>

      <div className={s.head}>
        <h2 className={s.h2}>{MARKET.shelfHeading}</h2>
        <p className={s.count}>{MARKET.shown(shown.length)}</p>
      </div>
      <ul className={s.grid}>
        {shown.map((c, i) => (
          <li key={c.key} className={`${s.card} ${c.flagship ? s.flag : ''}`}>
            <a href={c.href} className={s.cardLink}>
              <div className={`${s.thumb} ${c.flagship ? s.tFlag : s[`t${i % 5}` as 't0']}`}>
                <span className={`${s.badge} ${c.free ? s.badgeFree : ''}`}>{c.free ? MARKET.free : c.price}</span>
                <span className={s.big}>{c.title}</span>
              </div>
              <div className={s.body}>
                <p className={s.by}>{MARKET.by} {c.by} · {c.topic}</p>
                {c.line && <p className={s.line}>{c.line}</p>}
                <p className={s.meta}>
                  {c.learners != null && <span>{MARKET.learners(c.learners)}</span>}
                  {c.hours != null && <span>{MARKET.hours(c.hours)}</span>}
                  <span className={`${s.price} ${c.free ? s.priceFree : ''}`}>{c.price}</span>
                </p>
                <span className={s.go}>{c.flagship ? MARKET.flagshipGo : MARKET.see} →</span>
              </div>
            </a>
          </li>
        ))}
      </ul>
      {others.length === 0 && (q || topic !== MARKET.all) && <p className={s.empty}>{MARKET.empty}</p>}
      {cards.length === 1 && <p className={s.empty}>{MARKET.firstOnShelf} <a href="#publish">{MARKET.publishLink}</a>.</p>}
    </div>
  )
}
