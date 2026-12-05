import { notFound } from 'next/navigation'
import { learnTenant } from '@/lib/training/learn-read'
import { styleOf } from '@/lib/public-site/site-look'
import { VERSION } from '@/lib/training/courses/index'
import { VisitorNote } from '../_components/visitor-note'
import { CONTAINER, SECTION_Y } from '@/lib/public-site/grid'
import { SiteHeader, FooterRow } from '@/lib/public-site/frame'
import '../learn.css'

/**
 * The learning micro-site of one firm. Free and public. A firm whose
 * plugin is off reads as no firm at all.
 *
 * One chrome (decision 158, item 1): every learning page, from the track
 * page to the completion page and Manage, sits under this one layout, so
 * each draws the main site's logo, header and footer from the one shared
 * frame (`SiteHeader`, `FooterRow` in lib/public-site/frame). The footer is
 * the row without page analytics, because this is the firm's site and not
 * a marketing page.
 *
 * The firm's branding (record 79: a template is a layout, never a look)
 * lives in the band under the header: its logo, its name in its heading
 * font, and its accent on the links and progress inside the page. Etyme's
 * chrome frames the firm's site; it never repaints it.
 */
export default async function LearnLayout({ children, params }: { children: React.ReactNode; params: Promise<{ tenant: string }> }) {
  const { tenant } = await params
  const t = await learnTenant(tenant)
  if (!t) notFound()
  const st = styleOf(t.look)
  const accent = st.accent ?? 'var(--violet)'
  return (
    <div className="learn-root" style={{ ...(st.page ?? {}), ['--learn-accent' as string]: accent }}>
      <SiteHeader />
      <div className="learn-band" data-learn-band="">
        <div data-grid-container="" className={`${CONTAINER} flex items-center gap-3 py-3`}>
          {t.look.logoUrl && /* eslint-disable-next-line @next/next/no-img-element */ <img src={t.look.logoUrl} alt="" className="h-7 w-auto" />}
          <a href={`/learn/${t.slug}`} className="text-[17px] font-semibold" style={st.heading}>{t.name}</a>
          <a href={`/learn/${t.slug}/home`} className="ml-auto text-sm" style={{ color: accent }}>Your learning</a>
        </div>
      </div>
      <main data-public-section="learn" className={SECTION_Y}>
        <div data-grid-container="" className={CONTAINER}>{children}</div>
      </main>
      <div className="border-t border-etyme-rule text-sm text-etyme-muted">
        <div data-grid-container="" className={`${CONTAINER} flex flex-wrap justify-between gap-3 py-4`}>
          <span>Free to take.<VisitorNote tenant={t.slug} /></span>
          <span className="tabular-nums">{VERSION}</span>
        </div>
      </div>
      <FooterRow />
    </div>
  )
}
