import { TYPE, SERIF, CTA_ROW } from '@/lib/public-site/grid'
import { notFound } from 'next/navigation'
import { trackOf, lessonsOf, VERSION } from '@/lib/training/courses/index'
import { FIRST_LEVEL_HEADING, HIGHER_LEVELS_HEADING, HIGHER_GOOD_AT } from '@/lib/training/courses/outcomes'
import { OPENING_CARDS, NOT_LIVE_YET, trackIsOpen } from '@/lib/training/courses/opening'
import { FOUNDER_TRACK } from '@/lib/training/courses/founder'
import { cookies } from 'next/headers'
import { LEARNER_COOKIE, freePlaces } from '@/lib/public-site/course-door'
import { learnerFrom, learnersSoFar } from '@/lib/public-site/course-door-read'
import { StartTrack } from '../../_components/start-track'
import { TrackProgress } from '../../_components/track-progress'
import { lookOf } from '@/lib/training/courses/lesson-ui'
import { Curriculum } from '../../_components/curriculum'

/** Who holds a place is read on every visit. */
export const dynamic = 'force-dynamic'

/** A track's own page: what you will be good at, and the first lesson. */
export default async function TrackPage({ params }: { params: Promise<{ tenant: string; track: string }> }) {
  const { tenant, track } = await params
  // The founder course (decision 171): its own header, no AI outcomes, no email door; lessons need sign-in.
  if (track === FOUNDER_TRACK.key) return <FounderCoursePage tenant={tenant} />
  const card = OPENING_CARDS.find((c) => c.track === track)
  if (!card) notFound()
  const t = trackIsOpen(track) ? trackOf(track) : null
  if (!t) {
    return (
      <section>
        <h1 data-grid-heading="" className={`${TYPE.heading} mb-2`} style={SERIF}>{card.label}</h1>
        <p className="text-etyme-muted">{NOT_LIVE_YET}. This track is not open yet.</p>
        <div data-grid-cta="" className={CTA_ROW}><a className="underline" href={`/learn/${tenant}`}>Back to the question</a></div>
      </section>
    )
  }
  const lessons = lessonsOf(t)
  const first = lessons[0]
  // Starting asks for an email first (decision 158): a browser that holds a place goes straight on.
  const holder = !!(await learnerFrom((await cookies()).get(LEARNER_COOKIE)?.value))
  const places = freePlaces(await learnersSoFar())
  return (
    <section data-track-page={t.key} data-look={lookOf(t)}>
      <p className="text-sm tabular-nums text-etyme-muted" data-furniture="version">{VERSION}</p>
      <h1 data-grid-heading="" className={`${TYPE.heading} mt-1 mb-4`} style={SERIF}>{t.title}</h1>
      <TrackProgress tenant={tenant} track={t.key} lessonKeys={lessons.map((l) => l.lesson.key)} />
      <h2 className="text-lg font-semibold mt-4 mb-2" data-furniture="good-at">{FIRST_LEVEL_HEADING}</h2>
      <ul className="list-disc pl-5 space-y-1">{t.goodAt.map((g) => <li key={g}>{g}</li>)}</ul>
      <h2 className="text-lg font-semibold mt-4 mb-2" data-higher-levels data-furniture="higher">{HIGHER_LEVELS_HEADING}</h2>
      <ul className="list-disc pl-5 space-y-1">{HIGHER_GOOD_AT.map((o) => <li key={o.line}>{o.line}</li>)}</ul>
      {first && (
        <div data-grid-cta="" className={CTA_ROW} data-furniture="start">
          <StartTrack tenant={tenant} track={t.key} lessonKeys={lessons.map((l) => l.lesson.key)} holder={holder}
            placesLeft={places.left} kid={t.key === 'kids'} />
        </div>
      )}
      <Curriculum tenant={tenant} track={t} />
    </section>
  )
}

/** The founder course's public page: what you will be good at, the whole course with lengths, and sign in to start. */
function FounderCoursePage({ tenant }: { tenant: string }) {
  const t = FOUNDER_TRACK
  const first = lessonsOf(t)[0]
  return (
    <section data-track-page={t.key} data-founder-course>
      <p className="text-sm tabular-nums text-etyme-muted" data-furniture="version">{VERSION}</p>
      <h1 data-grid-heading="" className={`${TYPE.heading} mt-1 mb-2`} style={SERIF}>{t.title}</h1>
      <p className="text-etyme-muted">Free. A workbook in one sitting; your agency portal set up the same night.</p>
      <h2 className="text-lg font-semibold mt-4 mb-2" data-furniture="good-at">{FIRST_LEVEL_HEADING}</h2>
      <ul className="list-disc pl-5 space-y-1">{t.goodAt.map((g) => <li key={g}>{g}</li>)}</ul>
      {first && (
        <div data-grid-cta="" className={CTA_ROW} data-furniture="start">
          {/* Pax, 2026-12-15: lessons open signed out, so the start asks for no account; the workbook link says sign-in only keeps the work. */}
          <a className="btn-primary inline-flex items-center" href={`/learn/${tenant}/${t.key}/${first.lesson.key}`}>Start the first lesson</a>
          <a className="underline" href={`/login?from=${encodeURIComponent(tenant)}&next=${encodeURIComponent('/dashboard/founder')}`}>Sign in to keep your workbook</a>
        </div>
      )}
      <Curriculum tenant={tenant} track={t} />
    </section>
  )
}
