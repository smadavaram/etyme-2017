import { STEPS } from '@/lib/public-site/steps'
import { SiteHeader } from '@/lib/public-site/frame'
import { ADDRESS } from '@/lib/public-site/nav'
import { FOOTER_LINKS } from '@/lib/public-site/skeleton-words'
import { CONTAINER, SECTION_Y, TYPE, CTA_PRIMARY } from '@/lib/public-site/grid'

/**
 * The frame every door page shares — sign in, sign up, confirm, reset —
 * so the five read as one place.
 *
 * On the one public grid since 2026-12-03 (Item 0, Sharath's bar of
 * 2026-12-02: one strict grid on every public page). The site's own
 * header and footer, one section on the grid container with the same
 * padding as every public section, and the form as a card centered on
 * that container. The card's heading is on the grid's heading scale
 * (`doorHeading`) and its one filled button is the grid's pill
 * (`doorButton`). The card sits centered on the container, and its
 * title is never centered inside it (Pax, 2026-12-03): it starts on the
 * card's own left edge, the same edge as every field, in the grid's
 * heading scale. The card is marked `data-grid-card`, so the alignment
 * check measures every title and field inside it against that edge.
 *
 * Under the card, from desktop width, the category and the home page's
 * four steps in the home page's own words, read from the one list the
 * home page and the documentation draw (`lib/public-site/steps`), so a
 * door can never say "pay one matched invoice" while the home page says
 * "you pay what matched" (sign-up walk, round two, item 44).
 */
export const DOOR_STEPS: readonly string[] = STEPS.map((s) => s.home)

export function DoorFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-etyme-canvas">
      <SiteHeader />
      <main className="flex-1">
        <section data-public-section="door" className={`bg-etyme-canvas text-etyme-ink ${SECTION_Y}`}>
          <div data-grid-container="" className={CONTAINER}>
            <div className="mx-auto w-full min-w-0 max-w-md">
              <div data-door-card="" data-grid-card="" className="rounded-2xl border border-etyme-rule bg-etyme-raised p-6 sm:p-8">
                <div className="w-full min-w-0 max-w-md text-left">
                  {children}
                </div>
              </div>
              <div className="hidden lg:block mt-8 px-1">
                <p className="text-sm text-etyme-muted leading-relaxed">
                  Enterprise contingent workforce management. Every supplier&rsquo;s contractors on one record: jobs, timesheets, bills and time on site.
                </p>
                <ol className="mt-3 space-y-1.5 text-sm text-etyme-muted leading-relaxed">
                  {DOOR_STEPS.map((s, i) => (
                    <li key={s} className="flex gap-3">
                      <span className="tabular-nums text-etyme-faint">{i + 1}</span>
                      <span>{s}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </section>
      </main>
      <DoorFooter />
    </div>
  )
}

/**
 * The public footer's one row, drawn here without page analytics: a door
 * is not a marketing page, and analytics runs on marketing pages only
 * (CLAUDE.md, "The home page"; segment-pages.test.ts). The same links,
 * address and classes as the public row in `lib/public-site/frame`; that
 * row is not exported apart from its analytics, so it is written twice.
 */
function DoorFooter() {
  const link = 'inline-flex min-h-6 items-center rounded-sm text-etyme-muted underline-offset-2 transition-colors hover:text-etyme-ink hover:underline'
  return (
    <footer className="border-t border-etyme-rule">
      <div data-grid-container="" className={`${CONTAINER} py-8`}>
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px]">
          <span className="font-semibold text-etyme-ink">Etyme</span>
          {FOOTER_LINKS.map((l) => <a key={l.href} href={l.href} className={link}>{l.t}</a>)}
        </nav>
        <p className="mt-6 font-mono text-[11px] text-etyme-muted">
          {`\u00a9 ${new Date().getFullYear()} ${ADDRESS.company} \u00b7 ${ADDRESS.street}, ${ADDRESS.city} \u00b7 `}
          <a href={`mailto:${ADDRESS.email}`} className="inline-flex min-h-6 items-center hover:text-etyme-ink">{ADDRESS.email}</a>
        </p>
      </div>
    </footer>
  )
}

/**
 * A door page's title: the grid's heading scale, in the serif, on the
 * card's left edge with the fields. Never centered.
 */
export const doorHeading = `font-serif text-etyme-ink text-left ${TYPE.heading}`

export const doorField =
  'w-full px-3.5 py-2.5 rounded-lg border border-etyme-rule bg-etyme-raised text-sm text-etyme-ink ' +
  'placeholder:text-etyme-faint focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action transition-all'

// The grid's one filled pill (`CTA_PRIMARY`), full width. A transparent
// 1px border so a filled door and an outlined one stand the same height
// side by side (screen walk on df3074094: they differed by 2px).
export const doorButton =
  `w-full border border-transparent ${CTA_PRIMARY} transition-opacity disabled:opacity-50`

export function DoorLabel({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="block text-xs font-medium text-etyme-muted mb-1.5">
      {children}
    </label>
  )
}

/** A refusal, said in the route's own sentence. */
export function DoorError({ says }: { says: string | null }) {
  if (!says) return null
  return <p role="alert" className="text-sm text-etyme-attention">{says}</p>
}

/**
 * Every other button on a door page: an outline. One filled button a
 * screen (founder, 2026-11-12: "The blue became very very prominent").
 */
export const doorOutline =
  'w-full inline-flex min-h-11 items-center justify-center rounded-full border border-etyme-action px-6 py-3 ' +
  'text-[16px] font-semibold text-etyme-action-press hover:bg-etyme-canvas transition-colors disabled:opacity-50'

/** The line between the account buttons and the email: "or use your email". */
export function DoorDivider({ words }: { words: string }) {
  return (
    <div className="flex items-center gap-3 my-5">
      <div className="flex-1 h-px bg-etyme-rule" />
      <span className="text-xs text-etyme-muted">{words}</span>
      <div className="flex-1 h-px bg-etyme-rule" />
    </div>
  )
}

/**
 * The address a second screen is about, and Change, which goes back. A
 * long address wraps whole and is never cut: a phone cannot show a title
 * (sign-in walk fda, item 2).
 */
export function DoorWho({ email, onChange }: { email: string; onChange: () => void }) {
  return (
    <div data-door-who className="flex items-center justify-between gap-3 mb-5 rounded-lg border border-etyme-rule bg-etyme-canvas px-3.5 py-2.5">
      <span className="text-sm text-etyme-ink min-w-0 [overflow-wrap:anywhere]">{email}</span>
      <button type="button" onClick={onChange} className="text-sm text-etyme-action-press hover:underline shrink-0">Change</button>
    </div>
  )
}
