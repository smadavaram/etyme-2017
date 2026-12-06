/**
 * Writes docs/feature-map.md (decision 172, item E): every surface a person
 * meets, named the way the menu or the page names it, grouped by party, with
 * the saved checks that cover it.
 *
 *   npm run feature-map
 *
 * Derived, never typed: the signed-in surfaces come from the menu table
 * (getNavForKind in lib/nav-table, every plugin on); the rest from the page
 * files under src/app; the checks from __tests__/browser/*.spec.ts (the paths
 * each one opens) and the read-only scripts in scripts/verify (their ROUTES).
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { getNavForKind, type CompanyKind } from '@/lib/nav-table'
import { PLUGIN_REGISTRY } from '@/lib/plugin-registry'

const ROOT = process.cwd()
const APP = join(ROOT, 'src/app')

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}

/** /src/app/(site)/learnai/page.tsx → /learnai */
const routeOf = (file: string): string =>
  '/' + relative(APP, file).replace(/\/?page\.tsx$/, '').split('/').filter((s) => s && !/^\(.*\)$/.test(s)).join('/')

const pages = walk(APP).filter((f) => f.endsWith('/page.tsx') || f === join(APP, 'page.tsx')).filter((f) => !f.includes('/api/'))
const pageRoutes = pages.map((f) => ({ file: f, route: routeOf(f) }))

