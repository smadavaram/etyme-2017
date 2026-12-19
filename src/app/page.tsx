import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { SiteHeader } from '@/lib/public-site/frame'
import { ProofVideo } from '@/lib/public-site/proof-video'
import { SkeletonFooter } from '@/lib/public-site/skeleton'
import { homeSample } from '@/lib/public-site/home-sample'
import { HomeAsk, RoleLink } from '@/lib/public-site/home-ask'
import { PublicSection } from '@/lib/public-site/public-section'
import { ComplianceCheckForm } from '@/lib/public-site/compliance-check-form'
import { HomePlans } from '@/lib/public-site/home-plans'
import {
  HOME_TITLE, HOME_BADGE, HOME_NAV, START_FREE, HERO, ROLES, PAIN, ASK, GUARANTEE, HONESTY, CAPTURE, FEATURES, PRICE, START, SAMPLE_NOTE,
  PAGE_BAR, PREVIEW, RESOURCES, LEARNAI_TILE, FAQ,
} from '@/lib/public-site/home-page-words'

/**
 * The front door, the owner-approved design of 2026-11-18
 * (`prototypes/homepage/approved-2026-11-18.html`), built in the repo's own
 * tokens and parts: badge and the locked line in the hero, a role per
 * card, Ask Etyme and the chat doors in one section (since 2026-12-02:
 * ask, answer, the same record in chat), the three guarantees on ink,
 * price beside what Etyme does not do, and the start panel.
 *
 * Since 2026-12-06 (decision 162) the page takes the layout of the
 * prototype Sharath approved: a violet hero with the product on it, an
 * in-page bar, the roles, the plans in three audience tabs, Ask Etyme,
 * Learn AI, the guarantee on ink, resources, numbered questions and the
 * closing band. The words stay the ruled ones.
 *
 * Since 2026-12-10 (decision 210, §4) the sections run in the Confidence
 * Flow: promise (hero), your door (the roles), the pain, proof of the
 * mechanism (Ask Etyme, then the demo proof), honesty (what Etyme does not
 * do yet), the real price (the tiers, in the three audience tabs), a
 * low-risk first step (the compliance check, resources with one LearnAI
 * tile, questions), and one ask. The demo figures appear once, in the proof.
 *
 * Since 2026-12-15 (Pax's homepage rebuild) the same structure, finished:
 * the hero in two equal halves with the product card level, three equal
 * cards wherever a section lists three things (the honesty block too), the
 * status badges before their sentence, and the accent color on the buy
 * buttons alone (no violet glow, no violet eyebrows or links).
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

const GELASIO = { fontFamily: 'var(--serif)' /* decision 213: the brand kit's one headline stack */ } as const
const WRAP = 'mx-auto max-w-6xl px-4 sm:px-6'
const PRIMARY = 'inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full bg-etyme-action px-6 py-3 text-[16px] font-semibold text-white hover:opacity-90' // homepage rebuild: no violet glow, the fill alone marks the buy button
const SECONDARY = 'inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full border border-etyme-rule px-6 py-3 text-[16px] font-semibold text-etyme-ink hover:border-etyme-ink'
const CARD = 'rounded-[18px] border border-etyme-rule bg-etyme-raised'
/** On the violet hero the one primary is the white pill (decision 162's prototype); it is the hero's Start free. */
// Decision 213 (item 1): the violet fill is the primary buy button's alone, so the hero is ink and its Start free is the one filled violet button.
const HERO_PRIMARY = PRIMARY
const HERO_SECONDARY = 'inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full border border-white/70 px-6 py-3 text-[16px] font-semibold text-white hover:bg-white/10'
const LINK = 'inline-flex min-h-11 items-center font-semibold text-etyme-ink underline underline-offset-4' // homepage rebuild: the accent is the buy button's alone

const ROLE_ICONS = [
  <path key="a" d="M20 6 9 17l-5-5" />,
  <g key="b"><path d="M22 2 11 13" /><path d="M22 2 15 22l-4-9-9-4Z" /></g>,
  <g key="c"><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></g>,
]

/** Decision 213 (item 1): the status icons, drawn in the brand's stroke style. */
const CUE_ICONS: Record<string, ReactNode> = {
  rows: <g><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M3 15h18" /></g>,
  chat: <path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.4A8 8 0 1 1 21 12Z" />,
  lock: <g><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></g>,
  check: <path d="M20 6 9 17l-5-5" />,
  pause: <g><path d="M9 5v14M15 5v14" /></g>,
  stop: <g><circle cx="12" cy="12" r="9" /><path d="m5.6 5.6 12.8 12.8" /></g>,
}
const CUE_TONE: Record<string, string> = { verified: 'text-etyme-verified', attention: 'text-etyme-attention', danger: 'text-etyme-danger' }

