import type { ReactNode } from 'react'
import type { PublicSite } from '@/lib/public-site'
import { styleOf, type SectionKey } from '@/lib/public-site/site-look'
import { FEED_EMPTY } from '@/lib/public-site/board'
import { formatDayLong } from '@/lib/format-date'
import { CONTAINER, SECTION_Y, TYPE } from '@/lib/public-site/grid'
import { AvailabilityBadge, BenchSkills, Footer } from './site-view'

/**
 * Record 164: the six layouts a tenant chooses for its home page. Each is a
 * frame around the same sections, read once by `sectionsOf` from the one
 * record: the same jobs, the same bench, the same feed lines, the same Ask
 * and the same footer lines in every layout. A layout moves and frames; it
 * never adds, drops or rewords a fact. "Like" a feed means its grammar only.
 *
 * The branding (name, cover, logo, colors, social links) is drawn only while
 * the Owner's yes covers it, by `lookFor`. Record 159 holds in every frame:
 * one filled action per section, status as badges, no paragraph above a list.
 */

export type Nodes = Partial<Record<SectionKey, ReactNode>>
type Frame = { site: PublicSite; nodes: Nodes; keys: SectionKey[] }

const nameOf = (site: PublicSite) => site.look.displayName ?? site.name

/** The firm's mark: its logo where approved, else its first letter on the accent. */
function Avatar({ site, size }: { site: PublicSite; size: 'sm' | 'md' | 'lg' }) {
  const px = size === 'lg' ? 'h-24 w-24 text-3xl' : size === 'md' ? 'h-12 w-12 text-lg' : 'h-10 w-10 text-base'
  const accent = styleOf(site.look).accent
  if (site.look.logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={site.look.logoUrl} alt={`${site.name} logo`} className={`${px} shrink-0 rounded-full border-2 border-etyme-raised bg-etyme-raised object-contain`} />
  }
  return (
    <span aria-hidden className={`${px} inline-flex shrink-0 items-center justify-center rounded-full border-2 border-etyme-raised font-serif text-white ${accent ? '' : 'bg-etyme-ink'}`} style={accent ? { backgroundColor: accent } : undefined}>
      {nameOf(site).slice(0, 1).toUpperCase()}
    </span>
  )
}

/** The cover: the approved image, else a plain band in the accent, else the sunk tone. */
function Cover({ site, tall }: { site: PublicSite; tall?: boolean }) {
  const h = tall ? 'h-36 sm:h-56' : 'h-24 sm:h-32'
  const accent = styleOf(site.look).accent
  if (site.look.coverUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={site.look.coverUrl} alt="" data-cover className={`${h} w-full object-cover`} />
  }
  return <div data-cover className={`${h} w-full ${accent ? '' : 'bg-etyme-sunk'}`} style={accent ? { backgroundColor: accent } : undefined} />
}

function Social({ site }: { site: PublicSite }) {
  if (site.look.social.length === 0) return null
  return (
    <ul aria-label="Social links" className="flex flex-wrap gap-x-4 gap-y-1 text-[14px]">
      {site.look.social.map((s) => (
        <li key={s.url}><a href={s.url} rel="noopener noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-4 text-etyme-ink">{s.label}</a></li>
      ))}
    </ul>
  )
}

function Pages({ site }: { site: PublicSite }) {
  if (site.look.pages.length === 0) return null
  return (
    <nav aria-label="Pages" className="flex flex-wrap gap-x-5 gap-y-1 text-[14px]">
      {site.look.pages.map((p) => (
        <a key={p.slug} href={`/site/${site.slug}/p/${p.slug}`} className="inline-flex min-h-11 items-center underline underline-offset-4 text-etyme-ink">{p.title}</a>
      ))}
    </nav>
  )
}

function Title({ site, className }: { site: PublicSite; className: string }) {
  return <h1 data-site-name className={`font-serif text-etyme-ink text-balance ${className}`} style={styleOf(site.look).heading}>{nameOf(site)}</h1>
}

/** A section in a card, the shape most frames share. */
function Card({ k, children, className = '' }: { k: SectionKey; children: ReactNode; className?: string }) {
  return (
    <section id={k} data-section={k} className={`scroll-mt-6 rounded-lg border border-etyme-rule bg-etyme-raised p-5 ${className}`}>
      {children}
    </section>
  )
}

