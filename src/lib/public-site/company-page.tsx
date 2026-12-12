import { Ask } from '@/app/site/ask'
import { SiteFrame } from './frame'
import { COMPANY_PAGES, type CompanyPage } from './company'
import { PublicSection } from './public-section'
import { BLOCK_GAP, TYPE, SERIF } from './grid'
import { PricingTierCards } from './pricing-cards'

/**
 * About, Contact and the security position share one shape: a title, a
 * lede, and blocks of short lines, a numbered list, a few sentences or a
 * list of short claims (one screen each since 2026-10-15). The
 * contact page adds the same "leave a sentence" form the home page uses,
 * so a message from either reaches the same person by the same rules
 * (`lib/public-site/leads`: no consent, no row; nothing bought).
 */

export function CompanyPageView({ p }: { p: CompanyPage }) {
  return (
    <SiteFrame>
      {/* On the one public grid (Item 0, 2026-12-03): the title is a section like any
          other, then one section holds the blocks; the close band follows on surface. */}
      <PublicSection id="top" tone="surface" level={1} eyebrow={p.eyebrow !== p.title ? p.eyebrow : undefined} heading={p.title} lead={p.lede} />
      <PublicSection id="body" tone="canvas">
        {p.blocks.map((b) => (
          <div key={b.id} id={b.id} data-block="" className={`${BLOCK_GAP} scroll-mt-20 ${TYPE.measure}`}>
            {b.title && <h2 className={`${TYPE.subheading} text-etyme-ink`} style={SERIF}>{b.title}</h2>}
            {b.lines && (
              <ul className={`${b.title ? 'mt-4' : ''} space-y-3`}>
                {b.lines.map((l) => (
                  <li key={l.t} className={`flex items-baseline gap-3 ${TYPE.body} text-etyme-ink`}>
                    <span
                      aria-hidden="true"
                      className={'inline-block h-2 w-2 shrink-0 translate-y-[-1px] rounded-full ' + (b.tone === 'no' ? 'bg-etyme-attention' : 'bg-etyme-verified')}
                    />
                    <span>
                      {l.lead && <b className="font-semibold">{`${l.lead} `}</b>}
                      {l.t}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {b.ordered && (
              <ol className={`mt-4 list-decimal space-y-1.5 pl-6 ${TYPE.body} text-etyme-ink marker:text-etyme-muted`}>
                {b.ordered.map((o) => <li key={o}>{o}</li>)}
              </ol>
            )}
            {b.paragraphs && (
              <div className="mt-4 space-y-3">
                {b.paragraphs.map((t) => (
                  <p key={t} className={`${TYPE.body} text-etyme-ink`}>{t}</p>
                ))}
              </div>
            )}
            {p.route === '/pricing' && b.id === 'tiers' ? <PricingTierCards block={b} /> : b.items && (
              <ul className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2">
                {b.items.map((i) => (
                  <li key={i.t}>
                    <p className="text-[16px] font-semibold text-etyme-ink">{i.t}</p>
                    <p className="mt-1 text-[15px] leading-relaxed text-etyme-muted">{i.d}</p>
                  </li>
                ))}
              </ul>
            )}
            {b.note && <p className="mt-3 text-[15px] leading-relaxed text-etyme-muted">{b.note}</p>}
            {p.route === '/contact' && b.id === 'ask' && (
              <div className="mt-6 max-w-xl">
                <Ask source="HOME_PAGE" />
              </div>
            )}
          </div>
        ))}
      </PublicSection>
    </SiteFrame>
  )
}

/** What a route file needs: `const { Page, metadata } = companyPage('/about')`. */
export function companyPage(route: CompanyPage['route']) {
  const p = COMPANY_PAGES.find((x) => x.route === route)
  if (!p) throw new Error(`No company page is registered at ${route}`)
  return {
    // The layout's template adds "| Etyme", so "About Etyme" would read twice.
    metadata: { title: p.eyebrow.replace(/ Etyme$/, ''), description: p.lede },
    Page: function Page() {
      return <CompanyPageView p={p} />
    },
  }
}
