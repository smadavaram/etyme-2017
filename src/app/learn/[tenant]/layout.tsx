import { notFound } from 'next/navigation'
import { learnTenant } from '@/lib/training/learn-read'
import { styleOf } from '@/lib/public-site/site-look'
import { VERSION } from '@/lib/training/courses/index'
import { VisitorNote } from '../_components/visitor-note'
import { CONTAINER, SECTION_Y } from '@/lib/public-site/grid'
import '../learn.css'

/**
 * The learning micro-site of one firm, in the firm's own saved branding.
 * Free and public. A firm whose plugin is off reads as no firm at all.
 * Drawn on the one public grid (Item 0): the header, the page and the
 * footer share the container and its left line. The firm's colors stay
 * its own (record 79: a template is a layout, never a look).
 */
export default async function LearnLayout({ children, params }: { children: React.ReactNode; params: Promise<{ tenant: string }> }) {
  const { tenant } = await params
  const t = await learnTenant(tenant)
  if (!t) notFound()
  const st = styleOf(t.look)
  const accent = st.accent ?? 'var(--violet)'
  return (
    <div className="learn-root" style={{ ...(st.page ?? {}), ['--learn-accent' as string]: accent }}>
      <header className="border-b border-etyme-rule">
        <div data-grid-container="" className={`${CONTAINER} flex items-center gap-3 py-4`}>
          {t.look.logoUrl && /* eslint-disable-next-line @next/next/no-img-element */ <img src={t.look.logoUrl} alt="" className="h-7 w-auto" />}
          <a href={`/learn/${t.slug}`} className="text-[17px] font-semibold" style={st.heading}>{t.name}</a>
          <a href={`/learn/${t.slug}/home`} className="ml-auto text-sm" style={{ color: accent }}>Your learning</a>
        </div>
      </header>
      <main data-public-section="learn" className={SECTION_Y}>
        <div data-grid-container="" className={CONTAINER}>{children}</div>
      </main>
      <footer className="border-t border-etyme-rule text-sm text-etyme-muted">
        <div data-grid-container="" className={`${CONTAINER} flex flex-wrap justify-between gap-3 py-6`}>
          <span>Free to take.<VisitorNote tenant={t.slug} /></span>
          <span className="tabular-nums">{VERSION}</span>
        </div>
      </footer>
    </div>
  )
}
