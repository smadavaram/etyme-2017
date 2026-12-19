import type { CSSProperties, ReactNode } from 'react'
import type { PublicSite } from '@/lib/public-site'
import type { SectionKey } from '@/lib/public-site/site-look'
import { doorModel, portalModel, DEMO_BAND, DEMO_TAG, type DoorModel, type DoorSlot, type ProofFact } from '@/lib/public-site/door'
import { doorBranding, type DoorBranding } from '@/lib/public-site/door-branding'
import { formatDayLong } from '@/lib/format-date'
import { legalHref, LEGAL_TITLES, STANDARD_TEXT_SAYS, OWN_TEXT_SAYS } from '@/lib/public-site/site-legal'
import './door.css'
import './door-skins.css'

/**
 * The Websites module's doors (decision 179, rebuilt 2026-12-12). Three
 * layers, each on its own attribute and never merged:
 *
 *   data-template  structure (`door-template.ts`, `door.css`)
 *   data-skin      look (`door-skin.ts`, `door-skins.css`)
 *   --b-*          the firm's branding, set only while the Owner's yes covers it
 *
 * Every door opens on the reader's problem (data-problem), then the promise,
 * then ONE filled action (data-primary), then the record's proof. The record
 * sections arrive already drawn (`sectionsOf`); the door frames them and
 * never rewords a fact. A demo firm's door says DEMO in its bar and beside
 * every count. Etyme's name appears only where the firm opted in to "Runs on
 * Etyme" (decision 164); hosting is part of the platform and never a line here.
 */

export type Nodes = Partial<Record<SectionKey, ReactNode>>

function Mark({ b }: { b: DoorBranding }) {
  if (b.logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={b.logoUrl} alt={`${b.name} logo`} className="d-mark" />
  }
  return <span aria-hidden className="d-mark">{b.name.slice(0, 1).toUpperCase()}</span>
}

function Primary({ act }: { act: { label: string; href: string } }) {
  return <a className="d-btn" data-primary href={act.href}>{act.label}</a>
}

function Figure({ f, demo }: { f: ProofFact; demo: boolean }) {
  const isDate = f.label === 'on the record since'
  return (
    <li data-proof-figure={f.label}>
      <b>{isDate ? formatDayLong(f.value) : f.value}</b>
      <span>{f.label}</span>
      {demo && !isDate && <em className="d-demo-tag" data-demo-tag>{DEMO_TAG}</em>}
    </li>
  )
}

function ProofList({ m, className }: { m: DoorModel; className: string }) {
  return (
    <ul className={className} data-proof>
      {m.proof.map((f) => <Figure key={f.label} f={f} demo={m.demo} />)}
    </ul>
  )
}

/** The proof card beside the problem: the firm's record, read, not claimed. */
function RecordCard({ m, b, title }: { m: DoorModel; b: DoorBranding; title: string }) {
  return (
    <aside className="d-card" aria-label={title}>
      {b.coverUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="d-card-cover" src={b.coverUrl} alt="" />
      )}
      <p className="d-card-h">{title}</p>
      <ProofList m={m} className="d-card-proof" />
    </aside>
  )
}

function JobRows({ m }: { m: DoorModel }) {
  if (m.jobs.length === 0) return <p className="d-none" data-empty="jobs">No job is open today.</p>
  const more = m.jobsTotal - m.jobs.length
  return (
    <div className="d-jobs-wrap">
      <ul className="d-jobs" data-hero-jobs>
        {m.jobs.map((j) => (
          <li key={j.id} data-hero-job={j.id}>
            <a href={j.href}>
              <b>{j.title}</b>
              {j.facts.length > 0 && <span>{j.facts.join(' · ')}</span>}
              {m.demo && <em className="d-demo-tag" data-demo-tag>{DEMO_TAG}</em>}
            </a>
          </li>
        ))}
      </ul>
      {more > 0 && <a className="d-more" href={m.jobs[0].href}>and {more} more open {more === 1 ? 'job' : 'jobs'}</a>}
    </div>
  )
}

