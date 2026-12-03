import { NextResponse } from 'next/server'
import { walkDoorToLesson } from '@/lib/public-site/door-to-lesson'
import { courseEntryHref } from '@/lib/plugin-host'
import { appUrl } from '@/lib/app-url'

export const dynamic = 'force-dynamic'

/**
 * GET /api/market/course-door/check — can a signed-out stranger get from
 * the /learnai door to the first lesson of every live track, and from
 * every Learn AI tile to that topic's lesson on every live track? Public, no
 * sign-in, GET requests only, no cookie forwarded, nothing written and no
 * personal data read. A failed step answers 503 with its sentence, so a
 * watcher reading the status code alone still sees it.
 */
export async function GET(request: Request) {
  const origin = new URL(request.url).origin
  const base = courseEntryHref(appUrl(), process.env.NEXT_PUBLIC_PLATFORM_HOST ?? 'etyme.com')
  const walk = await walkDoorToLesson(async (url) => {
    const r = await fetch(url, { cache: 'no-store', redirect: 'follow', signal: AbortSignal.timeout(8000) })
    return { status: r.status, text: await r.text() }
  }, origin, base, { tiles: true })
  return NextResponse.json({ data: walk }, { status: walk.ok ? 200 : 503 })
}
