import { createHash } from 'crypto'

/**
 * A tenant's site settings (records 111, 79, 121): the template is a layout,
 * never a look; the branding is stored on the tenant's record; the Owner's yes
 * approves exactly the values stored when she gave it.
 *
 * Pure. The routes read and write; this file decides.
 */

export const SITE_TEMPLATES = ['ASK_FIRST', 'FEED', 'BOARD', 'STATIC', 'PROFILE_FEED', 'RANKED_FEED', 'TIMELINE_FEED', 'MARKETPLACE', 'JOB_BOARD', 'LAUNCH', 'ESTABLISHED', 'COMMUNITY', 'BENCH'] as const
export type SiteTemplateKey = (typeof SITE_TEMPLATES)[number]

/**
 * Decision 179, rebuilt 2026-12-12 (Websites module): the five layouts a
 * tenant is offered (structure only; the skin and the firm's branding are
 * separate layers). The vendor portal is the sixth door, a client's other
 * door, and is not a layout. Every earlier value
 * still reads, mapped to its nearest new template (`templateFor` in
 * `lib/public-site/door`), and is not offered again.
 */
export const SITE_LAYOUTS = ['ESTABLISHED', 'LAUNCH', 'JOB_BOARD', 'BENCH', 'COMMUNITY'] as const satisfies readonly SiteTemplateKey[]
export const DEFAULT_SITE_TEMPLATE: SiteTemplateKey = 'STATIC'

/** Plain names an Owner reads, never the machine key. A layout is named by its shape, never by another product. */
export const SITE_TEMPLATE_NAMES: Record<SiteTemplateKey, string> = {
  ASK_FIRST: 'Ask first',
  FEED: 'Feed',
  BOARD: 'Board',
  STATIC: 'Pages',
  PROFILE_FEED: 'Profile feed',
  RANKED_FEED: 'Ranked list',
  TIMELINE_FEED: 'Timeline',
  MARKETPLACE: 'Marketplace',
  JOB_BOARD: 'Job board',
  LAUNCH: 'Launch',
  ESTABLISHED: 'Established',
  COMMUNITY: 'Community',
  BENCH: 'Bench',
}

/** One line under each layout's name in the picker. */
export const SITE_LAYOUT_SAYS: Record<(typeof SITE_LAYOUTS)[number], string> = {
  ESTABLISHED: 'The problem you solve beside your record, then what you staff.',
  LAUNCH: 'One bold promise and one action, for a firm starting out.',
  JOB_BOARD: 'Your first open jobs in the opening screen; the job is the action.',
  BENCH: 'Your bench\'s skills first, counted, then how to ask for someone.',
  COMMUNITY: 'Your updates first in a reading column, your record beside them.',
}

export function isOfferedLayout(v: unknown): v is (typeof SITE_LAYOUTS)[number] {
  return (SITE_LAYOUTS as readonly unknown[]).includes(v)
}

/** The font pairings on offer: a headline face and a body face. The list is the whole choice. */
export const FONT_PAIRINGS = {
  SERIF_SANS: 'Serif headlines, sans-serif body',
  SANS_SANS: 'Sans-serif throughout',
  SERIF_SERIF: 'Serif throughout',
} as const
export type FontPairingKey = keyof typeof FONT_PAIRINGS

/**
 * Record 167: any Google Fonts family, by name, for headings and for body.
 * Stored in the one font field as `gf:<heading>|<body>`, so the fingerprint the
 * Owner's yes covers already includes it. The three pairings stay as quick picks.
 */
