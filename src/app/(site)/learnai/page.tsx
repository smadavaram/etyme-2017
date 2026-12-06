import type { Metadata } from 'next'
import Link from 'next/link'
import { COURSE_TENANT_SLUG, WHAT_ARE_YOU_HREF, CONSENT_LINE } from '@/lib/public-site/course-door-page'
import { course } from '@/lib/training/courses/index'
import {
  syllabusOf, trackFigures, levelFigures, courseFigures, SYLLABUS_WORDS, SYLLABUS_PATH, SYLLABUS_FILE,
} from '@/lib/public-site/syllabus'
import { learnTenant } from '@/lib/training/learn-read'
import { OPENING_CARDS } from '@/lib/training/courses/opening'
import { courseEntryHref } from '@/lib/plugin-host'
import { appUrl } from '@/lib/app-url'
import { LearnSection } from '@/lib/public-site/learn-section'
import { MarketShelf } from '@/lib/public-site/market-shelf'
import { MarketPublish } from '@/lib/public-site/market-publish'
import { marketShelf } from '@/lib/public-site/market-shelf-read'
import { MARKET } from '@/lib/public-site/market-words'
import { DoorForm } from './door-form'
import s from './door.module.css'

export const metadata: Metadata = {
  title: 'AI trainings, free and paid',
  description: 'AI trainings from companies on Etyme, and AI from Zero in 3 Hours, the free course that starts from zero.',
}

/** The course site's switch is read on every visit, so the Owner's yes opens the door at once. */
export const dynamic = 'force-dynamic'

/**
 * Where the answers lead, or null while the course tenant's learning site
 * is off: then /learn/... reads as not found, so the door offers the email
 * alone and says why, rather than linking into a dead end.
 */
async function courseEntry(): Promise<{ base: string; live: string[] } | null> {
  const site = await learnTenant(COURSE_TENANT_SLUG).catch(() => null)
  if (!site) return null
  return {
    base: courseEntryHref(appUrl(), process.env.NEXT_PUBLIC_PLATFORM_HOST ?? 'etyme.com'),
    live: OPENING_CARDS.filter((c) => c.live).map((c) => c.track),
  }
}

/**
 * The AI training marketplace (record 152). Its own heading and the shelf
 * first; the free course is the shelf's first card and the section under
 * it, and both lead to the one way in, "What are you?", straight after it.
 * Then how a company publishes its own training, and the whole syllabus
 * last, for whoever wants every chapter.
 */
export default async function FreeTrainingDoor() {
  const [entry, cards] = await Promise.all([courseEntry(), marketShelf()])
  return (
    <div className={s.page}>
      <header className={s.top}>
        <div className={s.topRow}>
          <Link href="/" className={s.brand}>Etyme</Link>
          <a href="#publish" className={s.topLink}>{MARKET.publishLink}</a>
        </div>
      </header>
      <main>
        <section className={s.section} aria-labelledby="market-heading">
          <p className={s.eyebrow}>{MARKET.eyebrow}</p>
          <h1 id="market-heading" className={s.h1}>{MARKET.heading}</h1>
          <p className={s.lede}>{MARKET.lede}</p>
          <MarketShelf cards={cards} />
        </section>
        <div className={s.hero}>
          <LearnSection cta={{ label: 'Choose what you are', href: WHAT_ARE_YOU_HREF }} />
        </div>
        <section id="what-are-you" className={s.section}>
          <DoorForm entry={entry} />
        </section>
        <section id="publish" className={s.section}>
          <MarketPublish />
        </section>
        <section id="syllabus" className={s.section} aria-labelledby="syllabus-heading">
          <Syllabus entry={entry} />
        </section>
      </main>
      <footer className={s.foot}>
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
        <Link href="/contact">Contact</Link>
      </footer>
    </div>
  )
}

/**
 * The whole syllabus, read from the course data (`syllabusOf`): every track,
 * level, chapter and project, each figure counted, never typed. A track the
 * door may open links to its own page, drawn on the server so the
 * door-to-lesson check can follow it. Under it, the words a visitor ticks
 * to be written to, said before she reaches the box.
 */
function Syllabus({ entry }: { entry: { base: string; live: string[] } | null }) {
  const syl = syllabusOf(course())
  const W = SYLLABUS_WORDS
  return (
    <div className={s.syllabus}>
      <h2 id="syllabus-heading" className={s.h3}>{W.heading}</h2>
      <p className={s.small}>{courseFigures(syl)}. {W.each} Version: {syl.version}.</p>
      <p className={s.p}><a className={s.link} href={SYLLABUS_PATH} download={SYLLABUS_FILE}>{W.download}</a></p>
      {syl.tracks.map((t) => (
        <details key={t.key} className={s.track}>
          <summary>
            <span className={s.answerName}>{t.title}</span>
            <span className={s.answerLine}>{trackFigures(t)}</span>
          </summary>
          {entry && entry.live.includes(t.key) && (
            <p className={s.p}><a className={s.link} href={`${entry.base.replace(/\/$/, '')}/${COURSE_TENANT_SLUG}/${t.key}`}>{W.startTrack}</a></p>
          )}
          <p className={s.label}>{W.goodAt}</p>
          <ul className={s.list}>{t.goodAt.map((g) => <li key={g}>{g}</li>)}</ul>
          {t.levels.map((lv) => (
            <div key={lv.title} className={s.level}>
              <h3 className={s.levelName}>{lv.title}</h3>
              <p className={s.small}>{levelFigures(lv)}</p>
              <ol className={s.list}>
                {lv.chapters.map((ch) => (
                  <li key={ch.n} value={ch.n}>{ch.title}</li>
                ))}
              </ol>
              <p className={s.p}>{W.project}: {lv.project.title}</p>
            </div>
          ))}
        </details>
      ))}
      <p className={s.small}>To be written to, leave your email below. The box you tick says: “{CONSENT_LINE}”</p>
    </div>
  )
}
