import type { CSSProperties, ReactNode } from 'react'
import type { PublicSite } from '@/lib/public-site'
import type { SectionKey } from '@/lib/public-site/site-look'
import { FEED_EMPTY } from '@/lib/public-site/board'
import { formatDayLong } from '@/lib/format-date'
import { AvailabilityBadge, BenchSkills, EmptyState } from './site-view'
import './layouts.css'

/**
 * Record 164, agency-first skins (Pax, 2026-12-06: "the firm's own branding
 * drives the entire look; Etyme is invisible"). The six layouts a tenant
 * chooses for its home page. Each is a frame around the same sections, read
 * once by `sectionsOf` from the one record: the same jobs, the same bench,
 * the same feed lines, the same Ask and the same footer lines in every
 * layout. A layout moves and frames; it never adds, drops or rewords a fact.
 * "Like" a feed means its grammar only.
 *
 * The look comes only from the tenant's own Settings (colors, fonts, logo,
 * cover, name, tagline), and only while the Owner's yes covers them
 * (`lookFor`). Unbranded, a page draws in neutral graphite with a generated
 * treatment, never in Etyme's own palette, cream or serif. Every proof
 * figure is a count read from the record. Record 159 holds: one filled
 * action per section, status as badges, no paragraph above a list.
 */

export type Nodes = Partial<Record<SectionKey, ReactNode>>
type Frame = { site: PublicSite; nodes: Nodes; keys: SectionKey[] }

const nameOf = (site: PublicSite) => site.look.displayName ?? site.name

/** The words a section is known by on the page's bars and headings. */
const LABEL: Record<SectionKey, string> = {
  board: 'Jobs', openPositions: 'Positions', comingFree: 'Bench', feed: 'Updates', ask: 'Ask',
  contact: 'Contact', track: 'Track record', skills: 'Skills', credentials: 'Credentials', courses: 'Courses',
  learn: 'Learn', featured: 'Featured', proof: 'Proof', reputation: 'Reputation', joinBench: 'Join the bench', pods: 'Teams',
}

/** The tenant's look as the stylesheet's variables. Empty where nothing is branded: the page draws in neutral graphite. */
function varsOf(site: PublicSite): CSSProperties {
  const l = site.look
  const v: Record<string, string> = {}
  if (l.primary) v['--t-primary'] = l.primary
  if (l.secondary) v['--t-accent'] = l.secondary
  if (l.headFont) v['--t-head'] = l.headFont
  if (l.bodyFont) v['--t-body'] = l.bodyFont
  return v as CSSProperties
}

/** The firm's mark: its logo where approved, else its first letter. */
function Mark({ site, size }: { site: PublicSite; size: 'sm' | 'md' | 'lg' | 'xl' }) {
  if (site.look.logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={site.look.logoUrl} alt={`${site.name} logo`} className={`mark ${size}`} />
  }
  return <span aria-hidden className={`mark ${size}`}>{nameOf(site).slice(0, 1).toUpperCase()}</span>
}

/** The proof band's figures, each a count read from the record. A figure that is zero is left off, never padded. */
export function proofOf(site: PublicSite): { label: string; value: number }[] {
  const all = [
    { label: site.board.length + site.openPositions.length === 1 ? 'Open job' : 'Open jobs', value: site.board.length + site.openPositions.length },
    { label: 'On the bench', value: site.comingFree.length },
    { label: site.track.placements === 1 ? 'Placement' : 'Placements', value: site.track.placements },
    { label: site.courses.length === 1 ? 'Course' : 'Courses', value: site.learnOpen ? site.courses.length : 0 },
    // Decision 170: seats open on the teams the firm listed.
    { label: 'Open team seats', value: (site.pods ?? []).reduce((n, p) => n + p.openSeats, 0) },
  ]
  return all.filter((f) => f.value > 0)
}

function Proof({ site, tone }: { site: PublicSite; tone: 'on-hero' | 'band' | 'inline' }) {
  const figs = proofOf(site)
  if (figs.length === 0) {
    return <div className={`proof ${tone}`} data-proof><div className="fig"><b>{formatDayLong(site.liveSince)}</b><span>On the record since</span></div></div>
  }
  return (
    <div className={`proof ${tone}`} data-proof>
      {figs.map((f) => <div key={f.label} className="fig" data-proof-figure={f.label}><b>{f.value}</b><span>{f.label}</span></div>)}
    </div>
  )
}