const FAMILY = /^[A-Za-z0-9][A-Za-z0-9 ]{0,39}$/
export function isFontFamily(v: unknown): v is string {
  return typeof v === 'string' && FAMILY.test(v.trim()) && !/\s{2}/.test(v)
}
export type CustomFonts = { head: string; body: string }
/** Pure: the two family names a stored font value carries, or null for a quick pick or nothing. */
export function customFontsOf(v: string | null | undefined): CustomFonts | null {
  if (!v || !v.startsWith('gf:')) return null
  const [head, body] = v.slice(3).split('|')
  return isFontFamily(head) && isFontFamily(body) ? { head: head.trim(), body: body.trim() } : null
}
export function customFontsValue(f: CustomFonts): string {
  return `gf:${f.head.trim()}|${f.body.trim()}`
}
/** Pure: the one stylesheet address that loads the two families, from fonts.googleapis.com only. */
export function googleFontsHref(f: CustomFonts): string {
  const fam = (n: string) => `family=${encodeURIComponent(n).replace(/%20/g, '+')}:wght@400;600;700`
  const names = [...new Set([f.head, f.body])]
  return `https://fonts.googleapis.com/css2?${names.map(fam).join('&')}&display=swap`
}

export type SocialLink = { label: string; url: string }

/**
 * The visual identity. Record 164 adds the display name, the cover, the
 * favicon, whether the contact block shows, and social links; they are
 * optional so a row stored before them reads unchanged. The secondary color
 * is the accent. Branding never edits record content or the honesty lines.
 */
export type Branding = {
  logoRef: string | null
  primaryColor: string | null
  secondaryColor: string | null
  fontPairing: string | null
  displayName?: string | null
  coverRef?: string | null
  faviconRef?: string | null
  showContact?: boolean
  socialLinks?: SocialLink[]
}

export const NO_BRANDING: Branding = { logoRef: null, primaryColor: null, secondaryColor: null, fontPairing: null }

/** Every column the branding reads, for a `select`. One list, so every reader of the yes reads the same values. */
export const SITE_BRANDING_SELECT = {
  siteLogoRef: true, sitePrimaryColor: true, siteSecondaryColor: true, siteFontPairing: true,
  siteDisplayName: true, siteCoverRef: true, siteFaviconRef: true, siteShowContact: true, siteSocialLinks: true,
} as const

export type BrandingRow = {
  siteLogoRef?: string | null; sitePrimaryColor?: string | null; siteSecondaryColor?: string | null; siteFontPairing?: string | null
  siteDisplayName?: string | null; siteCoverRef?: string | null; siteFaviconRef?: string | null; siteShowContact?: boolean | null; siteSocialLinks?: unknown
} | null | undefined

/** Pure: the branding a stored row carries. */
export function brandingFromRow(c: BrandingRow): Branding {
  return {
    logoRef: c?.siteLogoRef ?? null, primaryColor: c?.sitePrimaryColor ?? null, secondaryColor: c?.siteSecondaryColor ?? null, fontPairing: c?.siteFontPairing ?? null,
    displayName: c?.siteDisplayName ?? null, coverRef: c?.siteCoverRef ?? null, faviconRef: c?.siteFaviconRef ?? null,
    showContact: c?.siteShowContact ?? true, socialLinks: socialOf(c?.siteSocialLinks),
  }
}

function socialOf(v: unknown): SocialLink[] {
  if (!Array.isArray(v)) return []
  return v.flatMap((x) => {
    const r = x as Record<string, unknown>
    return typeof r?.label === 'string' && typeof r?.url === 'string' && /^https:\/\//i.test(r.url) ? [{ label: r.label, url: r.url }] : []
  })
}

/** Pure: the columns a checked branding writes. */
export function brandingColumns(b: Branding) {
  return {
    siteLogoRef: b.logoRef, sitePrimaryColor: b.primaryColor, siteSecondaryColor: b.secondaryColor, siteFontPairing: b.fontPairing,
    siteDisplayName: b.displayName ?? null, siteCoverRef: b.coverRef ?? null, siteFaviconRef: b.faviconRef ?? null,
    siteShowContact: b.showContact ?? true, siteSocialLinks: b.socialLinks ?? [],
  }
}

export function isSiteTemplate(v: unknown): v is SiteTemplateKey {
  return (SITE_TEMPLATES as readonly unknown[]).includes(v)
}

