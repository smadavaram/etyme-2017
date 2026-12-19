/**
 * The one public grid (Item 0, Sharath's public-pages pass, Pax's rulings
 * of 2026-12-02): every public page draws its sections on these lines, so
 * two pages overlaid line up. Derived from the LOCKED home hero, which is
 * the standard and is not changed here: its container (`max-w-6xl`, 16px
 * gutters on a phone, 24px from 640), its section heading and its filled
 * "Start free" pill.
 *
 * Each token is written twice on purpose: once as the Tailwind classes a
 * page draws, once as the pixel figure the alignment check
 * (`scripts/public-grid-check.mjs`) measures against. A unit test holds
 * the two equal, so the check can never measure a grid the page does not draw.
 *
 * Prototype: `prototypes/item0-grid-2026-12-03.html`.
 */

/** The container every section, the header, the footer and the close band share. */
export const CONTAINER = 'mx-auto max-w-6xl px-4 sm:px-6'

/** One spacing scale, in 4px steps; nothing on the grid uses a gap outside it. */
export const SPACE = { 3: 12, 4: 16, 6: 24, 7: 28, 8: 32, 11: 44, 16: 64 } as const

/** A section pads the same at top and bottom: 44px on a phone, 64px from 640. */
export const SECTION_Y = 'py-11 sm:py-16'

/** The breakpoint where gutters and rhythm step up (Tailwind's `sm`). */
export const SM = 640

/** The figures the alignment check measures, per viewport width. */
export const GRID = {
  container: 1152,
  gutter: (width: number) => (width >= SM ? SPACE[6] : SPACE[4]),
  sectionPad: (width: number) => (width >= SM ? SPACE[16] : SPACE[11]),
  /** Where the container's content starts on a page this wide. */
  left: (width: number) => {
    const g = width >= SM ? SPACE[6] : SPACE[4]
    return Math.max(0, (width - GRID.container) / 2) + g
  },
  right: (width: number) => {
    const g = width >= SM ? SPACE[6] : SPACE[4]
    return width - Math.max(0, (width - GRID.container) / 2) - g
  },
  tolerance: 1,
} as const

/** The type scale, from the hero's own section headings. */
export const TYPE = {
  eyebrow: 'mb-3 text-[13px] font-bold uppercase tracking-[0.12em]',
  heading: 'text-[30px] font-semibold leading-[1.12] tracking-[-0.01em] sm:text-[40px]',
  lead: 'mt-3.5 max-w-[720px] text-[17.5px]',
  /** A block's title inside a section: one step under the heading, the same on every page. */
  subheading: 'text-[22px] font-semibold leading-tight tracking-[-0.01em]',
  /** Body text inside a section. */
  body: 'text-[16px] leading-relaxed',
  measure: 'max-w-[720px]',
} as const

export const SERIF = { fontFamily: 'var(--serif)' /* decision 213: the brand kit's one headline stack */ } as const

/** The one filled action: the hero's Start free pill. */
export const CTA_PRIMARY =
  'inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full bg-etyme-action px-6 py-3 text-[16px] font-semibold text-white hover:opacity-90'

/** Every other action: a plain underlined link. */
export const CTA_LINK = 'inline-flex min-h-11 items-center text-[16px] font-semibold underline underline-offset-4 hover:opacity-90'

/** The gap between blocks inside one section body. */
export const BLOCK_GAP = 'mt-11 first:mt-0'

/** The row a section's actions sit in, starting on the container's left line. */
export const CTA_ROW = 'mt-7 flex flex-wrap items-center gap-4'

/**
 * The backgrounds a section may take: brand tokens only
 * (tailwind.config.ts etyme-*). Sections alternate canvas and surface;
 * ink is the one dark band. Since the homepage rebuild (Pax, 2026-12-14),
 * the accent color is the buy button's alone: eyebrows are muted and
 * ordinary links are ink.
 */
export const TONES = {
  canvas: { bg: 'bg-etyme-canvas', text: 'text-etyme-ink', eyebrow: 'text-etyme-muted', link: 'text-etyme-ink', muted: 'text-etyme-muted' },
  surface: { bg: 'bg-etyme-surface', text: 'text-etyme-ink', eyebrow: 'text-etyme-muted', link: 'text-etyme-ink', muted: 'text-etyme-muted' },
  ink: { bg: 'bg-etyme-ink', text: 'text-etyme-canvas', eyebrow: 'text-etyme-canvas/75', link: 'text-etyme-canvas', muted: 'text-etyme-canvas/75' },
} as const
export type Tone = keyof typeof TONES