/** The one filled action a frame offers: join the bench where open, else the jobs, else Ask. */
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
    { href: '#learn', label: 'Start learning', k: 'learn' },
  ]
  // Never point at a section that is empty today (record 167): it would lead to "none".
  const has = (k: SectionKey) => (k === 'board' ? site.board.length > 0 : k === 'comingFree' ? site.comingFree.length > 0 : k === 'feed' ? site.feed.length > 0 : true)
  return options.find((o) => keys.includes(o.k) && o.href !== first && has(o.k)) ?? null
}

function Acts({ site, keys, light }: { site: PublicSite; keys: SectionKey[]; light?: boolean }) {
  const act = primaryAct(site, keys)
  const second = secondAct(site, keys, act?.href)
  if (!act && !second) return null
  return (
    <div className="ctas">
      {act && <a className={`btn ${light ? 'btn-light' : 'btn-fill'}`} href={act.href}>{act.label}</a>}
      {second && <a className={`btn ${light ? 'btn-ghost-light' : 'btn-ghost'}`} href={second.href}>{second.label} <span aria-hidden>→</span></a>}
    </div>
  )
}

/** The firm's own imagery: its cover where approved, else a treatment generated from its colors and mark. */
function Art({ site, className }: { site: PublicSite; className?: string }) {
  return (
    <div className={`art ${className ?? ''}`} data-cover>
      {site.look.coverUrl
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={site.look.coverUrl} alt="" />
        : <><span className="glow g1" /><span className="glow g2" /><span className="grid" /><span className="water" aria-hidden>{nameOf(site).slice(0, 1).toUpperCase()}</span></>}
    </div>
  )
}

function Nav({ site, keys, over }: { site: PublicSite; keys: SectionKey[]; over?: boolean }) {
  const act = primaryAct(site, keys)
  return (
    <header className={`nav${over ? ' over' : ''}`} data-public-section="site-bar">
      <div className="in">
        <a className="brand" href={`/site/${site.slug}`}><Mark site={site} size="sm" /><span>{nameOf(site)}</span></a>
        <nav className="menu" aria-label="Main">
          {keys.filter((k) => k !== 'joinBench').slice(0, 5).map((k) => <a key={k} href={`#${k}`}>{LABEL[k]}</a>)}
          {site.look.pages.map((p) => <a key={p.slug} href={`/site/${site.slug}/p/${p.slug}`}>{p.title}</a>)}
        </nav>
        {act && <a className={`btn ${over ? 'btn-light' : 'btn-fill'} sm`} href={act.href}>{act.label}</a>}
      </div>
    </header>
  )
}

function Social({ site }: { site: PublicSite }) {
  if (site.look.social.length === 0) return null
  return (
    <ul className="social" aria-label="Social links">
      {site.look.social.map((s) => <li key={s.url}><a href={s.url} rel="noopener noreferrer">{s.label}</a></li>)}
    </ul>
  )
}

/** A section: a short heading in the firm's type, then the record's own content. */
function Section({ k, children, tone }: { k: SectionKey; children: ReactNode; tone?: 'soft' | 'plain' | 'deep' }) {
  return (
    <section id={k} data-section={k} data-public-section={k} className={`sec ${tone ?? 'plain'}`}>
      <div className="in">
        <h2 className="sec-h">{LABEL[k]}</h2>
        <div className="sec-body">{children}</div>
      </div>
    </section>
  )
}

/** A section as a card in a column. */
function Card({ k, children }: { k: SectionKey; children: ReactNode }) {
  return <section id={k} data-section={k} className="card"><h2 className="card-h">{LABEL[k]}</h2>{children}</section>
}

function About({ site }: { site: PublicSite }) {
  return (
    <section data-section="about" className="card">
      <h2 className="card-h">About</h2>
      {site.intro && <p className="about">{site.intro}</p>}
      {site.locations.length > 0 && <p className="meta">{site.locations.join(' · ')}</p>}
      {site.verifiedDomain && <p className="meta ok">✓ Verified as {site.verifiedDomain}</p>}
      {site.look.pages.length > 0 && (
        <div className="links-col">{site.look.pages.map((p) => <a key={p.slug} href={`/site/${site.slug}/p/${p.slug}`}>{p.title} <span aria-hidden>→</span></a>)}</div>
      )}
      <Social site={site} />
    </section>
  )
}