function SkillTiles({ m }: { m: DoorModel }) {
  if (m.skills.length === 0) return <p className="d-none" data-empty="skills">The bench lists its skills here once its consultants say yes to being shown.</p>
  return (
    <div className="d-skills-wrap">
      <ul className="d-skills" data-hero-skills>
        {m.skills.map((s) => (
          <li key={s.skill} data-skill={s.skill}>
            <b>{s.count}</b>
            <span>{s.skill}</span>
            {m.demo && <em className="d-demo-tag" data-demo-tag>{DEMO_TAG}</em>}
          </li>
        ))}
      </ul>
      <p className="d-small">Each count is consultants on the bench who said yes to being shown, by skill. No one is named.</p>
    </div>
  )
}

function Hero({ site, m, b }: { site: PublicSite; m: DoorModel; b: DoorBranding }) {
  const where = site.locations[0]
  return (
    <div className="d-hero-in" data-hero={m.hero}>
      <div className="d-hero-text">
        <p className="d-eyebrow">{m.kind === 'PORTAL' ? `${b.name} · Supplier portal` : [b.name, where].filter(Boolean).join(' · ')}</p>
        <h1 className="d-problem" data-problem>{m.problem}</h1>
        <p className="d-promise">{m.promise}</p>
        <div className="d-acts"><Primary act={m.primary} /></div>
        {m.hero === 'center' && <ProofList m={m} className="d-proof-inline" />}
      </div>
      {m.hero === 'split-record' && <RecordCard m={m} b={b} title="On the record" />}
      {m.hero === 'portal' && <RecordCard m={m} b={b} title="Open to suppliers" />}
      {m.hero === 'job-list' && <JobRows m={m} />}
      {m.hero === 'skill-grid' && <SkillTiles m={m} />}
      {(m.hero === 'center' || m.hero === 'compact') && b.coverUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="d-cover" src={b.coverUrl} alt="" />
      )}
    </div>
  )
}

/** Right after the hero. Where the hero already carries the proof, this says where the counts come from. */
function Evidence({ m }: { m: DoorModel }) {
  if (m.proofInHero) {
    return <p className="d-source" data-proof-source>Every count above is read from the record of work done here. Nothing is estimated.</p>
  }
  return <ProofList m={m} className="d-proof" />
}

/** The lane's skills, without the one the lane is named after. */
export function laneSkills(l: { name: string; skills: readonly string[] }): string[] {
  return l.skills.filter((s) => s.trim().toLowerCase() !== l.name.trim().toLowerCase()).slice(0, 5)
}

function Lanes({ m }: { m: DoorModel }) {
  return (
    <>
      <h2>What we staff</h2>
      <ul className="d-lanes">
        {m.lanes.map((l) => (
          <li key={l.name} data-lane={l.name}>
            <h3>{l.name}</h3>
            {/* Decision 213: a skill that is the lane's own name is not said twice. */}
            {laneSkills(l).length > 0 && <p>{laneSkills(l).join(' · ')}</p>}
          </li>
        ))}
      </ul>
    </>
  )
}

function About({ site, m }: { site: PublicSite; m: DoorModel }) {
  return (
    <>
      <h2>About {m.name}</h2>
      {m.about.map((line) => <p key={line} className="d-line">{line}</p>)}
      {site.credentials.length > 0 && (
        <ul className="d-tags">{site.credentials.map((c) => <li key={c.what}>{c.what}</li>)}</ul>
      )}
    </>
  )
}

function Process({ m }: { m: DoorModel }) {
  return (
    <>
      <h2>How it works</h2>
      <ol className="d-steps">
        {m.process.map((s, i) => (
          <li key={s.title}><span className="d-n">{i + 1}</span><h3>{s.title}</h3><p>{s.line}</p></li>
        ))}
      </ol>
    </>
  )
}