export default function LandingPage() {
  return (
    <div className="min-h-screen [overflow-x:clip] [html:has(&)]:scroll-pt-[72px] bg-etyme-canvas text-[17px] leading-[1.6] text-etyme-ink">
      <SiteHeader button={START_FREE} links={HOME_NAV} />

      <main id="top">
        {/* Hero */}
        <div data-hero="" className="relative overflow-hidden bg-etyme-ink text-white">
          <div className={`${WRAP} grid items-center gap-10 pb-12 pt-10 sm:pb-20 sm:pt-20 min-[960px]:grid-cols-2 min-[960px]:gap-14`}>{/* Homepage rebuild: two equal halves, the promise and the product */}
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/40 bg-white/15 px-3.5 py-1.5 text-[13.5px] font-semibold">
                <i aria-hidden="true" className="inline-block h-2 w-2 flex-none rounded-full bg-white" />{HOME_BADGE}
              </span>
              <h1 className="mt-5 max-w-[880px] text-[40px] font-bold leading-[1.08] tracking-[-0.01em] sm:text-[clamp(40px,5.6vw,64px)]" style={GELASIO}>
                {HERO.line1} <em className="italic text-etyme-canvas">{HERO.line2}</em>
              </h1>
              <p className="mt-5 max-w-[620px] text-[18px] leading-[1.6] text-white/90">{HERO.sub}</p>
              <p data-offer="" className="mt-4 inline-flex items-center gap-2 text-[16px] font-semibold">{/* A check-marked line sized to its text, never a box that reads as an input */}<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>{HERO.offer}</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <a href={START_FREE.href} className={`${HERO_PRIMARY} max-sm:flex-1`}>{START_FREE.t}</a>
                <a href="#desks" className={`${HERO_SECONDARY} max-sm:flex-1`}>{HERO.seeRole}</a>
              </div>
              <p className="mt-3.5 text-[14px] text-white/85">{HERO.micro}</p>
            </div>

            {/* The product, on the demo company's own rows: labeled demo, every figure read from the seed */}
            <div aria-label={PREVIEW.tag} className="min-w-0 overflow-hidden rounded-2xl bg-etyme-raised text-etyme-ink shadow-[0_30px_80px_rgba(0,0,0,.35)]">
              <div className="flex items-center gap-1.5 border-b border-etyme-rule bg-etyme-surface px-4 py-2.5">
                <i aria-hidden="true" className="h-2 w-2 rounded-full bg-etyme-sunk" /><i aria-hidden="true" className="h-2 w-2 rounded-full bg-etyme-sunk" /><i aria-hidden="true" className="h-2 w-2 rounded-full bg-etyme-sunk" />
                <span className="ml-2 min-w-0 break-words font-mono text-[12px] text-etyme-muted">{SAMPLE.company} · {PREVIEW.bar}</span>
              </div>
              <div className="grid gap-3 p-4">
                <table className="w-full overflow-hidden rounded-[10px] border border-etyme-rule text-[13px]">
                  <thead className="bg-etyme-surface font-mono text-[12px] uppercase tracking-wide text-etyme-muted">
                    <tr>{SAMPLE.questions[0].head.map((h, i) => <th key={h} className={`px-2.5 py-2 font-semibold ${i > 0 ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr>
                  </thead>
                  <tbody className="tabular-nums">
                    {SAMPLE.questions[0].rows.slice(0, 3).map((r) => (
                      <tr key={r[0]} className="border-t border-etyme-rule">{r.map((c, i) => <td key={i} className={`px-2.5 py-2 ${i === 0 ? 'break-words font-semibold' : 'whitespace-nowrap text-right'}`}>{c}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
                <p className="rounded-[10px] bg-etyme-sunk px-3 py-2 text-[13px] text-etyme-ink"><b className="font-semibold">{ASK.kicker}:</b> {SAMPLE.questions[2].question}</p>
                <p className="text-right font-mono text-[12px] text-etyme-muted">{PREVIEW.tag}</p>
              </div>
            </div>
          </div>
        </div>

        {/* The in-page links (decision 162), restyled by decision 213 as section navigation: a labeled row of chips in the page, not a second bar */}
        <nav aria-label="On this page" data-section-nav="" className="bg-etyme-canvas">
          <div className={`${WRAP} flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-etyme-rule py-3`}>
            <span className="mr-1 whitespace-nowrap font-mono text-[12px] uppercase tracking-wide text-etyme-muted">On this page</span>
            {PAGE_BAR.map((l) => <a key={l.href} href={l.href} className="inline-flex min-h-11 items-center whitespace-nowrap text-[14px] font-medium text-etyme-ink underline decoration-etyme-rule underline-offset-4 hover:decoration-etyme-ink">{l.t}</a>)}
          </div>
        </nav>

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
                  <div aria-hidden="true" className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-etyme-sunk text-etyme-ink">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{ROLE_ICONS[i]}</svg>
                  </div>
                  <h3 className="text-[21px] font-semibold" style={GELASIO}>{c.h}</h3>
                </div>
                <p className="flex-1 text-[16px] text-etyme-ink/85">{c.p}</p>
                <div><RoleLink label={ROLES.link} ask={c.ask} href={c.href} /></div>
              </article>
            ))}
          </div>
          {/* Decision 213 (item 6): the three doors, linked from where the reader picks a role */}
          <p className="mt-6"><a href="/get-started" data-get-started="" className={LINK}>See the three ways to start</a></p>
        </PublicSection>

        {/* The pain, in the buyer's words; the plain incumbent; the fix in one line (2026-12-04) */}
        <PublicSection id="pain" tone="canvas" eyebrow={PAIN.kicker} heading={PAIN.heading} lead={PAIN.lead}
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
        <PublicSection id="ask" tone="surface" eyebrow={ASK.kicker} heading={ASK.heading}
          links={[{ t: ASK.cta, href: START_FREE.href }]} note={ASK.ctaLine}>
          {/* Opens on the held invoices, the question the hero shows: the pay answer says the demo totals, and those are said once, in the proof (decision 210) */}
          {/* Decision 213 (item 1): status badges lead, not a paragraph */}
          <ul aria-label={ASK.kicker} className="mb-6 mt-6 flex flex-wrap gap-2">
            {ASK.cues.map((c) => (
              <li key={c.t} data-cue="" className="inline-flex min-h-9 items-center gap-2 rounded-full border border-etyme-rule bg-etyme-raised px-3.5 py-1.5 text-[14px] font-semibold text-etyme-ink">
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="flex-none text-etyme-verified">{CUE_ICONS[c.icon]}</svg>
                <span>{c.t}</span>
              </li>
            ))}
          </ul>
          <p className="mb-6 max-w-[720px] text-[16px] text-etyme-ink/85">{ASK.lead}</p>
          <HomeAsk sample={SAMPLE} startOn="held" />
        </PublicSection>

        {/* Proof: the demo company, labeled demo, its figures read from the seed; the guarantee; what Etyme does not do yet */}
        <PublicSection id="proof" tone="ink" eyebrow={GUARANTEE.kicker} heading={GUARANTEE.heading}
          links={[{ t: GUARANTEE.cta, href: START_FREE.href }]} note={GUARANTEE.ctaLine}>
          <div className="mt-8"><ProofVideo /></div>
          <div aria-label={SAMPLE.company} className="mt-8">
            <span className="inline-block rounded-full border border-etyme-canvas/40 px-2.5 py-0.5 text-[12px] font-semibold uppercase tracking-wide">{GUARANTEE.demoTag}</span>
            <p className="mt-3 text-[16px] text-etyme-canvas/85">{SAMPLE.company}</p>
            <ul className="mt-3 grid gap-4 sm:grid-cols-3">
              {[SAMPLE.proof.contractors, SAMPLE.proof.suppliers, ...(SAMPLE.proof.spend ? [SAMPLE.proof.spend] : [])].map((f) => (
                <li key={f} data-proof-figure="" className="text-[26px] font-semibold leading-[1.15]" style={GELASIO}>{f}{f === SAMPLE.proof.spend && <span data-proof-label="" className="block text-[14px] font-normal text-etyme-canvas/85" style={{ fontFamily: 'inherit' }}>{PREVIEW.spendLabel}</span>}</li>
              ))}
            </ul>
          </div>
          {/* Decision 213 (item 1): each guarantee under its status badge */}
          <ol className="mt-8 grid gap-[18px] min-[860px]:grid-cols-3">
            {GUARANTEE.items.map((t, i) => {
              const c = GUARANTEE.cues[i]
              return (
                <li key={t} className="flex flex-col gap-3 rounded-[18px] border border-etyme-canvas/25 px-6 py-6">
                  <span data-cue="" className="inline-flex w-fit items-center gap-1.5 rounded-full bg-etyme-raised px-3 py-1 text-[13px] font-semibold text-etyme-ink">
                    <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className={`flex-none ${CUE_TONE[c.tone]}`}>{CUE_ICONS[c.icon]}</svg>
                    <span>{c.badge}</span>
                  </span>
                  <p className="text-[17px] leading-[1.55]">{t}</p>
                </li>
              )
            })}
          </ol>
          <p className="mt-8 max-w-[720px] text-[17px] text-etyme-canvas/85">{GUARANTEE.sub}</p>
        </PublicSection>

        {/* ⑤ Honesty (decision 210): what Etyme does not do yet, its own block */}
        <PublicSection id="honesty" tone="canvas" heading={HONESTY.heading} links={[{ t: HONESTY.cta, href: '#price' }]}>
          {/* Homepage rebuild: three equal cards on the same three columns as the roles and the pain */}
          <ul className="mt-8 grid gap-[18px] min-[760px]:grid-cols-3">
            {HONESTY.items.map((n) => <li key={n.b} className={`px-6 py-6 text-[16px] ${CARD}`}><strong className="block text-[20px] font-semibold" style={GELASIO}>{n.b}</strong> <span className="mt-1 block text-etyme-ink/85">{n.t}</span></li>)}
          </ul>
        </PublicSection>

        {/* ⑥ Price, real (decision 210, §1): the tiers in the three audience tabs; no intro paragraph above them */}
        <PublicSection id="price" tone="surface" heading={PRICE.heading}
          primary={{ t: PRICE.button, href: START_FREE.href }} links={[{ t: PRICE.rateCard.t, href: PRICE.rateCard.href }]}>
          <HomePlans />
          <p className="mt-6 max-w-[720px] text-[15px] leading-[1.6] text-etyme-muted">{PRICE.note}</p>
          <p className="mt-3 max-w-[720px] text-[15px] leading-[1.6] text-etyme-muted">
            <strong className="font-semibold text-etyme-ink">{FEATURES.slice(0, 6)}</strong>{FEATURES.slice(6)}
          </p>
        </PublicSection>

        {/* The free compliance check, for a firm that will not start today (decision 156): secondary, no filled button */}
        <PublicSection id="compliance-check" tone="canvas" eyebrow={CAPTURE.kicker} heading={CAPTURE.heading} lead={CAPTURE.what}>
          <ComplianceCheckForm />
        </PublicSection>

        {/* Resources (decision 162): look before talking to anyone */}
        <PublicSection id="resources" tone="surface" eyebrow={RESOURCES.kicker} heading={RESOURCES.heading}>
          <div className="mt-8 grid gap-[18px] min-[700px]:grid-cols-2 min-[1100px]:grid-cols-4">
            {RESOURCES.cards.map((c) => (
              <article key={c.h} className={`flex flex-col gap-2 px-6 py-6 ${CARD}`}>
                <h3 className="text-[20px] font-semibold" style={GELASIO}>{c.h}</h3>
                <p className="flex-1 text-[15.5px] text-etyme-ink/85">{c.p}</p>
                <a href={c.href} className={LINK}>{c.t}</a>
              </article>
            ))}
            {/* LearnAI: one tile and its link (decision 210) */}
            <article id="learnai" className={`flex flex-col gap-2 px-6 py-6 ${CARD}`}>
              <h3 className="text-[20px] font-semibold" style={GELASIO}>{LEARNAI_TILE.h}</h3>
              <p className="flex-1 text-[15.5px] text-etyme-ink/85">{LEARNAI_TILE.p}</p>
              <a href={LEARNAI_TILE.href} className={LINK}>{LEARNAI_TILE.t}</a>
            </article>
          </div>
        </PublicSection>

        {/* Questions buyers ask, numbered (decision 162); every answer is a ruled line */}
        <PublicSection id="faq" tone="canvas" heading={FAQ.heading} links={[{ t: FAQ.more, href: '/pricing' }]}>
          <div className="mt-8 border-t border-etyme-rule">
            {FAQ.items.map((f, i) => (
              <details key={f.q} className="group border-b border-etyme-rule">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 py-4 text-[16.5px] font-semibold [&::-webkit-details-marker]:hidden">
                  <span className="w-10 flex-none font-mono text-[13px] text-etyme-muted sm:w-14">{`0${i + 1}`}</span>
                  <span className="flex-1">{f.q}</span>
                  <span aria-hidden="true" className="grid h-7 w-7 flex-none place-items-center rounded-md bg-etyme-ink text-[18px] leading-none text-etyme-canvas group-open:bg-etyme-muted">+</span>
                </summary>
                <p className="mb-4 max-w-[68ch] text-[15.5px] text-etyme-ink/85 sm:ml-[68px] max-sm:ml-[52px]">{f.a}</p>
              </details>
            ))}
          </div>
        </PublicSection>

        {/* Start */}
        <PublicSection id="start" tone="surface" heading={START.heading} lead={START.lead}
          primary={START_FREE} links={[{ t: START.talk, href: `mailto:${START.address}` }]}
          note={SAMPLE_NOTE}>
          <ul className="mt-6 max-w-[720px]">
            {START.points.map((p) => (
              <li key={p} className="flex items-start gap-3 py-2 text-[16px] text-etyme-ink/85"><b aria-hidden="true" className="flex-none text-etyme-verified">✓</b><span>{p}</span></li>
            ))}
          </ul>
        </PublicSection>
      </main>

      <SkeletonFooter />
    </div>
  )
}
