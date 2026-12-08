/**
 * The guides: the step-by-step pages behind the money chain and the
 * papers, published at /docs/guides/<slug>.
 *
 * The words are written in `docs/guides/*.md` and copied into
 * `./guides-text` so they ship with the build. The runbooks in
 * `docs/runbooks` are for Etyme's own staff and are never published here.
 *
 * The home groups them by the four steps (Job · Submissions · Timesheets ·
 * Invoices), then Payroll, Papers and Your Etyme bill. A group with no
 * guide is not drawn: an empty heading is a promise with nothing behind it.
 */

import { GUIDE_TEXT } from './guides-text'

/**
 * The four steps, then Payroll, Papers and Your Etyme bill. The fourth
 * step reads "Bills and invoice receipts" here: a heading on its own may
 * not say "invoice" for anything but what a supplier sends.
 */
export type GuideGroup = 'Job' | 'Submissions' | 'Timesheets' | 'Bills and invoice receipts' | 'Payroll' | 'Papers' | 'Your Etyme bill'

export const GUIDE_GROUPS: GuideGroup[] = ['Job', 'Submissions', 'Timesheets', 'Bills and invoice receipts', 'Payroll', 'Papers', 'Your Etyme bill']

export interface Guide {
  slug: string
  group: GuideGroup
  /** A few words for the list on /docs/guides, which must fit one screen. */
  label: string
}

/** Every published guide, in reading order. */
export const GUIDES: Guide[] = [
  { slug: 'purchase-orders-and-sales-orders', group: 'Job', label: 'Orders on a contract' },
  { slug: 'timesheets-file-and-approve', group: 'Timesheets', label: 'File and approve a timesheet' },
  { slug: 'bills-and-credit-notes', group: 'Bills and invoice receipts', label: 'Bills and credit notes' },
  { slug: 'invoice-receipts-three-way-check', group: 'Bills and invoice receipts', label: 'Invoice receipts and the check' },
  { slug: 'bank-details-and-checks', group: 'Bills and invoice receipts', label: 'Bank details' },
  { slug: 'pay-schedules-and-periods', group: 'Payroll', label: 'Pay schedules and pay periods' },
  { slug: 'papers-to-start', group: 'Papers', label: 'Papers needed to start' },
  { slug: 'etyme-statement-and-fees', group: 'Your Etyme bill', label: 'Statement and fees' },
]

/**
 * A guide written and not published, with the reason. It fails a guard
 * every public page is held to, and its words are not this domain's to
 * change. It is published the day the words are fixed, and a test says so.
 */
export const HELD_GUIDES: Record<string, string> = {
  'money-chain-overview':
    'Two lines fail the public-page guards: "A supplier\'s bill is its client\'s invoice receipt." names what a supplier sends as a supplier bill, and the line under the title runs to 26 words.',
  'payment-runs-second-check':
    'One line fails the public-page guard on what a supplier sends: "whoever sends the supplier\'s bills".',
  'money-roles':
    'One list line runs to 34 words, past the 25-word limit: "Paying a firm, paying your people, changing bank details, ...".',
  'payroll-file-and-pay-stubs':
    'One line runs to 30 words, past the 25-word limit: the quoted final-pay-deadline sentence.',
}

/** The guides index at /docs/guides: one heading and the guides, grouped. */
export const GUIDES_HOME = {
  title: 'Guides',
  lede: 'Step by step, for the people who run your contractors and suppliers. No account needed.',
  groups: GUIDE_GROUPS.filter((grp) => GUIDES.some((g) => g.group === grp)).map((grp) => ({
    heading: grp,
    guides: GUIDES.filter((g) => g.group === grp),
  })),
}

export function copyOfGuidesHome(): { hero: string[]; body: string[] } {
  return {
    hero: [GUIDES_HOME.title, GUIDES_HOME.lede],
    body: GUIDES_HOME.groups.flatMap((g) => [g.heading, ...g.guides.map((x) => x.label)]),
  }
}

/** Every guide page, as routes. */
export function guideRoutes(): string[] {
  return GUIDES.map((g) => guideRoute(g.slug))
}

