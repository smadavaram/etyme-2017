/**
 * What a tenant's own work cost Etyme in one month (record 160). Pure: the
 * rows come from the ledgers (`tenant-usage-db`), and nothing here prices,
 * bills or charges anything. Record 155: rates are published before any
 * metered billing begins, and none is set, so no figure here is a price.
 *
 * A cost is summed only where the ledger recorded one. A model call with no
 * price set is counted as unpriced and said, never guessed. Email and files
 * carry no per-unit cost on any ledger yet, so their cost is null and the
 * screen says it is not recorded.
 */

import { skillOf } from '@/lib/skills/registry'
import { formatMonthLong } from '@/lib/format-date'

export interface RunRow {
  agent: string
  skillKey: string | null
  model: string | null
  inputTokens: number | null
  outputTokens: number | null
  costMicros: number | null
}

export interface UsageRow {
  key: string
  /** The kind of work, in plain words. */
  label: string
  actions: number
  /** Null where the kind uses no tokens. */
  tokens: number | null
  /** Etyme's own cost in millionths of a dollar. Null where none is recorded. */
  costMicros: number | null
  /** Model calls in this kind with no price set, so not in costMicros. */
  unpriced: number
  /** Bytes, for files only. */
  bytes?: number
}

export interface TenantUsage {
  month: string
  rows: UsageRow[]
  /** The recorded cost to Etyme across every row. */
  totalMicros: number
  unpriced: number
  /** Always false: record 160 sets no price and charges nothing. */
  billed: false
}

/** "2026-12" → the month's first instant and the next month's, in UTC. Null for anything else. */
export function monthBounds(month: string): { from: Date; to: Date } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(month)
  if (!m) return null
  const y = Number(m[1]), mo = Number(m[2])
  if (mo < 1 || mo > 12 || y < 2000 || y > 2100) return null
  return { from: new Date(Date.UTC(y, mo - 1, 1)), to: new Date(Date.UTC(y, mo, 1)) }
}

export const monthOf = (d: Date): string => d.toISOString().slice(0, 7)

/** "December 2026". */
export function monthWords(month: string): string {
  const b = monthBounds(month)
  if (!b) return month
  return formatMonthLong(b.from)
}

const kindOf = (r: RunRow): { key: string; label: string } => {
  const key = r.skillKey ?? r.agent
  return { key, label: skillOf(key)?.name ?? key }
}

export function summarizeUsage(input: {
  month: string
  runs: readonly RunRow[]
  emailsSent: number
  files: { count: number; bytes: number }
}): TenantUsage {
  const byKind = new Map<string, UsageRow>()
  for (const r of input.runs) {
    const k = kindOf(r)
    const row = byKind.get(k.key) ?? { key: k.key, label: k.label, actions: 0, tokens: null, costMicros: 0, unpriced: 0 }
    row.actions += 1
    // A rule run reads no tokens: its kind says a dash, never a zero, until a model call lands in it.
    if (r.model) row.tokens = (row.tokens ?? 0) + (r.inputTokens ?? 0) + (r.outputTokens ?? 0)
    if (r.costMicros != null) row.costMicros = (row.costMicros ?? 0) + r.costMicros
    else if (r.model) row.unpriced += 1
    byKind.set(k.key, row)
  }
  const rows = [...byKind.values()].sort((a, b) => (b.costMicros ?? 0) - (a.costMicros ?? 0) || b.actions - a.actions || a.label.localeCompare(b.label))
  rows.push({ key: 'email', label: 'Emails sent', actions: input.emailsSent, tokens: null, costMicros: null, unpriced: 0 })
  rows.push({ key: 'files', label: 'Files stored', actions: input.files.count, tokens: null, costMicros: null, unpriced: 0, bytes: input.files.bytes })
  return {
    month: input.month,
    rows,
    totalMicros: rows.reduce((s, r) => s + (r.costMicros ?? 0), 0),
    unpriced: rows.reduce((s, r) => s + r.unpriced, 0),
    billed: false,
  }
}

/** "$0.0420" under a cent, "$1.20" above; for a screen, never for arithmetic. */
export function costWords(micros: number | null): string {
  if (micros == null) return 'Not recorded yet'
  if (micros === 0) return '$0.00'
  const dollars = micros / 1_000_000
  return dollars < 0.01 ? `$${dollars.toFixed(4)}` : `$${dollars.toFixed(2)}`
}

export function bytesWords(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/** One tenant's line on the staff view: totals only (record 138). */
export interface StaffUsageLine {
  companyId: string
  name: string
  modelCalls: number
  costMicros: number
  unpriced: number
  emailsSent: number
  /** Subscription receipts recorded for the month, less reversals, in cents. Null where none is recorded. */
  receivedCents: number | null
}
