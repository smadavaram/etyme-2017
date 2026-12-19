'use client'

import { readJson } from '@/lib/read-response'
import { usePageSection } from '@/components/page-section'
import { refusedBy } from '@/app/dashboard/program/own-refusal'

import { useEffect, useState, useCallback } from 'react'
import { PageHead, Field, Input, FormMessage, RefusedState, LoadingState, ErrorState, EmptyState } from '@/components/ui'

/**
 * Two records that might be one human.
 *
 * When a client and a bench vendor are both here and the prime between
 * them is not, the same person arrives twice and the tenure ledger
 * counts fourteen months and twelve as two people. That number is the
 * one this product sells on, and a confidently wrong one is worse than
 * none.
 *
 * A decision surface, and a careful one. Confirming joins the two
 * records into one and keeps a copy of both (the owner's ruling,
 * 2026-12-15, "Fuse with undo"), because joining two different
 * contractors blocks one on a cap they never earned and pays the other
 * at somebody else's rate, so a wrong match has to be splittable from
 * this same page. A pair somebody signs in to stays two records until
 * that person says yes (2026-12-16): they are asked on their own account
 * page, and this page lists who it waits on and who said no.
 */

interface Signal { says: string; weight: number; decisive?: boolean }

interface Match {
  aId: string
  bId: string
  name: string
  confidence: 'CERTAIN' | 'LIKELY' | 'POSSIBLE'
  score: number
  signals: Signal[]
  monthsIfSame: number
  says: string
  ifConfirmed: { months: number; overCap: boolean; says: string }
}

/** Two records this company joined into one, which it can still split. */
interface Joined { aId: string; bId: string; name: string; otherName: string; says: string }

/** A confirmed pair that waits on a person's own yes, or that a person said no to. */
interface Waiting extends Joined { refused: boolean }

const TONE: Record<string, string> = {
  CERTAIN: 'chip--verified',
  LIKELY: 'chip--action',
  POSSIBLE: 'chip--passive',
}

