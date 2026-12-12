import { EtymeLogo } from '@/components/logo'
import { Analytics } from '@vercel/analytics/react'
import { HEADER, ADDRESS } from './nav'
import { HOME_NAV, START_FREE } from './home-page-words'
import { HeaderAccount } from './header-account'
import { HeaderMenuCloser } from './header-menu-closer'
import { FOOTER_LINKS } from './skeleton-words'
import { CloseBand } from './close-band'
import { CONTAINER } from './grid'

/**
 * The header and footer every page of the public site shares, the home
 * page included since 2026-09-27.
 *
 * ── The logo and Sign in. Decided by the founder, 2026-10-19 ──────────
 *
 * "Even the menu has very [little] value, it can be on the footer." The
 * header is two things at every width: the logo and Sign in, a 44-pixel
 * tap target. The menu icon of 2026-10-14 and the sheet behind it are
 * gone; the footer's one row carries the demo, the documentation, About
 * and the rest, and the four steps are the documentation's own spine.
 *
 * One exception, the home page alone (founder's brief, 2026-11-13): it
 * passes `button`, and its header carries Start free beside Sign in; and,
 * since his reference page the same day, `links`, four in-page links
 * drawn from 760 wide. Every other page passes neither and its header is
 * exactly as it was.
 *
 * SUPERSEDED IN PART by Sharath's ruling of 2026-12-02 (ruling 2, record
 * 152): every page's header also carries the Learn AI tab, at every
 * width, drawn as the in-page links are. Sign in stays the only button.
 *
 * Links are plain anchors on purpose: every page here is a
 * server-rendered document that works with JavaScript off.
 */

const LINK = 'text-etyme-muted underline-offset-2 transition-colors hover:text-etyme-ink hover:underline'

/** One focus ring for everything a reader can press in the frame. */
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-etyme-action/40'

/** The tap target for Sign in, the one thing on the right of the header: 44 pixels tall. */
const TAP = 'inline-flex h-11 items-center justify-center rounded-lg'
/** A link inside the phone Menu (decision 213): a 44-pixel row. */
const MENU_ITEM = 'flex h-11 items-center rounded-lg px-3 text-[15px] font-medium text-etyme-ink hover:bg-etyme-sunk'
/** A header tab: the in-page links and Learn AI, one treatment. */
const TAB = `${TAP} whitespace-nowrap px-2.5 text-sm font-medium text-etyme-muted transition-colors hover:text-etyme-ink ${FOCUS}`

/**
 * The header stays on screen as the page scrolls (2026-09-28). `sticky`
 * rather than `fixed`, so it keeps its own place in the flow, and it sets
 * the document's scroll padding to its own height — 69 pixels at every
 * width since 2026-10-14 (12 + 44 + 12, and the rule; unchanged when the
 * menu icon left on 2026-10-19, because Sign in holds the 44) — so an anchor lands
 * under it rather than behind it. A change to its padding or to `TAP`
 * changes the figure.
 */
/**
 * SUPERSEDED IN PART by decision 213 (2026-12-11, second header refinement):
 * one header, the full nav, identical on every public page. A page that
 * passes nothing draws the home page's header: the home sections (opened
 * from any page as /#…), Pricing, About, Learn AI, Sign in and Start free.
 */
