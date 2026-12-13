import { NextRequest, NextResponse } from 'next/server'
import { publicSite } from '@/lib/public-site'
import { appUrl } from '@/lib/app-url'
import { reportingErrors } from '@/lib/alerts'
import { JOB_FEED_TYPE, firmAddress, jobFeed, jobFeedUrl } from '@/lib/public-site/job-posting'

/**
 * GET /api/site/:slug/jobs
 *
 * A firm's public jobs as a feed (legacy parity B12): the jobs its page
 * shows, for a job site or a reader that would rather follow the feed
 * than open the page. Each real opening carries the same job-posting
 * data the page gives a search engine.
 *
 * No authentication, because the page it mirrors has none. It reads the
 * page's own reader and nothing else, so it can say only what the page
 * says: jobs carrying the firm's public flag, with no rate and no
 * person. It says less than the page in one way: a client the page may
 * name is never named here (lib/public-site/job-posting).
 *
 * A firm with no page is the same nothing here as there: 404, and no
 * word on whether the firm exists.
 *
 * A read that throws is written down for staff before the 500 leaves
 * (`reportingErrors`), since nobody signed in is here to say it broke.
 */
const PLATFORM_HOST = process.env.NEXT_PUBLIC_PLATFORM_HOST ?? 'etyme.com'

export const GET = reportingErrors('Public job feed', async (
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) => {
  const { slug } = await params
  const site = await publicSite(slug)

  if (!site) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'No company at that address.' } },
      { status: 404 }
    )
  }

  const feed = jobFeed(site, firmAddress(site.slug, PLATFORM_HOST), jobFeedUrl(appUrl(), site.slug))
  return new NextResponse(JSON.stringify(feed), {
    status: 200,
    headers: { 'content-type': `${JOB_FEED_TYPE}; charset=utf-8`, 'cache-control': 'public, max-age=300' },
  })
})
