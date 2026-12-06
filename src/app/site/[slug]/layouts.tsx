import type { CSSProperties, ReactNode } from 'react'
import type { PublicSite } from '@/lib/public-site'
import type { SectionKey } from '@/lib/public-site/site-look'
import { FEED_EMPTY } from '@/lib/public-site/board'
import { formatDayLong } from '@/lib/format-date'
import { AvailabilityBadge, BenchSkills, EmptyState } from './site-view'
import './layouts.css'

/**
 * Record 164: the six layouts a tenant chooses for its home page. Each is a
 * frame around the same sections, read once by `sectionsOf` from the one
 * record: the same jobs, the same bench, the same feed lines, the same Ask
 * and the same footer lines in every layout. A layout moves and frames; it
 * never adds, drops or rewords a fact. "Like" a feed means its grammar only.
 *
 * Every frame is drawn in the approved sales page's design (record 162): its
 * type scale, section rhythm, cards, hero, in-page bar, close band and
 * footer (`layouts.css`). The tenant's own colors, fonts, logo and name stand
 * in for Etyme's, and only while the Owner's yes covers them (`lookFor`).
 * Record 159 holds: one filled action per section, status as badges, no
 * paragraph above a list.
 */

export type Nodes = Partial<Record<SectionKey, ReactNode>>
type Frame = { site: PublicSite; nodes: Nodes; keys: SectionKey[] }

const nameOf = (site: PublicSite) => site.look.displayName ?? site.name

/** The words a section is known by on the page's bars and eyebrows. */
const LABEL: Record<SectionKey, string> = {
  board: 'Jobs', openPositions: 'Positions', comingFree: 'Bench', feed: 'Updates', ask: 'Ask',
  contact: 'Contact', track: 'Track record', skills: 'Skills', credentials: 'Credentials', courses: 'Courses',
  learn: 'Learn', featured: 'Featured', proof: 'Proof', reputation: 'Reputation', joinBench: 'Join the bench',
}

/** The tenant's look as the stylesheet's variables. Empty where nothing is branded: the page is drawn in neutral ink. */
function varsOf(site: PublicSite): CSSProperties {
  const l = site.look
  const v: Record<string, string> = {}
  if (l.primary) v['--t-primary'] = l.primary
  if (l.secondary) v['--t-accent'] = l.secondary
  if (l.headFont) v['--t-head'] = l.headFont
  if (l.bodyFont) v['--t-body'] = l.bodyFont
  return v as CSSProperties
}

/** The firm's mark: its logo where approved, else its first letter on the accent. */
function Mark({ site, size }: { site: PublicSite; size: 'sm' | 'md' | 'lg' }) {
  if (site.look.logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={site.look.logoUrl} alt={`${site.name} logo`} className={`mark ${size}`} />
  }
  return <span aria-hidden className={`mark ${size}`}>{nameOf(site).slice(0, 1).toUpperCase()}</span>
}

function Title({ site }: { site: PublicSite }) {
  return <h1 data-site-name>{nameOf(site)}</h1>
}

/** The one filled action a frame offers: join the bench where open, else the jobs. */
function primaryAct(site: PublicSite, keys: SectionKey[]): { href: string; label: string } | null {
  if (site.joinBench && keys.includes('joinBench')) return { href: '#joinBench', label: 'Join the bench' }
  if (keys.includes('board') && site.board.length > 0) return { href: '#board', label: 'See open jobs' }
  if (keys.includes('ask')) return { href: '#ask', label: 'Ask a question' }
  return null
}
function secondAct(site: PublicSite, keys: SectionKey[], first: string | undefined): { href: string; label: string } | null {
  const options: { href: string; label: string; k: SectionKey }[] = [
    { href: '#board', label: 'See open jobs', k: 'board' },
    { href: '#comingFree', label: 'See the bench', k: 'comingFree' },
    { href: '#feed', label: 'See updates', k: 'feed' },
  ]
  // Never point at a section that is empty today (record 167): it would lead to "none".
  const has = (k: SectionKey) => (k === 'board' ? site.board.length > 0 : k === 'comingFree' ? site.comingFree.length > 0 : site.feed.length > 0)
  return options.find((o) => keys.includes(o.k) && o.href !== first && has(o.k)) ?? null
}