/** The close band and footer. The honesty lines are the same words in every layout. */
function Close({ site, keys }: { site: PublicSite; keys: SectionKey[] }) {
  const act = primaryAct(site, keys)
  return (
    <>
      {act && (
        <section className="closer" data-section="close">
          <Art site={site} className="closer-art" />
          <div className="in">
            <h2>{nameOf(site)}</h2>
            <p>{site.tagline}</p>
            <Acts site={site} keys={keys} light />
          </div>
        </section>
      )}
      <footer className="tfoot">
        <div className="in">
          <div className="fcols">
            <div><div className="fname"><Mark site={site} size="sm" />{nameOf(site)}</div><p className="meta">{site.tagline}</p><Social site={site} /></div>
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

function Shell({ site, keys, skin, children }: { site: PublicSite; keys: SectionKey[]; skin: string; children: ReactNode }) {
  return (
    <div className="tsite" style={varsOf(site)} data-template={site.look.template} data-skin={skin} data-agency-first>
      {site.look.fontHref && <link rel="stylesheet" href={site.look.fontHref} data-tenant-fonts />}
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
    <ol className={`feed ${grammar}`}>
      {site.feed.map((f, n) => {
        const attrs = { 'data-feed-kind': f.kind, 'data-source-type': f.source.type, 'data-source-id': f.source.id }
        const kind = <span className={`kind k-${(FEED_KIND_LABEL[f.kind] ?? 'Update').toLowerCase()}`}>{FEED_KIND_LABEL[f.kind] ?? 'Update'}</span>
        const key = `${f.source.type}:${f.source.id}`
        if (grammar === 'ranked') {
          return (
            <li key={key} {...attrs}>
              <span className="n">{n + 1}</span>
              <div className="body">
                <p className="says">{f.says}</p>
                <p className="meta">{kind}<span>{formatDayLong(f.on)}</span></p>
              </div>
            </li>
          )
        }
        if (grammar === 'timeline') {
          return (
            <li key={key} {...attrs}>
              <Mark site={site} size="md" />
              <div className="body">
                <p className="meta"><b>{nameOf(site)}</b><span>@{site.slug}</span><span>· {formatDayLong(f.on)}</span></p>
                <p className="says">{f.says}</p>
                <p className="meta">{kind}</p>
              </div>
            </li>
          )
        }
        return (
          <li key={key} {...attrs} className="post">
            <div className={`post-band k-${(FEED_KIND_LABEL[f.kind] ?? 'Update').toLowerCase()}`}>{kind}</div>
            <div className="post-in">
              <div className="post-who"><Mark site={site} size="sm" /><div><b>{nameOf(site)}</b><span>{formatDayLong(f.on)}</span></div></div>
              <p className="says">{f.says}</p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

/** The sections a frame draws itself are left out of the rest. */
const rest = (keys: SectionKey[], drawn: SectionKey[]) => keys.filter((k) => !drawn.includes(k))

/** Pages (the default): a full-bleed agency hero on the firm's imagery, a proof band, then each section in rhythm. */
export function StaticLayout({ site, nodes, keys }: Frame) {
  return (
    <Shell site={site} keys={keys} skin="agency">
      <div className="stage">
        <Art site={site} className="stage-art" />
        <Nav site={site} keys={keys} over />
        <section className="hero-agency" data-public-section="site-header">
          <div className="in">
            <p className="kicker">{site.verifiedDomain ?? (site.locations.length > 0 ? site.locations.join(' · ') : nameOf(site))}</p>
            <h1 data-site-name>{nameOf(site)}</h1>
            <p className="lede">{site.tagline}</p>
            <Acts site={site} keys={keys} light />
          </div>
        </section>
        <div className="in"><Proof site={site} tone="on-hero" /></div>
      </div>
      {site.intro && <section className="intro in"><p>{site.intro}</p></section>}
      <main>{keys.map((k, n) => <Section key={k} k={k} tone={n % 2 === 0 ? 'plain' : 'soft'}>{nodes[k]}</Section>)}</main>
    </Shell>
  )
}

const ABOUT_RAIL: SectionKey[] = ['track', 'skills', 'contact', 'credentials']

/** Profile feed: a wide cover, the firm's mark over it, a stat row, an about column, updates as posts. */
export function ProfileFeedLayout({ site, nodes, keys }: Frame) {
  const rail = keys.filter((k) => ABOUT_RAIL.includes(k))
  const main = rest(keys, [...ABOUT_RAIL, 'feed'])
  return (
    <Shell site={site} keys={keys} skin="profile">
      <Nav site={site} keys={keys} />
      <div className="in"><Art site={site} className="cover" /></div>
      <header className="profile" data-public-section="site-header">
        <div className="in">
          <Mark site={site} size="xl" />
          <div className="who">
            <h1 data-site-name>{nameOf(site)}</h1>
            <p>{site.tagline}</p>
            <Proof site={site} tone="inline" />
          </div>
          <Acts site={site} keys={keys} />
        </div>
      </header>
      <nav className="pills in" aria-label="On this page">{keys.map((k) => <a key={k} href={`#${k}`}>{LABEL[k]}</a>)}</nav>
      <div className="in cols rail-left">
        <aside className="stack"><About site={site} />{rail.map((k) => <Card key={k} k={k}>{nodes[k]}</Card>)}</aside>
        <main className="stack">
          {keys.includes('feed') && (
            <section id="feed" data-section="feed" aria-label="Updates"><div className="row-h"><h2 className="card-h">Updates</h2><span className="count">{site.feed.length}</span></div><FeedLines site={site} grammar="cards" /></section>
          )}
          {main.map((k) => <Card key={k} k={k}>{nodes[k]}</Card>)}
        </main>
      </div>
    </Shell>
  )
}

const SIDE_RAIL: SectionKey[] = ['joinBench', 'track', 'skills', 'contact', 'credentials']

/** Ranked list: a banner strip, a dense numbered list of updates, the firm's side column. */
export function RankedListLayout({ site, nodes, keys }: Frame) {
  const rail = keys.filter((k) => SIDE_RAIL.includes(k))
  const main = rest(keys, [...SIDE_RAIL, 'feed'])
  return (
    <Shell site={site} keys={keys} skin="ranked">
      <Nav site={site} keys={keys} />
      <Art site={site} className="banner" />
      <header className="ranked-head" data-public-section="site-header">
        <div className="in">
          <Mark site={site} size="lg" />
          <div className="who"><h1 data-site-name>{nameOf(site)}</h1><p>{site.tagline}</p></div>
          <Acts site={site} keys={keys} />
        </div>
      </header>
      <div className="in cols rail-right">
        <main className="stack">
          {keys.includes('feed') && (
            <section id="feed" data-section="feed" className="card flush">
              <div className="row-h pad"><h2 className="card-h">Latest</h2><span className="count">{site.feed.length}</span></div>
              <FeedLines site={site} grammar="ranked" />
            </section>
          )}
          {main.map((k) => <Card key={k} k={k}>{nodes[k]}</Card>)}
        </main>
        <aside className="stack sticky">
          <section className="card side-proof"><h2 className="card-h">At a glance</h2><Proof site={site} tone="inline" /></section>
          <About site={site} />
          {rail.map((k) => <Card key={k} k={k}>{nodes[k]}</Card>)}
        </aside>
      </div>
    </Shell>
  )
}

/** Timeline: one narrow column on a deep ground in the firm's color, short updates under its profile. */
export function TimelineLayout({ site, nodes, keys }: Frame) {
  const main = rest(keys, ['feed'])
  return (
    <Shell site={site} keys={keys} skin="timeline">
      <Nav site={site} keys={keys} />
      <div className="tl">
        <Art site={site} className="tl-cover" />
        <header className="tl-head" data-public-section="site-header">
          <Mark site={site} size="xl" />
          <h1 data-site-name>{nameOf(site)}</h1>
          <p className="handle">@{site.slug}</p>
          <p className="bio">{site.tagline}</p>
          <Proof site={site} tone="inline" />
          <Acts site={site} keys={keys} />
        </header>
        {keys.includes('feed') && (
          <section id="feed" data-section="feed" className="tl-feed" aria-label="Updates"><FeedLines site={site} grammar="timeline" /></section>
        )}
        <main className="stack tl-rest">{main.map((k) => <Card key={k} k={k}>{nodes[k]}</Card>)}</main>
      </div>
    </Shell>
  )
}

/** Marketplace: "Join global forces", a launch-page hero, jobs and people as product tiles, then the sections to act on them. */
export function MarketplaceLayout({ site, nodes, keys }: Frame) {
  const tiles = site.board.length + site.comingFree.length
  return (
    <Shell site={site} keys={keys} skin="market">
      <div className="stage market-stage">
        <Art site={site} className="stage-art" />
        <Nav site={site} keys={keys} over />
        <section className="hero-market" data-public-section="site-header">
          <div className="in">
            <div className="who-row"><Mark site={site} size="md" /><span data-site-name>{nameOf(site)}</span></div>
            <h1>Join global forces</h1>
            <p className="lede">{site.tagline}</p>
            <Acts site={site} keys={keys} light />
            <Proof site={site} tone="on-hero" />
          </div>
        </section>
      </div>
      {tiles > 0 && (
        <section data-section="tiles" className="sec plain">
          <div className="in">
            <div className="row-h"><h2 className="sec-h">Jobs and people</h2><span className="count">{site.board.length} {site.board.length === 1 ? 'job' : 'jobs'} · {site.comingFree.length} {site.comingFree.length === 1 ? 'person' : 'people'}</span></div>
            <ul className="tiles">
              {site.board.map((j) => (
                <li key={`job:${j.id}`} data-tile-job={j.id} className="tile job">
                  <div className="tile-top"><span className="kind k-job">Job</span></div>
                  <h3>{j.title}</h3>
                  <p>{[j.type, j.location].filter(Boolean).join(' · ')}</p>
                  <BenchSkills skills={j.skills} />
                  <a className="tile-go" href="#board">See the job <span aria-hidden>→</span></a>
                </li>
              ))}
              {site.comingFree.map((c, n) => (
                <li key={`bench:${c.listingId ?? n}`} data-tile-bench={c.listingId ?? ''} className="tile person">
                  <div className="tile-top"><span className="avatar">{(c.name ?? c.headline ?? c.skills[0] ?? '·').slice(0, 1).toUpperCase()}</span><AvailabilityBadge c={c} /></div>
                  <h3>{c.name ?? c.headline ?? c.skills.slice(0, 2).join(' · ')}</h3>
                  {c.name && c.headline && <p>{c.headline}</p>}
                  <BenchSkills skills={c.skills} />
                  <a className="tile-go" href="#comingFree">See this person <span aria-hidden>→</span></a>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
      <main>{keys.map((k, n) => <Section key={k} k={k} tone={n % 2 === 0 ? 'soft' : 'plain'}>{nodes[k]}</Section>)}</main>
    </Shell>
  )
}

/** Job board: a careers hero with the open-job count, area chips, the jobs first, the firm in a side column. */
export function JobBoardLayout({ site, nodes, keys }: Frame) {
  const lead: SectionKey[] = ['board', 'openPositions']
  const main = rest(keys, lead)
  const open = site.board.length + site.openPositions.length
  return (
    <Shell site={site} keys={keys} skin="careers">
      <Nav site={site} keys={keys} />
      <section className="careers" data-public-section="site-header">
        <Art site={site} className="careers-art" />
        <div className="in">
          <div className="who-row"><Mark site={site} size="md" /><span data-site-name>{nameOf(site)}</span></div>
          {open > 0
            ? <h1><span className="big">{open}</span> open {open === 1 ? 'job' : 'jobs'}</h1>
            : <h1>Careers at <span className="big">{nameOf(site)}</span></h1>}
          <p className="lede">{site.tagline}</p>
          {site.areas.length > 0 && (
            <nav aria-label="Areas" data-section="areas" className="chips">
              {site.areas.map((a) => <a key={a.name} href="#board">{a.name}{a.evidence > 0 && <span className="count">{a.evidence}</span>}</a>)}
            </nav>
          )}
        </div>
      </section>
      <div className="in cols aside-right">
        <main className="stack">
          {keys.filter((k) => lead.includes(k)).map((k) => <Card key={k} k={k}>{nodes[k]}</Card>)}
          {main.map((k) => <Card key={k} k={k}>{nodes[k]}</Card>)}
        </main>
        <aside className="stack sticky">
          <section className="card side-proof"><h2 className="card-h">Why {nameOf(site)}</h2><Proof site={site} tone="inline" /></section>
          <About site={site} />
        </aside>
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
