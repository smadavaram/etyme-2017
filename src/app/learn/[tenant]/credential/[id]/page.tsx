import type { Metadata } from 'next'
import { viewCredential } from '@/lib/training/learn-read'
import { COMPLETION_PAGE_TITLE, entryPath } from '@/lib/training/credential'
import { formatMonth } from '@/lib/format-date'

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
      <article className="learn-card" style={{ minHeight: 0 }} data-not-shown>
        <h1 className="text-2xl my-2" style={{ fontFamily: "'Iowan Old Style', Palatino, Georgia, serif" }}>Not shown</h1>
        <p>This page is not shown.</p>
      </article>
    )
  }
  const v = r.view
  return (
    <article className="learn-card" style={{ minHeight: 0 }}>
      <h1 className="text-2xl my-2" style={{ fontFamily: "'Iowan Old Style', Palatino, Georgia, serif" }}>{COMPLETION_PAGE_TITLE}</h1>
      <p className="text-lg">{v.courseTitle}{v.trackTitle ? ` — ${v.trackTitle}` : ''}</p>
      <p><strong>{v.learnerName}</strong> finished this course.</p>
      <dl className="mt-4 grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-y-1 text-sm">
        <dt style={{ color: '#6B6862' }}>Issued by</dt><dd className="mb-2 sm:mb-0">{v.issuer}</dd>
        <dt style={{ color: '#6B6862' }}>Completed</dt><dd className="mb-2 sm:mb-0">{formatMonth(v.completedAt)}</dd>
      </dl>
      {v.skills.length > 0 && (
        <div className="mt-4"><h2 className="text-lg font-semibold">What {v.learnerName} is now good at</h2><ul className="list-disc pl-5">{v.skills.map((g) => <li key={g}>{g}</li>)}</ul></div>
      )}
      <p className="mt-4 text-sm" style={{ color: '#6B6862' }}>This page is the record. It matches the completion {v.issuer} holds, and {v.learnerName} chose to show it. {v.learnerName} can take it down at any time.</p>
      <p className="mt-4"><a className="learn-run inline-block" href={entryPath(r.tenantSlug)}>What are you? Start the course</a></p>
    </article>
  )
}
