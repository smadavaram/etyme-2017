import type { ButtonHTMLAttributes } from 'react'
import { KIT_ICONS, type KitIcon } from './kit-icons'

/**
 * One brand-kit icon, drawn in currentColor on the kit's 24-unit grid.
 * Decorative: whatever carries it says what it means.
 */
export function KitIconGlyph({ name, size = 16 }: { name: KitIcon; size?: number }) {
  return (
    <svg
      className="ic"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      // Static markup from the brand kit, never from data.
      dangerouslySetInnerHTML={{ __html: KIT_ICONS[name] }}
    />
  )
}

/**
 * An action on a dashboard row: the kit's icon, its label on hover and
 * to a screen reader (Sharath, 2026-12-08: actions as brand-kit icons
 * with a label on hover). The label is the trade's verb, said once:
 * "Approve timesheet", "Send bill".
 *
 * A button by default; pass `href` for a link. Behavior is the caller's.
 */
export function IconAction({
  icon,
  label,
  href,
  tone = 'action',
  type = 'button',
  ...rest
}: {
  icon: KitIcon
  label: string
  href?: string
  tone?: 'action' | 'muted' | 'danger'
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'title' | 'aria-label'>) {
  const color =
    tone === 'danger' ? 'text-[#B83A3A]' : tone === 'muted' ? 'text-[#6B6862]' : 'text-[#4421D6]'
  const cls =
    `inline-flex h-7 w-7 items-center justify-center rounded-md ${color} ` +
    'hover:bg-[#E7E4DA] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#5228FF] ' +
    'disabled:cursor-not-allowed disabled:opacity-40'
  if (href) {
    return (
      <a href={href} title={label} aria-label={label} className={cls}>
        <KitIconGlyph name={icon} />
      </a>
    )
  }
  return (
    <button type={type} title={label} aria-label={label} className={cls} {...rest}>
      <KitIconGlyph name={icon} />
    </button>
  )
}
