import type { Metadata } from 'next'
import { THREE_HOUR_LABEL, ADVANCED_LABEL } from '@/lib/training/courses/duration'
import { viewCredential } from '@/lib/training/learn-read'
import { COMPLETION_PAGE_TITLE, ETYME_ISSUER, RECORDED_ON_ETYME, entryPath } from '@/lib/training/credential'
import { formatMonth } from '@/lib/format-date'
import { TYPE, SERIF, CTA_ROW } from '@/lib/public-site/grid'

/** A shared page is read by strangers and kept out of search engines: the learner chose who gets the link. */
export const metadata: Metadata = { title: COMPLETION_PAGE_TITLE, robots: { index: false, follow: false } }

/** Every look is a fresh read of the record and a row in the access log. */
export const dynamic = 'force-dynamic'

/**
 * One finished course, shown publicly only with the learner's own yes. The
 * id in the address is checked against the record on every read; a page
 * that is not shown, was taken down, is not complete or belongs to another
 * firm reads as one plain "not shown" page, the same for every reason, and
 * the look is logged before it goes out. Every shown look is logged too.
 */
export default async function CredentialPage({ params }: { params: Promise<{ tenant: string; id: string }> }) {
  const { tenant, id } = await params
  const r = await viewCredential(tenant, id)
  if (!r.ok) {
    return (
      <article data-not-shown>
        <h1 data-grid-heading="" className={`${TYPE.heading} mb-4`} style={SERIF}>Not shown</h1>
        <p>This page is not shown.</p>
      </article>
    )
  }
  const v = r.view
  return (
    <article>
      <h1 data-grid-heading="" className={`${TYPE.heading} mb-4`} style={SERIF}>{COMPLETION_PAGE_TITLE}</h1>
      <div className="learn-card" style={{ minHeight: 0 }}>
      {/* The course row's title already ends with its track (learn-db); the track is not said twice (learner-flow walk, 2026-12-07). */}
      <p className="text-lg" data-completion-title>{v.courseTitle}{v.trackTitle && !v.courseTitle.endsWith(` — ${v.trackTitle}`) && v.courseTitle !== v.trackTitle ? ` — ${v.trackTitle}` : ''}</p>
      <p><strong>{v.learnerName}</strong> finished this course.</p>
      {v.trackTitle !== 'Start Your AI Agency Tonight' && <p className="mt-1 text-sm text-etyme-muted" data-completion-scope>{THREE_HOUR_LABEL} (Beginner and Intermediate), and {ADVANCED_LABEL}.</p>}
      <dl className="mt-4 grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-y-1 text-sm">
        <dt className="text-etyme-muted">Issued by</dt><dd className="mb-2 sm:mb-0" data-issuer>{v.issuer}{v.issuer !== ETYME_ISSUER && <span className="block text-etyme-muted" data-recorded-on>{RECORDED_ON_ETYME}</span>}</dd>
        <dt className="text-etyme-muted">Completed</dt><dd className="mb-2 sm:mb-0">{formatMonth(v.completedAt)}</dd>
      </dl>
      {v.skills.length > 0 && (
        <div className="mt-4"><h2 className="text-lg font-semibold">What {v.learnerName} is now good at</h2><ul className="list-disc pl-5">{v.skills.map((g) => <li key={g}>{g}</li>)}</ul></div>
      )}
      <p className="mt-4 text-sm text-etyme-muted">This page is the record. It matches the completion recorded on Etyme, and {v.learnerName} chose to show it. {v.learnerName} can take it down at any time.</p>
      </div>
      <div data-grid-cta="" className={CTA_ROW}><a className="learn-run inline-block" href={entryPath(r.tenantSlug)}>What are you? Start the course</a></div>
    </article>
  )
}
