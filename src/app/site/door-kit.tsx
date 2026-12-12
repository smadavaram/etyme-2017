import type { CSSProperties, ReactNode } from 'react'
import type { PublicSite } from '@/lib/public-site'
import './[slug]/layouts.css'

/**
 * Decision 170: the frame every party door shares (agency, vendor portal,
 * resume portal). Party-first: the colors, fonts, logo and cover are the
 * party's own, and unbranded it draws in neutral graphite. Etyme's palette,
 * cream canvas and serif never appear; the stylesheet is the agency skins'
 * own (record 164), and its test reads it.
 */

export type Brand = {
  name: string
  logoUrl: string | null
  coverUrl: string | null
  primary: string | null
  accent: string | null
  headFont: string | null
  bodyFont: string | null
  fontHref: string | null
}

/** A firm's approved branding as a door's brand. Nothing unapproved is drawn. */
export function brandOf(site: PublicSite): Brand {
  const l = site.look
  return {
    name: l.displayName ?? site.name, logoUrl: l.logoUrl, coverUrl: l.coverUrl,
    primary: l.primary, accent: l.secondary, headFont: l.headFont, bodyFont: l.bodyFont, fontHref: l.fontHref,
  }
}

function varsOf(b: Brand): CSSProperties {
  const v: Record<string, string> = {}
  if (b.primary) v['--t-primary'] = b.primary
  if (b.accent) v['--t-accent'] = b.accent
  if (b.headFont) v['--t-head'] = b.headFont
  if (b.bodyFont) v['--t-body'] = b.bodyFont
  return v as CSSProperties
}

export function DoorMark({ brand, size }: { brand: Brand; size: 'sm' | 'md' | 'lg' | 'xl' }) {
  if (brand.logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={brand.logoUrl} alt={`${brand.name} logo`} className={`mark ${size}`} />
  }
  return <span aria-hidden className={`mark ${size}`}>{brand.name.slice(0, 1).toUpperCase()}</span>
}

/** The party's own imagery: its cover where it set one, else a treatment made from its colors. */
export function DoorArt({ brand, className }: { brand: Brand; className?: string }) {
  return (
    <div className={`art ${className ?? ''}`} data-cover>
      {brand.coverUrl
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={brand.coverUrl} alt="" />
        : <><span className="glow g1" /><span className="glow g2" /><span className="grid" /><span className="water" aria-hidden>{brand.name.slice(0, 1).toUpperCase()}</span></>}
    </div>
  )
}

export type Fig = { label: string; value: number | string }

export function DoorProof({ figs, tone }: { figs: Fig[]; tone: 'on-hero' | 'band' | 'inline' }) {
  if (figs.length === 0) return null
  return (
    <div className={`proof ${tone}`} data-proof>
      {figs.map((f) => <div key={f.label} className="fig" data-proof-figure={f.label}><b>{f.value}</b><span>{f.label}</span></div>)}
    </div>
  )
}

export type Act = { href: string; label: string }

/** The hero every door opens on: the party's imagery, its name, one filled action. */
export function DoorHero({
  brand, home, kicker, title, lede, act, second, figs, menu,
}: {
  brand: Brand; home: string; kicker: string; title: string; lede: string
  act: Act | null; second?: Act | null; figs: Fig[]; menu: Act[]
}) {
  // Decision 213: the door's header stays on screen with its one filled ask, so it sits above the
  // hero, not inside it (a sticky bar inside the hero would scroll away with it).
  return (
    <>
      <header className="nav sticky" data-public-section="site-bar">
        <div className="in">
          <a className="brand" href={home}><DoorMark brand={brand} size="sm" /><span>{brand.name}</span></a>
          <nav className="menu" aria-label="Main">{menu.map((m) => <a key={m.href} href={m.href}>{m.label}</a>)}</nav>
          {/* Decision 213: on a phone the same links fold into one Menu, so none is lost; a details element opens with JavaScript off. */}
          {menu.length > 0 && (
            <details className="phone-menu" data-door-menu="">
              <summary aria-label="Menu">Menu</summary>
              <div className="phone-menu-list">{menu.map((m) => <a key={m.href} href={m.href}>{m.label}</a>)}</div>
            </details>
          )}
          {act && <a className="btn btn-fill sm" href={act.href}>{act.label}</a>}
        </div>
      </header>
    <div className="stage">
      <DoorArt brand={brand} className="stage-art" />
      <section className="hero-agency" data-public-section="site-header">
        <div className="in">
          <p className="kicker">{kicker}</p>
          <h1 data-site-name>{title}</h1>
          <p className="lede">{lede}</p>
          {(act || second) && (
            <div className="ctas">
              {act && <a className="btn btn-light" href={act.href}>{act.label}</a>}
              {second && <a className="btn btn-ghost-light" href={second.href}>{second.label} <span aria-hidden>→</span></a>}
            </div>
          )}
        </div>
      </section>
      <div className="in"><DoorProof figs={figs} tone="on-hero" /></div>
    </div>
    </>
  )
}

/** A section in the door's rhythm: a short heading in the party's type, then the record's own content. */
export function DoorSection({ id, title, tone, children }: { id: string; title: string; tone?: 'plain' | 'soft'; children: ReactNode }) {
  return (
    <section id={id} data-section={id} data-public-section={id} className={`sec ${tone ?? 'plain'}`}>
      <div className="in">
        <h2 className="sec-h">{title}</h2>
        <div className="sec-body">{children}</div>
      </div>
    </section>
  )
}

/** The frame: the party's variables and fonts, the content, and the honesty line every door carries. */
export function DoorShell({ brand, skin, honesty, children }: { brand: Brand; skin: string; honesty: string; children: ReactNode }) {
  return (
    <div className="tsite" style={varsOf(brand)} data-skin={skin} data-door={skin} data-agency-first>
      {brand.fontHref && <link rel="stylesheet" href={brand.fontHref} data-tenant-fonts />}
      {children}
      <footer className="tfoot">
        <div className="in">
          <div className="fcols"><div><div className="fname"><DoorMark brand={brand} size="sm" />{brand.name}</div></div></div>
          <div className="legal"><p>{honesty}</p><p><a href="https://etyme.com" data-powered-by="">Powered by Etyme</a></p></div>
        </div>
      </footer>
    </div>
  )
}
