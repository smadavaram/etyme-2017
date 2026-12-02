import type { Metadata } from 'next'
import Link from 'next/link'
import { COURSE_TENANT_SLUG, WHAT_ARE_YOU_HREF } from '@/lib/public-site/course-door-page'
import { learnTenant } from '@/lib/training/learn-read'
import { OPENING_CARDS } from '@/lib/training/courses/opening'
import { courseEntryHref } from '@/lib/plugin-host'
import { appUrl } from '@/lib/app-url'
import { LearnSection } from '@/lib/public-site/learn-section'
import { DoorForm } from './door-form'
import s from './door.module.css'

export const metadata: Metadata = {
  title: 'AI from Zero in 3 Hours. Free.',
  description: 'A free course that starts from zero. Tell us who you are and start where it fits you.',
}

/** The course site's switch is read on every visit, so the Owner's yes opens the door at once. */
export const dynamic = 'force-dynamic'

/**
 * Where the answers lead, or null while the course tenant's learning site
 * is off: then /learn/... reads as not found, so the door offers the email
 * alone and says why, rather than linking into a dead end.
 */
async function courseEntry(): Promise<{ base: string; live: string[] } | null> {
  const site = await learnTenant(COURSE_TENANT_SLUG).catch(() => null)
  if (!site) return null
  return {
    base: courseEntryHref(appUrl(), process.env.NEXT_PUBLIC_PLATFORM_HOST ?? 'etyme.com'),
    live: OPENING_CARDS.filter((c) => c.live).map((c) => c.track),
  }
}

export default async function FreeTrainingDoor() {
  const entry = await courseEntry()
  return (
    <div className={s.page}>
      <header className={s.top}>
        <Link href="/" className={s.brand}>Etyme</Link>
      </header>
      <main>
        <div className={s.hero}>
          <LearnSection headingLevel="h1" cta={{ label: 'Choose what you are', href: WHAT_ARE_YOU_HREF }} />
        </div>
        <section id="what-are-you" className={s.section}>
          <DoorForm entry={entry} />
        </section>
      </main>
      <footer className={s.foot}>
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
        <Link href="/contact">Contact</Link>
      </footer>
    </div>
  )
}