export default function IdentityPage() {
  // The section this page sits under on the reader's own menu, and
  // nothing while that is not known yet — never a word typed by hand.
  const section = usePageSection('/dashboard/identity')
  const [matches, setMatches] = useState<Match[]>([])
  const [joined, setJoined] = useState<Joined[]>([])
  const [waiting, setWaiting] = useState<Waiting[]>([])
  const [summary, setSummary] = useState('')
  const [note, setNote] = useState('')
  const [dismissing, setDismissing] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  // A refusal is drawn alone — no heading, no page prose above it — and
  // so is the first load: whether this reader may see the page is the
  // route's answer (sign-up walk, round seven, problem 6).
  const [refused, setRefused] = useState<string | null>(null)
  const [readOnce, setReadOnce] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/identity')
      const no = await refusedBy(res, 'Duplicate check')
      if (no) { setRefused(no); return }
      const body = await readJson(res)
      setMatches(body.data.matches)
      setJoined(body.data.joined ?? [])
      setWaiting(body.data.waiting ?? [])
      setSummary(body.data.summary)
      setError(null)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
      setReadOnce(true)
    }
  }, [])

  useEffect(() => { load() }, [load])

  /** Split a join: the same decision as "No, two people", sent with a reason. */
  async function split(j: Joined) {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/identity', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ aId: j.aId, bId: j.bId, same: false, note }),
      })
      const body = await readJson(res)
      setDone(body.data.says)
      setNote('')
      setDismissing(null)
      load()
    } catch (e: any) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  async function decide(m: Match, same: boolean) {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/identity', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          aId: m.aId, bId: m.bId, same,
          confidence: m.confidence, score: m.score,
          signals: m.signals, monthsIfSame: m.monthsIfSame,
          note: same ? undefined : note,
        }),
      })
      const body = await readJson(res)
      setDone(body.data.says)
      setNote('')
      setDismissing(null)
      load()
    } catch (e: any) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  if (refused) return <RefusedState says={refused} />
  if (!readOnce) return <LoadingState says="Loading…" />

  return (
    <div className="mx-auto max-w-[760px] space-y-6 px-4 py-6">
      <PageHead
        eyebrow={section}
        title="Duplicate check"
        subtitle={<>
          When a supplier in the middle of a chain is not on Etyme, one
          contractor can arrive twice under two records — and their tenure here
          reads as two shorter spells instead of one long one.
        </>}
      />

      <p className="border-b border-etyme-rule pb-4 text-[14px] text-etyme-ink">{summary}</p>

      {done && <FormMessage tone="ok">{done}</FormMessage>}

      {loading && <LoadingState compact says="Checking again…" />}

      {error && <ErrorState says={error} />}

      {!loading && matches.length === 0 && !error && (
        <EmptyState
          says="Nobody looks like a duplicate."
          detail={<>
            This fills in as suppliers put people
            forward through chains we can only see part of.
          </>}
        />
      )}

      {matches.map((m, i) => (
        <article
          key={`${m.aId}:${m.bId}`}
          className="panel"
          style={m.ifConfirmed.overCap ? { borderColor: 'var(--color-attention)' } : undefined}
        >
          <div className="flex items-baseline justify-between gap-4">
            <p className="text-[15px] font-semibold text-etyme-ink">{m.name}</p>
            <span className={`chip ${TONE[m.confidence]}`}>{m.confidence.toLowerCase()}</span>
          </div>

          <p className="mt-2 text-[13px] text-etyme-muted">{m.says}</p>

          {/* The consequence, said before anybody decides. "These might be
              the same person" is a curiosity; the tenure line is a decision. */}
          <p
            className={`mt-2 text-[13px] ${m.ifConfirmed.overCap ? 'text-etyme-attention' : 'text-etyme-ink'}`}
          >
            {m.ifConfirmed.says}
          </p>

          <ul className="mt-3 space-y-1.5 border-t border-etyme-rule pt-3">
            {m.signals.map((s, i) => (
              <li
                key={i}
                className="text-[12px]"
                style={{ color: s.weight < 0 ? 'var(--color-attention)' : 'var(--color-muted)' }}
              >
                {s.weight < 0 ? '✕ ' : '✓ '}{s.says}
              </li>
            ))}
          </ul>

          {dismissing !== `${m.aId}:${m.bId}` ? (
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                onClick={() => decide(m, true)}
                disabled={busy}
                className={`${i === 0 ? 'btn-primary' : 'btn-secondary'} disabled:opacity-40`}
              >
                Yes, one person
              </button>
              <button
                onClick={() => setDismissing(`${m.aId}:${m.bId}`)}
                disabled={busy}
                className="btn-secondary"
              >
                No, two people
              </button>
            </div>
          ) : (
            <div className="mt-4 space-y-2">
              <Field
                label="Why are they not the same person?"
                help="In six months nobody will remember why two obvious duplicates were left apart."
              >
                <Input
                  autoFocus
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Why are they not the same person?"
                />
              </Field>
              <div className="flex gap-2">
                <button
                  onClick={() => decide(m, false)}
                  disabled={busy || note.trim().length < 3}
                  className="rounded border border-etyme-rule px-4 py-2 text-[12px] text-etyme-ink disabled:opacity-40"
                >
                  Record as two people
                </button>
                <button
                  onClick={() => { setDismissing(null); setNote('') }}
                  className="px-2 text-[12px] text-etyme-faint underline"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </article>
      ))}

      {matches.length > 0 && (
        <p className="border-t border-etyme-rule pt-4 text-[12px] leading-relaxed text-etyme-faint">
          Confirming joins the two records into one and keeps a copy, so a wrong match can be split below.
        </p>
      )}

      {joined.length > 0 && (
        <section className="space-y-3 border-t border-etyme-rule pt-4">
          <h2 className="text-[14px] font-semibold text-etyme-ink">Joined records</h2>
          {joined.map((j) => (
            <article key={`joined:${j.aId}:${j.bId}`} className="panel">
              <p className="text-[15px] font-semibold text-etyme-ink">{j.name}</p>
              <p className="mt-1 text-[13px] text-etyme-muted">
                {j.says} The second record was {j.otherName}.
              </p>
              {dismissing !== `joined:${j.aId}:${j.bId}` ? (
                <div className="mt-3">
                  <button
                    onClick={() => { setNote(''); setDismissing(`joined:${j.aId}:${j.bId}`) }}
                    disabled={busy}
                    className="btn-secondary"
                  >
                    Split into two records
                  </button>
                </div>
              ) : (
                <div className="mt-3 space-y-2">
                  <Field
                    label="Why are they not the same person?"
                    help="Everything that moved goes back to the record it came from. Anything written since the join stays where it was written."
                  >
                    <Input
                      autoFocus
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Why are they not the same person?"
                    />
                  </Field>
                  <div className="flex gap-2">
                    <button
                      onClick={() => split(j)}
                      disabled={busy || note.trim().length < 3}
                      className="rounded border border-etyme-rule px-4 py-2 text-[12px] text-etyme-ink disabled:opacity-40"
                    >
                      Split and record as two people
                    </button>
                    <button
                      onClick={() => { setDismissing(null); setNote('') }}
                      className="px-2 text-[12px] text-etyme-faint underline"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </article>
          ))}
        </section>
      )}

      {waiting.length > 0 && (
        <section className="space-y-3 border-t border-etyme-rule pt-4">
          <h2 className="text-[14px] font-semibold text-etyme-ink">Waiting on the person</h2>
          {waiting.map((w) => (
            <article key={`waiting:${w.aId}:${w.bId}`} className="panel">
              <p className="text-[15px] font-semibold text-etyme-ink">{w.name}</p>
              <p className="mt-1 text-[13px] text-etyme-muted">{w.says}</p>
              <p className="mt-1 text-[12px] text-etyme-faint">
                {w.refused ? 'Tenure still counts them as one person here.' : 'Somebody signs in to one of these records.'}
              </p>
              {dismissing !== `waiting:${w.aId}:${w.bId}` ? (
                <div className="mt-3">
                  <button
                    onClick={() => { setNote(''); setDismissing(`waiting:${w.aId}:${w.bId}`) }}
                    disabled={busy}
                    className="btn-secondary"
                  >
                    Record as two people
                  </button>
                </div>
              ) : (
                <div className="mt-3 space-y-2">
                  <Field
                    label="Why are they not the same person?"
                    help="The question is taken back, and tenure counts them as two people from now on."
                  >
                    <Input
                      autoFocus
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Why are they not the same person?"
                    />
                  </Field>
                  <div className="flex gap-2">
                    <button
                      onClick={() => split(w)}
                      disabled={busy || note.trim().length < 3}
                      className="rounded border border-etyme-rule px-4 py-2 text-[12px] text-etyme-ink disabled:opacity-40"
                    >
                      Take the question back
                    </button>
                    <button
                      onClick={() => { setDismissing(null); setNote('') }}
                      className="px-2 text-[12px] text-etyme-faint underline"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </article>
          ))}
        </section>
      )}
    </div>
  )
}
