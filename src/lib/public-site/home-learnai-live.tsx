import { learnTenant } from '@/lib/training/learn-read'
import { OPENING_CARDS } from '@/lib/training/courses/opening'
import { courseEntryHref } from '@/lib/plugin-host'
import { appUrl } from '@/lib/app-url'
import { COURSE_TENANT_SLUG } from './course-door-page'
import { HomeLearnAI } from './home-learnai'

/**
 * The home page's LearnAI section, with the answers linked into the live
 * course where the course site is on (read the way /learnai reads it).
 * A failed read links every answer to the door instead. Server only.
 */
export async function LiveHomeLearnAI() {
  const site = await learnTenant(COURSE_TENANT_SLUG).catch(() => null)
  const entry = site
    ? { base: courseEntryHref(appUrl(), process.env.NEXT_PUBLIC_PLATFORM_HOST ?? 'etyme.com'), live: OPENING_CARDS.filter((c) => c.live).map((c) => c.track as string) }
    : null
  return <HomeLearnAI entry={entry} />
}
