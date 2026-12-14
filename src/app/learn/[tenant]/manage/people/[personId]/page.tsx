import { notFound } from 'next/navigation'
import { learnTenant } from '@/lib/training/learn-read'
import { ManageTabs } from '../../../../_components/manage/manage-tabs'
import { CandidateTraining } from '../../../../_components/core/candidate-training'

/**
 * One person's training on the firm's record (Pax, 2026-12-12, pieces 1 to
 * 3). Her profile, her bench card and a job's match link here through the
 * Training door (record 134: the core links, the learning site draws). The
 * seat's own permissions are asked by /api/training/people, not by this page.
 */
export default async function PersonTraining({ params, searchParams }: { params: Promise<{ tenant: string; personId: string }>; searchParams: Promise<{ job?: string }> }) {
  const { tenant, personId } = await params
  const { job } = await searchParams
  const t = await learnTenant(tenant)
  if (!t) notFound()
  return (
    <>
      <ManageTabs tenant={t.slug} here="courses" />
      <div className="page-head mb-6"><h1>Training record</h1></div>
      <CandidateTraining personId={personId} job={typeof job === 'string' ? job : null} />
    </>
  )
}
