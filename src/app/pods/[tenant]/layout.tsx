import { notFound } from 'next/navigation'
import { pluginSiteTenant } from '@/lib/plugin-site'
import { CONTAINER, SECTION_Y } from '@/lib/public-site/grid'

/**
 * The Project teams micro-site of one firm (records 133, 134). Signed-in
 * seats only: every screen asks the plugin's own routes, which keep the
 * seat's permissions. A firm whose plugin is off reads as no firm at all.
 * Drawn on the one public grid (Item 0): header and page share its container.
 */
export default async function PodsSiteLayout({ children, params }: { children: React.ReactNode; params: Promise<{ tenant: string }> }) {
  const { tenant } = await params
  const t = await pluginSiteTenant('PODS', tenant)
  if (!t) notFound()
  return (
    <div className="min-h-screen bg-etyme-canvas text-etyme-ink">
      <header className="border-b border-etyme-rule">
        <div data-grid-container="" className={`${CONTAINER} flex flex-wrap items-center gap-3 py-4`}>
          <span className="font-serif text-[17px] font-semibold">{t.name}</span>
          <span className="text-sm text-etyme-muted">Project teams</span>
          <a href="/dashboard" className="ml-auto text-sm text-etyme-action-press underline">Back to your dashboard</a>
        </div>
      </header>
      <main data-public-section="pods" className={SECTION_Y}>
        <div data-grid-container="" className={CONTAINER}>{children}</div>
      </main>
    </div>
  )
}