function Reach({ site, m, nodes }: { site: PublicSite; m: DoorModel; nodes: Nodes }) {
  return (
    <>
      {/* Decision 213: no heading without a control under it. With an Ask box the section points at it; without one it is not drawn.
          The link stands only where the page draws the box: a suppliers' door has none (UI defect R5, "two dead anchors"). */}
      {nodes.contact ?? (site.askBox && nodes.ask
        ? <><h2>Talk to {m.name}</h2><p className="d-line"><a href="#ask">Ask {m.name} a question</a></p></>
        : null)}
    </>
  )
}

/**
 * Trainings (Sharath, 2026-12-15): first among the content sections. The
 * free course's opening is one tap away and needs no sign-in to look; every
 * link stays on this firm's learning site, so finishing a course lands on
 * this firm's bench offer. The featured courses and the proof are the record's
 * own sections (`sectionsOf`), drawn here instead of lower down, so the
 * Owner's pick, the tenant color and the count floor hold unchanged. The
 * firm's full course list, where it shows one, sits under them.
 */
function Trainings({ m, nodes }: { m: DoorModel; nodes: Nodes }) {
  const t = m.trainings
  if (!t) return null
  // The record's own sections, each still marked as itself, drawn here instead of lower down.
  const part = (k: SectionKey) => nodes[k] ? <div data-section={k} className={`d-train-part d-train-${k}`}>{nodes[k]}</div> : null
  return (
    <>
      <h2>Trainings</h2>
      <p className="d-line">Free courses that get you ready for work, from {m.name}. Start without an account.</p>
      <p className="d-train-go"><a className="d-train-entry" href={t.entry.href} data-trainings-entry>{t.entry.label}</a></p>
      {part('learn')}
      {part('featured')}
      {t.free.length > 0 && (
        <>
          <h3 className="d-train-h">Free courses, by where you are now</h3>
          <ul className="d-train" data-trainings-free>
            {t.free.map((c) => (
              <li key={c.href}><a href={c.href}><span className="d-train-t">{c.label}</span><span className="d-train-m">{c.line}</span></a></li>
            ))}
          </ul>
        </>
      )}
      {part('proof')}
      {!nodes.learn && t.offer && <p className="d-source">{t.offer}</p>}
      {part('courses')}
    </>
  )
}

/** A side rail on wide screens (COMMUNITY): the proof beside the reading column, and a plain link to the one action. */
function Rail({ m }: { m: DoorModel }) {
  return (
    <aside className="d-rail" aria-label="On the record">
      <p className="d-card-h">On the record</p>
      <ProofList m={m} className="d-card-proof" />
      <a className="d-rail-link" href={m.primary.href}>{m.primary.label}</a>
    </aside>
  )
}

export type DoorNav = { href: string; label: string }

/**
 * The frame every door shares: the bar, the DEMO band, the sections in the
 * template's order, and the footer. Branding arrives only as variables; the
 * template and the skin only as attributes. "Runs on Etyme" shows only where
 * the firm turned it on in Settings (decision 164); it is never required.
 */
/** The bar every door page opens with: the DEMO band where it applies, the firm's mark and name, its sections. */
function DoorTop({ b, demo, home, nav, ask }: { b: DoorBranding; demo: boolean; home: string; nav: DoorNav[]; ask?: { href: string; label: string } }) {
  return (
    <>
      {b.fontHref && <link rel="stylesheet" href={b.fontHref} data-tenant-fonts />}
      <a className="d-skip" href="#main">Skip to content</a>
      {demo && <p className="d-demo-band" data-demo-band role="note">{DEMO_BAND}</p>}
      <header className="d-bar">
        <div className="d-bar-in">
          <a className="d-brand" href={home}><Mark b={b} /><span>{b.name}</span>{demo && <em className="d-demo-tag" data-demo-tag>{DEMO_TAG}</em>}</a>
          <nav aria-label="Sections" className="d-nav">
            {nav.map((n) => <a key={n.href} href={n.href}>{n.label}</a>)}
          </nav>
          {/* Decision 213: the one ask stays reachable after a scroll, on the sticky bar */}
          {ask && <a className="d-btn d-bar-ask" data-bar-ask="" href={ask.href}>{ask.label}</a>}
        </div>
      </header>
    </>
  )
}