const HEX = /^#[0-9a-fA-F]{6}$/

function colorOf(v: unknown, label: string): { value: string | null; error?: string } {
  if (v == null || v === '') return { value: null }
  if (typeof v !== 'string' || !HEX.test(v.trim())) return { value: null, error: `The ${label} color is written like #2B47E5: a hash and six letters or digits.` }
  return { value: v.trim().toUpperCase() }
}

/** A logo (or a cover, or a favicon) is an https address or the id of a file already stored; nothing else is accepted. */
function logoOf(v: unknown, what = 'logo'): { value: string | null; error?: string } {
  if (v == null || v === '') return { value: null }
  if (typeof v !== 'string') return { value: null, error: `The ${what} is an https address.` }
  const t = v.trim()
  if (t.length > 500) return { value: null, error: `The ${what} address is too long.` }
  if (/^https:\/\/[^\s]+$/i.test(t) || /^[a-z0-9]{20,40}$/i.test(t)) return { value: t }
  return { value: null, error: `The ${what} is an https address.` }
}

/** Pure: the branding as typed, checked. Every field is optional; null is the neutral default. */
export function checkBranding(input: unknown): { ok: true; value: Branding } | { ok: false; says: string } {
  const i = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const errors: string[] = []
  const logo = logoOf(i.logoRef)
  const p = colorOf(i.primaryColor, 'primary')
  const s = colorOf(i.secondaryColor, 'secondary')
  for (const r of [logo, p, s]) if (r.error) errors.push(r.error)
  let font: string | null = null
  const headIn = typeof i.headFont === 'string' ? i.headFont.trim() : ''
  const bodyIn = typeof i.bodyFont === 'string' ? i.bodyFont.trim() : ''
  if (headIn || bodyIn) {
    // Any Google Fonts family by name (record 167). One given, the other follows it.
    const head = headIn || bodyIn
    const body = bodyIn || headIn
    if (!isFontFamily(head) || !isFontFamily(body)) errors.push('A font is a Google Fonts family name of letters, digits and spaces, like Playfair Display.')
    else font = customFontsValue({ head, body })
  } else if (i.fontPairing != null && i.fontPairing !== '') {
    if (typeof i.fontPairing === 'string' && (i.fontPairing in FONT_PAIRINGS || customFontsOf(i.fontPairing))) font = i.fontPairing
    else errors.push(`Pick a font pairing from the list (${Object.values(FONT_PAIRINGS).join('; ')}), or type a Google Fonts family name.`)
  }
  const cover = logoOf(i.coverRef, 'cover image')
  const fav = logoOf(i.faviconRef, 'favicon')
  for (const r of [cover, fav]) if (r.error) errors.push(r.error)
  let displayName: string | null = null
  if (i.displayName != null && i.displayName !== '') {
    if (typeof i.displayName !== 'string' || i.displayName.trim().length > 80) errors.push('The display name is up to 80 characters.')
    else displayName = i.displayName.trim()
  }
  const socialLinks: SocialLink[] = []
  if (i.socialLinks != null) {
    if (!Array.isArray(i.socialLinks) || i.socialLinks.length > 6) errors.push('Add at most six social links.')
    else for (const l of i.socialLinks as Array<Record<string, unknown>>) {
      const label = typeof l?.label === 'string' ? l.label.trim() : ''
      const url = typeof l?.url === 'string' ? l.url.trim() : ''
      if (!label && !url) continue
      if (!label || label.length > 30) { errors.push('Each social link needs a label of up to 30 characters.'); break }
      if (!/^https:\/\/[^\s]+$/i.test(url) || url.length > 500) { errors.push(`The link for ${label} is an https address.`); break }
      socialLinks.push({ label, url })
    }
  }
  const showContact = i.showContact === false ? false : true
  if (errors.length) return { ok: false, says: errors.join(' ') }
  return { ok: true, value: { logoRef: logo.value, primaryColor: p.value, secondaryColor: s.value, fontPairing: font, displayName, coverRef: cover.value, faviconRef: fav.value, showContact, socialLinks } }
}