function Shell({ site, children }: { site: PublicSite; children: ReactNode }) {
  const style = styleOf(site.look)
  return (
    <div className="min-h-screen bg-etyme-canvas" style={style.page} data-template={site.look.template}>
      {children}
      <Footer site={site} />
    </div>
  )
}

const FEED_KIND_LABEL: Record<string, string> = { JOB_POSTED: 'Job', BENCH_ADDED: 'Bench', PLACEMENT_MADE: 'Placed', COURSE_COMPLETED: 'Course' }

/** The feed's lines, each carrying the row it is read from, in the frame's grammar. */
function FeedLines({ site, grammar }: { site: PublicSite; grammar: 'cards' | 'ranked' | 'timeline' }) {
  if (site.feed.length === 0) return <p className="text-[15px] text-etyme-muted">{FEED_EMPTY(site.name)}</p>
  return (
    <ol className={grammar === 'cards' ? 'space-y-3' : grammar === 'ranked' ? 'divide-y divide-etyme-rule' : ''}>
      {site.feed.map((f, n) => {
        const attrs = { 'data-feed-kind': f.kind, 'data-source-type': f.source.type, 'data-source-id': f.source.id }
        const badge = <span className="rounded border border-etyme-rule bg-etyme-surface px-1.5 py-0.5 text-[11px] font-medium uppercase tracking-[0.06em] text-etyme-muted">{FEED_KIND_LABEL[f.kind] ?? 'Update'}</span>
        if (grammar === 'ranked') {
          return (
            <li key={`${f.source.type}:${f.source.id}`} {...attrs} className="flex items-start gap-3 py-2.5">
              <span className="w-6 shrink-0 text-right font-mono text-[13px] tabular-nums text-etyme-faint">{n + 1}</span>
              <div className="min-w-0">
                <p className="text-[15px] leading-snug text-etyme-ink">{f.says}</p>
                <p className="mt-1 flex items-center gap-2 text-[12px] text-etyme-muted tabular-nums">{badge}{formatDayLong(f.on)}</p>
              </div>
            </li>
          )
        }
        if (grammar === 'timeline') {
          return (
            <li key={`${f.source.type}:${f.source.id}`} {...attrs} className="flex gap-3 border-b border-etyme-rule px-4 py-3">
              <Avatar site={site} size="sm" />
              <div className="min-w-0">
                <p className="text-[14px]"><span className="font-semibold text-etyme-ink">{nameOf(site)}</span> <span className="text-etyme-muted tabular-nums">· {formatDayLong(f.on)}</span></p>
                <p className="mt-0.5 text-[15px] leading-snug text-etyme-ink">{f.says}</p>
              </div>
            </li>
          )
        }
        return (
          <li key={`${f.source.type}:${f.source.id}`} {...attrs} className="rounded-lg border border-etyme-rule bg-etyme-raised p-4">
            <div className="flex items-center gap-3">
              <Avatar site={site} size="sm" />
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-etyme-ink">{nameOf(site)}</p>
                <p className="text-[12px] text-etyme-muted tabular-nums">{formatDayLong(f.on)}</p>
              </div>
              <span className="ml-auto">{badge}</span>
            </div>
            <p className="mt-3 text-[15px] leading-snug text-etyme-ink">{f.says}</p>
          </li>
        )
      })}
    </ol>
  )
}

/** The sections a frame draws itself are left out of the rest. */
const rest = (keys: SectionKey[], drawn: SectionKey[]) => keys.filter((k) => !drawn.includes(k))

/** Pages (the default): the one-column site, the firm's pages in its header. */
export function StaticLayout({ site, nodes, keys }: Frame) {
  return (
    <Shell site={site}>
      {site.look.coverUrl && <Cover site={site} />}
      <header data-public-section="site-header" className={SECTION_Y}>
        <div data-grid-container="" className={`${CONTAINER} space-y-3`}>
          <div className="flex items-center gap-4">
            {site.look.logoUrl && <Avatar site={site} size="md" />}
            <Title site={site} className={TYPE.heading} />
          </div>
          <p className={`${TYPE.lead} text-etyme-ink`}>{site.tagline}</p>
          <p className={`${TYPE.measure} text-[16px] leading-relaxed text-etyme-muted`}>{site.intro}</p>
          <Pages site={site} />
          <Social site={site} />
        </div>
      </header>
      <main>
        {keys.map((k) => (
          <section key={k} id={k} data-section={k} data-public-section={k} className={`border-t border-etyme-rule ${SECTION_Y}`}>
            <div data-grid-container="" className={CONTAINER}>{nodes[k]}</div>
          </section>
        ))}
      </main>
    </Shell>
  )
}

