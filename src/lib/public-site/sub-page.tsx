import type { ReactNode } from 'react'
import type { EmbedStep } from '@/lib/sample-seat'
import { TryDemo } from '@/components/try-demo'
import { HelpTip } from '@/components/help-tip'
import { SiteHeader } from './frame'
import { DemoLink } from './demo-link'
import type { DemoTarget, PersonTarget } from './flow'
import type { BandKind, BandWords } from './skeleton-words'
import type { StoryKey } from './story'
import { CategoryLine, LiveDemo, SignUpBand, SkeletonFooter, PRIMARY_BUTTON } from './skeleton'
import { PublicSection } from './public-section'
import { TYPE, type Tone } from './grid'

/**
 * One product page or party door, drawn in the home page's shape
 * (founder, 2026-10-14: "make sure even the sub pages and doors follow
 * the same structure"):
 *
 *   #top       the category line, the home page's own (2026-10-20), then
 *              a door's tabs where it has them (links, one address each),
 *              then the headline, and one line under it saying what the page is for
 *   #demo      the same live frame, opened at this page's step, the four
 *              chips under it, and one button that seats the reader at
 *              this page's own screen in the full demo
 *   #lines     at most three short lines: what you do here, who is
 *              involved, what happens next
 *   #sign-up   the home page's band; a door's filled button is its own sign-up,
 *              and its two lines are its own party's next act (2026-10-31)
 *   then the one security line and the footer
 *
 * No screenshot, no card grid, no day-one panels, no growth story, no
 * bands. The words are data (`./modules`, `./parties`), so the guards in
 * `lib/positioning` read them, and one test counts every page against
 * the hundred and fifty words the founder allowed.
 */

export interface SubPageProps {
  /** A door's tabs, each a link to its own address, the open one marked. Drawn on the server; no script. */
  tabs?: { label: string; list: { t: string; href: string; current: boolean }[] }
  /** The headline: a product page's question, or a door's statement. */
  question: string
  purpose: string
  step: EmbedStep
  caption?: string
  label?: string
  lines: readonly string[]
  /** A link at the end of the last line, to the top of the page that says the rest. */
  link?: { t: string; href: string }
  /** The button under the frame. */
  demo: { label: string; target: DemoTarget | PersonTarget } | { label: string; candidate: true }
  /** The band's filled button, where it is not the client's sign-up. */
  signUp?: { t: string; href: string }
  /** The band: a company's, or a person's own (the contractors' door). */
  band?: BandKind
  /** A door's own band words: its party's next act, never the client's (2026-10-31). */
  bandSays?: BandWords
  /** Which story the panel plays: Northbend Athletic's unless a page names another. */
  story?: StoryKey
  /**
   * A door's map, drawn under the hero and before the panel, where the
   * home page draws its own (founder, "Do it for all parties like those",
   * 2026-10-27; built 2026-10-28). Drawn by the caller, so this view stays
   * the same one column for every page.
   */
  map?: { node: ReactNode; under: string; why?: string }
}

function DemoButton({ demo }: { demo: SubPageProps['demo'] }) {
  if ('candidate' in demo) return <TryDemo side="CANDIDATE" label={demo.label} className={PRIMARY_BUTTON} />
  return <DemoLink target={demo.target} label={demo.label} className={PRIMARY_BUTTON} />
}

const TAB = 'rounded-full border px-3 py-1.5 text-[14px] leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-etyme-action/40 focus-visible:ring-offset-2'

export function SubPageView({ tabs, question, purpose, step, caption, label, lines, link, demo, signUp, band, bandSays, story, map }: SubPageProps) {
  const shown = lines.slice(0, 3)
  // On the one grid (Item 0, 2026-12-03): every band is a public section, and they
  // alternate surface and canvas from the title down whether or not a map is drawn.
  const tones: Tone[] = map ? ['surface', 'canvas', 'surface', 'canvas'] : ['surface', 'canvas', 'surface']
  const [topTone, ...rest] = tones
  const mapTone = map ? rest.shift()! : undefined
  const [productTone, bandTone] = rest
  return (
    <div className="min-h-screen [overflow-x:clip] bg-etyme-canvas">
      <SiteHeader />

      <main>
        {/* ── The question, and what this page is for ── */}
        <PublicSection
          id="top"
          tone={topTone}
          level={1}
          above={
            <>
              {/* The category first, above the tabs, as on the home page (2026-10-20). */}
              <CategoryLine className={tabs ? 'mb-3' : 'mb-2'} />
              {tabs && (
                <nav aria-label={tabs.label} className="mb-6 flex flex-wrap gap-2">
                  {tabs.list.map((t) => (
                    <a
                      key={t.href}
                      href={t.href}
                      aria-current={t.current ? 'page' : undefined}
                      className={`${TAB} ${t.current ? 'border-etyme-ink bg-etyme-ink text-etyme-canvas' : 'border-etyme-rule bg-etyme-raised text-etyme-ink hover:bg-etyme-sunk'}`}
                    >
                      {t.t}
                    </a>
                  ))}
                </nav>
              )}
            </>
          }
          heading={question}
          lead={purpose}
        />

        {/* ── A door's map: its own party's book, read from its own roles, labeled demo ── */}
        {map && mapTone && (
          <PublicSection id="map" tone={mapTone}>
            <div aria-label="One record, read from each role">
              {map.node}
              <p className="mt-3 flex items-start gap-1.5 text-[15px] leading-snug text-etyme-muted"><span>{map.under}</span>{map.why && <HelpTip label="How these figures are worked out">{map.why}</HelpTip>}</p>
            </div>
          </PublicSection>
        )}

        {/* ── The product, live and read-only, at this page's step, then at most three lines ── */}
        <PublicSection id="product" tone={productTone} bare>
          <LiveDemo step={step} caption={caption} label={label} story={story}>
            <DemoButton demo={demo} />
          </LiveDemo>

          <ul id="lines" className={`mt-8 ${TYPE.measure} space-y-2 border-l-2 border-etyme-rule pl-4`}>
            {shown.map((l, i) => (
              <li key={l} className="text-[16px] leading-snug text-etyme-ink">
                {l}
                {link && i === shown.length - 1 && (
                  <>
                    {' '}
                    <a href={link.href} className="tap font-medium text-etyme-action-press underline-offset-4 hover:underline">{link.t}</a>
                  </>
                )}
              </li>
            ))}
          </ul>
        </PublicSection>

        {/* The band closes on the one security line. */}
        <SignUpBand primary={signUp} band={band} says={bandSays} tone={bandTone} />
      </main>

      <SkeletonFooter />
    </div>
  )
}
