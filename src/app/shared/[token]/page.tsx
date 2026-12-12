'use client'

import { useEffect, useState } from 'react'
import { readJson } from '@/lib/read-response'
import { TokenPageFrame } from '@/lib/public-site/token-page-frame'
import { plainDate } from '@/lib/plain-date'
import { certificationSays, experienceSays, type ClientProfile } from '@/lib/candidate-to-client'

/**
 * The page a private link opens, for someone with no account: a lawyer
 * reading the papers a firm shared, or (duet package 2) a client off
 * Etyme reading a candidate's profile. `/api/shared/:token` records the
 * open on the person's own record before it answers.
 */

interface Shared {
  profile: ClientProfile | null
  from: string
  purpose: string
  about: string | null
  expiresAt: string
  documents: { id: string; label: string; href: string }[]
  notice: string
}

function Section({ title, lines }: { title: string; lines: string[] }) {
  if (lines.length === 0) return null
  return (
    <section className="mt-6">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-etyme-muted">{title}</h2>
      <ul className="mt-2 space-y-1">
        {lines.map((l, i) => <li key={i}>{l}</li>)}
      </ul>
    </section>
  )
}

export default function SharedPage({ params }: { params: { token: string } }) {
  const { token } = params
  const [shared, setShared] = useState<Shared | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    fetch(`/api/shared/${token}`)
      .then((res) => readJson(res))
      .then((body) => { if (live) setShared(body.data) })
      .catch((e: Error) => { if (live) setError(e.message) })
    return () => { live = false }
  }, [token])

  if (error) return <TokenPageFrame heading="This link is not usable" lead={error} />
  if (!shared) return <TokenPageFrame heading="Loading…" />

  const p = shared.profile
  return (
    <TokenPageFrame
      heading={p ? p.name : shared.purpose}
      lead={`From ${shared.from}. This link works until ${plainDate(shared.expiresAt)}.`}
    >
      {p && (
        <div data-shared="profile">
          {p.title && <p className="text-lg">{p.title}</p>}
          <Section title="Skills" lines={p.skills.length > 0 ? [p.skills.join(', ')] : []} />
          <Section title="Experience" lines={p.experience.map(experienceSays)} />
          <Section title="Education" lines={p.education} />
          <Section title="Certifications" lines={p.certifications.map(certificationSays)} />
        </div>
      )}
      {shared.documents.length > 0 && (
        <section className="mt-6" data-shared="documents">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-etyme-muted">Documents</h2>
          <ul className="mt-2 space-y-1">
            {shared.documents.map((d) => <li key={d.id}><a className="underline" href={d.href}>{d.label}</a></li>)}
          </ul>
        </section>
      )}
      <p className="mt-8 text-sm text-etyme-muted">{shared.notice}</p>
    </TokenPageFrame>
  )
}