const ABOUT_RAIL: SectionKey[] = ['track', 'skills', 'contact', 'credentials']

/** Profile feed: a cover, the firm's profile, an about column, updates as cards. */
export function ProfileFeedLayout({ site, nodes, keys }: Frame) {
  const rail = keys.filter((k) => ABOUT_RAIL.includes(k))
  const main = rest(keys, [...ABOUT_RAIL, 'feed'])
  return (
    <Shell site={site}>
      <div className="mx-auto max-w-5xl">
        <Cover site={site} tall />
        <header data-public-section="site-header" className="relative border-b border-etyme-rule bg-etyme-raised px-4 pb-4 sm:px-6">
          <div className="-mt-12 flex flex-col gap-3 sm:flex-row sm:items-end">
            <Avatar site={site} size="lg" />
            <div className="min-w-0 pb-1">
              <Title site={site} className="text-[28px] leading-tight sm:text-[32px]" />
              <p className="text-[15px] text-etyme-muted">{site.tagline}</p>
            </div>
          </div>
          <div className="mt-2"><Pages site={site} /></div>
        </header>
        <div className="grid grid-cols-1 gap-4 px-4 py-6 sm:px-6 lg:grid-cols-3">
          <aside className="space-y-4 lg:col-span-1">
            <section data-section="about" className="rounded-lg border border-etyme-rule bg-etyme-raised p-5">
              <h2 className="font-serif text-[20px] text-etyme-ink">About</h2>
              <p className="mt-2 text-[14px] leading-relaxed text-etyme-ink">{site.intro}</p>
              {site.locations.length > 0 && <p className="mt-2 text-[13px] text-etyme-muted">{site.locations.join(' · ')}</p>}
              {site.verifiedDomain && <p className="mt-2 text-[13px] text-etyme-verified">Verified as {site.verifiedDomain}</p>}
              <div className="mt-2"><Social site={site} /></div>
            </section>
            {rail.map((k) => <Card key={k} k={k}>{nodes[k]}</Card>)}
          </aside>
          <main className="space-y-4 lg:col-span-2">
            {keys.includes('feed') && (
              <section id="feed" data-section="feed" aria-label="Updates">
                <FeedLines site={site} grammar="cards" />
              </section>
            )}
            {main.map((k) => <Card key={k} k={k}>{nodes[k]}</Card>)}
          </main>
        </div>
      </div>
    </Shell>
  )
}

const SIDE_RAIL: SectionKey[] = ['joinBench', 'track', 'skills', 'contact', 'credentials']

/** Ranked list: a dense numbered list of updates, a side column about the firm. */
export function RankedListLayout({ site, nodes, keys }: Frame) {
  const rail = keys.filter((k) => SIDE_RAIL.includes(k))
  const main = rest(keys, [...SIDE_RAIL, 'feed'])
  return (
    <Shell site={site}>
      <Cover site={site} />
      <header data-public-section="site-header" className="border-b border-etyme-rule bg-etyme-raised">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <Avatar site={site} size="md" />
          <div className="min-w-0">
            <Title site={site} className="text-[22px] leading-tight" />
            <p className="truncate text-[13px] text-etyme-muted">{site.tagline}</p>
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-4 px-4 py-5 sm:px-6 lg:grid-cols-[1fr_320px]">
        <main className="min-w-0 space-y-4">
          {keys.includes('feed') && (
            <section id="feed" data-section="feed" className="rounded-lg border border-etyme-rule bg-etyme-raised px-4 py-2">
              <h2 className="py-2 text-[13px] font-semibold uppercase tracking-[0.08em] text-etyme-muted">Latest · {site.feed.length}</h2>
              <FeedLines site={site} grammar="ranked" />
            </section>
          )}
          {main.map((k) => <Card key={k} k={k}>{nodes[k]}</Card>)}
        </main>
        <aside className="space-y-4">
          <section data-section="about" className="rounded-lg border border-etyme-rule bg-etyme-raised p-4">
            <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-etyme-muted">About {nameOf(site)}</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-etyme-ink">{site.intro}</p>
            <div className="mt-2"><Pages site={site} /></div>
            <Social site={site} />
          </section>
          {rail.map((k) => <Card key={k} k={k} className="p-4">{nodes[k]}</Card>)}
        </aside>
      </div>
    </Shell>
  )
}

