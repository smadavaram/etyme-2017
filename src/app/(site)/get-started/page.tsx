import type { Metadata } from 'next'
import { SiteHeader, SiteFooter } from '@/lib/public-site/frame'
import { PublicSection } from '@/lib/public-site/public-section'
import { START_DOORS, START_WORDS } from '@/lib/public-site/start-doors'

export const metadata: Metadata = {
  title: 'Start where you sit',
  description: 'Start your agency, your supplier portal, or your resume portal on one shared record.',
}

const ICON: Record<string, string> = {
  agency: 'M4 20V9l8-5 8 5v11M9 20v-6h6v6',
  'vendor-portal': 'M4 6h16v12H4zM4 10h16M8 14h4',
  resume: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 20c.8-3.5 3.4-5.5 7-5.5s6.2 2 7 5.5',
}

// Decision 213: one filled pill for the page, the home page's own shape; each card's ask is a plain link.
const PRIMARY = 'inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full bg-etyme-action px-6 py-3 text-[16px] font-semibold text-white hover:opacity-90'
const LINK = 'inline-flex min-h-11 items-center font-semibold text-etyme-action-press underline underline-offset-4'

/** Decision 171: the three doors, drawn in the approved design (162). The home page's hero is untouched. */
export default function StartPage() {
  return (
    <div className="min-h-screen bg-etyme-canvas">
      <SiteHeader />
      <main>
        <PublicSection id="start" tone="canvas" heading={START_WORDS.heading} lead={START_WORDS.lead} level={1}>
          <ul className="mt-8 grid gap-4 md:grid-cols-3">
            {START_DOORS.map((d) => (
              <li key={d.key} data-door={d.key} className="flex flex-col rounded-[14px] border border-etyme-rule bg-etyme-raised p-5 shadow-sm">
                <span aria-hidden className="grid h-10 w-10 place-items-center rounded-[10px] bg-etyme-action-wash text-etyme-action">
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={ICON[d.key]} /></svg>
                </span>
                <p className="eyebrow mt-4">{d.who}</p>
                <h2 className="headline-serif mt-1 text-[22px] leading-tight text-etyme-ink">{d.title}</h2>
                <ol className="mt-3 flex-1 space-y-2 text-[14.5px] text-etyme-ink">
                  {d.steps.map((st, i) => (
                    <li key={st} className="flex gap-2.5">
                      <span aria-hidden className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-etyme-sunk font-mono text-[11px] text-etyme-ink">{i + 1}</span>
                      <span>{st}</span>
                    </li>
                  ))}
                </ol>
                <div className="mt-5 flex flex-col gap-2">
                  <a href={d.primary.href} aria-label={`${d.primary.t}: ${d.title}`} className={LINK}>{d.primary.t}</a>
                  {d.secondary && <a href={d.secondary.href} className="inline-flex min-h-11 items-center text-[13.5px] text-etyme-action-press underline-offset-2 hover:underline">{d.secondary.t}</a>}
                </div>
              </li>
            ))}
          </ul>
          <p data-free="" className="mt-8 text-center text-[16px] font-semibold text-etyme-ink">{START_WORDS.free}</p>
          <div className="mt-4 flex justify-center"><a href={START_WORDS.primary.href} data-primary className={PRIMARY}>{START_WORDS.primary.t}</a></div>
        </PublicSection>
      </main>
      <SiteFooter />
    </div>
  )
}
