import type { EmbedStep } from '@/lib/sample-seat'
import { StoryPanel } from './story-panel'
import { storyIndex, type StoryKey } from './story'
import { HomeFooter } from './frame'
import { TalkToAPerson } from './talk'
import { PublicSection } from './public-section'
import { CTA_PRIMARY, type Tone } from './grid'
import {
  CATEGORY, ON_SCREEN, DOORS, FOOTER_LINKS, BAND, CLIENT_SIGN_UP, SECURITY, bandWords,
  type BandKind, type BandWords,
} from './skeleton-words'

/**
 * The pieces every page that sells or explains the product draws: the
 * panel that shows the product working, the sign-up band with every party’s
 * door on one line, the one security line, and the one-row footer.
 *
 * ── Decided by the founder, 2026-10-14 ───────────────────────────────
 *
 * "Make sure even the sub pages and doors follow the same structure."
 * The home page was built first (6e7d6b9f2); the eight product pages and
 * the four party doors follow it, and this file is what they share, so
 * the band a reader meets on /timesheets is the band on the home page,
 * word for word, and cannot drift from it. Each page adds only its own
 * question, the line under it, the step its frame opens at and at most
 * three short lines (`./sub-page`).
 *
 * Every word drawn here is a constant in `./skeleton-words`, so the guard
 * that counts a page's words (`copyOfSkeleton` there) counts what is
 * drawn, and the data files can say a page's whole copy without
 * importing a component.
 */

export const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-etyme-action/40 focus-visible:ring-offset-2'
/** The one filled action: the grid's own pill (`./grid` CTA_PRIMARY, the hero's Start free), since Item 0, 2026-12-03. */
export const PRIMARY_BUTTON = `${CTA_PRIMARY} text-center ${FOCUS}`
const TEXT_LINK = `text-etyme-action-press underline-offset-4 hover:underline ${FOCUS} rounded-sm`

/**
 * The category, as the very first line of the hero on every page that
 * sells the product: the home page, the four step pages (above "Step 1 of
 * 4 · Job") and every door and tab (above the tabs). Sentence case, no
 * period, 13px and muted, one line at 375 (founder, 2026-10-19 on the home
 * page, and 2026-10-20 on every other selling page). One component and one
 * constant, so no page can say it differently.
 */
export function CategoryLine({ className = 'mb-2' }: { className?: string }) {
  return <p data-category-line="" className={`${className} text-[13px] font-medium text-etyme-muted`}>{CATEGORY}</p>
}

/**
 * The product shown working, opened at a step: the one compact panel
 * (`./story-panel`) every page that sells the product draws, since the
 * founder replaced the big live frame with it on 2026-10-14. The button
 * in its footer is the page's own (it counts its click, or seats the
 * reader at the right job in the full demo). Under it, the page's one
 * line about what its reader is looking at, and the label that says every
 * firm on it is a demo company. On a phone the button is drawn above the
 * panel instead (`PhoneButton`). The panel plays Northbend Athletic's
 * program manager unless the page names another story: the MSPs' door
 * plays Aptiva Workforce's seat in Cavanaugh Glassworks' program.
 */
export function LiveDemo({
  step, caption, label = ON_SCREEN, story, phoneButton = true, children,
}: { step?: EmbedStep; caption?: string; label?: string; story?: StoryKey; phoneButton?: boolean; children: React.ReactNode }) {
  return (
    <section id="demo" aria-label="The product shown working" className="scroll-mt-20">
      {phoneButton && <PhoneButton>{children}</PhoneButton>}
      <StoryPanel start={storyIndex(step)} story={story}>{children}</StoryPanel>
      {caption && <p className="mt-3 text-[15px] leading-snug text-etyme-ink">{caption}</p>}
      <p className={`${caption ? 'mt-1 text-etyme-muted' : 'mt-3 text-etyme-ink'} text-[15px] leading-snug`}>{label}</p>
    </section>
  )
}

/**
 * The page's button on a phone, full width, straight under the hero
 * (founder, 2026-10-19: no button above the fold on a phone). The same
 * button the panel's footer draws from md up; each copy is hidden at the
 * other's widths, so one is shown and one is in the tab order. `LiveDemo`
 * draws it above the panel, which on the home page and the doors is
 * straight under the hero; a step page, whose "Today" and "With Etyme"
 * sit between, draws it in its own hero and tells `LiveDemo` not to.
 */
export function PhoneButton({ children, className = 'mb-4' }: { children: React.ReactNode; className?: string }) {
  return <div data-phone-button="" className={`grid md:hidden [&_a]:w-full [&_a]:whitespace-normal ${className}`}>{children}</div>
}

/**
 * Sign-up, right under the product, with one button: Sign up. A party
 * door names its own sign-up; the contractors' door draws a person's band
 * (`BAND_FOR_SELF`) with the candidate's sign-up. The audit that stood
 * beside it left every page on 2026-10-14. On the home page "Talk to a
 * person" sits beside Sign up (`talk`, founder, 2026-10-27); the doors
 * keep the one button until their own drawings are built.
 *
 * A door says its own two lines (`says`, the second Tapin walk,
 * 2026-10-31): its party's next act, never the client's "Set up your
 * company". The home page passes none and keeps its band word for word.
 */
export function SignUpBand({ primary = CLIENT_SIGN_UP, band = 'COMPANY', says, talk = false, tone = 'surface' }: { primary?: { t: string; href: string }; band?: BandKind; says?: BandWords; talk?: boolean; tone?: Tone }) {
  const words = bandWords(band, says)
  // On the one grid (Item 0, 2026-12-03): a public section like any other, its heading on
  // the grid's scale, its one filled button the grid's pill, the security line closing it.
  return (
    <PublicSection
      id="sign-up"
      tone={tone}
      heading={words.heading}
      lead={words.line}
      actions={<><a href={primary.href} className={PRIMARY_BUTTON}>{primary.t}</a>{talk && <TalkToAPerson />}</>}
      after={<SecurityLine />}
    >
      <p className="mt-3 text-[15px] leading-snug text-etyme-muted">
        {BAND.doorsLead}{' '}
        {DOORS.map((d, i) => (
          <span key={d.href}>
            {i > 0 && <span aria-hidden="true"> · </span>}
            <a href={d.href} className={`${TEXT_LINK} inline-flex min-h-[24px] items-center`}>{d.t}</a>
          </span>
        ))}
      </p>
    </PublicSection>
  )
}

/** Security: one line and the link. */
export function SecurityLine() {
  return (
    <p id="security" className="mt-8 text-[15px] leading-snug text-etyme-muted">
      {SECURITY.line}{' '}
      <a href="/security" className={TEXT_LINK}>{SECURITY.link}</a>
      <span aria-hidden="true"> · </span>
      <a href="/docs" className={TEXT_LINK}>{SECURITY.docs}</a>
    </p>
  )
}

/** The one-row footer every page of this shape ends on. */
export function SkeletonFooter() {
  return <HomeFooter links={FOOTER_LINKS} />
}