function TopBar({ site, keys }: { site: PublicSite; keys: SectionKey[] }) {
  const act = primaryAct(site, keys)
  return (
    <header className="bar" data-public-section="site-bar">
      <div className="in">
        <a className="brand" href={`/site/${site.slug}`}><Mark site={site} size="sm" /><span>{nameOf(site)}</span></a>
        <nav className="menu" aria-label="Main">
          {keys.filter((k) => k !== 'joinBench').slice(0, 5).map((k) => <a key={k} href={`#${k}`}>{LABEL[k]}</a>)}
          {site.look.pages.map((p) => <a key={p.slug} href={`/site/${site.slug}/p/${p.slug}`}>{p.title}</a>)}
        </nav>
        {act && <div className="right"><a className="btn btn-p" href={act.href}>{act.label}</a></div>}
      </div>
    </header>
  )
}

function TabsBar({ keys }: { keys: SectionKey[] }) {
  if (keys.length < 2) return null
  return (
    <nav className="tabsbar" aria-label="On this page">
      <div className="in">{keys.map((k) => <a key={k} href={`#${k}`}>{LABEL[k]}</a>)}</div>
    </nav>
  )
}

/** The card on the hero: the cover where approved, else real counts and rows from the record. */
function RecordCard({ site }: { site: PublicSite }) {
  if (site.look.coverUrl) {
    return (
      <div className="screen" data-cover>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={site.look.coverUrl} alt="" />
      </div>
    )
  }
  const open = site.board.length + site.openPositions.length
  const jobRows = site.board.slice(0, 4).map((j) => ({ key: `j:${j.id}`, a: j.title, b: j.location ?? '', chip: 'Job', ok: false }))
  const benchRows = site.comingFree.slice(0, 4 - jobRows.length).map((c, n) => ({ key: `b:${c.listingId ?? n}`, a: c.name ?? c.headline ?? c.skills.slice(0, 2).join(' · '), b: c.location ?? '', chip: c.daysUntilFree <= 0 ? 'Free now' : 'Bench', ok: c.daysUntilFree <= 0 }))
  const feedRows = site.feed.slice(0, Math.max(0, 4 - jobRows.length - benchRows.length)).map((f) => ({ key: `f:${f.source.type}:${f.source.id}`, a: f.says, b: formatDayLong(f.on), chip: 'Update', ok: false }))
  const rows = [...jobRows, ...benchRows, ...feedRows]
  return (
    <div className="screen" data-cover aria-label={`${nameOf(site)} on its record`}>
      <div className="scr-top"><i /><i /><i /><span>{nameOf(site)} · on the record</span></div>
      <div className="scr-body">
        <div className="kpis">
          <div className="kpi"><div className="l">Open jobs</div><div className="v">{open}</div></div>
          <div className="kpi"><div className="l">Bench</div><div className="v">{site.comingFree.length}</div></div>
          <div className="kpi"><div className="l">Updates</div><div className="v">{site.feed.length}</div></div>
        </div>
        {rows.length > 0 && (
          <div className="rows">
            {rows.map((r) => <div key={r.key} className="row"><b>{r.a}</b><span>{r.b}</span><span className={`chip${r.ok ? ' ok' : ''}`}>{r.chip}</span></div>)}
          </div>
        )}
      </div>
    </div>
  )
}

function Links({ site }: { site: PublicSite }) {
  if (site.look.social.length === 0 && site.look.pages.length === 0) return null
  return (
    <div className="links">
      {site.look.pages.map((p) => <a key={p.slug} href={`/site/${site.slug}/p/${p.slug}`}>{p.title}</a>)}
      {site.look.social.length > 0 && (
        <ul aria-label="Social links" style={{ display: 'contents' }}>
          {site.look.social.map((s) => <li key={s.url} style={{ listStyle: 'none' }}><a href={s.url} rel="noopener noreferrer">{s.label}</a></li>)}
        </ul>
      )}
    </div>
  )
}

