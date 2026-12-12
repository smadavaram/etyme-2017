'use client'

import { usePageSection } from '@/components/page-section'
import { readJson } from '@/lib/read-response'
import { DataTable, type Column } from '@/components/data-table'
import { PageHead, Field, Input, Textarea, SubmitButton, FormMessage, RefusedState, LoadingState, ErrorState, EmptyState } from '@/components/ui'
import { ViewToggle, Star, emptyWord, type View } from '@/components/network-view'
import { applyFilter, locationsOf, isRecent, NETWORK_FILTERS, filterOrderFor, openingFilter, type NetworkFilter } from '@/lib/network-filters'
import { useSession } from '@/components/session-provider'
import { OrderedFilterBar } from './filter-bar'
import { peopleListWords } from './list-words'

import { useEffect, useState, useCallback, useMemo } from 'react'
import Link from 'next/link'
import { askFormSays } from './ask-words'
import { SupplierPicker, type SupplierChoiceRow } from './supplier-picker'
import { useRouter } from 'next/navigation'

/**
 * One person, however many suppliers are selling them.
 *
 * A client with twelve vendors does not have twelve consultants called
 * Rohan Menon. They have one, and twelve different stories about him.
 * This is the merged record — and the rate spread on it is the line no
 * client has ever been able to see.
 *
 * Two ways to read it. The feed: ordered by what needs a person looking
 * at it — barred first, then past the tenure cap, then the ones several
 * suppliers are competing over — with the sentence and every submission
 * under it. The table: the same people as rows, sortable, for the day
 * the register is two hundred long. Both answer the same five questions
 * from the filter bar: here now, here lately, would take again, barred,
 * and where.
 */

interface Offer {
  vendorName: string
  rateCents: number | null
  submittedAt: string
  roleTitle: string
  cleared: boolean | null
  state: string
}

/**
 * Somebody this client asked for itself, who no supplier has put
 * forward yet. A different kind of row: no rate, no tenure, no
 * supplier — a step, and whatever the client has to do next.
 */
interface Pending {
  inviteId: string
  name: string
  skills: string[]
  state: string
  stateWord: string
  steps: { label: string; status: string }[]
  says: string
  next: string | null
  supplierName: string | null
  firmNamed: string | null
  askedAt: string
}


interface Row {
  personId: string
  name: string
  vendors: number
  vendorNames: string[]
  /**
   * The firms they have actually been here through, folded so a prime is
   * named once rather than once by name and once as "Supplied through"
   * itself. `withheld` is how many firms below the rung this client pays
   * are on the row and may not be named.
   */
  firms?: { parts: string[]; says: string; withheld: number }
  spread: { lowCents: number; highCents: number; gapCents: number; says: string | null } | null
  monthsHere: number
  headroomMonths: number | null
  pastCap: boolean
  barred: boolean
  state: string
  roles: string[]
  offers: Offer[]
  stints: { months: number; endedAt: string | null; vendorName: string }[]
  says: string
  unknowns: string[]
  possibleDuplicate?: { personId: string; name: string; confidence: string; says: string } | null
  // The Network questions
  onSite: boolean
  lastEngagement: string | null
  favorite: boolean
  blocked: boolean
  location: string | null
}

function money(cents: number | null): string {
  if (cents == null) return '—'
  const d = cents / 100
  return `$${Number.isInteger(d) ? d : d.toFixed(2)}`
}

