import type { Metadata, Viewport } from 'next'
import { SiteHeader } from '@/lib/public-site/frame'
import { SkeletonFooter } from '@/lib/public-site/skeleton'
import { homeSample } from '@/lib/public-site/home-sample'
import { HomeAsk, RoleLink } from '@/lib/public-site/home-ask'
import { LiveHomeLearnAI } from '@/lib/public-site/home-learnai-live'
import { PublicSection } from '@/lib/public-site/public-section'
import { ComplianceCheckForm } from '@/lib/public-site/compliance-check-form'
import { DOOR_SOON, DOOR_READY,
  HOME_TITLE, HOME_BADGE, HOME_NAV, START_FREE, HERO, ROLES, PAIN, ASK, GUARANTEE, CAPTURE, FEATURES, PRICE, START, SAMPLE_NOTE,
} from '@/lib/public-site/home-page-words'

/**
 * The front door, the owner-approved design of 2026-11-18
 * (`prototypes/homepage/approved-2026-11-18.html`), built in the repo's own
 * tokens and parts: badge and the locked line in the hero, a role per
 * card, Ask Etyme and the chat doors in one section (since 2026-12-02:
 * ask, answer, the same record in chat), the three guarantees on ink,
 * price beside what Etyme does not do, and the start panel.
 *
 * Every word is a constant in `lib/public-site/home-page-words`. The Ask
 * Etyme sample is Corvane Packaging, the demo company, labeled "Demo — not
 * a customer"; every figure is the seed's (`lib/public-site/home-sample`,
 * Sharath's order of 2026-12-02, "Bring back Corvane", record 152). No
 * real firm's count is on this page. Light only. The header is the shared one, with the kit logo at
 * 26px; the footer is the shared one (the 13 links and the © line), which
 * also carries the marketing pages' analytics. Every sign-up button opens
 * `/signup`.
 */
export const metadata: Metadata = { title: { absolute: HOME_TITLE } }
export const viewport: Viewport = { colorScheme: 'light' }
export const dynamic = 'force-dynamic'

const SAMPLE = homeSample()

const GELASIO = { fontFamily: 'var(--font-gelasio), Georgia, serif' } as const
const WRAP = 'mx-auto max-w-6xl px-4 sm:px-6'
const PRIMARY = 'inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full bg-etyme-action px-6 py-3 text-[16px] font-semibold text-white shadow-[0_6px_20px_rgba(82,40,255,.22)] hover:opacity-90'
const SECONDARY = 'inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full border border-etyme-rule px-6 py-3 text-[16px] font-semibold text-etyme-ink hover:border-etyme-ink'
const CARD = 'rounded-[18px] border border-etyme-rule bg-etyme-raised'

const ROLE_ICONS = [
  <path key="a" d="M20 6 9 17l-5-5" />,
  <g key="b"><path d="M22 2 11 13" /><path d="M22 2 15 22l-4-9-9-4Z" /></g>,
  <g key="c"><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></g>,
]
const DOOR_COLORS = ['bg-etyme-action', 'bg-etyme-verified', 'bg-etyme-ink']

