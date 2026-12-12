/**
 * The door's BRANDING layer (decision 179): the firm's own logo, colors,
 * fonts, name and cover, exactly as saved in its Settings and only while the
 * Owner's yes covers them (`lookFor`). Branding is handed to the page as CSS
 * variables (--b-*) and never touches structure (the template) or the look's
 * scale and surfaces (the skin). Unbranded, nothing is set, and the door
 * draws in neutral graphite: never Etyme's palette.
 *
 * Colors are never changed. Where text sits on the firm's own color, the
 * text is chosen (white or near-black) so it stays readable; the firm's
 * color itself is drawn as saved.
 *
 * Pure: no database, no React.
 */
import type { SiteLook } from './site-look'

export type DoorBranding = {
  name: string
  logoUrl: string | null
  coverUrl: string | null
  fontHref: string | null
  /** The CSS variables the page wears. Empty where nothing is approved. */
  vars: Record<string, string>
}

const HEX = /^#[0-9a-f]{6}$/i

function luminance(hex: string): number {
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
}

/** The text drawn on a filled area of the firm's color: whichever of white or near-black reads better. The color itself is untouched. */
export function inkOn(hex: string): '#ffffff' | '#111114' {
  if (!HEX.test(hex)) return '#ffffff'
  const l = luminance(hex)
  const onWhite = 1.05 / (l + 0.05)
  const onDark = (l + 0.05) / (luminance('#111114') + 0.05)
  return onWhite >= onDark ? '#ffffff' : '#111114'
}

export function doorBranding(look: SiteLook, name: string): DoorBranding {
  const vars: Record<string, string> = {}
  if (look.primary && HEX.test(look.primary)) {
    vars['--b-primary'] = look.primary
    vars['--b-on-primary'] = inkOn(look.primary)
  }
  if (look.secondary && HEX.test(look.secondary)) vars['--b-accent'] = look.secondary
  if (look.headFont) vars['--b-head'] = look.headFont
  if (look.bodyFont) vars['--b-body'] = look.bodyFont
  return {
    name: look.displayName || name,
    logoUrl: look.logoUrl,
    coverUrl: look.coverUrl,
    fontHref: look.fontHref,
    vars,
  }
}