export function SiteHeader({ button = START_FREE, links = HOME_NAV, here }: { button?: { t: string; href: string }; links?: readonly { t: string; href: string }[]; here?: string } = {}) {
  return (
    <header
      className="sticky top-0 z-40 border-b border-etyme-rule bg-etyme-canvas/95 backdrop-blur
                 [html:has(&)]:scroll-pt-[69px] lg:[html:has(&)]:scroll-pt-[69px]"
    >
      <nav aria-label="Main" className="mx-auto flex max-w-6xl items-center gap-x-1 px-4 py-3 max-[339px]:gap-x-0 max-[339px]:px-2 sm:gap-x-2 sm:px-6" data-grid-container="">
        <a href="/" aria-label="Etyme — home" className={`shrink-0 rounded-md ${FOCUS}`}>
          <EtymeLogo size="md" />
        </a>

        {/* Start free is drawn outlined here (decision 213): the header is on every page, and the
            one filled button in a viewport belongs to the page itself. */}
        {/* The home page's four in-page links (2026-11-13), from 760 wide
            only, then Learn AI (Sharath, 2026-12-02 ruling 2), drawn as one
            more tab on every page at every width, phones included,
            signed out and signed in. */}
        {/* From 760 wide the links sit in one row; on a phone they fold into the Menu below (decision 213). */}
        <div className="ml-auto flex items-center gap-x-1 max-[759px]:hidden" data-header-links="">
          {[...links, HEADER.pricing, HEADER.about, HEADER.learnAi].map((l) => (
            <a
              key={l.href}
              href={l.href}
              data-header-tab={l.href === HEADER.learnAi.href ? 'learnai' : undefined}
              className={TAB}
            >
              {l.t}
            </a>
          ))}
        </div>

        {/* On a phone: one Menu button holding the same links, a details element so it opens with JavaScript off. */}
        <details className="group relative ml-auto min-[760px]:hidden" data-header-menu="">
          <summary className={`${TAB} max-[339px]:px-1.5 cursor-pointer list-none [&::-webkit-details-marker]:hidden`} aria-label="Menu">Menu</summary>
          <div className="fixed inset-x-4 top-[72px] z-50 flex flex-col rounded-xl border border-etyme-rule bg-etyme-raised p-2 shadow-lift">
            {[...links, HEADER.pricing, HEADER.about, HEADER.learnAi].map((l) => (
              <a key={l.href} href={l.href} className={`${MENU_ITEM} ${FOCUS}`}>{l.t}</a>
            ))}
          </div>
        </details>
        <HeaderMenuCloser />

        <HeaderAccount focus={FOCUS}>
          {/* Decision 213: on /login the Sign in link is the page the reader is on, so it is marked current. */}
          <a
            href={HEADER.signIn.href}
            className={`${TAP} whitespace-nowrap px-3 max-[339px]:px-1.5 text-sm font-medium transition-colors
                       ${here === HEADER.signIn.href ? 'text-etyme-ink underline underline-offset-4' : 'text-etyme-muted hover:text-etyme-ink'} ${FOCUS}`}
            aria-current={here === HEADER.signIn.href ? 'page' : undefined}
          >
            {HEADER.signIn.t}
          </a>
          {button && (
            <a
              href={button.href}
              data-header-button=""
              className={`${TAP} ml-1 whitespace-nowrap border border-etyme-ink px-4 max-[339px]:px-2.5 text-sm font-semibold text-etyme-ink
                         transition-colors hover:bg-etyme-sunk ${FOCUS}`}
            >
              {button.t}
            </a>
          )}
        </HeaderAccount>
      </nav>
    </header>
  )
}

/**
 * The footer of every page in the frame: the documentation, the security
 * position, the legal pages, contact. The same one row the home page,
 * the product pages and the doors draw (`./skeleton`), since 2026-10-15.
 */
export function SiteFooter() {
  // The analytics and the one row (`FooterRow`, exported apart for pages that count no visits).
  return <HomeFooter links={FOOTER_LINKS} />
}

/**
 * A public page: the header, the page, the close, the footer.
 *
 * Every page drawn in the frame ends in the same ways forward — see it,
 * ask a person — since 2026-09-27 (the audit left them on 2026-10-14), so a reader
 * who arrives on a module page or a documentation page from a search
 * result has the same ladder as one who arrived on the home page. There
 * is no switch to leave it off: a page that should not end in it is not
 * a page of this site.
 */
export function SiteFrame({ children, closeBand = true }: { children: React.ReactNode; closeBand?: boolean }) {
  return (
    <div className="min-h-screen bg-etyme-canvas">
      <SiteHeader />
      <main>{children}</main>
      {closeBand && <CloseBand />}
      <SiteFooter />
    </div>
  )
}

/**
 * The footer of every public page, as the founder approved it on
 * 2026-10-14: one row of links — the five doors, the demo, the
 * documentation, About, security and the legal pages, and contact — then
 * where Etyme is. The client's sign-up is in the band above it.
 */
export function HomeFooter({ links }: { links: { t: string; href: string }[] }) {
  return (
    <>
      {/* Web Analytics, on the public pages only: every page that ends in this footer. The signed-in app never draws it. */}
      <Analytics />
      <FooterRow links={links} />
    </>
  )
}

/**
 * The footer's one row with no analytics: for pages that are not
 * marketing pages (the sign-in doors), which must not count visits.
 * SiteFooter is this row plus the analytics.
 */
export function FooterRow({ links = FOOTER_LINKS }: { links?: { t: string; href: string }[] } = {}) {
  return (
    <footer className="border-t border-etyme-rule">
      <div data-grid-container="" className={`${CONTAINER} py-8`}>
        {/* Each link is at least 24px tall to tap, and the address line is muted, not faint, to read at 4.5:1 (Pax, Phase 5 rulings b and c). */}
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px]">
          <span className="font-semibold text-etyme-ink">{'Etyme'}</span>
          {links.map((l) => (
            <a key={l.href} href={l.href} className={`${LINK} ${FOCUS} inline-flex min-h-6 items-center rounded-sm`}>{l.t}</a>
          ))}
        </nav>
        <p className="mt-6 font-mono text-[11px] text-etyme-muted">
          {`© ${new Date().getFullYear()} ${ADDRESS.company} · ${ADDRESS.street}, ${ADDRESS.city} · `}
          <a href={`mailto:${ADDRESS.email}`} className="inline-flex min-h-6 items-center hover:text-etyme-ink">{ADDRESS.email}</a>
        </p>
      </div>
    </footer>
  )
}
