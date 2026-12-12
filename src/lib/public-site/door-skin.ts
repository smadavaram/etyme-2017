/**
 * The door's SKIN layer (decision 179): a look over any template. Type
 * scale, spacing, surfaces, corners, depth and motion. A skin never holds a
 * firm's words, logo or colors and never decides structure; it is drawn
 * from `door-skins.css` under `[data-skin=…]`, reading the firm's colors
 * only through the branding variables.
 *
 * Pure: no database, no React.
 */
import type { DoorKind } from './door-template'

export const DOOR_SKINS = ['CLASSIC', 'BOLD', 'SOCIAL', 'STUDIO'] as const
export type DoorSkin = (typeof DOOR_SKINS)[number]

/** Plain names an Owner reads in Settings, with one line each. A look is named by its feel, never by another product. */
export const SKIN_NAMES: Record<DoorSkin, { name: string; says: string }> = {
  CLASSIC: { name: 'Classic', says: 'White, thin rules, quiet type.' },
  BOLD: { name: 'Bold', says: 'A deep hero in your color, big type.' },
  SOCIAL: { name: 'Soft', says: 'A light wash, round cards that lift.' },
  STUDIO: { name: 'Studio', says: 'A dark page, your color as the light.' },
}

const DEFAULT_SKIN: Record<DoorKind, DoorSkin> = {
  ESTABLISHED: 'CLASSIC', LAUNCH: 'BOLD', JOB_BOARD: 'BOLD', BENCH: 'STUDIO', COMMUNITY: 'SOCIAL', PORTAL: 'CLASSIC',
}

export function isDoorSkin(v: unknown): v is DoorSkin {
  return typeof v === 'string' && (DOOR_SKINS as readonly string[]).includes(v)
}

/** The stored skin where it is one of ours, else the template's own default. */
export function skinFor(stored: string | null | undefined, kind: DoorKind): DoorSkin {
  return isDoorSkin(stored) ? stored : DEFAULT_SKIN[kind]
}
