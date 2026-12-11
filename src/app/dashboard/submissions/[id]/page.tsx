'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import type { Route } from 'next'
import { useParams } from 'next/navigation'

import { readJson } from '@/lib/read-response'
import { LoadingState, ErrorState } from '@/components/ui'
import { DetailHead } from '@/components/ui/detail-head'
import { submissionStatusWord } from '../words'

/**
 * One submission, and the way to her one candidate profile.
 * Decision 211 addition 2 item 3: the business opens her profile from here.
 */

interface Data {
  id: string
  status: string
  person: { id: string; name: string }
  job: { id: string; title: string }
  from: string
  to: string
  profile: { href: string } | { says: string }
}

export default function SubmissionPage() {
  const { id } = useParams<{ id: string }>()
  const [data, setData] = useState<Data | null>(null)
  const [failed, setFailed] = useState<string | null>(null)

  useEffect(() => {
    fetch(`/api/submissions/${id}`)
      .then((r) => readJson(r))
      .then((j) => setData((j as { data: Data }).data))
      .catch((err: any) => setFailed(err.message ?? 'This submission could not be read.'))
  }, [id])

  if (failed) return <ErrorState says={failed} />
  if (!data) return <LoadingState />

  return (
    <div>
      <DetailHead
        from="/dashboard/submissions"
        back={{ href: '/dashboard/submissions', label: 'Submissions' }}
        title={`${data.person.name} · ${data.job.title}`}
        subtitle={`${data.from} → ${data.to}`}
        meta={<span className="chip chip--passive">{submissionStatusWord(data.status)}</span>}
        actions={'href' in data.profile ? (
          <Link href={data.profile.href as Route} className="px-3 py-1.5 rounded text-[13px] font-medium bg-etyme-action text-white hover:opacity-90">
            Open profile
          </Link>
        ) : undefined}
      >
        {'says' in data.profile && <p className="text-[13px] text-etyme-muted">{data.profile.says}</p>}
      </DetailHead>
      <p className="text-[13px]">
        <Link href={`/dashboard/interviews?submission=${data.id}` as Route} className="text-etyme-action-text underline">Interviews</Link>
      </p>
    </div>
  )
}