/** Timeline: one narrow column of short updates under the firm's profile. */
export function TimelineLayout({ site, nodes, keys }: Frame) {
  const main = rest(keys, ['feed'])
  return (
    <Shell site={site}>
      <div className="mx-auto max-w-[600px] border-x border-etyme-rule bg-etyme-raised">
        <Cover site={site} />
        <header data-public-section="site-header" className="px-4 pb-3">
          <div className="-mt-10"><Avatar site={site} size="lg" /></div>
          <Title site={site} className="mt-2 text-[22px] font-semibold leading-tight" />
          <p className="mt-1 text-[15px] text-etyme-ink">{site.tagline}</p>
          {site.locations.length > 0 && <p className="mt-1 text-[13px] text-etyme-muted">{site.locations.join(' · ')}</p>}
          <Social site={site} />
          <Pages site={site} />
        </header>
        <nav aria-label="On this page" className="flex border-b border-etyme-rule text-[14px] font-medium">
          {keys.includes('feed') && <a href="#feed" className="flex min-h-11 flex-1 items-center justify-center border-b-2 border-etyme-ink text-etyme-ink">Updates</a>}
          {keys.includes('board') && <a href="#board" className="flex min-h-11 flex-1 items-center justify-center text-etyme-muted">Jobs</a>}
          {keys.includes('comingFree') && <a href="#comingFree" className="flex min-h-11 flex-1 items-center justify-center text-etyme-muted">Bench</a>}
        </nav>
        {keys.includes('feed') && (
          <section id="feed" data-section="feed" className="scroll-mt-6">
            <FeedLines site={site} grammar="timeline" />
          </section>
        )}
        <main>
          {main.map((k) => (
            <section key={k} id={k} data-section={k} className="scroll-mt-6 border-b border-etyme-rule px-4 py-5">{nodes[k]}</section>
          ))}
        </main>
      </div>
    </Shell>
  )
}