export default function LandingPage() {
  return (
    <div className="min-h-screen overflow-x-hidden bg-etyme-canvas text-[17px] leading-[1.6] text-etyme-ink">
      <SiteHeader button={START_FREE} links={HOME_NAV} />

      <main id="top">
        {/* Hero */}
        <div className={WRAP}>
          <div className="pb-2 pt-10 text-left sm:pt-16 sm:text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-etyme-rule bg-etyme-raised px-3.5 py-1.5 text-[13.5px] font-semibold text-etyme-ink">
              <i aria-hidden="true" className="inline-block h-2 w-2 flex-none rounded-full bg-etyme-action" />{HOME_BADGE}
            </span>
            <h1 className="mx-auto mt-5 max-w-[880px] text-[40px] font-bold leading-[1.12] tracking-[-0.01em] sm:text-[clamp(40px,6.2vw,68px)]" style={GELASIO}>
              {HERO.line1} <em className="italic text-etyme-action-press">{HERO.line2}</em>
            </h1>
            <p className="mx-auto mt-5 max-w-[720px] text-[19px] leading-[1.65] text-etyme-ink/85">{HERO.sub}</p>
            <p className="mx-auto mt-4 max-w-[720px] rounded-xl border border-etyme-action/20 bg-etyme-action/10 px-[18px] py-3 text-left text-[16.5px] font-semibold sm:text-center">{HERO.offer}</p>
            <div className="mt-7 flex flex-wrap gap-3 sm:justify-center">
              <a href={START_FREE.href} className={`${PRIMARY} max-sm:flex-1`}>{START_FREE.t}</a>
              <a href="#desks" className={`${SECONDARY} max-sm:flex-1`}>{HERO.seeRole}</a>
            </div>
            <p className="mt-3.5 text-[14px] text-etyme-muted">{HERO.micro}</p>
            <div aria-label="What Etyme replaces" className={`mx-auto mt-11 grid max-w-[760px] overflow-hidden text-left sm:grid-cols-3 ${CARD}`}>
              {HERO.stats.map((s, i) => (
                <div key={s.b} className={`px-5 py-[18px] ${i > 0 ? 'border-t border-etyme-rule sm:border-l sm:border-t-0' : ''}`}>
                  <strong className="block text-[26px] font-semibold leading-[1.1]" style={GELASIO}>{s.b}</strong>
                  <span className="mt-1 block text-[13.5px] leading-[1.45] text-etyme-muted">{s.s}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Below the hero, every section is one block on the one public grid
            (Item 0, Pax's rulings of 2026-12-02; lib/public-site/grid): the
            hero's container, one padding, the hero's heading and CTA, one filled
            primary per section, and backgrounds that alternate brand tokens. */}
        <PublicSection id="desks" tone="surface" eyebrow={ROLES.kicker} heading={ROLES.heading} lead={ROLES.lead}
          links={[{ t: ROLES.cta, href: START_FREE.href }]} note={ROLES.ctaLine}>
          <div className="mt-8 grid gap-[18px] min-[860px]:grid-cols-3">
            {ROLES.cards.map((c, i) => (
              <article key={c.h} className={`flex flex-col px-6 py-6 ${CARD}`}>
                <div className="mb-3 flex items-center gap-3">
                  <div aria-hidden="true" className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-etyme-action/10 text-etyme-action-press">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{ROLE_ICONS[i]}</svg>
                  </div>
                  <h3 className="text-[21px] font-semibold" style={GELASIO}>{c.h}</h3>
                </div>
                <p className="flex-1 text-[16px] text-etyme-ink/85">{c.p}</p>
                <div><RoleLink label={ROLES.link} ask={c.ask} href={c.href} /></div>
              </article>
            ))}
          </div>
        </PublicSection>

        {/* The pain, in the buyer's words; the plain incumbent; the fix in one line (2026-12-04) */}
        <PublicSection id="pain" eyebrow={PAIN.kicker} heading={PAIN.heading} lead={PAIN.lead}
          links={[{ t: PAIN.cta, href: '#ask' }]}>
          <ul className="mt-8 grid gap-[18px] min-[760px]:grid-cols-3">
            {PAIN.today.map((t) => (
              <li key={t.b} className={`px-6 py-6 ${CARD}`}>
                <h3 className="text-[20px] font-semibold" style={GELASIO}>{t.b}</h3>
                <p className="mt-1 text-[16px] text-etyme-ink/85">{t.t}</p>
              </li>
            ))}
          </ul>
          <p data-pain-fix="" className="mt-8 max-w-[720px] text-[19px] font-semibold leading-[1.5]">{PAIN.fix}</p>
        </PublicSection>

        {/* Ask Etyme: the question, the answer, then the same record in chat */}
        <PublicSection id="ask" tone="surface" eyebrow={ASK.kicker} heading={ASK.heading} lead={ASK.lead}
          links={[{ t: ASK.cta, href: START_FREE.href }]} note={ASK.ctaLine}>
          <HomeAsk sample={SAMPLE} />
          {/* Then the same record where the firm already talks; a door not built, or built and not yet used, says so. */}
          <h3 className="mt-8 text-[21px] font-semibold" style={GELASIO}>{ASK.doorsHeading}</h3>
          <div className="mt-4 grid gap-[18px] min-[760px]:grid-cols-3">
            {ASK.doors.map((d, i) => (
              <div key={d.h} className={`flex items-center gap-3 p-6 ${CARD}`}>
                <div aria-hidden="true" className={`flex h-11 w-11 flex-none items-center justify-center rounded-xl text-[15px] font-bold text-white ${DOOR_COLORS[i]}`}>{d.mark}</div>
                <div className="min-w-0"><h4 className="text-[18px] font-bold">{d.h}{d.soon || d.ready ? <>{' '}<span className="ml-2 inline-block whitespace-nowrap align-middle rounded-full border border-etyme-rule px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-etyme-muted">{d.soon ? DOOR_SOON : DOOR_READY}</span></> : null}</h4><p className="mt-0.5 text-[14.5px] text-etyme-muted">{d.p}</p></div>
              </div>
            ))}
          </div>
          <p className="mt-6 max-w-[720px] text-[16.5px] text-etyme-ink/85">{ASK.doorsNote}</p>
        </PublicSection>

        {/* Proof: the demo company, labeled demo, its figures read from the seed; the guarantee; what Etyme does not do yet */}
        <PublicSection id="proof" tone="ink" eyebrow={GUARANTEE.kicker} heading={GUARANTEE.heading} lead={GUARANTEE.sub}
          links={[{ t: GUARANTEE.cta, href: START_FREE.href }]} note={GUARANTEE.ctaLine}>
          <div aria-label={SAMPLE.company} className="mt-8">
            <span className="inline-block rounded-full border border-etyme-canvas/40 px-2.5 py-0.5 text-[12px] font-semibold uppercase tracking-wide">{GUARANTEE.demoTag}</span>
            <p className="mt-3 text-[16px] text-etyme-canvas/85">{SAMPLE.company}</p>
            <dl className="mt-3 grid gap-4 sm:grid-cols-3">
              {[SAMPLE.proof.contractors, SAMPLE.proof.suppliers, ...(SAMPLE.proof.spend ? [SAMPLE.proof.spend] : [])].map((f) => (
                <div key={f} data-proof-figure=""><dt className="sr-only">{GUARANTEE.demoTag}</dt><dd className="text-[26px] font-semibold leading-[1.15]" style={GELASIO}>{f}</dd></div>
              ))}
            </dl>
          </div>
          <ol className="mt-8 grid">
            {GUARANTEE.items.map((t, i) => (
              <li key={t} className={`grid gap-1.5 py-6 sm:grid-cols-[64px_1fr] sm:gap-4 ${i > 0 ? 'border-t border-etyme-canvas/25' : ''}`}>
                <span className="text-[30px] leading-[1.1] text-etyme-canvas/75" style={GELASIO}>{`0${i + 1}`}</span>
                <p className="max-w-[680px] text-[18px] leading-[1.6]">{t}</p>
              </li>
            ))}
          </ol>
          <div className="mt-6 max-w-[720px] rounded-[18px] border border-etyme-canvas/25 px-6 py-6">
            <h3 className="mb-3 text-[20px] font-semibold" style={GELASIO}>{GUARANTEE.notHeading}</h3>
            <ul className="list-disc pl-5 text-[15.5px] text-etyme-canvas/85">
              {GUARANTEE.not.map((n) => <li key={n.b} className="my-2"><strong className="font-semibold text-etyme-canvas">{n.b}</strong> {n.t}</li>)}
            </ul>
          </div>
        </PublicSection>

        {/* The free compliance check, for a firm that will not start today (decision 156): secondary, no filled button */}
        <PublicSection id="compliance-check" tone="canvas" eyebrow={CAPTURE.kicker} heading={CAPTURE.heading} lead={CAPTURE.what}>
          <ComplianceCheckForm />
        </PublicSection>

        {/* LearnAI: the free course, framed for the firm owner too */}
        <LiveHomeLearnAI />

        {/* Price, word for word as ruled (decision 155), and what is in it */}
        <PublicSection id="price" heading={PRICE.heading} lead={PRICE.body}
          primary={{ t: PRICE.button, href: START_FREE.href }} links={[{ t: PRICE.rateCard.t, href: PRICE.rateCard.href }]}>
          <p className={`mt-8 max-w-[720px] ${CARD} px-6 py-6 text-[17px] leading-[1.7] text-etyme-ink/85`}>
            <strong className="font-semibold text-etyme-ink">{FEATURES.slice(0, 6)}</strong>{FEATURES.slice(6)}
          </p>
        </PublicSection>

        {/* Start */}
        <PublicSection id="start" tone="surface" heading={START.heading} lead={START.lead}
          primary={START_FREE} links={[{ t: START.talk, href: `mailto:${START.address}` }]}
          note={SAMPLE_NOTE}>
          <ul className="mt-6 max-w-[720px]">
            {START.points.map((p) => (
              <li key={p} className="flex items-start gap-3 py-2 text-[16px] text-etyme-ink/85"><b aria-hidden="true" className="flex-none text-etyme-action-press">✓</b><span>{p}</span></li>
            ))}
          </ul>
        </PublicSection>
      </main>

      <SkeletonFooter />
    </div>
  )
}
