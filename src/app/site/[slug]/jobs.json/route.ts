import { NextResponse } from 'next/server'
import { publicSite } from '@/lib/public-site'
import { appUrl } from '@/lib/app-url'
import { jobFeed } from '@/lib/public-site/board'

/**
 * GET /site/:slug/jobs.json — the firm's public jobs as a feed (parity B12).
 *
 * The same list the firm's page draws, from the same reader: only what the
 * firm marked public and open. A dark page, or a firm whose page shows no
 * job board, has no feed. Nobody signs in; nothing private is in it.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const site = await publicSite(slug)
  if (!site || !site.joinBench) return NextResponse.json({ error: 'This firm has no public job list.' }, { status: 404 })
  return NextResponse.json(jobFeed(site.board, site, appUrl()), { headers: { 'Cache-Control': 'public, max-age=300' } })
}