/** Pure: the fingerprint the Owner's yes is tied to. Same values, same fingerprint; any change, a new one. */
export function brandingFingerprint(b: Branding): string {
  const parts = [b.logoRef ?? '', (b.primaryColor ?? '').toUpperCase(), (b.secondaryColor ?? '').toUpperCase(), b.fontPairing ?? '']
  // Record 164's fields join the fingerprint only once one is set, so a yes
  // given before they existed still covers the same four values.
  const more = [b.displayName ?? '', b.coverRef ?? '', b.faviconRef ?? '', b.showContact === false ? 'hide-contact' : '', JSON.stringify(b.socialLinks ?? [])]
  if (more.some((m, n) => (n === 4 ? m !== '[]' : m !== ''))) parts.push(...more)
  const norm = parts.join('\u0001')
  return createHash('sha256').update(norm).digest('hex').slice(0, 32)
}

/** Pure: whether anything the yes covers differs between two sets of values. */
export function brandingChanged(a: Branding, b: Branding): boolean {
  return brandingFingerprint(a) !== brandingFingerprint(b)
}

/** Pure: is there anything stored for a yes to approve. A bare yes over nothing is refused. */
export function brandingIsStored(b: Branding): boolean {
  return Boolean(b.primaryColor)
}

/**
 * Pure: the yes counts only while the values stored now are the values it was
 * given over. A yes with no fingerprint (the bare dated yes of before the
 * values were stored) never counts.
 */
export function approvalHolds(approvedAt: Date | null | undefined, approvedHash: string | null | undefined, stored: Branding): boolean {
  return Boolean(approvedAt && approvedHash && approvedHash === brandingFingerprint(stored))
}

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}

/** Pure: the WCAG contrast ratio of two #RRGGBB colors, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** Pure: sentences warning about colors that are hard to read. Never changes a color (record 79). */
export function contrastWarnings(b: Branding): string[] {
  const out: string[] = []
  for (const [label, c] of [['primary', b.primaryColor], ['secondary', b.secondaryColor]] as const) {
    if (c && contrastRatio(c, '#FFFFFF') < 4.5) out.push(`Your ${label} color is hard to read as text on white (contrast ${contrastRatio(c, '#FFFFFF').toFixed(1)}; 4.5 is the minimum). It is kept as you set it.`)
  }
  return out
}

export type SitePage = { slug: string; title: string; body: string }
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Pure: the page list as typed, checked. A page is a slug, a title and its words. */
export function checkPages(input: unknown): { ok: true; value: SitePage[] } | { ok: false; says: string } {
  if (!Array.isArray(input)) return { ok: false, says: 'Send the pages as a list.' }
  if (input.length > 12) return { ok: false, says: 'A site has at most 12 pages.' }
  const seen = new Set<string>()
  const out: SitePage[] = []
  for (const p of input as Array<Record<string, unknown>>) {
    const slug = typeof p?.slug === 'string' ? p.slug.trim().toLowerCase() : ''
    const title = typeof p?.title === 'string' ? p.title.trim() : ''
    const body = typeof p?.body === 'string' ? p.body.trim() : ''
    if (!SLUG.test(slug) || slug.length > 40) return { ok: false, says: 'Each page needs an address of lowercase words joined by dashes, like about-us.' }
    if (!title || title.length > 120) return { ok: false, says: 'Each page needs a title of up to 120 characters.' }
    if (body.length > 8000) return { ok: false, says: `The page "${title}" is over 8,000 characters. Shorten it.` }
    if (seen.has(slug)) return { ok: false, says: `Two pages share the address ${slug}. Each page needs its own.` }
    seen.add(slug)
    out.push({ slug, title, body })
  }
  return { ok: true, value: out }
}
