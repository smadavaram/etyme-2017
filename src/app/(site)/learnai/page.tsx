import type { Metadata } from 'next'
import { OFFER_LINE, COMPLETION_WORDS, NEXT_STEP_WORDS, COURSE_TENANT_SLUG, WHAT_ARE_YOU_HREF, CONSENT_LINE, OUTCOME_WORDS, HIGHER_LEVEL_OUTCOMES } from '@/lib/public-site/course-door-page'
import { course } from '@/lib/training/courses/index'
import {
  syllabusOf, hasHigherLevels, trackFigures, levelFigures, courseFigures, SYLLABUS_WORDS, SYLLABUS_PATH, SYLLABUS_FILE,
} from '@/lib/public-site/syllabus'
import { learnTenant } from '@/lib/training/learn-read'
import { OPENING_CARDS } from '@/lib/training/courses/opening'
import { courseEntryHref } from '@/lib/plugin-host'
import { appUrl } from '@/lib/app-url'
import { LearnSection } from '@/lib/public-site/learn-section'
import { DoorForm } from './door-form'
import { topicOf } from '@/lib/public-site/tile-lessons'
import s from './door.module.css'
import { LearnReviews } from '@/lib/public-site/learn-reviews'
import { SiteHeader, SiteFooter } from '@/lib/public-site/frame'
import { PublicSection } from '@/lib/public-site/public-section'
import { FOUNDER_COURSE, SECTIONS, SECTION_TITLE } from '@/lib/training/founder-workbook'

export const metadata: Metadata = {
  title: 'AI from Zero in 3 Hours. Free.',
  description: 'A free course that starts from zero. Tell us who you are and start where it fits you.',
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

/** `?topic=` is the Learn AI tile a visitor came from; an unknown value is ignored. */
export default async function FreeTrainingDoor({ searchParams }: { searchParams?: Record<string, string | string[] | undefined> }) {
  const entry = await courseEntry()
  const topic = topicOf(searchParams?.topic)
  return (
    <div className="min-h-screen bg-etyme-canvas">
      {/* On the one public grid (Item 0, 2026-12-03): the shared header and footer, and every band a public section. */}
      <SiteHeader />
      <main className={s.page}>
        <PublicSection id="course" tone="canvas" bare>
          {/* The offer line slot: OFFER_LINE, held for the owner's exact words. */}
          <LearnSection onGrid offerLine={OFFER_LINE} headingLevel="h1" cta={{ label: 'Choose what you are', href: WHAT_ARE_YOU_HREF }} />
        </PublicSection>
        <PublicSection id="syllabus" tone="surface">
          <Syllabus entry={entry} />
        </PublicSection>
        <PublicSection id="what-are-you" tone="canvas">
          <DoorForm entry={entry} topic={topic} />
        </PublicSection>
        <PublicSection id="completion" tone="surface" heading={COMPLETION_WORDS.heading} lead={COMPLETION_WORDS.lead}
          links={[COMPLETION_WORDS.next]}>
          <ul className={s.list}>{COMPLETION_WORDS.points.map((p) => <li key={p}>{p}</li>)}</ul>
        </PublicSection>
        <LearnReviews />
        <PublicSection id="next-step" tone="canvas" heading={NEXT_STEP_WORDS.heading} lead={NEXT_STEP_WORDS.lead}
          links={[NEXT_STEP_WORDS.link, NEXT_STEP_WORDS.owner.link]} note={NEXT_STEP_WORDS.owner.line} />
      </main>
      <SiteFooter />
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
            <p className={s.p}><a className={s.link} href={`${entry.base.replace(/\/$/, '')}/${t.key}`}>{W.startTrack}</a></p>
          )}
          <p className={s.label}>{W.goodAt}</p>
          <ul className={s.list}>{t.goodAt.map((g) => <li key={g}>{g}</li>)}</ul>
          {/* The higher levels teach running agents, not chatting (item 23); said only where the track has them. */}
          {hasHigherLevels(t) && (<>
            <p className={s.label}>{OUTCOME_WORDS.higherLevels}</p>
            <ul className={s.list}>{HIGHER_LEVEL_OUTCOMES.map((o) => <li key={o.line}>{o.line}</li>)}</ul>
          </>)}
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
      {/* Decision 171: the founder course, listed beside the AI tracks. Public listing; taking it needs sign-in. */}
      <details id="founder-course" className={s.track}>
        <summary>
          <span className={s.answerName}>{FOUNDER_COURSE.title}</span>
          <span className={s.answerLine}>Free · {SECTIONS.length} workbook sections</span>
        </summary>
        <p className={s.p}>{FOUNDER_COURSE.line}</p>
        <ol className={s.list}>{SECTIONS.map((k) => <li key={k}>{SECTION_TITLE[k]}</li>)}</ol>
        <p className={s.p}><a className={s.link} href="/login?next=/dashboard/founder">Sign in to start the workbook</a></p>
      </details>
      {/* A pointer to the email form links straight to it (tester P-002): the form sits under "What are you?". */}
      <p className={s.small}>To be written to, <a className={s.link} href="#what-are-you">choose what you are and leave your email</a>. The box you tick says: “{CONSENT_LINE}”</p>
    </div>
  )
}