function when(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

const TONE: Record<string, string> = {
  BARRED: 'chip--attention',
  PLACED: 'chip--verified',
  OFFERED: 'chip--verified',
  INTERVIEWING: 'chip--action',
  SUBMITTED: 'chip--passive',
  REJECTED: 'chip--passive',
}

export default function PeoplePage() {
  const section = usePageSection('/dashboard/people')
  const router = useRouter()
  // A client, or a seat in a client's program (which reads the client's
  // menu), reads this list as its Candidates; a firm keeps its own words.
  // Unknown while the session loads, and this page is on a client's menu
  // only, so the client's words are the ones drawn meanwhile.
  const session = useSession()
  const reader = session.company && session.company.kind !== 'CLIENT' && !session.seat ? 'FIRM' : 'CLIENT'
  const words = peopleListWords(reader)
  const order = filterOrderFor(reader)
  const [rows, setRows] = useState<Row[]>([])
  const [pending, setPending] = useState<Pending[]>([])
  const [suppliers, setSuppliers] = useState<SupplierChoiceRow[] | null>(null)
  const [suppliersSay, setSuppliersSay] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  // Whether an email can leave this deployment, as the route answered it
  // (`mailLeaves`). Null until read: the form promises nothing meanwhile.
  const [mail, setMail] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<string | null>(null)
  const [picking, setPicking] = useState<string | null>(null)
  const [summary, setSummary] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // Whether the first read has come back. "Everyone 0 · On site now 0"
  // before it has is a guess drawn as an answer (round four, problem 21).
  const [readOnce, setReadOnce] = useState(false)
  // The door's own sentence when it refused this reader, drawn alone
  // (round four, problem 3).
  const [refused, setRefused] = useState<string | null>(null)
  const [view, setView] = useState<View>('feed')
  const [filter, setFilter] = useState<NetworkFilter>('ALL')
  // Whether a filter was chosen, by the address or by a press. Until one
  // is, the page opens on the first filter in the reader's order that has
  // rows (`openingFilter`), so it is never empty where anybody is on it.
  const [chosen, setChosen] = useState(false)
  const choose = useCallback((f: NetworkFilter) => { setChosen(true); setFilter(f) }, [])
  const [place, setPlace] = useState<string | null>(null)
  const [now] = useState(() => new Date())

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/people')
      if (res.status === 403) {
        const said = await res.json().catch(() => ({}))
        setRefused(said.error?.message ?? words.refused)
        return
      }
      const body = await readJson(res)
      setRows(body.data.people)
      setPending(body.data.pending ?? [])
      setSummary(body.data.summary)
      setMail(typeof body.data.mail === 'boolean' ? body.data.mail : null)
      setError(null)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
      setReadOnce(true)
    }
  }, [words.refused])

  useEffect(() => { load() }, [load])

  // A door that names a filter opens on it: the dashboard's "On site 6"
  // lands on the six, not on everybody ever put forward. Read once from
  // the address rather than through useSearchParams, so the page needs
  // no Suspense boundary for it.
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get('filter')
    if (asked && (NETWORK_FILTERS as readonly string[]).includes(asked)) choose(asked as NetworkFilter)
  }, [choose])

  // The star. Marked here, read by the Favorites filter, and by nobody
  // outside this company.
  async function star(r: Row) {
    const on = !r.favorite
    setRows((cur) => cur.map((x) => (x.personId === r.personId ? { ...x, favorite: on } : x)))
    try {
      await readJson(await fetch('/api/favorites', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ targetType: 'PERSON', targetId: r.personId, on }),
      }))
    } catch (err: any) {
      setRows((cur) => cur.map((x) => (x.personId === r.personId ? { ...x, favorite: !on } : x)))
      setError(err.message)
    }
  }

  /** Ask somebody we already know. */
  async function ask(form: { name: string; email: string; skills: string; reason: string }) {
    setBusy(true)
    try {
      const body = await readJson(await fetch('/api/contractor-invites', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(form),
      }))
      setSaid(body.data.says)
      setAsking(false)
      choose('PENDING')
      await load()
    } catch (err: any) { setError(err.message) } finally { setBusy(false) }
  }

  /** The client's side of an answer: pick a firm, sponsor theirs, or stop. */
  async function act(inviteId: string, payload: Record<string, unknown>) {
    setBusy(true)
    try {
      const body = await readJson(await fetch(`/api/contractor-invites/${inviteId}`, {
        method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
      }))
      setSaid(body.data.says)
      setPicking(null)
      await load()
    } catch (err: any) { setError(err.message) } finally { setBusy(false) }
  }

  /**
   * Only fetched when somebody actually has to pick one, and read from the
   * rule `pick` refuses on, so a firm offered here is a firm it accepts.
   */
  const loadSuppliers = useCallback(async () => {
    if (suppliers !== null) return
    try {
      const body = await readJson(await fetch('/api/contractor-invites?choices=1'))
      setSuppliers(body.data.choices ?? [])
      setSuppliersSay(body.data.says ?? null)
    } catch (err: any) {
      setSuppliers([])
      setSuppliersSay(err.message)
    }
  }, [suppliers])

  const places = useMemo(() => locationsOf(rows), [rows])
  const shown = useMemo(() => applyFilter(rows, filter, place, now), [rows, filter, place, now])
  const counts = useMemo(() => ({
    ALL: rows.filter((r) => !r.blocked).length,
    ON_SITE: rows.filter((r) => r.onSite && !r.blocked).length,
    RECENT: rows.filter((r) => isRecent(r.lastEngagement, now) && !r.blocked).length,
    FAVORITES: rows.filter((r) => r.favorite && !r.blocked).length,
    // Offered only once there is something behind it, the rule every
    // Network filter follows.
    ...(pending.length > 0 ? { PENDING: pending.length } : {}),
    BLOCKED: rows.filter((r) => r.blocked).length,
  }), [rows, pending, now])

  // The opening filter, once the first read is back and nobody chose one.
  // Decided once: a star pressed afterwards never moves the reader off
  // the list they are reading.
  useEffect(() => {
    if (!readOnce || chosen || loading || refused) return
    setFilter(openingFilter(order, counts))
    setChosen(true)
  }, [readOnce, chosen, loading, refused, order, counts])

  const columns: Column<Row>[] = [
    {
      key: 'name', label: 'Person',
      render: (r) => (
        <div>
          <p className="text-etyme-ink">{r.name}</p>
          <p className="text-[11px] text-etyme-faint">{r.roles.slice(0, 2).join(', ')}</p>
        </div>
      ),
      sortValue: (r) => r.name,
    },
    {
      key: 'vendorNames', label: 'Through',
      // The firms they have been here through, where they have been here;
      // the firms that have put them forward, where they have not. Both
      // answer "through whom" and the first is the truer one.
      render: (r) => <span className="text-etyme-muted">{r.firms?.parts.length ? r.firms.says : r.vendorNames.join(', ')}</span>,
      sortValue: (r) => (r.firms?.parts.length ? r.firms.says : r.vendorNames.join(', ')),
    },
    { key: 'state', label: 'Status', render: (r) => <span className={`chip ${TONE[r.state] ?? 'chip--passive'}`}>{r.state.toLowerCase()}</span> },
    { key: 'location', label: 'Location', render: (r) => <span className="text-etyme-muted">{r.location ?? '—'}</span>, hideOnMobile: true },
    { key: 'monthsHere', label: 'Months here', align: 'right', render: (r) => <span className="tabular-nums">{r.monthsHere}</span> },
    { key: 'lastEngagement', label: 'Last engagement', render: (r) => <span className="tabular-nums text-etyme-muted">{when(r.lastEngagement)}</span>, sortValue: (r) => r.lastEngagement ?? '', hideOnMobile: true },
    {
      key: 'favorite', label: 'Take again', align: 'center', sortValue: (r) => (r.favorite ? 1 : 0),
      render: (r) => <Star on={r.favorite} onClick={(e) => { e.stopPropagation(); star(r) }} name={r.name} />,
    },
  ]

  const pendingColumns: Column<Pending>[] = [
    { key: 'name', label: 'Person', render: (p) => <span className="text-etyme-ink">{p.name}</span>, sortValue: (p) => p.name },
    { key: 'skills', label: 'What they do', render: (p) => <span className="text-etyme-muted">{p.skills.join(', ') || '—'}</span> },
    { key: 'stateWord', label: 'Step', render: (p) => <span className="chip chip--passive">{p.stateWord}</span>, sortValue: (p) => p.stateWord },
    { key: 'supplierName', label: 'Through', render: (p) => <span className="text-etyme-muted">{p.supplierName ?? p.firmNamed ?? '—'}</span> },
    { key: 'askedAt', label: 'Asked', render: (p) => <span className="tabular-nums text-etyme-muted">{when(p.askedAt)}</span>, sortValue: (p) => p.askedAt, hideOnMobile: true },
  ]

  if (refused) {
    return <RefusedState says={refused} />
  }

  return (
    <div className="mx-auto max-w-[980px] space-y-6 px-4 py-6">
      <PageHead
        eyebrow={section}
        title={words.title}
        subtitle={words.subtitle}
        actions={<>
          <button
            onClick={() => { setAsking((v) => !v); setSaid(null) }}
            className="btn-secondary"
          >
            {asking ? 'Not now' : 'Ask somebody you know'}
          </button>
          <ViewToggle view={view} onChange={setView} />
        </>}
      />

      {asking && <AskForm busy={busy} mail={mail} onSubmit={ask} />}

      {said && <FormMessage tone="ok">{said}</FormMessage>}

      <p className="border-b border-etyme-rule pb-4 text-[14px] text-etyme-ink">{summary}</p>

      {/* Counts only once the first read is back and answered. */}
      {readOnce && !error && (
        <OrderedFilterBar order={order} filter={filter} onFilter={choose} counts={counts} places={places} place={place} onPlace={setPlace} />
      )}

      {loading && <LoadingState says={words.loading} />}

      {error && <ErrorState says={error} />}

      {!loading && rows.length === 0 && pending.length === 0 && !error && (
        <EmptyState
          says="Nobody yet."
          detail={<>
            This fills in as suppliers put people forward — and if there is
            somebody you already want, ask them yourself.
          </>}
          action={asking ? undefined : { label: 'Ask somebody you know', onClick: () => { setAsking(true); setSaid(null) } }}
        />
      )}

      {/* ── Pending: asked by you, not yet put forward by anybody ── */}
      {!loading && filter === 'PENDING' && (
        view === 'table' ? (
          <DataTable<Pending>
            columns={pendingColumns}
            data={pending}
            rowKey={(p) => p.inviteId}
            searchPlaceholder="Search by name or skill…"
            searchFilter={(p, q) => `${p.name} ${p.skills.join(' ')}`.toLowerCase().includes(q.toLowerCase())}
            exportName="asked"
            defaultPageSize={50}
            emptyMessage={emptyWord('PENDING', place, 'people')}
          />
        ) : (
          pending.map((p) => (
            <article key={p.inviteId} className="panel">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-etyme-ink">{p.name}</p>
                  <p className="text-[12px] text-etyme-faint">
                    {p.skills.join(', ') || 'What they do was not recorded'} · asked {when(p.askedAt)}
                  </p>
                </div>
                <span className="chip chip--passive shrink-0">{p.stateWord}</span>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {p.steps.map((st) => (
                  <span
                    key={st.label}
                    className={`rounded-full px-2 py-0.5 text-[11px] ${
                      st.status === 'done' ? 'bg-etyme-verified/10 text-etyme-verified'
                      : st.status === 'now' ? 'bg-etyme-ink text-white'
                      : 'bg-etyme-canvas text-etyme-faint'
                    }`}
                  >
                    {st.label}
                  </span>
                ))}
              </div>

              <p className="mt-3 text-[13px] text-etyme-muted">{p.says}</p>
              {p.next && <p className="mt-1 text-[13px] text-etyme-attention">{p.next}</p>}

              {p.next && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {p.firmNamed && (
                    <button
                      disabled={busy}
                      onClick={() => act(p.inviteId, { action: 'sponsor' })}
                      className="rounded-lg bg-etyme-action px-3 py-1.5 text-[12px] font-semibold text-white disabled:opacity-40"
                    >
                      Recommend {p.firmNamed}
                    </button>
                  )}
                  {picking === p.inviteId ? (
                    <SupplierPicker
                      personName={p.name}
                      choices={suppliers}
                      says={suppliersSay}
                      busy={busy}
                      onPick={(supplierCompanyId, reason) => act(p.inviteId, { action: 'pick', supplierCompanyId, ...(reason ? { reason } : {}) })}
                    />
                  ) : (
                    <button
                      disabled={busy}
                      onClick={() => { setPicking(p.inviteId); void loadSuppliers() }}
                      className="rounded-lg border border-etyme-rule px-3 py-1.5 text-[12px] text-etyme-ink hover:border-etyme-ink disabled:opacity-40"
                    >
                      Pick one of your suppliers
                    </button>
                  )}
                  <button
                    disabled={busy}
                    onClick={() => act(p.inviteId, { action: 'withdraw' })}
                    className="text-[12px] text-etyme-muted hover:text-etyme-ink disabled:opacity-40"
                  >
                    Stop asking
                  </button>
                </div>
              )}
            </article>
          ))
        )
      )}

      {/* Pending draws its own rows below, so the register's empty panel
          must stand down — it fired anyway and showed the suppliers
          sentence under a perfectly full Pending list. */}
      {!loading && filter !== 'PENDING' && rows.length > 0 && shown.length === 0 && (
        <EmptyState
          says={emptyWord(filter, place, 'people')}
          action={{ label: 'Show everyone', onClick: () => { choose('ALL'); setPlace(null) } }}
        />
      )}

      {!loading && filter === 'PENDING' && pending.length === 0 && (
        <EmptyState says={emptyWord('PENDING', place, 'people')} />
      )}

      {view === 'table' && filter !== 'PENDING' && rows.length > 0 && (
        <DataTable<Row>
          columns={columns}
          data={shown}
          rowKey={(r) => r.personId}
          searchPlaceholder="Search by name, supplier or job…"
          searchFilter={(r, q) => `${r.name} ${r.vendorNames.join(' ')} ${r.firms?.says ?? ''} ${r.roles.join(' ')} ${r.location ?? ''}`.toLowerCase().includes(q.toLowerCase())}
          onRowClick={(r) => router.push(`/dashboard/people/${r.personId}` as any)}
          exportName={reader === 'CLIENT' ? 'candidates' : 'contractors'}
          defaultPageSize={50}
          emptyMessage={emptyWord(filter, place, 'people')}
          rowClassName={(r) => (r.blocked ? 'opacity-70' : '')}
        />
      )}

      {view === 'feed' && filter !== 'PENDING' && shown.map((r) => (
        <article key={r.personId} className="panel">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[15px] font-semibold text-etyme-ink">
                <Link href={{ pathname: `/dashboard/people/${r.personId}` }} className="hover:underline">{r.name}</Link>
                {r.location && <span className="ml-2 text-[12px] font-normal text-etyme-faint">{r.location}</span>}
              </p>
              {/* Supplier badge, latest job, a "+N" chip and a date chip, never a run-on line (decision 213, round 4 item 11). */}
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-etyme-muted" data-candidate-line>
                {(r.firms?.parts.length ? r.firms.says : r.vendorNames.join(' · ')) && (
                  <span className="chip chip--passive">{r.firms?.parts.length ? r.firms.says : r.vendorNames.join(' · ')}</span>
                )}
                {r.roles.length > 0 && <span className="text-etyme-ink">{r.roles[0]}</span>}
                {r.roles.length > 1 && <span className="chip chip--passive">+{r.roles.length - 1}</span>}
                {r.lastEngagement && <span className="chip chip--passive tabular-nums">Last {when(r.lastEngagement)}</span>}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Star on={r.favorite} onClick={() => star(r)} name={r.name} />
              <span className={`chip ${TONE[r.state] ?? 'chip--passive'}`}>
                {r.state.toLowerCase()}
              </span>
            </div>
          </div>

          <p
            className={`mt-2 text-[13px] ${
              r.barred || r.pastCap
                ? 'text-etyme-attention'
                : 'text-etyme-muted'
            }`}
          >
            {r.says}
          </p>

          {/* The duplication merge() can't catch: this row and another
              one below are different Person records, and might be one
              human two suppliers each know a piece of. Never merged —
              a link to confirm it, same as CLAUDE.md requires. */}
          {r.possibleDuplicate && (
            <a
              href="/dashboard/identity"
              className="mt-2 flex items-start gap-2 rounded-md p-2 text-[12.5px] leading-snug
                         hover:opacity-90"
              style={{ background: '#F7EDE6', color: 'var(--color-attention)' }}
            >
              <span aria-hidden>⧉</span>
              <span>
                Might be the same person as <strong>{r.possibleDuplicate.name}</strong>, also on
                this list. {r.possibleDuplicate.says} Check →
              </span>
            </a>
          )}

          <button
            onClick={() => setOpen(open === r.personId ? null : r.personId)}
            className="mt-3 text-[12px] text-etyme-muted underline"
          >
            {open === r.personId ? 'Less' : `Every submission (${r.offers.length})`}
          </button>

          {open === r.personId && (
            <div className="mt-3 space-y-3 border-t border-etyme-rule pt-3">
              <div className="overflow-x-auto">
                <table className="w-full text-[12px]">
                  <tbody>
                    {r.offers.map((o, i) => (
                      <tr key={i} className="border-b border-etyme-rule last:border-0">
                        <td className="py-1.5 pr-3 text-etyme-ink">{o.vendorName}</td>
                        <td className="py-1.5 pr-3 tabular-nums text-etyme-ink">
                          {money(o.rateCents)}
                        </td>
                        <td className="py-1.5 pr-3 text-etyme-muted">{o.roleTitle}</td>
                        <td className="py-1.5 pr-3 text-etyme-faint">
                          {new Date(o.submittedAt).toLocaleDateString('en-US', {
                            day: 'numeric', month: 'short',
                          })}
                        </td>
                        <td className="py-1.5 text-right text-etyme-faint">
                          {o.cleared === null ? 'not screened' : o.cleared ? 'cleared' : 'held back'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Time here, through whoever. The only place it exists. */}
              {r.stints.length > 0 && (
                <div>
                  <p className="stat-label">Past engagements here</p>
                  <ul className="mt-1.5 space-y-1">
                    {r.stints.map((s, i) => (
                      <li key={i} className="text-[12px] text-etyme-muted">
                        {s.months} months through {s.vendorName}
                        {s.endedAt &&
                          `, finishing ${new Date(s.endedAt).toLocaleDateString('en-US', {
                            day: 'numeric', month: 'short', year: 'numeric',
                          })}`}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {r.unknowns.length > 0 && (
                <ul className="space-y-1">
                  {r.unknowns.map((u, i) => (
                    <li key={i} className="text-[11px] text-etyme-faint">{u}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </article>
      ))}
    </div>
  )
}

/**
 * Asking somebody you already know.
 *
 * Four fields, and the one that matters is the last: the reason is read
 * by the person themselves and by the supplier asked to represent them,
 * so it is not paperwork. The note under the form says plainly that
 * this does not hire anybody, because a hiring manager who thinks it
 * does will be surprised later, and surprise is the thing a product
 * nobody is trained on cannot afford.
 */
function AskForm({ busy, mail, onSubmit }: {
  busy: boolean
  /** Whether an email can leave this deployment; null until the route has said. */
  mail: boolean | null
  onSubmit: (form: { name: string; email: string; skills: string; reason: string }) => void
}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [skills, setSkills] = useState('')
  const [reason, setReason] = useState('')
  const ready = name.trim().length > 1 && email.trim().length > 3 && reason.trim().length >= 10

  return (
    <form
      className="panel space-y-3"
      onSubmit={(e) => { e.preventDefault(); if (ready) onSubmit({ name, email, skills, reason }) }}
    >
      <p className="text-[13px] text-etyme-ink">
        {askFormSays(mail)}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Their name">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="First and last name" />
        </Field>
        <Field label="Their email">
          <Input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="name@company.example" />
        </Field>
      </div>
      <Field label="What they do">
        <Input value={skills} onChange={(e) => setSkills(e.target.value)} placeholder="Demand planning, S&amp;OP" />
      </Field>
      <Field label="Why you want them">
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2}
          placeholder="Finished a twelve-month stint on our planning team last year and we would take her back." />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pending={busy} pendingLabel="Asking…" disabled={!ready}>
          Ask them
        </SubmitButton>
        <p className="text-[12px] text-etyme-muted">
          This does not hire them. They are asked which supplier represents them; if none, you pick one of your firms.
        </p>
      </div>
    </form>
  )
}