/** The footer every door page closes with. Etyme is named only where the firm opted in. */
function DoorFoot({ site, b, honesty }: { site: PublicSite; b: DoorBranding; honesty: string }) {
  return (
    <footer className="d-foot">
      <div className="d-in">
        <p>{b.name} · on the record since {formatDayLong(site.recordSince ?? site.liveSince)}.</p>
        <p>{honesty}</p>
        <p className="d-legal" data-legal-links=""><a href={legalHref(site.slug, 'TERMS')}>{LEGAL_TITLES.TERMS}</a><span aria-hidden="true"> · </span><a href={legalHref(site.slug, 'PRIVACY')}>{LEGAL_TITLES.PRIVACY}</a></p>
        {site.runsOnEtyme === true && <p><a href="https://etyme.com" data-runs-on="">Runs on Etyme</a></p>}
      </div>
    </footer>
  )
}

export function DoorFrame({
  site, m, nav, draw, honesty,
}: {
  site: PublicSite; m: DoorModel; nav: DoorNav[]; draw: (s: DoorSlot) => ReactNode; honesty: string
}) {
  const b = doorBranding(site.look, site.name)
  const section = (s: DoorSlot) => (
    <section key={s} id={s} data-door-section={s} data-section={s} className={`d-sec d-s-${s}`}>
      <div className="d-in">{s === 'hero' ? <Hero site={site} m={m} b={b} /> : draw(s)}</div>
    </section>
  )
  const [first, ...rest] = m.slots
  return (
    <div
      className="door"
      data-kind={m.kind}
      data-template={m.template ?? m.kind}
      data-skin={m.skin}
      data-branded={site.look.branded ? '' : undefined}
      data-demo={m.demo ? '' : undefined}
      style={b.vars as CSSProperties}
    >
      <DoorTop b={b} demo={m.demo} home="#main" nav={nav} ask={m.primary} />
      <main id="main">
        {section(first)}
        <div className={m.rail ? 'd-body d-has-rail' : 'd-body'}>
          <div className="d-col">{rest.map(section)}</div>
          {m.rail && <Rail m={m} />}
        </div>
      </main>
      <DoorFoot site={site} b={b} honesty={honesty} />
    </div>
  )
}

function drawCompany(site: PublicSite, m: DoorModel, nodes: Nodes) {
  return (s: DoorSlot): ReactNode => {
    switch (s) {
      case 'evidence': return <Evidence m={m} />
      case 'trainings': return <Trainings m={m} nodes={nodes} />
      case 'lanes': return <Lanes m={m} />
      case 'about': return <About site={site} m={m} />
      case 'process': return <Process m={m} />
      case 'reach': return <Reach site={site} m={m} nodes={nodes} />
      default: return nodes[s as SectionKey]
    }
  }
}

/** The agency door, in whichever of the five layouts the firm chose. */
export function DoorView({ site, nodes }: { site: PublicSite; nodes: Nodes }) {
  const m = doorModel(site, Object.keys(nodes) as SectionKey[])
  const nav: DoorNav[] = [
    ...(m.slots.includes('trainings') ? [{ href: '#trainings', label: 'Trainings' }] : []),
    ...(m.slots.includes('lanes') ? [{ href: '#lanes', label: 'Services' }] : []),
    ...(m.slots.includes('board') ? [{ href: '#board', label: 'Jobs' }] : []),
    ...(m.slots.includes('comingFree') ? [{ href: '#comingFree', label: 'Bench' }] : []),
    ...site.look.pages.map((p) => ({ href: `/site/${site.slug}/p/${p.slug}`, label: p.title })),
    { href: '#about', label: 'About' },
    { href: '#reach', label: 'Contact' },
  ]
  return (
    <DoorFrame
      site={site} m={m} nav={nav} draw={drawCompany(site, m, nodes)}
      honesty="Every count on this page is read from work recorded here. Nothing on it is a recommendation."
    />
  )
}

