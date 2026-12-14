'use client'

import Link from 'next/link'

import { readJson } from '@/lib/read-response'
import { ProposeInterviewDialog } from '@/components/propose-interview'
import { useSession } from '@/components/session-provider'
import { pageFraming } from '@/lib/page-framing'
import { sidebarPropsFrom } from '@/components/shell/sidebar-props'
import { refusalSentence } from '@/lib/refusal-words'
import { momentFor, readerZone } from '@/lib/when'
import { hasPermission } from '@/lib/permissions'
import type { PlaceMove } from '@/lib/interviews'
import { roundBody, mayPress, type RoundTyped } from './round-body'
import { AwardDialog } from '@/app/dashboard/submissions/award-dialog'
import { Chip, EmptyState, ErrorState, LoadingState, PageHead, RefusedState } from '@/components/ui'

import { useEffect, useState, useCallback } from 'react'

/**
 * Interviews, from whichever chair you are sitting in.
 *
 * One page, both sides. A client sees what they booked and says what
 * came of it; a supplier sees what they have been asked to confirm.
 * Ordered by what needs doing rather than by date — an interview waiting
 * on somebody for two days matters more than one on Friday that
 * everybody has already agreed to.
 */

interface Row {
  /** The requirement's panel, on the client's side only. */
  panel?: string[]
  id: string
  you: 'CLIENT' | 'VENDOR'
  submissionId: string
  round: number
  stage: string
  mode: string
  state: string
  slots: { start: string; end: string }[]
  scheduledAt: string | null
  location: string | null
  names: { vendor: string; client: string; consultant: string }
  role: string
  says: string
  interviewers: string[]
  yours: boolean
  overdue: boolean
  outcome: string | null
  feedback: string | null
  /** What the supplier asked, in cents. */
  rateCents: number
  /**
   * Once the round ended in an offer: Place, the placement, or the award
   * rule's sentence — the route asked `awardDoor` for this reader.
   */
  place?: PlaceMove
  confirmed: {
    client: string | null
    vendor: string | null
    consultant: string | null
    consultantVia: string | null
  }
}

/**
 * A time offered, in the reader's own zone, with the zone named:
 * "Tue, Oct 6, 9:00 AM PDT". Through `lib/when`, the one door for a
 * moment, so this screen and the letters about the same round say the
 * same words. A hiring manager in Tualatin read "16:00 UTC" for a 9am
 * round (client tester, 2026-10-03).
 */
function when(iso: string): string {
  return momentFor(new Date(iso), readerZone())
}

