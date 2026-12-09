'use client'

import { useCallback, useEffect, useState } from 'react'
import { ListSurface } from '@/components/list-surface'
import type { Column } from '@/components/list-surface'
import { Chip, EmptyState, ErrorState, LoadingState, Panel, RefusedState, Stat } from '@/components/ui'
import { amount } from '@/lib/money-display'
import { refusalOf } from '@/lib/money/refused-read'
import type { OwnerFigures, JournalRow } from '@/lib/money/ledger-views'
import { BOOKS_STATS, JOURNAL_COLUMNS, SOURCE_WORD, marginSays } from './books-words'

/**
 * Books (the owner's plain view) and Journal (the accountant's), records
 * 196 and 197. Every figure is the route's (`/api/ap?view=books|journal`);
 * this screen adds nothing up. Figures first, flags as chips, no paragraph.
 */

type OwnerRow = OwnerFigures & { flags: string[] }

function useMonthRead<T>(view: 'books' | 'journal') {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7))
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refused, setRefused] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/ap?view=${view}&month=${month}`)
      const body = await res.json().catch(() => null)
      if (res.status === 403) { setRefused(refusalOf(403, body) ?? body?.error?.message ?? ''); setData(null); return }
      if (!res.ok || !body?.data) throw new Error(body?.error?.message ?? 'The books could not be read just now. Try again in a minute.')
      setRefused(null)
      setData(body.data)
    } catch (e: any) {
      setError(e?.message ?? 'The books could not be read just now. Try again in a minute.')
    } finally {
      setLoading(false)
    }
  }, [view, month])
  useEffect(() => { load() }, [load])
  return { month, setMonth, data, error, refused, loading, load }
}

function MonthPicker({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  return (
    <label className="flex items-center gap-2 text-[12.5px] text-etyme-muted">
      Month
      <input
        type="month"
        name="month"
        aria-label="Month"
        value={month}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        className="rounded-md border border-etyme-rule bg-etyme-raised px-2 py-1 text-[13px] text-etyme-ink"
      />
    </label>
  )
}

export function BooksTab() {
  const r = useMonthRead<{ month: string; currencies: OwnerRow[] }>('books')
  if (r.refused != null) return <RefusedState says={r.refused || 'Your role does not read the books.'} />
  return (
    <div className="space-y-6">
      <MonthPicker month={r.month} onChange={r.setMonth} />
      {r.loading ? <LoadingState says="Reading the books…" /> : r.error ? (
        <ErrorState says={r.error} action={{ label: 'Try again', onClick: r.load }} />
      ) : !r.data || r.data.currencies.length === 0 ? (
        <EmptyState says={`Nothing on the books for ${r.month} yet.`} />
      ) : r.data.currencies.map((c) => (
        <Panel key={c.currency} title={r.data!.currencies.length > 1 ? `${r.data!.month}, in ${c.currency}` : r.data!.month}
          action={c.flags.length ? <span className="flex gap-1">{c.flags.map((f) => <Chip key={f} tone="attention">{f}</Chip>)}</span> : <Chip tone="verified">Balanced</Chip>}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {BOOKS_STATS.map((s) => (
              <Stat key={s.key} label={s.label}
                value={amount(c[s.key], c.currency)}
                sub={s.key === 'marginCents' ? marginSays(c.marginBps) : undefined}
                tone={c[s.key] < 0 ? 'attention' : 'default'} />
            ))}
          </div>
        </Panel>
      ))}
    </div>
  )
}

export function JournalTab() {
  const r = useMonthRead<{ month: string; entries: JournalRow[]; grir: { currency: string; cents: number }[] }>('journal')
  if (r.refused != null) return <RefusedState says={r.refused || 'Your role does not read the journal.'} />
  const columns: Column<JournalRow>[] = JOURNAL_COLUMNS.map((c) => ({
    key: c.key,
    label: c.label,
    align: c.key === 'debit' ? ('right' as const) : undefined,
    render: (row: JournalRow) => cell(c.key, row),
    sortValue: (row: JournalRow) => c.value(row),
    exportValue: (row: JournalRow) => c.value(row),
  }))
  return (
    <div className="space-y-6">
      <MonthPicker month={r.month} onChange={r.setMonth} />
      {r.loading ? <LoadingState says="Reading the journal…" /> : r.error ? (
        <ErrorState says={r.error} action={{ label: 'Try again', onClick: r.load }} />
      ) : !r.data ? null : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Stat label="Entries" value={String(r.data.entries.length)} />
            {(r.data.grir.length ? r.data.grir : [{ currency: 'USD', cents: 0 }]).map((g) => (
              <Stat key={g.currency} label={`GR/IR at month end${r.data!.grir.length > 1 ? `, ${g.currency}` : ''}`} value={amount(g.cents, g.currency)} tone={g.cents < 0 ? 'attention' : 'default'} />
            ))}
          </div>
          <ListSurface<JournalRow>
            name="reports-journal"
            exportName={`journal-${r.data.month}`}
            columns={columns}
            data={r.data.entries}
            rowKey={(x) => x.id}
            emptyMessage={`No entries in ${r.data.month}.`}
          />
        </>
      )}
    </div>
  )
}

function cell(key: (typeof JOURNAL_COLUMNS)[number]['key'], row: JournalRow) {
  switch (key) {
    case 'source':
      return <span className="flex gap-1"><Chip tone="passive">{SOURCE_WORD[row.source] ?? row.source}</Chip>{row.reverses && <Chip tone="attention">Reversal</Chip>}</span>
    case 'lines':
      return (
        <ul className="space-y-0.5 font-mono text-[11.5px]">
          {row.lines.map((l, i) => (
            <li key={i} title={l.memo ?? undefined}>
              {l.debitCents > 0 ? 'Dr' : 'Cr'} {l.code} {l.account} {amount(l.debitCents || l.creditCents, l.currency)}
            </li>
          ))}
        </ul>
      )
    case 'balanced':
      return row.balanced ? <Chip tone="verified">Balanced</Chip> : <Chip tone="danger">Out of balance</Chip>
    case 'debit':
      return <span className="tabular-nums">{amount(row.lines.reduce((n, l) => n + l.debitCents, 0), row.lines[0]?.currency ?? 'USD')}</span>
    default: {
      const v = JOURNAL_COLUMNS.find((c) => c.key === key)!.value(row)
      return v == null || v === '' ? '—' : String(v)
    }
  }
}
