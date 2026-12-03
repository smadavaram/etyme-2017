import { TYPE, SERIF, CTA_ROW } from '@/lib/public-site/grid'
import { notFound } from 'next/navigation'
import { trackOf, lessonsOf, VERSION } from '@/lib/training/courses/index'
import { OPENING_CARDS, NOT_LIVE_YET, trackIsOpen } from '@/lib/training/courses/opening'

/** A track's own page: what you will be good at, and the first lesson. */
export default async function TrackPage({ params }: { params: Promise<{ tenant: string; track: string }> }) {
  const { tenant, track } = await params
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
  const first = lessonsOf(t)[0]
  return (
    <section>
      <p className="text-sm tabular-nums text-etyme-muted">{VERSION}</p>
      <h1 data-grid-heading="" className={`${TYPE.heading} mt-1 mb-4`} style={SERIF}>{t.title}</h1>
      <h2 className="text-lg font-semibold mb-2">What you will be good at</h2>
      <ul className="list-disc pl-5 space-y-1">{t.goodAt.map((g) => <li key={g}>{g}</li>)}</ul>
      {first && <div data-grid-cta="" className={CTA_ROW}><a className="learn-run inline-block" href={`/learn/${tenant}/${t.key}/${first.lesson.key}`}>Start the first lesson</a></div>}
    </section>
  )
}
