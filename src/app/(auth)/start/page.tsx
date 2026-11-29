import { notFound, redirect } from 'next/navigation'
import { getSessionEmail } from '@/lib/api-context'
import { oldStartTarget } from './target'

export const dynamic = 'force-dynamic'

/** Old /start links, signed in only (record 140). Signed out: not found. */
export default async function OldStart({ searchParams }: { searchParams: Record<string, string | string[] | undefined> }) {
  const email = await getSessionEmail().catch(() => null)
  const to = oldStartTarget(!!email, searchParams)
  if (!to) notFound()
  redirect(to)
}
