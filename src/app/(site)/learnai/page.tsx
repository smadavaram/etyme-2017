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
import { LearnDirectory } from '@/lib/public-site/learn-directory-view'
import { directoryCourses, lessonCount } from '@/lib/public-site/learn-directory'
import { lessonSignInHref } from '@/lib/one-login'
import { getSessionEmail } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { hasLearnConsent } from '@/lib/public-site/learnai-consent'
import { DoorForm } from './door-form'
import { topicOf } from '@/lib/public-site/tile-lessons'
import s from './door.module.css'
import { LearnReviews } from '@/lib/public-site/learn-reviews'
import { SiteHeader, SiteFooter } from '@/lib/public-site/frame'
import { PublicSection } from '@/lib/public-site/public-section'
import { FOUNDER_COURSE, SECTIONS, SECTION_TITLE } from '@/lib/training/founder-workbook'
import { FOUNDER_TRACK } from '@/lib/training/courses/founder'

const FOUNDER_LESSON_COUNT = lessonCount(FOUNDER_TRACK)

export const metadata: Metadata = {
  title: 'Learn AI courses',
  description: 'Free courses: workbook lessons, projects a person grades, a completion on your record.',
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
  const email = await getSessionEmail().catch(() => null)
  const signedIn = !!email
  // A signed-in Etyme user is asked once, on a card, to continue into LearnAI on her own record; never a second sign-in (decision 137).
  const person = email ? await prisma.person.findFirst({ where: { primaryEmail: email }, select: { id: true, name: true, primaryEmail: true } }).catch(() => null) : null
  const me = person ? { name: person.name, email: person.primaryEmail, consented: await hasLearnConsent(person.id).catch(() => false) } : null
  const courses = directoryCourses(course(), FOUNDER_TRACK)
  // Every start link: straight in for a signed-in learner, else sign-in first and back to the course.
  const startHref: Record<string, string> = {}
  for (const c of courses) {
    for (const p of c.paths.length ? c.paths : [{ key: c.key, startPath: c.startPath }]) {
      startHref[p.key] = signedIn ? p.startPath : lessonSignInHref(COURSE_TENANT_SLUG, p.startPath)
    }
  }
  return (
    <div className="min-h-screen bg-etyme-canvas">
      {/* On the one public grid (Item 0, 2026-12-03): the shared header and footer, and every band a public section. */}
      <SiteHeader />
      <main className={s.page}>
        <PublicSection id="course" tone="canvas" bare>
          {/* The course directory (Sharath, 2026-12-07), in the approved prototype's layout; real courses only. The offer line keeps the owner's exact words. */}
          <LearnDirectory courses={courses} startHref={startHref} signedIn={signedIn} offerLine={OFFER_LINE} me={me} />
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
        {entry && <p className={s.p}><a className={s.link} href={`${entry.base.replace(/\/$/, '')}/founder`}>See the {FOUNDER_LESSON_COUNT} lessons</a></p>}
        <p className={s.p}><a className={s.link} href="/login?next=/dashboard/founder">Sign in to start the workbook</a></p>
      </details>
      {/* A pointer to the email form links straight to it (tester P-002): the form sits under "What are you?". */}
      <p className={s.small}>To be written to, <a className={s.link} href="#what-are-you">choose what you are and leave your email</a>. The box you tick says: “{CONSENT_LINE}”</p>
    </div>
  )
}
