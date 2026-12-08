import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

/**
 * The static reading behind dashboard-data-first.test.ts. Pure text work
 * on the .tsx files under src/app/dashboard; no render, no database.
 */

export const PARAGRAPH_LIMIT = 120

export function dashboardFiles(root = process.cwd()): string[] {
  const out: string[] = []
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name)
      if (statSync(p).isDirectory()) walk(p)
      else if (p.endsWith('.tsx')) out.push(relative(root, p).replace(/\\/g, '/'))
    }
  }
  walk(join(root, 'src/app/dashboard'))
  return out.sort()
}


/**
 * The inner JSX of every <tag …>…</tag>, reading the opening tag with its
 * braces balanced so an arrow (`=>`) in an attribute does not end it.
 * Not nesting-aware for the same tag, which the three tags read here
 * (p, td, button) do not do.
 */
export function inners(src: string, tag: string): string[] {
  const out: string[] = []
  const open = new RegExp(`<${tag}(?=[\\s>])`, 'g')
  let m: RegExpExecArray | null
  while ((m = open.exec(src))) {
    let i = m.index + tag.length + 1
    let depth = 0
    for (; i < src.length; i++) {
      const ch = src[i]
      if (ch === '{') depth++
      else if (ch === '}') depth--
      else if (ch === '>' && depth === 0) break
    }
    if (src[i - 1] === '/') continue
    const close = src.indexOf(`</${tag}>`, i)
    if (close < 0) break
    out.push(src.slice(i + 1, close))
    open.lastIndex = close
  }
  return out
}

/** The words a person reads inside a JSX fragment: tags and expressions dropped. */
export function readableText(jsx: string): string {
  let s = jsx
  // Expressions: drop innermost braces repeatedly, keep string literals inside them.
  for (let i = 0; i < 8 && s.includes('{'); i++) {
    s = s.replace(/\{([^{}]*)\}/g, (_m, inner: string) => {
      const lits = inner.match(/'([^']*)'|"([^"]*)"|`([^`$]*)`/g)
      return lits && /^\s*(['"`])/.test(inner) ? lits.map((l) => l.slice(1, -1)).join(' ') : ' '
    })
  }
  return s.replace(/<[^>]*>/g, ' ').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Every <p>…</p> whose readable text is longer than the limit. */
export function longParagraphs(src: string, limit = PARAGRAPH_LIMIT): string[] {
  return inners(src, 'p').map(readableText).filter((t) => t.length > limit).map((t) => t.slice(0, 60))
}

/**
 * Every button inside a table cell whose only content is words: an action
 * column drawn as text. A button holding an icon (an element) passes.
 */
export function textActionButtons(src: string): string[] {
  const found: string[] = []
  for (const cell of inners(src, 'td')) {
    for (const inner of inners(cell, 'button')) {
      if (!/<[A-Za-z]/.test(inner) && inner.trim()) found.push(readableText(inner).slice(0, 40) || inner.trim().slice(0, 40))
    }
  }
  return found
}

export function scan(root = process.cwd()) {
  return dashboardFiles(root).map((f) => {
    const src = readFileSync(join(root, f), 'utf8')
    return { file: f, paragraphs: longParagraphs(src), buttons: textActionButtons(src) }
  }).filter((r) => r.paragraphs.length || r.buttons.length)
}