/** Marketplace: "Join global forces", the jobs and the people as tiles, then the full sections to act on them. */
export function MarketplaceLayout({ site, nodes, keys }: Frame) {
  const accent = styleOf(site.look).accent
  const tiles = site.board.length + site.comingFree.length
  return (
    <Shell site={site}>
      <Cover site={site} />
      <header data-public-section="site-header" className={SECTION_Y}>
        <div data-grid-container="" className={`${CONTAINER} space-y-3`}>
          <div className="flex items-center gap-3"><Avatar site={site} size="md" /><Title site={site} className="text-[24px]" /></div>
          <h2 className="font-serif text-[34px] leading-tight text-etyme-ink sm:text-[44px]" style={styleOf(site.look).heading}>Join global forces</h2>
          <p className={`${TYPE.lead} text-etyme-ink`}>{site.tagline}</p>
          <div className="flex flex-wrap items-center gap-4">
            {site.joinBench && (
              <a href="#join-bench" className={`inline-flex min-h-11 items-center rounded-md px-5 text-[15px] font-medium text-white ${accent ? '' : 'bg-etyme-action'}`} style={accent ? { backgroundColor: accent } : undefined}>Join the bench</a>
            )}
            <span className="rounded-full border border-etyme-rule bg-etyme-surface px-3 py-1 text-[13px] tabular-nums text-etyme-muted">{site.board.length} {site.board.length === 1 ? 'job' : 'jobs'} · {site.comingFree.length} {site.comingFree.length === 1 ? 'person' : 'people'}</span>
          </div>
          <Pages site={site} />
          <Social site={site} />
        </div>
      </header>
      {tiles > 0 && (
        <section data-section="tiles" className="border-t border-etyme-rule py-8">
          <ul data-grid-container="" className={`${CONTAINER} grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3`}>
            {site.board.map((j) => (
              <li key={`job:${j.id}`} data-tile-job={j.id} className="flex flex-col rounded-lg border border-etyme-rule bg-etyme-raised p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[16px] font-medium text-etyme-ink">{j.title}</p>
                  <span className="shrink-0 rounded border border-etyme-rule px-1.5 py-0.5 text-[11px] font-medium uppercase tracking-[0.06em] text-etyme-muted">Job</span>
                </div>
                <p className="mt-1 text-[13px] text-etyme-muted">{[j.type, j.location].filter(Boolean).join(' · ')}</p>
                <div className="mt-3"><BenchSkills skills={j.skills} /></div>
                <a href="#board" className="mt-auto inline-flex min-h-11 items-end pt-3 text-[14px] underline underline-offset-4 text-etyme-ink">See the job</a>
              </li>
            ))}
            {site.comingFree.map((c, n) => (
              <li key={`bench:${c.listingId ?? n}`} data-tile-bench={c.listingId ?? ''} className="flex flex-col rounded-lg border border-etyme-rule bg-etyme-raised p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[16px] font-medium text-etyme-ink">{c.name ?? c.headline ?? c.skills.slice(0, 2).join(' · ')}</p>
                  <AvailabilityBadge c={c} />
                </div>
                {c.name && c.headline && <p className="mt-1 text-[13px] text-etyme-muted">{c.headline}</p>}
                <div className="mt-3"><BenchSkills skills={c.skills} /></div>
                <a href="#comingFree" className="mt-auto inline-flex min-h-11 items-end pt-3 text-[14px] underline underline-offset-4 text-etyme-ink">See this person</a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <main>
        {keys.map((k) => (
          <section key={k} id={k} data-section={k} data-public-section={k} className={`scroll-mt-6 border-t border-etyme-rule ${SECTION_Y}`}>
            <div data-grid-container="" className={CONTAINER}>{nodes[k]}</div>
          </section>
        ))}
      </main>
    </Shell>
  )
}

/** Job board: the open jobs first, with the firm's areas in a side column. */
export function JobBoardLayout({ site, nodes, keys }: Frame) {
  const lead: SectionKey[] = ['board', 'openPositions']
  const main = rest(keys, lead)
  return (
    <Shell site={site}>
      <header data-public-section="site-header" className="border-b border-etyme-rule bg-etyme-raised">
        {site.look.coverUrl && <Cover site={site} />}
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-4 sm:px-6">
          <Avatar site={site} size="md" />
          <div className="min-w-0 flex-1">
            <Title site={site} className="text-[24px] leading-tight" />
            <p className="text-[14px] text-etyme-muted">{site.tagline}</p>
          </div>
          <span className="rounded-full border border-etyme-rule bg-etyme-surface px-3 py-1 text-[13px] tabular-nums text-etyme-muted">{site.board.length + site.openPositions.length} open</span>
        </div>
      </header>
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[240px_1fr]">
        <aside className="space-y-4">
          {site.areas.length > 0 && (
            <nav aria-label="Areas" data-section="areas">
              <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-etyme-muted">Areas</p>
              <ul className="mt-2 space-y-0.5 text-[14px]">
                {site.areas.map((a) => <li key={a.name} className="flex justify-between py-1 text-etyme-ink"><span>{a.name}</span>{a.evidence > 0 && <span className="tabular-nums text-etyme-faint">{a.evidence}</span>}</li>)}
              </ul>
            </nav>
          )}
          <Pages site={site} />
          <Social site={site} />
        </aside>
        <main className="min-w-0 space-y-4">
          {keys.filter((k) => lead.includes(k)).map((k) => <Card key={k} k={k}>{nodes[k]}</Card>)}
          {main.map((k) => <Card key={k} k={k}>{nodes[k]}</Card>)}
        </main>
      </div>
    </Shell>
  )
}

export const LAYOUT_FRAMES = {
  STATIC: StaticLayout,
  PROFILE_FEED: ProfileFeedLayout,
  RANKED_FEED: RankedListLayout,
  TIMELINE_FEED: TimelineLayout,
  MARKETPLACE: MarketplaceLayout,
  JOB_BOARD: JobBoardLayout,
} as const
