import { MODULES, PAIR_LABELS, LINE_LABELS, type ModulePage } from './modules'
import { OPEN_DEMO } from './skeleton-words'
import { SiteHeader } from './frame'
import { DemoLink } from './demo-link'
import { CategoryLine, LiveDemo, PhoneButton, SignUpBand, SkeletonFooter, PRIMARY_BUTTON, FOCUS } from './skeleton'
import { PublicSection } from './public-section'
import { TYPE } from './grid'

/**
 * The four step pages, each telling the story the same way (founder,
 * 2026-10-15, "build it" on the menu told as a story):
 *
 *   #top       the category line, the home page's own, then "Step n of
 *              4 · Name" in sentence case, not capitals, so the step
 *              pages and the home page read as one site (2026-10-20),
 *              one promise, one line under it,
 *              and on a phone the button under that (2026-10-19)
 *   #pair      "Today" beside "With Etyme"
 *   #demo      the panel that shows the product working, opened at this
 *              step, and the button that seats the reader at this step's
 *              own screen in the full demo
 *   #lines     what you do, who is involved, what happens next
 *   Previous and Next, so the four read as one story
 *   #sign-up   the home page's band, then the security line and the footer
 *
 * The words are data (`./modules`), so the guards in `lib/positioning`
 * read them, and one test counts every page against its word ceiling.
 * The party doors keep the home page's shape (`./sub-page`).
 */
/**
 * The step's one button: under the lede on a phone (`PhoneButton`), in the
 * panel's footer from md up, one shown at each width.
 */
function StepButton({ m }: { m: ModulePage }) {
  return <DemoLink target={m.demo} label={OPEN_DEMO} className={PRIMARY_BUTTON} />
}

export function ModulePageView({ m }: { m: ModulePage }) {
  return (
    <div className="min-h-screen [overflow-x:clip] bg-etyme-canvas">
      <SiteHeader />

      <main>
        {/* ── Which step, the promise, and one line (on the one grid, Item 0, 2026-12-03) ── */}
        <PublicSection
          id="top"
          tone="surface"
          level={1}
          above={
            <>
              <CategoryLine className="mb-1" />
              <p className="mb-2 text-[13px] font-medium text-etyme-muted">{m.eyebrow}</p>
            </>
          }
          heading={m.headline}
          lead={m.lede}
        >
          <PhoneButton className="mt-6"><StepButton m={m} /></PhoneButton>
        </PublicSection>

        <PublicSection id="product" tone="canvas" bare>

        {/* ── Today, and with Etyme ── */}
        <section id="pair" aria-label={`${PAIR_LABELS.today} and ${PAIR_LABELS.withEtyme}`} className="mb-8 grid gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-etyme-rule bg-etyme-attention-wash px-[18px] py-4">
            <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-etyme-attention">{PAIR_LABELS.today}</p>
            <p className="text-[15px] leading-snug text-etyme-ink">{m.today}</p>
          </div>
          <div className="rounded-xl border border-etyme-rule bg-etyme-verified-wash px-[18px] py-4">
            <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-etyme-verified">{PAIR_LABELS.withEtyme}</p>
            <p className="text-[15px] leading-snug text-etyme-ink">{m.withEtyme}</p>
          </div>
        </section>

        {/* ── The product, working, at this step ── */}
        <LiveDemo step={m.step} label={m.label} phoneButton={false}>
          <StepButton m={m} />
        </LiveDemo>

        {/* ── What you do, who is involved, what happens next ── */}
        <dl id="lines" className={`mt-6 ${TYPE.measure} border-t border-etyme-rule`}>
          {LINE_LABELS.map((label, i) => (
            <div key={label} className="flex flex-col gap-0.5 border-b border-etyme-rule py-[11px] sm:flex-row sm:gap-3.5">
              <dt className="min-w-[132px] text-[15px] font-semibold text-etyme-ink">{label}</dt>
              <dd className="text-[15px] leading-snug text-etyme-ink">{m.lines[i]}</dd>
            </div>
          ))}
        </dl>

        {/* ── Previous and Next ── */}
        <nav aria-label="Steps" data-prev-next="bottom" className="mt-6 flex justify-between gap-4 text-[14px]">
          <a href={m.prev.href} rel="prev" className={`tap rounded-sm text-etyme-action-press underline-offset-4 hover:underline ${FOCUS}`}>
            <span aria-hidden="true">← </span>{m.prev.t}
          </a>
          <a href={m.next.href} rel="next" className={`tap justify-end rounded-sm text-right text-etyme-action-press underline-offset-4 hover:underline ${FOCUS}`}>
            {m.next.t}<span aria-hidden="true"> →</span>
          </a>
        </nav>
        </PublicSection>

        {/* The band closes on the one security line. */}
        <SignUpBand tone="surface" />
      </main>

      <SkeletonFooter />
    </div>
  )
}

/**
 * What a route file under `app/(site)` needs, so each one is three lines:
 *
 *     import { modulePage } from '@/lib/public-site/module-page'
 *     const { Page, metadata } = modulePage('/requisitions')
 *     export { metadata }
 *     export default Page
 */
export function modulePage(route: string) {
  const m = MODULES.find((x) => x.route === route)
  if (!m) throw new Error(`No step page is registered at ${route}`)
  return {
    metadata: { title: m.title, description: m.lede },
    Page: function Page() {
      return <ModulePageView m={m} />
    },
  }
}
