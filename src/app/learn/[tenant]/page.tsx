import { TYPE, SERIF } from '@/lib/public-site/grid'
import { OPENING_CARDS, NOT_LIVE_YET, OPENING_QUESTION, routeFor } from '@/lib/training/courses/opening'
import { VERSION } from '@/lib/training/courses/index'

/** The opening screen: one question, four large cards. The answer routes; there is no catalog. */
export default async function LearnOpening({ params }: { params: Promise<{ tenant: string }> }) {
  const { tenant } = await params
  return (
    <section>
      <p className="text-sm tabular-nums text-etyme-muted">{VERSION}</p>
      <h1 data-grid-heading="" className={`${TYPE.heading} mt-1 mb-6`} style={SERIF}>{OPENING_QUESTION}</h1>
      <div className="grid gap-4 sm:grid-cols-2">
        {OPENING_CARDS.map((c) => (
          <a key={c.track} className="learn-card" href={routeFor(tenant, c.track)!}>
            <span className="block text-xl font-semibold">{c.label}</span>
            <span className="block mt-1.5 text-etyme-muted">{c.line}</span>
            {!c.live && <span className="block mt-1.5 text-sm font-semibold text-etyme-attention">{NOT_LIVE_YET}</span>}
          </a>
        ))}
      </div>
    </section>
  )
}
