import { firmAddress, jobPostings, ldJson } from '@/lib/public-site/job-posting'
import type { BoardJob } from '@/lib/public-site/board'

/**
 * The job-posting data a search engine reads from a firm's page (legacy
 * parity B12): one block per real opening on the board, drawn on the
 * server so it is in the page a crawler is handed.
 *
 * It draws nothing a person sees. What each block may say, and which
 * jobs get none, is lib/public-site/job-posting's; this file only
 * writes the blocks, through `ldJson`, which is what keeps a typed
 * title from ending the tag it sits in.
 */
const PLATFORM_HOST = process.env.NEXT_PUBLIC_PLATFORM_HOST ?? 'etyme.com'

export function JobPostingData({ site }: { site: { name: string; slug: string; board: BoardJob[] } }) {
  const postings = jobPostings(site.board, site, firmAddress(site.slug, PLATFORM_HOST))
  return (
    <>
      {postings.map((p) => (
        <script
          key={p.identifier.value}
          type="application/ld+json"
          data-job-posting={p.identifier.value}
          dangerouslySetInnerHTML={{ __html: ldJson(p) }}
        />
      ))}
    </>
  )
}