/**
 * The sixth door: a client's supplier portal, under the same skin and
 * branding layers. Its record parts (the signed-in book, the open jobs, the
 * form to become a supplier) are drawn by the portal page and passed in.
 */
export function PortalDoorView({ site, parts }: { site: PublicSite; parts: { book: ReactNode; open: ReactNode; become: ReactNode } }) {
  const m = portalModel(site, ['openPositions'])
  const company = drawCompany(site, m, {})
  const draw = (s: DoorSlot): ReactNode => {
    if (s === 'openPositions') return <>{parts.book}<h2>Open to any supplier</h2>{parts.open}</>
    if (s === 'reach') return <div id="become">{parts.become}</div>
    if (s === 'reputation') return null
    return company(s)
  }
  return (
    <DoorFrame
      site={site} m={m} draw={draw}
      nav={[{ href: '#openPositions', label: 'Open jobs' }, { href: '#process', label: 'How it works' }]}  // Become a supplier is the bar's one ask, never also a menu link (decision 213)
      honesty="Counts on this page are read from work recorded here. Rates are agreed with each supplier and are not published."
    />
  )
}

/**
 * One of the firm's own saved pages (record 111), in the same layout, look
 * and branding as its door, never Etyme's palette (Websites module,
 * 2026-12-12). The title and words are the Owner's, shown as saved.
 */
export function DoorPageView({ site, page, honesty, legal }: { site: PublicSite; page: { title: string; body: string }; honesty?: string; legal?: 'TERMS' | 'PRIVACY' }) {
  const m = doorModel(site, [])
  const b = doorBranding(site.look, site.name)
  const home = `/site/${encodeURIComponent(site.slug)}`
  const paragraphs = page.body.split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean)
  return (
    <div
      className="door"
      data-kind="PAGE"
      data-template={m.template ?? m.kind}
      data-skin={m.skin}
      data-branded={site.look.branded ? '' : undefined}
      data-demo={m.demo ? '' : undefined}
      style={b.vars as CSSProperties}
    >
      <DoorTop b={b} demo={m.demo} home={home} nav={[{ href: home, label: 'Home' }]} />
      <main id="main">
        <section data-door-section="page" data-public-section="page" data-legal={legal} className="d-sec d-s-page">
          <div data-grid-container="" className="d-in d-page">
            <p className="d-eyebrow"><a href={home}>{b.name}</a></p>
            <h1 data-grid-heading="" className="d-page-title">{page.title}</h1>
            <div className="d-page-body">
              {paragraphs.map((t, i) => <p key={i}>{t}</p>)}
            </div>
          </div>
        </section>
      </main>
      <DoorFoot site={site} b={b} honesty={honesty ?? 'Everything on this page is written by the firm itself. Nothing on it is a recommendation.'} />
    </div>
  )
}

/**
 * The firm's Terms or Privacy page (Sharath, 2026-12-15), in its door's
 * look. The firm's own text says so; the platform's standard text says it is
 * the standard text, so nobody reads it as the firm's own words.
 */
export function DoorLegalView({ site, legal }: { site: PublicSite; legal: { kind: 'TERMS' | 'PRIVACY'; title: string; body: string; isStandard: boolean } }) {
  return <DoorPageView site={site} page={{ title: legal.title, body: legal.body }} legal={legal.kind} honesty={legal.isStandard ? STANDARD_TEXT_SAYS : OWN_TEXT_SAYS} />
}
