import type { CSSProperties, ReactNode } from 'react'
import type { PublicSite } from '@/lib/public-site'
import type { SectionKey } from '@/lib/public-site/site-look'
import { doorModel, type DoorModel, type DoorSlot } from '@/lib/public-site/door'
import { formatDayLong } from '@/lib/format-date'
import './door.css'

/**
 * Decision 179: the door. Three layers, each on its own attribute:
 * data-template (structure), data-skin (look), and the firm's branding as
 * CSS variables (--b-*), set only while the Owner's yes covers them. The
 * record sections arrive already drawn (`sectionsOf`); the door frames them
 * and never rewords a fact. One filled action per section (data-primary).
 */

export type Nodes = Partial<Record<SectionKey, ReactNode>>

/** The firm's branding, and only the firm's: colors and faces as variables. Empty where nothing is approved. */
function brandingVars(site: PublicSite): CSSProperties {
  const l = site.look
  const v: Record<string, string> = {}
  if (l.primary) v['--b-primary'] = l.primary
  if (l.secondary) v['--b-accent'] = l.secondary
  if (l.headFont) v['--b-head'] = l.headFont
  if (l.bodyFont) v['--b-body'] = l.bodyFont
  return v as CSSProperties
}

function Mark({ site, m }: { site: PublicSite; m: DoorModel }) {
  if (site.look.logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={site.look.logoUrl} alt={`${site.name} logo`} className="d-mark" />
  }
  return <span aria-hidden className="d-mark">{m.name.slice(0, 1).toUpperCase()}</span>
}

function Primary({ act }: { act: { label: string; href: string } }) {
  return <a className="d-btn" data-primary href={act.href}>{act.label}</a>
}

function Hero({ site, m }: { site: PublicSite; m: DoorModel }) {
  const where = site.locations[0]
  return (
    <div className="d-hero-in">
      <div className="d-hero-text">
        <p className="d-eyebrow">{[m.name, where].filter(Boolean).join(' · ')}</p>
        <h1 className="d-problem" data-problem>{m.problem}</h1>
        <p className="d-promise">{m.promise}</p>
        <div className="d-acts"><Primary act={m.primary} /></div>
      </div>
      {site.look.coverUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="d-cover" src={site.look.coverUrl} alt="" />
      )}
    </div>
  )
}

function ProofStrip({ m }: { m: DoorModel }) {
  return (
    <ul className="d-proof" data-proof>
      {m.proof.map((f) => (
        <li key={f.label} data-proof-figure={f.label}>
          <b>{f.label === 'on the record since' ? formatDayLong(f.value) : f.value}</b>
          <span>{f.label}</span>
        </li>
      ))}
    </ul>
  )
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

export function DoorView({ site, nodes }: { site: PublicSite; nodes: Nodes }) {
  const m = doorModel(site, Object.keys(nodes) as SectionKey[])
  const draw = (s: DoorSlot): ReactNode => {
    switch (s) {
      case 'hero': return <Hero site={site} m={m} />
      case 'evidence': return <ProofStrip m={m} />
      case 'lanes': return <Lanes m={m} />
      case 'about': return <About site={site} m={m} />
      case 'process': return <Process m={m} />
      case 'reach': return <Reach site={site} m={m} nodes={nodes} />
      default: return nodes[s]
    }
  }
  return (
    <div className="door" data-template={m.template} data-skin={m.skin} data-branded={site.look.branded ? '' : undefined} style={brandingVars(site)}>
      {site.look.fontHref && <link rel="stylesheet" href={site.look.fontHref} data-tenant-fonts />}
      <a className="d-skip" href="#main">Skip to content</a>
      <header className="d-bar">
        <a className="d-brand" href="#main"><Mark site={site} m={m} /><span>{m.name}</span></a>
        <nav aria-label="Sections" className="d-nav">
          {m.slots.includes('lanes') && <a href="#lanes">Services</a>}
          {m.slots.includes('board') && <a href="#board">Jobs</a>}
          {m.slots.includes('comingFree') && <a href="#comingFree">Bench</a>}
          {site.look.pages.map((p) => <a key={p.slug} href={`/site/${site.slug}/p/${p.slug}`}>{p.title}</a>)}
          <a href="#about">About</a>
          <a href="#reach">Contact</a>
        </nav>
        {/* Decision 213: the one ask stays reachable after a scroll, on the sticky bar */}
        <a className="d-btn d-bar-ask" data-bar-ask="" href={m.primary.href}>{m.primary.label}</a>
      </header>
      <main id="main">
        {m.slots.map((s) => (
          <section key={s} id={s} data-door-section={s} data-section={s} className={`d-sec d-s-${s}`}>
            <div className="d-in">{draw(s)}</div>
          </section>
        ))}
      </main>
      <footer className="d-foot">
        <div className="d-in">
          <p>{m.name} · on the record since {formatDayLong(site.recordSince ?? site.liveSince)}.</p>
          <p>Every count on this page is read from work recorded here. Nothing on it is a recommendation.</p>
          <p><a href="https://etyme.com" data-powered-by="">Powered by Etyme</a></p>
        </div>
      </footer>
    </div>
  )
}
