import type { ReactNode } from 'react'
import { EtymeLogo } from '@/components/logo'
import { FooterRow } from './frame'
import { CONTAINER, SECTION_Y, TYPE, SERIF, CTA_PRIMARY, CTA_ROW } from './grid'

/**
 * The frame for a signed-out page reached by a one-time link (Item 0,
 * 2026-12-03): an answer, an application, a claim, a welcome, a reply, a
 * bench invitation, a packet, a second address. Every one is a letter's
 * page, read by one person, so it draws the logo, one section on the one
 * public grid, the heading on the grid's scale and at most one filled
 * action. No analytics: these are not marketing pages and the link in the
 * address is somebody's own.
 *
 * The page keeps its own form and its own words; it passes them as
 * children. `primary` is a plain link; a page whose one action is a form
 * button draws that button itself with `CTA_PRIMARY` and passes no primary.
 */
export function TokenPageFrame({
  heading,
  lead,
  primary,
  children,
}: {
  heading: string
  lead?: ReactNode
  primary?: { t: string; href: string }
  children?: ReactNode
}) {
  return (
    <div className="min-h-screen bg-etyme-canvas text-etyme-ink">
      <header className="border-b border-etyme-rule">
        <div data-grid-container="" className={`${CONTAINER} flex h-[69px] items-center`}>
          <a href="/" aria-label="Etyme — home" className="rounded-md">
            <EtymeLogo size="md" />
          </a>
        </div>
      </header>
      <main>
        <section data-public-section="token-page" className={SECTION_Y}>
          <div data-grid-container="" className={CONTAINER}>
            <div className={TYPE.measure}>
              <h1 data-grid-heading="" className={TYPE.heading} style={SERIF}>{heading}</h1>
              {lead && <p className={`${TYPE.lead} text-etyme-muted`}>{lead}</p>}
              {children && <div className="mt-7">{children}</div>}
            </div>
            {primary && (
              <div data-grid-cta="" className={CTA_ROW}>
                <a href={primary.href} className={CTA_PRIMARY}>{primary.t}</a>
              </div>
            )}
          </div>
        </section>
      </main>
      <FooterRow />
    </div>
  )
}