/** A route pattern matches a concrete path: /learn/[tenant]/[track] matches /learn/tapin/non-it. */
const patternRe = (route: string) => new RegExp('^' + route.replace(/\[\.\.\.[^\]]+\]/g, '.+').replace(/\[[^\]]+\]/g, '[^/]+') + '/?$')
const patternOf = (path: string): string | null => {
  const clean = path.split(/[?#]/)[0]
  const exact = pageRoutes.find((p) => p.route === clean)
  if (exact) return exact.route
  const hit = pageRoutes.filter((p) => patternRe(p.route).test(clean)).sort((a, b) => b.route.length - a.route.length)[0]
  return hit?.route ?? null
}

// ── the checks ─────────────────────────────────────────────────────────────
type Check = { name: string; kind: 'browser test' | 'read-only check'; routes: Set<string> }
const checks: Check[] = []

const SPECS = join(ROOT, '__tests__/browser')
for (const f of readdirSync(SPECS).filter((n) => n.endsWith('.spec.ts'))) {
  const src = readFileSync(join(SPECS, f), 'utf8')
  const routes = new Set<string>()
  for (const m of src.matchAll(/['"`](\/(?!api\/)[a-z0-9\-_/[\]${}.]*)['"`?]/gi)) {
    const path = m[1].replace(/\$\{[^}]+\}/g, 'x')
    const r = patternOf(path)
    if (r) routes.add(r)
  }
  checks.push({ name: f.replace(/\.spec\.ts$/, ''), kind: 'browser test', routes })
}

const VERIFY = join(ROOT, 'scripts/verify')
for (const f of readdirSync(VERIFY).filter((n) => n.endsWith('.mjs') && !['lib.mjs', 'run-all.mjs'].includes(n))) {
  const src = readFileSync(join(VERIFY, f), 'utf8')
  const m = src.match(/ROUTES = (\[.*\])$/m)
  const routes = new Set<string>(m ? (JSON.parse(m[1].replace(/'/g, '"')) as string[]) : [])
  checks.push({ name: `verify/${f.replace(/\.mjs$/, '')}`, kind: 'read-only check', routes })
}

const checksFor = (route: string | null): string[] =>
  route ? checks.filter((c) => c.routes.has(route)).map((c) => c.name) : []

// ── the surfaces ───────────────────────────────────────────────────────────
type Surface = { party: string; name: string; where: string; route: string; does: string; checks: string[] }
const surfaces: Surface[] = []
const allPlugins = PLUGIN_REGISTRY.map((p) => p.key)

const PARTIES: { party: string; kind: CompanyKind | null; consultant: boolean }[] = [
  { party: 'Client', kind: 'CLIENT', consultant: false },
  { party: 'Supplier', kind: 'VENDOR', consultant: false },
  { party: 'Integrator', kind: 'GSI', consultant: false },
  { party: 'MSP', kind: 'MSP', consultant: false },
  { party: 'One-person firm', kind: 'CONSULTANT_CORP', consultant: false },
  { party: 'Worker', kind: null, consultant: true },
]

/** The page's own words for what it is for: its metadata description, when it has one. */
const describe = (route: string | null): string => {
  const file = pageRoutes.find((p) => p.route === route)?.file
  if (!file) return '—'
  const src = readFileSync(file, 'utf8')
  const d = src.match(/description:\s*['"`]([^'"`]{8,200})['"`]/)
    ?? src.match(/subtitle=\{?[^'"`}]{0,40}['"`]([^'"`]{15,220})['"`]/)
  return d ? d[1].replace(/\s+/g, ' ').trim() : '—'
}

for (const p of PARTIES) {
  const seen = new Set<string>()
  for (const s of getNavForKind(p.kind, p.consultant, { plugins: allPlugins })) {
    for (const i of s.items) {
      const key = i.href
      if (seen.has(key)) continue
      seen.add(key)
      const route = patternOf(i.href)
      surfaces.push({ party: p.party, name: i.label, where: s.label, route: i.href, does: describe(route), checks: checksFor(route) })
    }
  }
}

const titleOf = (file: string, route: string): string => {
  const src = readFileSync(file, 'utf8')
  const t = src.match(/title:\s*['"`]([^'"`|]{2,80}?)(?:\s*\|[^'"`]*)?['"`]/)
  if (t) return t[1].trim()
  const last = route.split('/').filter((s) => s && !s.startsWith('[')).pop() ?? 'Home'
  return last.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())
}

const groupOf = (route: string): string | null => {
  if (route.startsWith('/dashboard/superadmin')) return 'Etyme staff'
  if (route.startsWith('/dashboard')) return null // signed-in pages come from the menu table above
  if (/\[token\]/.test(route) || route.startsWith('/packet') || route.startsWith('/verify')) return 'Someone answering a link'
  if (/^\/(login|signup|reset|sso|setup|choose|start|welcome)/.test(route)) return 'Signing in or up'
  if (/^\/(learn|pods|proposals)\//.test(route)) return 'Learner or plugin site'
  return 'Visitor'
}

for (const { file, route } of pageRoutes.sort((a, b) => a.route.localeCompare(b.route))) {
  const g = groupOf(route)
  if (!g) continue
  surfaces.push({ party: g, name: titleOf(file, route), where: '—', route, does: describe(route), checks: checksFor(route) })
}

// ── write ──────────────────────────────────────────────────────────────────
const ORDER = [...PARTIES.map((p) => p.party), 'Visitor', 'Signing in or up', 'Learner or plugin site', 'Someone answering a link', 'Etyme staff']
const esc = (s: string) => s.replace(/\|/g, '\\|')
const lines: string[] = []
lines.push('# Etyme feature map', '')
lines.push('Generated by `npm run feature-map` from the menu table, the page files and the saved checks. Do not edit by hand: change the code or a check, then regenerate.', '')
lines.push('"What it is for" is the page\'s own description or subtitle; "—" means the page states none. "**none**" under Checks means no saved check opens that surface yet.', '')
lines.push(`**${surfaces.length} surfaces** (a menu link counts once per party that sees it). **${checks.length} saved checks.**`, '')
lines.push('## Coverage', '', '| Party | Surfaces | With a saved check | Without |', '|---|---:|---:|---:|')
for (const g of ORDER) {
  const rows = surfaces.filter((s) => s.party === g)
  const covered = rows.filter((s) => s.checks.length).length
  lines.push(`| ${g} | ${rows.length} | ${covered} | ${rows.length - covered} |`)
}
const total = surfaces.filter((s) => s.checks.length).length
lines.push(`| **All** | **${surfaces.length}** | **${total}** | **${surfaces.length - total}** |`, '')
lines.push('## Saved checks', '', '| Check | Kind | Surfaces it opens |', '|---|---|---|')
for (const c of checks) lines.push(`| ${c.name} | ${c.kind} | ${[...c.routes].sort().join(', ') || '—'} |`)
lines.push('')
lines.push('How to run the read-only checks after a deploy: `.claude/skills/verify-surfaces/SKILL.md`.', '')
for (const g of ORDER) {
  const rows = surfaces.filter((s) => s.party === g)
  if (!rows.length) continue
  lines.push(`## ${g} (${rows.length})`, '', '| Surface | Under | Route | What it is for | Checks |', '|---|---|---|---|---|')
  for (const s of rows) lines.push(`| ${esc(s.name)} | ${esc(s.where)} | \`${s.route}\` | ${esc(s.does)} | ${s.checks.join(', ') || '**none**'} |`)
  lines.push('')
}
writeFileSync(join(ROOT, 'docs/feature-map.md'), lines.join('\n'))
console.log(`docs/feature-map.md: ${surfaces.length} surfaces, ${total} with a saved check, ${checks.length} checks`)