/** The hero: the firm's name, its tagline and intro, its actions, and the record card. */
function Hero({ site, keys, heading, compact }: { site: PublicSite; keys: SectionKey[]; heading?: string; compact?: boolean }) {
  const act = primaryAct(site, keys)
  const second = secondAct(site, keys, act?.href)
  const badge = site.verifiedDomain ? `Verified as ${site.verifiedDomain}` : site.locations.length > 0 ? site.locations.join(' · ') : `On Etyme since ${formatDayLong(site.liveSince)}`
  return (
    <>
    {compact && site.look.coverUrl && (
      // eslint-disable-next-line @next/next/no-img-element
      <div className="coverband" data-cover><img src={site.look.coverUrl} alt="" /></div>
    )}
    <section className={`hero${compact ? ' compact' : ''}`} data-public-section="site-header">
      <div className="in">
        <div>
          <span className="badge"><i />{badge}</span>
          {heading ? (
            <>
              <div className="who" style={{ marginTop: 16 }}><Mark site={site} size="md" /><Title site={site} /></div>
              <h2 className="hero-h">{heading}</h2>
            </>
          ) : (
            <Title site={site} />
          )}
          <p className="sub">{site.tagline}</p>
          {!compact && site.intro && <p className="sub" style={{ fontSize: 15.5, marginTop: 8 }}>{site.intro}</p>}
          {(act || second) && (
            <div className="ctas">
              {act && <a className="btn btn-w" href={act.href}>{act.label}</a>}
              {second && <a className="btn btn-o" href={second.href}>{second.label}</a>}
            </div>
          )}
          <Links site={site} />
        </div>
        {!compact && <RecordCard site={site} />}
      </div>
    </section>
    </>
  )
}

/** A section on the page: the eyebrow, then the section's own content in a card. */
function Block({ k, children }: { k: SectionKey; children: ReactNode }) {
  return (
    <section id={k} data-section={k} data-public-section={k} className={`block${k === 'ask' ? ' band' : ''}`} style={{ scrollMarginTop: 56 }}>
      <div className="in">
        <div className="eyebrow">{LABEL[k]}</div>
        <div className="panel">{children}</div>
      </div>
    </section>
  )
}

/** A section as a card in a column. */
function Panel({ k, children }: { k: SectionKey; children: ReactNode }) {
  return <section id={k} data-section={k} className="panel" style={{ scrollMarginTop: 56 }}><div className="eyebrow" style={{ marginBottom: 8 }}>{LABEL[k]}</div>{children}</section>
}