export default function InterviewsPage() {
  // Deciding a round — the outcome, the panel, the next one — is for
  // whoever is hiring: the same permission that raises a requisition.
  // Northbend's AP clerk is a party to the program and could see every
  // button; the route refuses them, and a button that only ever refuses
  // is a form whose answer is thrown away.
  const session = useSession()
  const { permissions, company } = session
  // The heading follows the reader's own menu: a client reads the
  // section its Submissions sit under, a supplier the one its
  // Interviews entry sits under. Never a word typed here.
  //
  // No eyebrow until the session says whose menu it is: guessing a
  // supplier put "Operate" over a client's page for the moment before
  // the session landed, which is what the client tester read (3.11).
  //
  // And off the menu this reader is actually shown — the trimmed one in
  // the sidebar beside it — never the company's whole menu: a seat with
  // no desk at a supplier read "Deliver" over a page its menu does not
  // have (sign-up walk, round seven, problem 3).
  const framing = company && !session.loading
    ? pageFraming(company.kind, 'interviews', null, sidebarPropsFrom(session))
    : null
  const mayDecide = hasPermission(permissions, 'requirements.write')
  const [rows, setRows] = useState<Row[]>([])
  const [summary, setSummary] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // A refusal is the page: its sentence alone, with no heading and no
  // "rounds your clients asked for" above it (round seven, problem 6).
  const [refused, setRefused] = useState<string | null>(null)
  // The heading waits for the first read, so a reader who may not open
  // the page is never shown the page's own prose first.
  const [read, setRead] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [deciding, setDeciding] = useState<string | null>(null)
  const [feedback, setFeedback] = useState('')
  // Who is in the room. Set once when a round was proposed and never
  // changeable after, which is not how interviews go — somebody drops
  // out the morning of, an architect is pulled in.
  const [panelFor, setPanelFor] = useState<string | null>(null)
  const [adding, setAdding] = useState('')
  // "Call off this round": which round's box is open, and its reason.
  const [callingOff, setCallingOff] = useState<string | null>(null)
  const [offReason, setOffReason] = useState('')
  // "Next round" said what came of it and then left the client nowhere
  // to go. This is the round after it, proposed from the row it came
  // from.
  const [proposingFor, setProposingFor] = useState<Row | null>(null)
  const [note, setNote] = useState<string | null>(null)
  // "Make an offer" used to be the end of the road here. The round that
  // ended in one now offers Place, which is the award and nothing else.
  const [placingFor, setPlacingFor] = useState<Row | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/interviews?tz=${encodeURIComponent(readerZone())}`)
      if (res.status === 403) {
        const refusal = await res.json().catch(() => ({}))
        const said = typeof refusal?.error === 'string' ? refusal.error : refusal?.error?.message
        setRefused(refusalSentence(said) || 'Interviews is not part of your seat. Ask your company’s owner if you need it.')
        return
      }
      const body = await readJson(res)
      setRows(body.data.interviews)
      setSummary(body.data.summary)
      setError(null)
      setRead(true)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function act(id: string, typed: RoundTyped) {
    const payload = roundBody(typed)
    setBusy(id)
    setError(null)
    try {
      const res = await fetch(`/api/interviews/${id}?tz=${encodeURIComponent(readerZone())}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const body = await readJson(res)
      setDeciding(null)
      setFeedback('')
      setCallingOff(null)
      setOffReason('')
      // The row as it now is, before the list comes back. A client who
      // has just said "next round" must be able to set that round up
      // without waiting for a refetch or reaching for the reload key.
      if (body?.data) {
        setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...body.data } : r)))
        if (body.data.says) setNote(body.data.says)
      }
      load()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setBusy(null)
    }
  }

  if (refused) return <RefusedState says={refused} />
  if (!read && loading) return <LoadingState says="Opening interviews…" />

  return (
    <div className="mx-auto max-w-[820px] space-y-6 px-4 py-6">
      <PageHead
        eyebrow={framing?.eyebrow}
        title={framing?.title ?? 'Interviews'}
        subtitle={framing?.subtitle}
      />

      <p className="border-b border-etyme-rule pb-4 text-[14px] text-etyme-ink">{summary}</p>

      {note && (
        <p className="text-[13px] text-etyme-ink" role="status">
          {note}
        </p>
      )}

      {loading && <LoadingState compact says="Reading the rounds again…" />}

      {error && <ErrorState says={error} />}

      {!loading && rows.length === 0 && !error && (
        <EmptyState
          says={
            <>
              Nothing booked. Interviews start from{' '}
              <Link href="/dashboard/submissions" className="text-etyme-action underline">
                a candidate on a job
              </Link>
              .
            </>
          }
        />
      )}

      {rows.map((r) => {
      const laterRoundExists = rows.some(
        (x) => x.submissionId === r.submissionId && x.round > r.round
      )
      return (
        <article
          key={r.id}
          className="panel"
          style={r.yours ? { borderColor: 'var(--color-attention)' } : undefined}
        >
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <p className="text-[15px] font-semibold text-etyme-ink">
                {r.names.consultant}
              </p>
              <p className="text-[12px] text-etyme-faint">
                {r.role} · {r.you === 'CLIENT' ? r.names.vendor : r.names.client} ·{' '}
                {r.stage.toLowerCase()} · {r.mode.toLowerCase()}
              </p>
            </div>
            {r.yours && <Chip tone="attention">Needs you</Chip>}
          </div>

          <p className={`mt-2 text-[13px] ${r.overdue ? 'text-etyme-attention' : 'text-etyme-muted'}`}>
            {r.says}
          </p>

          {/* A consultant confirmed by their supplier is not the same as a
              consultant who confirmed, and it matters when nobody turns up. */}
          {r.confirmed.consultantVia === 'VENDOR_ASSERTED' && (
            <p className="mt-1 text-[12px] text-etyme-faint">
              {r.names.vendor} confirmed on the consultant&rsquo;s behalf.
            </p>
          )}

          {r.feedback && (
            <p className="mt-2 border-l-2 border-etyme-rule pl-3 text-[13px] text-etyme-muted">
              {r.feedback}
            </p>
          )}

          {/* ── The supplier's side: confirm a time ─────────────────── */}
          {r.you === 'VENDOR' && r.state === 'PROPOSED' && (
            <div className="mt-4 border-t border-etyme-rule pt-3">
              <p className="stat-label">Times offered</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {r.slots.map((s) => (
                  <button
                    key={s.start}
                    disabled={busy === r.id}
                    onClick={() => act(r.id, { act: 'CONFIRM', slotStart: s.start })}
                    className="rounded border border-etyme-rule px-3 py-1.5 text-[12px]
                               text-etyme-ink hover:border-etyme-action disabled:opacity-40"
                  >
                    {when(s.start)}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[12px] text-etyme-faint">
                Confirming answers for your consultant too. It is recorded as
                yours, which is what counts if they do not turn up.
              </p>
            </div>
          )}

          {/* ── The client's side: what came of it ──────────────────── */}
          {r.you === 'CLIENT' && mayDecide && (r.state === 'CONFIRMED' || r.state === 'PROPOSED') && (
            <div className="mt-4 border-t border-etyme-rule pt-3">
              {deciding !== r.id ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => setDeciding(r.id)}
                    className="rounded bg-etyme-action px-3 py-1.5 text-[12px] font-semibold text-white"
                  >
                    Say what came of it
                  </button>
                  <button
                    disabled={busy === r.id}
                    onClick={() => act(r.id, { act: 'NO_SHOW' })}
                    className="rounded border border-etyme-rule px-3 py-1.5 text-[12px] text-etyme-muted"
                  >
                    Nobody turned up
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <textarea aria-label="What happened"
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    rows={3}
                    placeholder="What happened. On a rejection this is the only thing that makes the next submission better."
                    className="w-full rounded border border-etyme-rule bg-etyme-raised p-2
                               text-[13px] text-etyme-ink placeholder:text-etyme-muted"
                  />
                  <div className="flex flex-wrap gap-2">
                    {(['ADVANCE', 'OFFER', 'REJECT'] as const).map((o) => (
                      <button
                        key={o}
                        disabled={busy === r.id || !mayPress({ act: 'OUTCOME', outcome: o, feedback })}
                        onClick={() => act(r.id, { act: 'OUTCOME', outcome: o, feedback })}
                        className="rounded border border-etyme-rule px-3 py-1.5 text-[12px]
                                   text-etyme-ink hover:border-etyme-action disabled:opacity-40"
                      >
                        {o === 'ADVANCE' ? 'Next round' : o === 'OFFER' ? 'Make an offer' : 'Not going forward'}
                      </button>
                    ))}
                    <button
                      onClick={() => { setDeciding(null); setFeedback('') }}
                      className="px-2 py-1.5 text-[12px] text-etyme-faint underline"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── Through to the next round ──
              "Next round" recorded a decision and then offered nothing
              to act on: the client had said somebody goes through and
              had no way to set the round up. It appears on the row that
              went through, and only until that next round exists. */}
          {r.you === 'CLIENT' && mayDecide && r.outcome === 'ADVANCE' && !laterRoundExists && (
            <div className="mt-4 border-t border-etyme-rule pt-3">
              <button
                onClick={() => setProposingFor(r)}
                className="rounded bg-etyme-action px-3 py-1.5 text-[12px] font-semibold text-white"
              >
                Set up round {r.round + 1}
              </button>
              <p className="mt-2 text-[12px] text-etyme-faint">
                {r.names.consultant.split(' ')[0]} is through. Offer times and
                {' '}{r.names.vendor} confirms.
              </p>
            </div>
          )}

          {/* ── From the offer to the placement ──
              Place is drawn only where the route said the award would
              accept this reader's click (`place.kind === 'PLACE'`). A
              reader the award would refuse — the supplier, a desk that
              is not hiring — reads the rule's sentence instead of a
              button that only ever fails. Once placed, the row leads to
              the placement. */}
          {r.place?.kind === 'PLACE' && (
            <div className="mt-4 border-t border-etyme-rule pt-3">
              <button
                onClick={() => setPlacingFor(r)}
                className="rounded bg-etyme-action px-3 py-1.5 text-[12px] font-semibold text-white"
              >
                Place {r.names.consultant.split(' ')[0]}
              </button>
              <p className="mt-2 text-[12px] text-etyme-faint">{r.place.says}</p>
            </div>
          )}
          {r.place?.kind === 'SAID' && (
            <p className="mt-4 border-t border-etyme-rule pt-3 text-[12px] text-etyme-muted">
              {r.place.says}
            </p>
          )}
          {r.place?.kind === 'PLACED' && (
            <p className="mt-4 border-t border-etyme-rule pt-3 text-[12px] text-etyme-muted">
              {r.place.says}{' '}
              <Link
                href={`/dashboard/placements/${r.place.contractId}` as any}
                className="text-etyme-action hover:underline"
              >
                Placement →
              </Link>
            </p>
          )}

          {/* ── Who is in the room ──
              Only the side running the round decides its panel, and only
              while the round is still ahead of them. Names, not seats:
              plenty of interviewers have no account here, and requiring
              one would mean a client's own principal engineer cannot be
              listed. */}
          {r.you === 'CLIENT' && mayDecide && !['DONE', 'CANCELLED', 'NO_SHOW'].includes(r.state) && (
            <div className="mt-4 border-t border-etyme-rule pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="lbl">Panel</span>
                {(r.interviewers ?? []).length === 0 && (
                  <span className="text-[12px] text-etyme-faint">nobody listed yet</span>
                )}
                {(r.interviewers ?? []).map((name) => (
                  <span key={name} className="chip chip--passive">
                    {name}
                    <button
                      onClick={() => act(r.id, { act: 'PANEL_REMOVE', name })}
                      disabled={busy === r.id}
                      aria-label={`Take ${name} off round ${r.round}`}
                      className="ml-1 text-etyme-faint hover:text-etyme-danger"
                    >
                      ×
                    </button>
                  </span>
                ))}
                <button
                  onClick={() => setPanelFor(panelFor === r.id ? null : r.id)}
                  className="text-[12px] text-etyme-action hover:underline"
                >
                  {panelFor === r.id ? 'Done' : 'Add somebody'}
                </button>
              </div>

              {panelFor === r.id && (
                <form
                  className="mt-2 flex flex-wrap items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const name = adding.trim()
                    if (!name) return
                    act(r.id, { act: 'PANEL_ADD', name })
                    setAdding('')
                  }}
                >
                  <input aria-label="Panel member's name"
                    value={adding}
                    onChange={(e) => setAdding(e.target.value)}
                    placeholder="Their name"
                    className="rounded border border-etyme-rule bg-etyme-surface px-2 py-1 text-[13px]
                               text-etyme-ink placeholder:text-etyme-muted focus:border-etyme-action focus:outline-none"
                  />
                  <button type="submit" disabled={busy === r.id} className="btn-secondary text-[12px]">
                    Add
                  </button>
                </form>
              )}
            </div>
          )}
          {/* ── Calling it off ──
              The route always took a cancellation with its reason and no
              screen sent one (the field contract, 2026-11-02): a round
              nobody can call off is a candidate taking a morning off for
              a meeting that is not happening. Either side may, while the
              round is still ahead; at the client, whoever is hiring. */}
          {(r.state === 'PROPOSED' || r.state === 'CONFIRMED') && (r.you === 'VENDOR' || (r.you === 'CLIENT' && mayDecide)) && (
            <div className="mt-4 border-t border-etyme-rule pt-3">
              {callingOff !== r.id ? (
                <button
                  onClick={() => { setCallingOff(r.id); setOffReason('') }}
                  className="text-[12px] text-etyme-muted underline hover:text-etyme-ink"
                >
                  Call off round {r.round}
                </button>
              ) : (
                <form
                  className="space-y-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (mayPress({ act: 'CANCEL', reason: offReason })) act(r.id, { act: 'CANCEL', reason: offReason })
                  }}
                >
                  <label className="lbl" htmlFor={`off-${r.id}`}>Why it is called off</label>
                  <input
                    id={`off-${r.id}`}
                    value={offReason}
                    onChange={(e) => setOffReason(e.target.value)}
                    placeholder="Everybody in the round reads this."
                    className="w-full rounded border border-etyme-rule bg-etyme-raised p-2
                               text-[13px] text-etyme-ink placeholder:text-etyme-muted"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={busy === r.id || !mayPress({ act: 'CANCEL', reason: offReason })}
                      className="rounded border border-etyme-rule px-3 py-1.5 text-[12px]
                                 text-etyme-ink hover:border-etyme-action disabled:opacity-40"
                    >
                      Call it off
                    </button>
                    <button
                      type="button"
                      onClick={() => { setCallingOff(null); setOffReason('') }}
                      className="px-2 py-1.5 text-[12px] text-etyme-faint underline"
                    >
                      Keep the round
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </article>
      )
      })}

      {placingFor && placingFor.place?.kind === 'PLACE' && (
        // The one award dialog, demand's, the same one Submissions and the
        // job page open (the second Tapin walk, 2026-10-30): a time-limit
        // warning asks for its reason in a box here as it does there, and
        // a refusal stays in the dialog. This page kept a copy of its own,
        // which showed the warning with no box to answer it.
        <AwardDialog
          submissionId={placingFor.submissionId}
          candidate={placingFor.names.consultant}
          role={placingFor.role}
          via={placingFor.names.vendor}
          askedCents={placingFor.rateCents}
          says={placingFor.place.says}
          onDone={(said) => {
            setPlacingFor(null)
            setNote(said)
            load()
          }}
          onCancel={() => setPlacingFor(null)}
        />
      )}

      {proposingFor && (
        <ProposeInterviewDialog
          submissionId={proposingFor.submissionId}
          candidate={proposingFor.names.consultant}
          round={proposingFor.round + 1}
          defaultInterviewers={proposingFor.panel ?? []}
          onDone={(says) => {
            setProposingFor(null)
            setNote(says)
            load()
          }}
          onCancel={() => setProposingFor(null)}
        />
      )}
    </div>
  )
}
