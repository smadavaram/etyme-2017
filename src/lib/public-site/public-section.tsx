import type { ReactNode } from 'react'
import { CONTAINER, SECTION_Y, TYPE, SERIF, CTA_PRIMARY, CTA_LINK, CTA_ROW, TONES, type Tone } from './grid'

/**
 * One public section block on the one grid (`./grid`). Eyebrow, heading,
 * lead, the caller's body, then at most one filled primary and any number
 * of plain links, all starting on the container's left line. The padding
 * is the same at top and bottom on every section of every public page.
 *
 * The data attributes are what the alignment check measures
 * (`scripts/public-grid-check.mjs`): `data-public-section` on the band,
 * `data-grid-container` on the container, `data-grid-heading` on the
 * heading and `data-grid-cta` on the action row.
 *
 * `bare` draws the band and container only, for a block that brings its
 * own heading and its own <section> (the LearnAI section), which marks
 * its own heading; the band is then a <div>.
 */
export interface PublicSectionProps {
  id?: string
  tone?: Tone
  eyebrow?: string
  heading?: string
  lead?: string
  primary?: { t: string; href: string }
  links?: readonly { t: string; href: string }[]
  /** A short line after the actions, in the muted color. */
  note?: ReactNode
  bare?: boolean
  /** 1 for the page's own title (a page's first section); every other section is 2. Same scale either way. */
  level?: 1 | 2
  /** Drawn above the eyebrow, on the same left line: a selling page's category line and its tabs. */
  above?: ReactNode
  /** Actions the caller draws itself (a counted link, a demo door), in the same action row; still at most one filled. */
  actions?: ReactNode
  /** One quiet line after the action row, still inside the section: the security line. */
  after?: ReactNode
  children?: ReactNode
}

export function PublicSection({ id, tone = 'canvas', eyebrow, heading, lead, primary, links = [], note, bare = false, level = 2, above, actions: own, after, children }: PublicSectionProps) {
  const t = TONES[tone]
  const actions = primary || links.length > 0 || note || own
  // A bare band wraps a block that is its own <section>, so it is a <div>: no section inside a section.
  const Band = bare ? 'div' : 'section'
  const H = level === 1 ? 'h1' : 'h2'
  return (
    <Band id={id} data-public-section={id ?? ''} data-tone={tone} className={`scroll-mt-20 ${t.bg} ${t.text} ${SECTION_Y}`}>
      <div data-grid-container="" className={CONTAINER}>
        {!bare && (heading || eyebrow || above) && (
          <div className={TYPE.measure}>
            {above}
            {eyebrow && <p className={`${TYPE.eyebrow} ${t.eyebrow}`}>{eyebrow}</p>}
            {heading && <H data-grid-heading="" className={TYPE.heading} style={SERIF}>{heading}</H>}
            {lead && <p className={`${TYPE.lead} opacity-90`}>{lead}</p>}
          </div>
        )}
        {children}
        {!bare && actions && (
          <div data-grid-cta="" className={CTA_ROW}>
            {primary && <a href={primary.href} className={CTA_PRIMARY}>{primary.t}</a>}
            {own}
            {links.map((l) => <a key={l.href + l.t} href={l.href} className={`${CTA_LINK} ${t.link}`}>{l.t}</a>)}
            {note && <p className={`text-[15px] ${t.muted}`}>{note}</p>}
          </div>
        )}
        {!bare && after}
      </div>
    </Band>
  )
}
