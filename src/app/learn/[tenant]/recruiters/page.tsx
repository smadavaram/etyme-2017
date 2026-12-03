import { TYPE, SERIF, CTA_ROW } from '@/lib/public-site/grid'
import { RECRUITER_WORDS as W, RECRUITER_TRACK_KEY } from '@/lib/training/recruiter-landing'

/** The recruiter's landing (course QA item 25): what a completion shows, and how to send the course to a candidate. */
export default async function RecruitersPage({ params }: { params: Promise<{ tenant: string }> }) {
  const { tenant } = await params
  const list = (xs: readonly string[]) => <ul className="list-disc pl-5 space-y-1">{xs.map((x) => <li key={x}>{x}</li>)}</ul>
  return (
    <section data-recruiter-landing>
      <h1 data-grid-heading="" className={`${TYPE.heading} mb-2`} style={SERIF}>{W.heading}</h1>
      <p className="mb-4">{W.lead}</p>
      <h2 className="text-lg font-semibold mb-2">{W.showsHeading}</h2>
      {list(W.shows)}
      <h2 className="text-lg font-semibold mt-4 mb-2">{W.notShowsHeading}</h2>
      {list(W.notShows)}
      <h2 className="text-lg font-semibold mt-4 mb-2">{W.sendHeading}</h2>
      {list(W.send)}
      <div data-grid-cta="" className={CTA_ROW}>
        <a className="learn-run inline-block" href={`/learn/${tenant}/${RECRUITER_TRACK_KEY}`}>{W.start}</a>
      </div>
      <p className="text-sm text-etyme-muted mt-2">{W.startNote}</p>
    </section>
  )
}