function About({ site }: { site: PublicSite }) {
  return (
    <section data-section="about" className="panel">
      <div className="eyebrow">About</div>
      <p style={{ margin: '8px 0 0', fontSize: 14.5 }}>{site.intro}</p>
      {site.locations.length > 0 && <p className="note">{site.locations.join(' · ')}</p>}
      {site.verifiedDomain && <p className="note ok">Verified as {site.verifiedDomain}</p>}
      {(site.look.pages.length > 0 || site.look.social.length > 0) && (
        <div className="links-col">
          {site.look.pages.map((p) => <a key={p.slug} href={`/site/${site.slug}/p/${p.slug}`}>{p.title}</a>)}
          {site.look.social.length > 0 && (
            <ul aria-label="Social links" style={{ display: 'contents' }}>
              {site.look.social.map((s) => <li key={s.url} style={{ listStyle: 'none' }}><a href={s.url} rel="noopener noreferrer">{s.label}</a></li>)}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}

/** The close band and footer. The three honesty lines are the same words in every layout. */
function Close({ site, keys }: { site: PublicSite; keys: SectionKey[] }) {
  const act = primaryAct(site, keys)
  const second = secondAct(site, keys, act?.href)
  return (
    <>
      {(act || second) && (
        <div className="in">
          <div className="close" data-section="close">
            <div><h2>{nameOf(site)}</h2><p>{site.tagline}</p></div>
            <div className="ctas">
              {act && <a className="btn btn-w" href={act.href}>{act.label}</a>}
              {second && <a className="btn btn-o" href={second.href}>{second.label}</a>}
            </div>
          </div>
        </div>
      )}
      <footer className="tfoot">
        <div className="in">
          <div className="fcols">
            <div><div className="fname"><Mark site={site} size="sm" />{nameOf(site)}</div><p className="note">{site.tagline}</p></div>
            <div><h4>On this page</h4><div className="links-col">{keys.slice(0, 6).map((k) => <a key={k} href={`#${k}`}>{LABEL[k]}</a>)}</div></div>
            {site.look.pages.length > 0 && <div><h4>Pages</h4><div className="links-col">{site.look.pages.map((p) => <a key={p.slug} href={`/site/${site.slug}/p/${p.slug}`}>{p.title}</a>)}</div></div>}
          </div>
          <div className="legal">
            <p>{site.name} has been on Etyme since {formatDayLong(site.liveSince)}.</p>
            {/* Being here is not a recommendation from us. */}
            <p>Everything counted on this page comes from work recorded on Etyme. It is not a recommendation from Etyme.</p>
          </div>
        </div>
      </footer>
    </>
  )
}

function Shell({ site, keys, children }: { site: PublicSite; keys: SectionKey[]; children: ReactNode }) {
  return (
    <div className="tsite" style={varsOf(site)} data-template={site.look.template} data-type-scale="prototype-162">
      {site.look.fontHref && <link rel="stylesheet" href={site.look.fontHref} data-tenant-fonts />}
      <TopBar site={site} keys={keys} />
      {children}
      <Close site={site} keys={keys} />
    </div>
  )
}

const FEED_KIND_LABEL: Record<string, string> = { JOB_POSTED: 'Job', BENCH_ADDED: 'Bench', PLACEMENT_MADE: 'Placed', COURSE_COMPLETED: 'Course' }

/** The feed's lines, each carrying the row it is read from, in the frame's grammar. */
function FeedLines({ site, grammar }: { site: PublicSite; grammar: 'cards' | 'ranked' | 'timeline' }) {
  if (site.feed.length === 0) return <EmptyState icon="feed" title="No updates yet" line={FEED_EMPTY(site.name)} />
  return (
    <ol className={`feed${grammar === 'cards' ? '' : ` ${grammar}`}`}>
      {site.feed.map((f, n) => {
        const attrs = { 'data-feed-kind': f.kind, 'data-source-type': f.source.type, 'data-source-id': f.source.id }
        const kind = <span className="kind">{FEED_KIND_LABEL[f.kind] ?? 'Update'}</span>
        const key = `${f.source.type}:${f.source.id}`
        if (grammar === 'ranked') {
          return (
            <li key={key} {...attrs}>
              <span className="n">{n + 1}</span>
              <div style={{ minWidth: 0 }}>
                <p className="says" style={{ marginTop: 0 }}>{f.says}</p>
                <p className="meta" style={{ margin: '6px 0 0' }}>{kind}{formatDayLong(f.on)}</p>
              </div>
            </li>
          )
        }
        if (grammar === 'timeline') {
          return (
            <li key={key} {...attrs}>
              <Mark site={site} size="sm" />
              <div style={{ minWidth: 0 }}>
                <p className="meta" style={{ margin: 0 }}><b className="who-name">{nameOf(site)}</b> · {formatDayLong(f.on)} {kind}</p>
                <p className="says">{f.says}</p>
              </div>
            </li>
          )
        }
        return (
          <li key={key} {...attrs} className="post">
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <Mark site={site} size="sm" />
              <div style={{ minWidth: 0 }}>
                <p style={{ margin: 0, fontWeight: 600, fontSize: 14 }}>{nameOf(site)}</p>
                <p className="meta" style={{ margin: 0 }}>{formatDayLong(f.on)}</p>
              </div>
              <span style={{ marginLeft: 'auto' }}>{kind}</span>
            </div>
            <p className="says" style={{ marginTop: 12 }}>{f.says}</p>
          </li>
        )
      })}
    </ol>
  )
}

/** The sections a frame draws itself are left out of the rest. */
const rest = (keys: SectionKey[], drawn: SectionKey[]) => keys.filter((k) => !drawn.includes(k))

/** Pages (the default): the full hero, then each section as a block in one column. */
export function StaticLayout({ site, nodes, keys }: Frame) {
  return (
    <Shell site={site} keys={keys}>
      <Hero site={site} keys={keys} />
      <TabsBar keys={keys} />
      <main>{keys.map((k) => <Block key={k} k={k}>{nodes[k]}</Block>)}</main>
    </Shell>
  )
}

const ABOUT_RAIL: SectionKey[] = ['track', 'skills', 'contact', 'credentials']

/** Profile feed: a cover, the firm's profile, an about column, updates as cards. */
export function ProfileFeedLayout({ site, nodes, keys }: Frame) {
  const rail = keys.filter((k) => ABOUT_RAIL.includes(k))
  const main = rest(keys, [...ABOUT_RAIL, 'feed'])
  return (
    <Shell site={site} keys={keys}>
      <div className="coverband" data-cover>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {site.look.coverUrl && <img src={site.look.coverUrl} alt="" />}
      </div>
      <header className="profile" data-public-section="site-header">
        <div className="in">
          <Mark site={site} size="lg" />
          <div style={{ minWidth: 0, paddingTop: 12 }}><Title site={site} /><p>{site.tagline}</p></div>
        </div>
      </header>
      <TabsBar keys={keys} />
      <div className="in cols rail-left">
        <aside className="stack">
          <About site={site} />
          {rail.map((k) => <Panel key={k} k={k}>{nodes[k]}</Panel>)}
        </aside>
        <main className="stack">
          {keys.includes('feed') && (
            <section id="feed" data-section="feed" aria-label="Updates">
              <div className="head-row" style={{ marginBottom: 12 }}><h2 className="h" style={{ fontSize: 24, margin: 0 }}>Updates</h2><span className="count">{site.feed.length}</span></div>
              <FeedLines site={site} grammar="cards" />
            </section>
          )}
          {main.map((k) => <Panel key={k} k={k}>{nodes[k]}</Panel>)}
        </main>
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
    <Shell site={site} keys={keys}>
      <Hero site={site} keys={keys} compact />
      <TabsBar keys={keys} />
      <div className="in cols rail-right">
        <main className="stack">
          {keys.includes('feed') && (
            <section id="feed" data-section="feed" className="panel">
              <div className="head-row"><h2 className="h" style={{ fontSize: 24, margin: 0 }}>Latest</h2><span className="count">{site.feed.length}</span></div>
              <div style={{ marginTop: 6 }}><FeedLines site={site} grammar="ranked" /></div>
            </section>
          )}
          {main.map((k) => <Panel key={k} k={k}>{nodes[k]}</Panel>)}
        </main>
        <aside className="stack">
          <About site={site} />
          {rail.map((k) => <Panel key={k} k={k}>{nodes[k]}</Panel>)}
        </aside>
      </div>
    </Shell>
  )
}

/** Timeline: one narrow column of short updates under the firm's profile. */
export function TimelineLayout({ site, nodes, keys }: Frame) {
  const main = rest(keys, ['feed'])
  return (
    <Shell site={site} keys={keys}>
      <Hero site={site} keys={keys} compact />
      <TabsBar keys={keys} />
      <div className="narrow">
        {keys.includes('feed') && (
          <section id="feed" data-section="feed" className="panel" style={{ padding: 0 }}>
            <div className="head-row" style={{ padding: '16px 18px 10px' }}><h2 className="h" style={{ fontSize: 22, margin: 0 }}>Updates</h2><span className="count">{site.feed.length}</span></div>
            <div style={{ borderTop: '1px solid var(--rule)' }}><FeedLines site={site} grammar="timeline" /></div>
          </section>
        )}
        <main className="stack" style={{ marginTop: 16 }}>{main.map((k) => <Panel key={k} k={k}>{nodes[k]}</Panel>)}</main>
      </div>
    </Shell>
  )
}

/** Marketplace: "Join global forces", the jobs and the people as tiles, then the full sections to act on them. */
export function MarketplaceLayout({ site, nodes, keys }: Frame) {
  const tiles = site.board.length + site.comingFree.length
  return (
    <Shell site={site} keys={keys}>
      <Hero site={site} keys={keys} heading="Join global forces" />
      <TabsBar keys={keys} />
      {tiles > 0 && (
        <section data-section="tiles" className="block in">
          <div className="head-row"><div><div className="eyebrow">Marketplace</div><h2 className="h">Jobs and people</h2></div><span className="count">{site.board.length} {site.board.length === 1 ? 'job' : 'jobs'} · {site.comingFree.length} {site.comingFree.length === 1 ? 'person' : 'people'}</span></div>
          <ul className="cards3">
            {site.board.map((j) => (
              <li key={`job:${j.id}`} data-tile-job={j.id} className="tile">
                <div className="head-row"><span className="ic">J</span><span className="kind">Job</span></div>
                <h3>{j.title}</h3>
                <p>{[j.type, j.location].filter(Boolean).join(' · ')}</p>
                <BenchSkills skills={j.skills} />
                <a className="arrow-link" href="#board"><span className="dot">→</span>See the job</a>
              </li>
            ))}
            {site.comingFree.map((c, n) => (
              <li key={`bench:${c.listingId ?? n}`} data-tile-bench={c.listingId ?? ''} className="tile">
                <div className="head-row"><span className="ic">{(c.name ?? c.headline ?? c.skills[0] ?? '·').slice(0, 1).toUpperCase()}</span><AvailabilityBadge c={c} /></div>
                <h3>{c.name ?? c.headline ?? c.skills.slice(0, 2).join(' · ')}</h3>
                {c.name && c.headline && <p>{c.headline}</p>}
                <BenchSkills skills={c.skills} />
                <a className="arrow-link" href="#comingFree"><span className="dot">→</span>See this person</a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <main>{keys.map((k) => <Block key={k} k={k}>{nodes[k]}</Block>)}</main>
    </Shell>
  )
}

/** Job board: the open jobs first, with the firm's areas in a side column. */
export function JobBoardLayout({ site, nodes, keys }: Frame) {
  const lead: SectionKey[] = ['board', 'openPositions']
  const main = rest(keys, lead)
  const open = site.board.length + site.openPositions.length
  return (
    <Shell site={site} keys={keys}>
      <Hero site={site} keys={keys} heading={`${open} open ${open === 1 ? 'job' : 'jobs'}`} compact />
      <TabsBar keys={keys} />
      <div className="in cols aside-left">
        <aside className="stack">
          {site.areas.length > 0 && (
            <nav aria-label="Areas" data-section="areas" className="panel">
              <div className="eyebrow">Areas</div>
              <ul className="areas">
                {site.areas.map((a) => <li key={a.name}><span>{a.name}</span>{a.evidence > 0 && <span className="count">{a.evidence}</span>}</li>)}
              </ul>
            </nav>
          )}
          <About site={site} />
        </aside>
        <main className="stack">
          {keys.filter((k) => lead.includes(k)).map((k) => <Panel key={k} k={k}>{nodes[k]}</Panel>)}
          {main.map((k) => <Panel key={k} k={k}>{nodes[k]}</Panel>)}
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