export function guideRoute(slug: string): string {
  return `/docs/guides/${slug}`
}

export function guideAt(slug: string): Guide | null {
  return GUIDES.find((g) => g.slug === slug) ?? null
}

// ── Reading the Markdown ──────────────────────────────────────────────

/** One block of a guide, as the page draws it. */
export type Block =
  | { kind: 'h1' | 'h2' | 'h3' | 'p'; text: string }
  | { kind: 'ul' | 'ol'; items: string[] }
  | { kind: 'table'; head: string[]; rows: string[][] }
  | { kind: 'pre'; text: string }

function cells(line: string): string[] {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim())
}

/** The small Markdown the guides use: headings, lists, tables, code blocks and paragraphs. */
export function blocksOf(md: string): Block[] {
  const lines = md.replace(/\r/g, '').split('\n')
  const out: Block[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) { i++; continue }
    if (line.startsWith('```')) {
      const body: string[] = []
      i++
      while (i < lines.length && !lines[i].startsWith('```')) body.push(lines[i++])
      i++
      out.push({ kind: 'pre', text: body.join('\n') })
      continue
    }
    const h = /^(#{1,3})\s+(.*)$/.exec(line)
    if (h) { out.push({ kind: (['h1', 'h2', 'h3'] as const)[h[1].length - 1], text: h[2].trim() }); i++; continue }
    if (line.trim().startsWith('|')) {
      const rows: string[][] = []
      while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(cells(lines[i++]))
      const body = rows.slice(1).filter((r) => !r.every((c) => /^:?-+:?$/.test(c)))
      out.push({ kind: 'table', head: rows[0], rows: body })
      continue
    }
    const list = /^\s*(-|\d+\.)\s+/.exec(line)
    if (list) {
      const ordered = list[1] !== '-'
      const items: string[] = []
      while (i < lines.length && lines[i].trim()) {
        const m = /^\s*(-|\d+\.)\s+(.*)$/.exec(lines[i])
        if (m) items.push(m[2])
        else if (items.length) items[items.length - 1] += ' ' + lines[i].trim()
        i++
      }
      out.push({ kind: ordered ? 'ol' : 'ul', items })
      continue
    }
    const para: string[] = []
    while (i < lines.length && lines[i].trim() && !/^(#|\||```|\s*(-|\d+\.)\s)/.test(lines[i])) para.push(lines[i++].trim())
    out.push({ kind: 'p', text: para.join(' ') })
  }
  return out
}

/** Inline marks stripped, for the guards and the page's plain words. */
export function plain(text: string): string {
  return text.replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
}

export interface GuideDoc {
  slug: string
  /** Null for a guide held back. */
  group: GuideGroup | null
  title: string
  lede: string
  blocks: Block[]
}

/** A guide, read: its title (the first heading), its line for whom (the first paragraph), and the rest. */
export function guideDoc(slug: string): GuideDoc | null {
  const g = guideAt(slug)
  const md = GUIDE_TEXT[slug]
  if (!md || (!g && !HELD_GUIDES[slug])) return null
  const blocks = blocksOf(md)
  const title = blocks[0]?.kind === 'h1' ? plain(blocks[0].text) : slug
  const rest = blocks[0]?.kind === 'h1' ? blocks.slice(1) : blocks
  const lede = rest[0]?.kind === 'p' ? plain(rest[0].text) : ''
  return { slug, group: g?.group ?? null, title, lede, blocks: rest[0]?.kind === 'p' ? rest.slice(1) : rest }
}

/** Every word a reader sees on a guide, for the guards. */
export function wordsOfGuide(slug: string): string[] {
  const d = guideDoc(slug)
  if (!d) return []
  const body = d.blocks.flatMap((b) => {
    if (b.kind === 'ul' || b.kind === 'ol') return b.items
    if (b.kind === 'table') return [b.head.join('. '), ...b.rows.map((r) => r.join('. '))]
    return [b.text]
  })
  return [d.title, d.lede, ...body].map(plain)
}
