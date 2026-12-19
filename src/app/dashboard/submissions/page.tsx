'use client'

import { readJson } from '@/lib/read-response'
import { AwardDialog } from './award-dialog'
import { OfferDialog } from './offer-dialog'
import { offerLine, mayRecordHerAnswer, rowStatusWord, type RowOffer } from './offer-words'
import { ConfirmationDialog } from './confirmation-dialog'
import { ClientEmailDialog } from './client-email-dialog'
import { NonSolicitAccept } from './non-solicit-accept'
import { ResumeLinkControls, type LinkView } from './resume-link-controls'
import { EMAIL_TO_CLIENT } from './client-email-words'
import { sendOnRefusalSays } from './send-on-words'
import { centsTyped, typedFromCents } from '@/app/dashboard/requisitions/facts'
import { bandHint, rateHelp, CURRENCY_SAYS } from './rate-words'
import Link from 'next/link'
import type { Route } from 'next'
import { whoAppliedSays, EVERY_JOB_SAYS } from '@/app/api/submissions/job-heading'

import { useEffect, useState, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ListSurface, type Column } from '@/components/list-surface'
import { PageHead, Stat, FilterChips, RefusedState, LoadingState, FormMessage, Field, Input, Select, Textarea, SubmitButton } from '@/components/ui'
import { rate as showRate } from '@/lib/money-display'
import { useSession } from '@/components/session-provider'
import { hasPermission } from '@/lib/permissions'
import { SUBMISSIONS_NOT_AT_A_COMPANY } from '@/app/api/people/not-at-a-company'
import { pageFraming } from '@/lib/page-framing'
import { sidebarPropsFrom } from '@/components/shell/sidebar-props'
import { listHead } from './list-head'
import { recall, remember } from '@/lib/remember'
import { ProposeInterviewDialog } from '@/components/propose-interview'
import { Thread, toSupplierAboutCandidate, answeringDemand } from '@/components/thread'
import { submissionStatusWord, submissionKindWord, submittedOn, jobsToSubmitTo, KIND_HEADING, firmOption } from './words'
import { jobListWord } from '../requirements/words'
import { onePerJob } from '@/lib/internal-moves'
import { offeredToSendOn } from '@/lib/supplier-list'

/**
 * Submissions working surface — the vendor's outbound pipeline.
 *
 * CLAUDE.md design system:
 *   Working surfaces: "Tables, search, filters, bulk, density"
 *   "Tabular figures, tight rows"
 *   "User finds and acts fast"
 *
 * Direction toggle: sent (default — "what we submitted to clients")
 *   vs received ("what other vendors submitted to our job requests").
 *
 * Status lifecycle: SUBMITTED → SHORTLISTED → INTERVIEW → OFFERED → PLACED
 *   or → REJECTED / WITHDRAWN at any point.
 */

// ── Types ────────────────────────────────────────────

/** A round, as much of it as both sides of the trade may read. */
interface RoundBrief {
  id: string
  round: number
  state: string
  outcome: string | null
  scheduledAt: string | null
}

interface Submission {
  id: string
  person: { id: string; name: string }
  /** The non-solicit on a hop across layers, to the firm it went to (decision 215). */
  nonSolicit?: { open: boolean; terms: string } | null
  nonSolicitSuggestion?: string | null
  /** The private résumé link this firm sent, with its Take back / Send again buttons. */
  resumeLink?: LinkView | null
  /** The panel is the client's own; a supplier's copy of this row has null. */
  requirement: { id: string; title: string; skills: string[]; interviewers?: string[] | null; site?: string | null }
  fromCompany: { id: string; name: string }
  toCompany: { id: string; name: string }
  kind: 'INTERNAL' | 'BENCH' | 'NETWORK'
  /** The hop it came up, read off the chain. Absent on an older cached response. */
  came?: { chained: boolean; through: string | null }
  /** Null to a seat with no desk: what the firm asked is the selling desk's to read. */
  rate: number | null
  status: string
  /** Whether the confirmations route would take a record from this seat for this row. */
  confirm?: { open: boolean }
  /** The live offer, only for the two firms on its rung. */
  offer?: RowOffer | null
  submittedAt: string
  forwardedAt: string | null
  forwardedVia: string | null
  forwardedToEmail: string | null
  /** Rounds so far, oldest first. Absent on an older cached response. */
  interviews?: RoundBrief[]
  /** The line the award wrote for this person on this requisition. */
  contractId?: string | null
  /**
   * Whether this reader may place this candidate — computed by the route
   * with the same function the award refuses on (`awardDoor`).
   */
  award?: { open: boolean; says: string }
  /**
   * Whether "Send on" and "Message <supplier>" are drawn, computed by the
   * route with the rules the forward and conversations routes refuse on
   * (`row-doors`). Absent means not offered: a button the route would
   * turn away is never drawn.
   */
  sendOn?: { open: boolean; says: string | null }
  message?: { open: boolean; says: string | null }
  /** Whether "Email to client" is drawn: a client not on Etyme, by the firm that put her forward. */
  clientEmail?: { open: boolean; says: string | null }
}

type StatusFilter = 'ALL' | 'SUBMITTED' | 'SHORTLISTED' | 'INTERVIEW' | 'OFFERED' | 'PLACED' | 'REJECTED' | 'WITHDRAWN'
type DirectionFilter = 'sent' | 'received'
/** The list of valid stored values, so a stale one is ignored not obeyed. */
const DIRECTIONS: readonly DirectionFilter[] = ['sent', 'received']

// ── Where a candidate is, and what the client does next ───────────

/**
 * The interview step, from the client's side.
 *
 * The model has had rounds since it existed and the route that books one
 * was walked end to end in the integration test. No screen called it, so
 * a hiring manager looking at a candidate they wanted to meet had nothing
 * to click — which is the same as not having built it.
 *
 * One rule, read off the rounds already on the row:
 *   nobody in yet              → ask for the first
 *   the last one said advance  → ask for the next, by number
 *   the last one is still open → say who it is waiting on, and do not
 *                                offer a button that would double-book
 *   offered, rejected, closed  → nothing; the status already says it
 *
 * A round that was called off or missed is not ahead of anybody, so it
 * does not hold up the next one. The route refuses the same cases in the
 * same words, so a stale page cannot book what the screen would not.
 */
const CLOSED = ['PLACED', 'REJECTED', 'WITHDRAWN', 'NOT_SELECTED']

/** What a round that has not been decided is waiting on, in the trade's words. */
const WAITING_ON: Record<string, string> = {
  PROPOSED: 'waiting on the supplier',
  CONFIRMED: 'booked',
  DONE: 'waiting on your decision',
}

type Move =
  | { kind: 'propose'; round: number }
  | { kind: 'waiting'; round: number; words: string }
  | { kind: 'none' }

// Pinned by __tests__/invariants/client-interviews.test.ts, which reads
// this function out of the file and runs it. Plain JavaScript in the
// body, deliberately — no types, no imports.
function nextMove(row: Submission, isClient: boolean): Move {
  if (!isClient) return { kind: 'none' }
  if (CLOSED.indexOf(row.status) !== -1) return { kind: 'none' }

  const rounds = row.interviews || []
  if (rounds.length === 0) return { kind: 'propose', round: 1 }

  let latest = rounds[0]
  for (const r of rounds) if (r.round > latest.round) latest = r

  if (!latest.outcome) {
    if (latest.state === 'PROPOSED' || latest.state === 'CONFIRMED') {
      return { kind: 'waiting', round: latest.round, words: WAITING_ON[latest.state] }
    }
    // Called off, or nobody turned up. Nothing is ahead of them.
    return { kind: 'propose', round: latest.round + 1 }
  }

  if (latest.outcome === 'ADVANCE') return { kind: 'propose', round: latest.round + 1 }

  // OFFER or REJECT. The status chip on the same row already says so.
  return { kind: 'none' }
}

// ── Status styling ───────────────────────────────────

function statusChipClass(status: string): string {
  const map: Record<string, string> = {
    SUBMITTED:   'chip--action',
    SHORTLISTED: 'chip--attention',
    INTERVIEW:   'chip--action',
    OFFERED:     'chip--verified',
    PLACED:      'chip--verified',
    REJECTED:    'chip--danger',
    WITHDRAWN:   'chip--passive',
  }
  return map[status] ?? 'chip--passive'
}

function kindChipClass(kind: string): string {
  const map: Record<string, string> = {
    INTERNAL: 'chip--passive',
    BENCH:    'chip--action',
    NETWORK:  'chip--attention',
  }
  return map[kind] ?? 'chip--passive'
}

// ── Submit to Requirement Modal ──────────────────────

interface RequirementOption {
  id: string
  title: string
  skills: string[]
  company: { id: string; name: string }
}

interface BenchConsultant {
  listingId: string
  personId: string
  name: string
  skills: string[]
}

/**
 * Somebody on our own payroll.
 *
 * A prime, a GSI or an MSP staffs a client seat from two places: a
 * consultant who granted us a bench listing, and an employee who granted
 * nothing because their employment already said it. The picker offered
 * only the first, so the second could never be chosen.
 */
interface OwnEmployee {
  personId: string
  name: string
  role: string | null
  skills: string[]
}

/**
 * Somebody a supplier on our network offered us.
 *
 * Break #4: a prime read these people on Bench → Your network and could
 * not put one of them forward, because the picker offered only its own
 * bench and its own payroll and the door refused anybody it held no
 * listing on. The consent is the supplier's, and the award buys from that
 * supplier at what we say we pay them, so choosing one asks for that rate.
 */
interface NetworkOffer {
  personId: string
  name: string
  skills: string[]
  supplierId: string
  supplierName: string
}

function SubmitToRequirementModal({
  companyId,
  initialPersonId,
  initialRequirementId,
  onClose,
  onCreated,
}: {
  companyId: string
  /** Somebody already chosen elsewhere — Bench, a person's page. */
  initialPersonId?: string | null
  /** The job it was opened from: "Put forward" on a job's own page. */
  initialRequirementId?: string | null
  onClose: () => void
  onCreated: () => void
}) {
  const [requirements, setRequirements] = useState<RequirementOption[]>([])
  const [consultants, setConsultants] = useState<BenchConsultant[]>([])
  const [network, setNetwork] = useState<NetworkOffer[]>([])
  const [ourPeople, setOurPeople] = useState<OwnEmployee[]>([])
  const [ourPeopleSays, setOurPeopleSays] = useState<string | null>(null)
  const [loadingOptions, setLoadingOptions] = useState(true)

  const [form, setForm] = useState({
    requirementId: initialRequirementId ?? '',
    personId: initialPersonId ?? '',
    // The supplier who offered them, where they came from our network.
    offeredBy: '',
    // What that supplier charges us, in dollars an hour.
    payRate: '',
    rate: '',
    coverNote: '',
    // Why they go forward past a warning about the client's time limit.
    reason: '',
  })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** The client's time-limit warning, waiting on a reason before it goes. */
  const [needsReason, setNeedsReason] = useState<string | null>(null)
  /** Submitted, with something the submitter should read before closing. */
  const [doneSays, setDoneSays] = useState<string[] | null>(null)
  /** This firm's own band per job, from its own invitations. */
  const [bands, setBands] = useState<Record<string, { payMin: number | null; payMax: number | null }>>({})

  // Fetch open requirements and bench listings on mount
  useEffect(() => {
    async function loadOptions() {
      setLoadingOptions(true)
      try {
        const [reqRes, benchRes, ownRes, netRes, invRes] = await Promise.all([
          fetch('/api/requirements?status=OPEN&limit=50'),
          fetch('/api/bench?limit=100'),
          fetch('/api/submissions/own-people'),
          // Refused where this firm keeps to its own people; then the
          // group is simply not offered.
          fetch('/api/bench?scope=network&limit=100'),
          // This firm's own invitations, for the band it was given on each
          // job. Refused for anybody with no company; then no hint shows.
          fetch('/api/invitations'),
        ])

        if (invRes.ok) {
          const body = await invRes.json()
          const byJob: Record<string, { payMin: number | null; payMax: number | null }> = {}
          for (const inv of body.data?.invitations ?? []) {
            if (inv?.requirement?.id && inv.band) byJob[inv.requirement.id] = inv.band
          }
          setBands(byJob)
        }

        if (netRes.ok) {
          const body = await netRes.json()
          const offers: NetworkOffer[] = []
          for (const tier of Object.values(body.data?.tiers ?? {}) as any[][]) {
            for (const l of tier) {
              const personId = l.consultant?.personId ?? l.consultant?.person?.id
              if (!personId || !l.company?.id) continue
              if (offers.some((o) => o.personId === personId && o.supplierId === l.company.id)) continue
              offers.push({
                personId,
                name: l.consultant?.person?.name ?? 'Unknown',
                skills: l.consultant?.skills ?? [],
                supplierId: l.company.id,
                supplierName: l.company.name,
              })
            }
          }
          setNetwork(offers)
          // Chosen on Bench → Your network: the one supplier who offered
          // them, where there is exactly one.
          if (initialPersonId) {
            const from = offers.filter((o) => o.personId === initialPersonId)
            if (from.length === 1) setForm((f) => ({ ...f, offeredBy: from[0].supplierId }))
          }
        }

        if (reqRes.ok) {
          const body = await reqRes.json()
          // Somebody else's jobs only: a firm's resold copy of a client's
          // job is the one its sub-vendors answer, never one it submits to.
          // And each job once: the copy is dropped where the original is in
          // the list, by the copy's own link (`onePerJob`, supply's), which
          // holds even before the reader's company has loaded.
          setRequirements(jobsToSubmitTo<RequirementOption>(
            onePerJob<RequirementOption & { mirroredFromId: string | null }>((body.data?.requirements ?? []).map((r: any) => ({
              id: r.id,
              title: r.title,
              skills: r.skills ?? [],
              company: r.company ?? { id: '', name: 'Unknown' },
              mirroredFromId: r.mirroredFromId ?? null,
            }))),
            companyId,
          ))
        }

        if (benchRes.ok) {
          const body = await benchRes.json()
          const tiers = body.data?.tiers ?? {}
          const all: BenchConsultant[] = []
          for (const tier of Object.values(tiers) as any[][]) {
            for (const listing of tier) {
              // Deduplicate by personId — a consultant may have multiple listings
              if (!all.some((c) => c.personId === listing.consultant?.personId)) {
                all.push({
                  listingId: listing.id,
                  personId: listing.consultant?.personId ?? listing.consultant?.person?.id,
                  name: listing.consultant?.person?.name ?? 'Unknown',
                  skills: listing.consultant?.skills ?? [],
                })
              }
            }
          }
          setConsultants(all)
        }

        if (ownRes.ok) {
          const body = await ownRes.json()
          setOurPeople(body.data?.people ?? [])
          setOurPeopleSays(body.data?.says ?? null)
        }
      } catch {
        // Options failed to load — form will show empty selects
      } finally {
        setLoadingOptions(false)
      }
    }
    loadOptions()
  }, [])

  // Selected items for match preview
  const selectedReq = requirements.find((r) => r.id === form.requirementId)
  // Never the job's own firm's people offered back to it: a prime's
  // person, put forward by its sub-vendor on the prime's own job (the
  // Tapin walk, 2026-10-29).
  const offers = selectedReq ? network.filter((o) => o.supplierId !== selectedReq.company.id) : network
  const selectedOwn = ourPeople.find((p) => p.personId === form.personId)
  const selectedOffer = form.offeredBy
    ? network.find((o) => o.personId === form.personId && o.supplierId === form.offeredBy)
    : undefined
  const selectedConsultant =
    (selectedOffer
      ? { listingId: '', personId: selectedOffer.personId, name: selectedOffer.name, skills: selectedOffer.skills }
      : undefined) ??
    consultants.find((c) => c.personId === form.personId) ??
    (selectedOwn ? { listingId: '', personId: selectedOwn.personId, name: selectedOwn.name, skills: selectedOwn.skills } : undefined)

  // Compute skill overlap
  const reqSkills = selectedReq?.skills ?? []
  const conSkills = selectedConsultant?.skills ?? []
  const overlapSkills = reqSkills.filter((s) =>
    conSkills.some((cs) => cs.toLowerCase() === s.toLowerCase())
  )

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)

    // Typed in dollars, sent in cents, through the one reader (`centsTyped`).
    const rateCents = centsTyped(form.rate)
    if (rateCents == null || rateCents <= 0) {
      setError('Rate must be a positive number')
      setSubmitting(false)
      return
    }
    const payCents = centsTyped(form.payRate)
    if (selectedOffer && (payCents == null || payCents <= 0)) {
      setError(`Say what ${selectedOffer.supplierName} charges you for ${selectedOffer.name}, an hour.`)
      setSubmitting(false)
      return
    }

    try {
      const res = await fetch('/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requirementId: form.requirementId,
          personIds: [form.personId],
          rate: rateCents,
          fromCompanyId: companyId,
          coverNote: form.coverNote || undefined,
          ...(needsReason && form.reason.trim() ? { reason: form.reason.trim() } : {}),
          ...(selectedOffer
            ? { offeredBy: selectedOffer.supplierId, payRate: payCents }
            : {}),
        }),
      })

      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        setError(body.error?.message ?? 'Failed to submit')
        return
      }

      const body = await res.json()
      const results = body.data?.results ?? []
      const firstResult = results[0]

      if (firstResult?.status === 'error') {
        setError(firstResult.error)
        return
      }
      if (firstResult?.status === 'duplicate') {
        setError(firstResult.error)
        return
      }
      // Somebody else is already representing them at this client. Not an
      // error anybody made — the recruiter may well want to wait for the
      // hold to lapse, and the message says how long that is.
      if (firstResult?.status === 'held') {
        setError(firstResult.error)
        return
      }
      // The client's time limit or the job's license warned: nothing was
      // written, and the same press with a reason goes on (Addendum E:
      // warn, capture a reason, proceed).
      if (firstResult?.status === 'needs_reason') {
        setNeedsReason(firstResult.error)
        if (form.reason.trim()) setError('Give a reason of at least a sentence.')
        return
      }

      // Submitted, with a warning the submitter should read before the
      // form shuts: a work authorization that is missing or runs out, a
      // time limit gone past with a reason, a job with no length.
      const said = [firstResult?.licenseWarning, firstResult?.licenseNote, firstResult?.workAuthWarning, firstResult?.tenureWarning, firstResult?.tenureNote, body.data?.coverWarning]
        .filter((x: unknown): x is string => typeof x === 'string' && x.length > 0)
      onCreated()
      if (said.length > 0) {
        setDoneSays(said)
        return
      }
      onClose()
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" onClick={onClose}>
      <div className="card w-full max-w-2xl mx-4 animate-slide-up" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold">Submit to a job request</h2>
          <button onClick={onClose} className="text-etyme-muted hover:text-etyme-ink p-1">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <path d="M5 5l10 10M15 5l-10 10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {error && (
          <div className="mb-4">
            <FormMessage tone="error">{error}</FormMessage>
          </div>
        )}

        {doneSays ? (
          <div className="space-y-4">
            <p className="text-sm text-etyme-ink">Submitted. Read this before you close:</p>
            <ul className="space-y-2">
              {doneSays.map((w) => (
                <li key={w} className="text-sm text-etyme-attention">{w}</li>
              ))}
            </ul>
            <button type="button" onClick={onClose} className="btn-primary w-full">Close</button>
          </div>
        ) : loadingOptions ? (
          <LoadingState compact says="Loading job requests and consultants…" />
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Requirement select */}
            <Field label="Job request *" help={requirements.length === 0 ? 'No open job requests found.' : undefined}>
              <Select
                required
                value={form.requirementId}
                onChange={(e) => { setForm({ ...form, requirementId: e.target.value }); setNeedsReason(null) }}
              >
                <option value="">Select a job request…</option>
                {requirements.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title} — {r.company.name}
                  </option>
                ))}
              </Select>
            </Field>

            {/* Consultant select */}
            <div>
              <Field
                label="Consultant *"
                help={consultants.length === 0 && ourPeople.length === 0 && network.length === 0
                  ? 'Nobody to put forward yet. Invite your own team, ask a consultant for a bench listing, or add a supplier who offers its people.'
                  : selectedOwn && ourPeopleSays ? ourPeopleSays : undefined}
              >
              <Select
                required
                value={form.offeredBy ? `${form.personId}|${form.offeredBy}` : form.personId}
                onChange={(e) => {
                  const [personId, offeredBy = ''] = e.target.value.split('|')
                  setForm({ ...form, personId, offeredBy })
                  // A warning about one person is not a warning about the next.
                  setNeedsReason(null)
                }}
              >
                <option value="">Select somebody…</option>
                {ourPeople.length > 0 && (
                  <optgroup label="On our payroll">
                    {ourPeople.map((p) => (
                      <option key={p.personId} value={p.personId}>
                        {p.name}
                        {p.skills.length > 0
                          ? ` — ${p.skills.slice(0, 3).join(', ')}`
                          : p.role
                            ? ` — ${p.role}`
                            : ''}
                      </option>
                    ))}
                  </optgroup>
                )}
                {consultants.length > 0 && (
                  <optgroup label="On our bench">
                    {consultants.map((c) => (
                      <option key={c.personId} value={c.personId}>
                        {c.name}{c.skills.length > 0 ? ` — ${c.skills.slice(0, 3).join(', ')}` : ''}
                      </option>
                    ))}
                  </optgroup>
                )}
                {offers.length > 0 && (
                  <optgroup label="Offered by your suppliers">
                    {offers.map((o) => (
                      <option key={`${o.personId}|${o.supplierId}`} value={`${o.personId}|${o.supplierId}`}>
                        {o.name} — from {o.supplierName}
                      </option>
                    ))}
                  </optgroup>
                )}
              </Select>
              </Field>
              {selectedOffer && (
                <Field
                  className="mt-3"
                  label={<>What {selectedOffer.supplierName} charges you, per hour *</>}
                  help={<>
                    {selectedOffer.supplierName} holds {selectedOffer.name}’s consent and supplies them to you at this
                    rate. The client sees your rate and your name, never {selectedOffer.supplierName}’s.
                  </>}
                >
                  <Input
                    type="number"
                    required
                    min="1"
                    step="0.01"
                    value={form.payRate}
                    onChange={(e) => setForm({ ...form, payRate: e.target.value })}
                  />
                </Field>
              )}
            </div>

            {/* Match preview — shown when both are selected */}
            {selectedReq && selectedConsultant && (
              <div className="rounded-lg border border-etyme-rule bg-etyme-canvas px-4 py-3">
                <p className="text-[12px] font-semibold text-etyme-muted mb-2 uppercase tracking-wider">
                  Skill match
                </p>
                <div className="space-y-2">
                  <div>
                    <p className="text-[12px] text-etyme-faint mb-1">Skills the job asks for</p>
                    <div className="flex flex-wrap gap-1">
                      {reqSkills.length > 0 ? reqSkills.map((skill) => (
                        <span
                          key={skill}
                          className={`chip ${
                            overlapSkills.some((o) => o.toLowerCase() === skill.toLowerCase())
                              ? 'chip--verified'
                              : 'chip--passive'
                          }`}
                        >
                          {skill}
                        </span>
                      )) : (
                        <span className="text-[12px] text-etyme-faint">No skills listed</span>
                      )}
                    </div>
                  </div>
                  <div>
                    <p className="text-[12px] text-etyme-faint mb-1">Their skills</p>
                    <div className="flex flex-wrap gap-1">
                      {conSkills.length > 0 ? conSkills.map((skill) => (
                        <span
                          key={skill}
                          className={`chip ${
                            overlapSkills.some((o) => o.toLowerCase() === skill.toLowerCase())
                              ? 'chip--verified'
                              : 'chip--passive'
                          }`}
                        >
                          {skill}
                        </span>
                      )) : (
                        <span className="text-[12px] text-etyme-faint">No skills listed</span>
                      )}
                    </div>
                  </div>
                  {reqSkills.length > 0 && conSkills.length > 0 && (
                    <p className="text-[12px] text-etyme-muted mt-1">
                      {overlapSkills.length} of {reqSkills.length} required skill{reqSkills.length !== 1 ? 's' : ''} matched
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Rate, per hour. The currency is said, not picked: a
                submission records no currency of its own, and a picker
                whose answer the route threw away was a form that lied. */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Field className="sm:col-span-2" label="Rate *" help={bandHint(bands[form.requirementId]) ?? rateHelp(selectedReq?.company.name)}>
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    required
                    min="1"
                    step="0.01"
                    value={form.rate}
                    onChange={(e) => setForm({ ...form, rate: e.target.value })}
                  />
                  <span className="text-sm text-etyme-muted shrink-0">per hour</span>
                </div>
              </Field>
              <div>
                <span className="block text-xs font-semibold text-etyme-muted mb-1">Currency</span>
                <p className="px-3 py-2 text-sm text-etyme-ink">USD</p>
                <p className="text-[12px] text-etyme-faint">{CURRENCY_SAYS}</p>
              </div>
            </div>

            {/* Cover note */}
            <Field label="Cover note">
              <Textarea
                rows={3}
                value={form.coverNote}
                onChange={(e) => setForm({ ...form, coverNote: e.target.value })}
                className="resize-y"
                placeholder="Why this consultant is a good fit for this job."
              />
            </Field>

            {needsReason && (
              <div className="rounded-lg border border-etyme-attention/40 bg-etyme-canvas px-4 py-3">
                <p className="text-sm text-etyme-attention mb-2">{needsReason}</p>
                <Field label="Reason to go ahead *" help="The reason is recorded with the submission, under your name.">
                  <Textarea
                    rows={2}
                    required
                    minLength={10}
                    value={form.reason}
                    onChange={(e) => setForm({ ...form, reason: e.target.value })}
                    className="resize-y"
                  />
                </Field>
              </div>
            )}

            <div className="flex items-center gap-3">
              <button type="button" onClick={onClose} className="btn-secondary flex-1">
                Cancel
              </button>
              <SubmitButton pending={submitting} pendingLabel="Submitting…" className="flex-1">
                {needsReason ? 'Submit with this reason' : 'Submit consultant'}
              </SubmitButton>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

// ── Place (the award) ────────────────────────────────
//
// One dialog, `./award-dialog`, shared with the job request's own page,
// so the two places a buyer places somebody ask and hear the same.

// ── Send on ────────────────────────────────────────────────

/**
 * Sending a candidate onward.
 *
 * The route was built and nothing in the product could reach it, which is
 * the same as not having built it. This is the state 2017 called
 * client_submission: a sub-vendor puts somebody forward to a prime, and
 * the prime either sends them to the client or sits on them. Without the
 * button nobody can answer the question every consultant asks — have they
 * actually submitted me, or am I in a spreadsheet.
 *
 * Two ways out, exactly as 2017 had them. The next party is on Etyme, so
 * the hop becomes a real submission with its own rate and its own
 * decision. Or they are not, and it is recorded as emailed, to whom and
 * when — which is worth as much, because the consultant can be told.
 */
function SendOnModal({
  submission,
  onClose,
  onSent,
}: {
  submission: Submission
  onClose: () => void
  onSent: (said: string) => void
}) {
  const [via, setVia] = useState<'ONWARD' | 'EMAIL'>('ONWARD')
  const [companies, setCompanies] = useState<{ id: string; name: string; kind: string }[]>([])
  const [toCompanyId, setToCompanyId] = useState('')
  const [email, setEmail] = useState('')
  // Shown and typed in dollars; sent in cents, both ways through the one
  // reader (`typedFromCents`, `centsTyped`).
  const [rate, setRate] = useState(() => typedFromCents(submission.rate))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Where the company chosen sent us more than one role and nothing on
  // our record says which, the route asks — and these are its options.
  const [roles, setRoles] = useState<{ requirementId: string; title: string }[]>([])
  const [roleId, setRoleId] = useState('')

  // The companies it can go to. A refusal of that list is said in the
  // dialog in the route's own words, never an empty picker with nothing
  // under it (the screen walk, 2026-11-02: at Avonleigh nothing reached
  // the screen).
  const [companiesSay, setCompaniesSay] = useState<string | null>(null)
  useEffect(() => {
    fetch('/api/companies')
      .then((r) => readJson(r))
      .then((b) => {
        const all = b.data?.companies ?? []
        setCompanies(
          all.filter(
            (c: any) =>
              c.id !== submission.toCompany.id && c.id !== submission.fromCompany.id &&
              // A company not classified yet is a record, never somewhere a
              // person is sent on to (the neutral Company, 2026-11-12). The
              // route leaves them out by default; this holds the line too.
              offeredToSendOn(c)
          )
        )
      })
      .catch((e: Error) => setCompaniesSay(e.message))
  }, [submission.toCompany.id, submission.fromCompany.id])

  // Null where the box holds no rate: no margin is said about nothing.
  const onwardCents = centsTyped(rate)
  const marginCents = onwardCents == null ? null : onwardCents - (submission.rate ?? 0)

  async function send() {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/submissions/${submission.id}/forward`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          via,
          toCompanyId: via === 'ONWARD' ? toCompanyId : null,
          email: via === 'EMAIL' ? email : null,
          rate: onwardCents,
          ...(via === 'ONWARD' && roleId ? { requirementId: roleId } : {}),
        }),
      })
      // "Which role?" carries its options on the error, and those are the
      // next question, so the body is read here; anything without a
      // message of its own goes through readJson for its words.
      const copy = res.clone()
      const body = await res.json().catch(() => ({}) as any)
      if (!res.ok || !body?.data) {
        if (body?.error?.code === 'WHICH_ROLE') setRoles(body.error.options ?? [])
        // The route's own sentence, whatever shape the refusal came in.
        const says = sendOnRefusalSays(body)
        if (says) throw new Error(says)
        await readJson(copy)
        throw new Error('That could not be sent on.')
      }
      onSent(
        body.data?.message ??
          `${submission.person.name} sent on to ${body.data?.to ?? 'them'}.`
      )
    } catch (err: any) {
      setError(err.message)
      setBusy(false)
    }
  }

  const rated = onwardCents != null && onwardCents > 0
  const ready = rated && (via === 'ONWARD' ? toCompanyId !== '' && (roles.length === 0 || roleId !== '') : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
      <div className="mx-4 w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
        <h3 className="headline-serif mb-1 text-[18px] text-etyme-ink">Send on</h3>
        <p className="mb-4 text-[12px] text-etyme-muted">
          {submission.fromCompany.name} put {submission.person.name} in front of
          you at {showRate(submission.rate)}. Where does it go next?
        </p>

        <div className="mb-4 flex rounded-md bg-etyme-canvas p-0.5">
          {(['ONWARD', 'EMAIL'] as const).map((v) => (
            <button
              key={v}
              onClick={() => setVia(v)}
              className={`flex-1 rounded px-3 py-1.5 text-[12px] font-medium transition-colors ${
                via === v ? 'bg-white text-etyme-ink shadow-sm' : 'text-etyme-muted'
              }`}
            >
              {v === 'ONWARD' ? 'They are on Etyme' : 'By email'}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          {via === 'ONWARD' ? (
            <div>
              <label className="eyebrow mb-1 block">Send to</label>
              <select aria-label="Send to"
                value={toCompanyId}
                onChange={(e) => { setToCompanyId(e.target.value); setRoles([]); setRoleId('') }}
                className="w-full rounded-md border border-etyme-rule px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-etyme-action/20"
              >
                <option value="">Pick a company…</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {firmOption(c)}
                  </option>
                ))}
              </select>
              {companiesSay ? (
                <p className="mt-1 text-[12px] text-etyme-attention" role="alert">{companiesSay}</p>
              ) : companies.length === 0 ? (
                <p className="mt-1 text-[12px] text-etyme-faint">No other company on Etyme to send this to yet. Send it by email instead.</p>
              ) : null}
              {roles.length > 0 && (
                <>
                  <label className="eyebrow mb-1 mt-3 block">For which of their jobs</label>
                  <select aria-label="For which of their jobs"
                    value={roleId}
                    onChange={(e) => setRoleId(e.target.value)}
                    className="w-full rounded-md border border-etyme-rule px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-etyme-action/20"
                  >
                    <option value="">Pick the job…</option>
                    {roles.map((r) => (
                      <option key={r.requirementId} value={r.requirementId}>{r.title}</option>
                    ))}
                  </select>
                </>
              )}
            </div>
          ) : (
            <div>
              <label className="eyebrow mb-1 block">Their email</label>
              <input aria-label="Their email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="hiring.manager@company.example"
                className="w-full rounded-md border border-etyme-rule px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-etyme-action/20"
              />
              <p className="mt-1 text-[12px] text-etyme-faint">
                Recorded as sent, to whom and when — so the consultant can be
                told, and so it is not your word against theirs later.
              </p>
            </div>
          )}

          <div>
            <label className="eyebrow mb-1 block">Rate you send it on at ($/hr)</label>
            <input aria-label="Rate you send it on, per hour"
              inputMode="decimal"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              className="w-full rounded-md border border-etyme-rule px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-etyme-action/20"
            />
            {/* Said out loud, because the onward rate never travels back
                down the chain and the person who sent it to you will never
                see this number. */}
            <p className="mt-1 text-[12px] text-etyme-faint">
              {marginCents == null
                ? 'Type the rate you send it on at, in dollars an hour.'
                : marginCents > 0
                ? `${showRate(marginCents)} yours. ${submission.fromCompany.name} does not see this.`
                : marginCents === 0
                  ? 'Passed on at the same rate — nothing in it for you.'
                  : `That is ${showRate(Math.abs(marginCents))} below what you were quoted.`}
            </p>
          </div>
        </div>

        {error && <p className="mt-3 text-[12px] text-etyme-attention" role="alert">{error}</p>}

        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="px-3 py-2 text-[13px] text-etyme-muted hover:text-etyme-ink">
            Cancel
          </button>
          <button
            onClick={send}
            disabled={busy || !ready}
            className="rounded-md bg-etyme-action px-4 py-2 text-[13px] font-medium text-white disabled:opacity-50"
          >
            {busy ? 'Sending…' : 'Send on'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Page ─────────────────────────────────────────────

export default function SubmissionsPage() {
  const session = useSession()
  const { company, permissions, loading: sessionLoading } = session
  const isClient = company?.kind === 'CLIENT'
  // Setting up a round is for whoever is hiring — the permission that
  // raises a requisition. The AP clerk is a party and is not the one
  // interviewing; the route refuses them, so the button is not offered.
  const mayInterview = isClient && hasPermission(permissions, 'requirements.write')
  const router = useRouter()
  const searchParams = useSearchParams()
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // Whether the first read has come back. "Total 0 submissions" before it
  // has is a guess drawn as an answer (sign-up walk, round four, problem 21).
  const [readOnce, setReadOnce] = useState(false)
  // The door's own sentence when it refused this reader, drawn alone
  // (round four, problem 3).
  const [refused, setRefused] = useState<string | null>(null)
  // Null until we know who is reading. A client whose list defaulted to
  // "Sent" saw an empty outbound pipeline they never use and clicked the
  // toggle every morning; a vendor's is the other way round. Resolved in
  // an effect below rather than here, because the seat arrives async.
  const [direction, setDirection] = useState<DirectionFilter | null>(null)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')
  const [acting, setActing] = useState(false)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  const [showSubmitModal, setShowSubmitModal] = useState(false)
  const [preselectedPerson, setPreselectedPerson] = useState<string | null>(null)
  const [preselectedJob, setPreselectedJob] = useState<string | null>(null)
  const [placeSubmission, setPlaceSubmission] = useState<Submission | null>(null)
  const [offerSubmission, setOfferSubmission] = useState<Submission | null>(null)
  const [confirmSubmission, setConfirmSubmission] = useState<Submission | null>(null)
  const [sendOn, setSendOn] = useState<Submission | null>(null)
  const [clientEmail, setClientEmail] = useState<Submission | null>(null)
  // Who the client is asking to meet, and which round it will be.
  const [propose, setPropose] = useState<{ row: Submission; round: number } | null>(null)
  // A question for the firm that sent this candidate — or, from their
  // side, the client's question and the box to answer it in.
  const [talk, setTalk] = useState<Submission | null>(null)
  const [said, setSaid] = useState<string | null>(null)

  const [companyId, setCompanyId] = useState<string | null>(null)
  // Whose pipeline the server answered about. Null until the first read.
  // A program office in a seat is reading its client's submissions, and
  // the page says so rather than letting nine of somebody else's rows
  // look like nine of its own.
  const [atDesk, setAtDesk] = useState<{ companyName: string | null; says: string | null } | null>(null)
  // A seat with no desk reads only the submissions naming its holder, with
  // no rate, and the page says so rather than presenting them as the
  // firm's whole list (round five, problem 4).
  const [ownSays, setOwnSays] = useState<string | null>(null)
  // The one job this list was opened on (Ask Etyme's "Open who applied"),
  // named by the route only where this seat may open it.
  const [job, setJob] = useState<{ id: string; named: string | null } | null>(null)

  // The words on the page follow the book being read, not the firm the
  // reader is employed by: a program office at a client's desk reads the
  // client's page, headed the way the client would head it.
  // The kind only when known — a client never reads a supplier's heading
  // while its session loads (round three #16).
  const framing = pageFraming(
    company?.kind ?? null,
    'submissions',
    atDesk ? { seated: true, companyName: atDesk.companyName } : null,
    sidebarPropsFrom(session)
  )
  const jobWordLower = jobListWord(
    company?.kind ?? null,
    atDesk ? { seated: true, companyName: atDesk.companyName } : null
  ).singular
  const jobWord = jobWordLower.charAt(0).toUpperCase() + jobWordLower.slice(1)

  // Read filters from URL params
  const urlRequirementId = searchParams.get('requirementId')

  // Open the submit modal when navigated with ?new=1
  useEffect(() => {
    if (searchParams.get('new') === '1') {
      // Somebody chosen elsewhere — Bench passes who.
      setPreselectedPerson(searchParams.get('person'))
      // A job's own "Put forward" passes which job.
      setPreselectedJob(searchParams.get('job'))
      setShowSubmitModal(true)
      router.replace('/dashboard/submissions', { scroll: false })
    }
  }, [searchParams, router])

  // Resolve the user's company from /api/me
  useEffect(() => {
    fetch('/api/me')
      .then((r) => r.json())
      .then((body) => {
        const cid = body.data?.activeContext?.company?.id ?? body.data?.contexts?.[0]?.company?.id
        if (cid) setCompanyId(cid)
      })
      .catch(() => {})
  }, [])

  // Which way this list faces, and what they last chose.
  //
  // The default is the side of the trade they are on: a company that buys
  // contract labour reads submissions coming in, a company that supplies
  // it reads the ones going out. An MSP receives on its client's behalf,
  // so it reads inbound too.
  //
  // The default is only ever a starting point. The moment somebody
  // switches, that is the answer for them from then on — which is why the
  // stored choice wins over the company's kind, not the other way round.
  useEffect(() => {
    if (direction !== null || !companyId) return
    const facing: DirectionFilter =
      company?.kind === 'CLIENT' || company?.kind === 'MSP' ? 'received' : 'sent'
    setDirection(recall(`submissions.direction.${companyId}`, facing, DIRECTIONS))
  }, [direction, companyId, company?.kind])

  /** Switch the list, and keep the choice for next time. */
  const faceThisWay = useCallback(
    (next: DirectionFilter) => {
      setDirection(next)
      if (companyId) remember(`submissions.direction.${companyId}`, next)
    },
    [companyId]
  )

  const fetchSubmissions = useCallback(async () => {
    if (!companyId && !urlRequirementId) return
    // Nothing to ask for until we know which way the list faces.
    if (!urlRequirementId && direction === null) return
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ limit: '50' })
      if (urlRequirementId) {
        // Filter by specific requirement — skip company/direction
        params.set('requirementId', urlRequirementId)
      } else {
        params.set('direction', direction!)
        params.set('companyId', companyId!)
      }
      if (statusFilter !== 'ALL') params.set('status', statusFilter)

      const res = await fetch(`/api/submissions?${params}`)
      if (res.status === 403) {
        const body = await res.json().catch(() => ({}))
        setRefused(body.error?.message ?? 'Submissions are not part of your seat. Ask your company\'s owner if you need them.')
        setSubmissions([])
        return
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error?.message ?? `HTTP ${res.status}`)
      }

      const body = await res.json()
      setSubmissions(body.data?.submissions ?? [])
      setAtDesk(body.data?.desk?.seated ? body.data.desk : null)
      setOwnSays(body.data?.desk?.ownOnly ? body.data.desk.ownSays ?? null : null)
      setJob(urlRequirementId ? body.data?.job ?? { id: urlRequirementId, named: null } : null)
    } catch (err: any) {
      setError(err.message)
      setSubmissions([])
    } finally {
      setLoading(false)
      setReadOnce(true)
    }
  }, [direction, statusFilter, companyId, urlRequirementId])

  useEffect(() => {
    fetchSubmissions()
  }, [fetchSubmissions])

  // ── Bulk status change ────────────────────────────
  async function handleBulkStatus(selectedIds: Set<string>, newStatus: string) {
    const ids = Array.from(selectedIds)
    if (ids.length === 0) return

    setActing(true)
    let succeeded = 0
    let failed = 0

    for (const id of ids) {
      try {
        const res = await fetch(`/api/submissions/${id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: newStatus }),
        })
        if (res.ok) {
          succeeded++
        } else {
          failed++
        }
      } catch {
        failed++
      }
    }

    setActing(false)
    const label = newStatus.charAt(0) + newStatus.slice(1).toLowerCase()
    const msg = failed > 0
      ? `${label}: ${succeeded} succeeded, ${failed} failed`
      : `${succeeded} submission${succeeded !== 1 ? 's' : ''} ${newStatus.toLowerCase()}`
    setToast({ message: msg, type: failed > 0 ? 'error' : 'success' })
    setTimeout(() => setToast(null), 3500)
    fetchSubmissions()
  }

  // ── Stats ──────────────────────────────────────────
  const stats = {
    total: submissions.length,
    submitted: submissions.filter((s) => s.status === 'SUBMITTED').length,
    shortlisted: submissions.filter((s) => s.status === 'SHORTLISTED').length,
    interview: submissions.filter((s) => s.status === 'INTERVIEW').length,
    placed: submissions.filter((s) => s.status === 'PLACED').length,
  }

  // ── Filter by status ──────────────────────────────
  const filtered = statusFilter === 'ALL'
    ? submissions
    : submissions.filter((s) => s.status === statusFilter)

  // ── Column definitions ─────────────────────────────
  const columns: Column<Submission>[] = [
    {
      key: 'person',
      label: 'Consultant',
      // The way into a person's rounds, now that Interviews has left the
      // client's menu. Without this the interviews page had nothing at
      // all pointing at it.
      render: (row) => (
        <div>
          <Link
            href={`/dashboard/interviews?submission=${row.id}`}
            onClick={(e) => e.stopPropagation()}
            className="font-medium text-etyme-action hover:underline"
          >
            {row.person.name}
          </Link>
          <p className="text-[12px] text-etyme-faint">
            {row.kind === 'INTERNAL' && direction === 'sent' ? 'Our own employee' : row.fromCompany.name}
            {row.requirement.site ? ` · ${row.requirement.site}` : ''}
          </p>
          {/* Decision 211 addition 2 item 3: every submission links to the one candidate profile. */}
          <Link
            href={`/dashboard/submissions/${row.id}` as Route}
            onClick={(e) => e.stopPropagation()}
            className="text-[12px] text-etyme-action-text underline"
          >
            Profile
          </Link>
          {row.nonSolicit?.open ? (
            <NonSolicitAccept submissionId={row.id} terms={row.nonSolicit.terms} onAccepted={fetchSubmissions} />
          ) : null}
          {row.nonSolicitSuggestion ? (
            <p className="text-[12px] text-etyme-muted max-w-[260px]">{row.nonSolicitSuggestion}</p>
          ) : null}
          {direction === 'sent' && row.resumeLink ? (
            <ResumeLinkControls submissionId={row.id} link={row.resumeLink} onMoved={fetchSubmissions} />
          ) : null}
        </div>
      ),
      sortValue: (row) => row.person.name,
      width: 'min-w-[180px]',
    },
    {
      key: 'requirement',
      // The reader's own word for a job, the one on their menu.
      label: jobWord,
      render: (row) => (
        <div className="max-w-[260px]">
          <p className="font-medium text-etyme-ink truncate">{row.requirement.title}</p>
          <div className="flex flex-wrap gap-1 mt-0.5">
            {row.requirement.skills.slice(0, 2).map((skill) => (
              <span key={skill} className="chip chip--action">{skill}</span>
            ))}
            {row.requirement.skills.length > 2 && (
              <span className="chip chip--passive">+{row.requirement.skills.length - 2}</span>
            )}
          </div>
        </div>
      ),
      sortValue: (row) => row.requirement.title,
      width: 'min-w-[220px]',
    },
    {
      key: 'counterparty',
      label: direction === 'sent' ? 'Client' : 'From supplier',
      render: (row) => (
        <span className="text-etyme-ink">
          {direction === 'sent' ? row.toCompany.name : row.fromCompany.name}
        </span>
      ),
      sortValue: (row) => direction === 'sent' ? row.toCompany.name : row.fromCompany.name,
      hideOnMobile: true,
    },
    {
      key: 'kind',
      label: KIND_HEADING,
      render: (row) => <span className={`chip ${kindChipClass(row.kind)}`}>{submissionKindWord(row.kind, direction, row.came)}</span>,
      sortValue: (row) => row.kind,
      hideOnMobile: true,
    },
    {
      key: 'rate',
      label: 'Rate',
      render: (row) => (
        // Stored in cents like every other money column. Printed raw it
        // read $13000/hr for a $130 submission — and the convert button
        // then multiplied that by a hundred again.
        <span className="tabular-nums">{showRate(row.rate)}</span>
      ),
      sortValue: (row) => row.rate,
      align: 'right' as const,
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <div className="flex items-center gap-2">
          <span className={`chip ${statusChipClass(row.status)}`}>{rowStatusWord(row.status, row.offer)}</span>
          {/* Placing is the award, and the route said whether this reader
              may do it for this row — the same answer it would give on
              the click. Once placed, the row leads to the placement. */}
          {row.award?.open && (
            <button
              onClick={(e) => {
                e.stopPropagation()
                setOfferSubmission(row)
              }}
              title="Make an offer, or record the answer"
              className="text-[12px] font-medium text-etyme-action border border-etyme-action/40 rounded px-2 py-0.5 whitespace-nowrap"
            >
              Offer
            </button>
          )}
          {offerLine(row.offer) && (
            <span className="text-[12px] text-etyme-muted whitespace-nowrap">{offerLine(row.offer)}</span>
          )}
          {mayRecordHerAnswer(row.offer) && !row.award?.open && (
            <button
              onClick={(e) => {
                e.stopPropagation()
                setOfferSubmission(row)
              }}
              title="Record what she answered to the offer"
              className="text-[12px] font-medium text-etyme-action border border-etyme-action/40 rounded px-2 py-0.5 whitespace-nowrap"
            >
              Record her answer
            </button>
          )}
          {row.confirm?.open && (
            <button
              onClick={(e) => {
                e.stopPropagation()
                setConfirmSubmission(row)
              }}
              title="Record that the other side confirmed this submission"
              className="text-[12px] font-medium text-etyme-action border border-etyme-action/40 rounded px-2 py-0.5 whitespace-nowrap"
            >
              Record confirmation
            </button>
          )}
          {row.award?.open && (
            <button
              onClick={(e) => {
                e.stopPropagation()
                setPlaceSubmission(row)
              }}
              title={row.award.says}
              className="text-[12px] font-medium text-etyme-action-press border border-etyme-action bg-etyme-raised hover:bg-etyme-canvas
                         rounded px-2 py-0.5 transition-colors whitespace-nowrap"
            >
              Place
            </button>
          )}
          {row.contractId && (
            <Link
              href={`/dashboard/placements/${row.contractId}` as any}
              onClick={(e) => e.stopPropagation()}
              className="text-[12px] text-etyme-action hover:underline whitespace-nowrap"
            >
              Placement →
            </Link>
          )}

          {/* Only on what was sent to you, and only while it is still
              undecided. A candidate already answered has nowhere to go,
              and sending one twice puts the same name in front of the
              client twice. Never for a client: they are the end of the
              chain and have nobody to send anybody on to. */}
          {!isClient && direction === 'received' && row.sendOn?.open === true && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  setSendOn(row)
                }}
                className="text-[12px] font-medium text-etyme-action hover:text-etyme-action/80
                           border border-etyme-action/30 rounded px-2 py-0.5 hover:bg-etyme-action/5
                           transition-colors whitespace-nowrap"
              >
                Send on →
              </button>
            )}

          {/* The firm that put her forward emails a client that is not on
              Etyme (duet package 2): a private link, never a file. */}
          {direction === 'sent' && row.clientEmail?.open === true && (
            <button
              onClick={(e) => {
                e.stopPropagation()
                setClientEmail(row)
              }}
              className="text-[12px] font-medium text-etyme-action hover:text-etyme-action/80
                         border border-etyme-action/30 rounded px-2 py-0.5 hover:bg-etyme-action/5
                         transition-colors whitespace-nowrap"
            >
              {EMAIL_TO_CLIENT}
            </button>
          )}

          {/* A word with the other firm about this candidate. The desk
              that received them opens it, where the threads rule lets it
              (`row.message`, from the route); the firm that sent them
              answers. Not for an internal move: there is no other firm. */}
          {row.kind !== 'INTERNAL' && (direction === 'received' ? row.message?.open === true : true) && (
            <button
              onClick={(e) => {
                e.stopPropagation()
                setTalk(row)
              }}
              className="text-[12px] font-medium text-etyme-muted hover:text-etyme-ink
                         border border-etyme-rule rounded px-2 py-0.5 hover:bg-etyme-canvas
                         transition-colors whitespace-nowrap"
            >
              {direction === 'received' ? `Message ${row.fromCompany.name}` : 'Messages'}
            </button>
          )}

          {/* The interview step, client side only. A supplier does not
              book a round into its own client's diary — the route
              refuses it, and offering the button would teach otherwise.
              What is offered is read off the rounds already on the row,
              so nothing double-books. */}
          {(() => {
            const move = nextMove(row, mayInterview)
            if (move.kind === 'propose') {
              return (
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    setPropose({ row, round: move.round })
                  }}
                  className="text-[12px] font-medium text-etyme-action hover:text-etyme-action/80
                             border border-etyme-action/30 rounded px-2 py-0.5 hover:bg-etyme-action/5
                             transition-colors whitespace-nowrap"
                >
                  {move.round === 1 ? 'Interview' : `Round ${move.round}`}
                </button>
              )
            }
            if (move.kind === 'waiting') {
              return (
                <Link
                  href={`/dashboard/interviews?submission=${row.id}`}
                  onClick={(e) => e.stopPropagation()}
                  className="text-[12px] text-etyme-muted hover:text-etyme-ink whitespace-nowrap"
                >
                  Round {move.round} · {move.words}
                </Link>
              )
            }
            return null
          })()}

          {row.forwardedAt !== null && (
            <span
              className="chip chip--verified"
              title={
                row.forwardedToEmail
                  ? `Emailed to ${row.forwardedToEmail} on ${submittedOn(row.forwardedAt)}`
                  : `Sent on ${submittedOn(row.forwardedAt)}`
              }
            >
              Sent on
            </span>
          )}
        </div>
      ),
      sortValue: (row) => row.status,
    },
    {
      key: 'submittedAt',
      label: 'Submitted',
      render: (row) => (
        <span className="text-etyme-muted text-[12px] tabular-nums" title={new Date(row.submittedAt).toLocaleString()}>
          {submittedOn(row.submittedAt)}
        </span>
      ),
      sortValue: (row) => new Date(row.submittedAt).getTime(),
      align: 'right' as const,
      hideOnMobile: true,
    },
  ]

  // ── Search filter ──────────────────────────────────
  const searchFilter = (row: Submission, q: string) =>
    row.person.name.toLowerCase().includes(q) ||
    row.requirement.title.toLowerCase().includes(q) ||
    row.requirement.skills.some((s) => s.toLowerCase().includes(q)) ||
    row.fromCompany.name.toLowerCase().includes(q) ||
    row.toCompany.name.toLowerCase().includes(q) ||
    submissionKindWord(row.kind, direction, row.came).toLowerCase().includes(q) ||
    rowStatusWord(row.status, row.offer).toLowerCase().includes(q)

  // ── Status filter options ──────────────────────────
  // The filter says what the row's chip says — "Turned down" on both,
  // never "Rejected" over a row reading "Turned down" (one state, one word).
  const statusOptions: { key: StatusFilter; label: string }[] = [
    { key: 'ALL', label: 'All' },
    { key: 'SUBMITTED', label: submissionStatusWord('SUBMITTED') },
    { key: 'SHORTLISTED', label: submissionStatusWord('SHORTLISTED') },
    { key: 'INTERVIEW', label: submissionStatusWord('INTERVIEW') },
    { key: 'OFFERED', label: submissionStatusWord('OFFERED') },
    { key: 'PLACED', label: submissionStatusWord('PLACED') },
    { key: 'REJECTED', label: submissionStatusWord('REJECTED') },
  ]

  if (refused) {
    return <RefusedState says={refused} />
  }

  // Somebody signed in with no company — a candidate on nobody's bench —
  // has no list here, and the read below never starts for her; "Loading…"
  // for ever was the page waiting on a company that was not coming
  // (round five, problem 17).
  if (!sessionLoading && !company && !urlRequirementId) {
    return <RefusedState says={SUBMISSIONS_NOT_AT_A_COMPANY} />
  }

  // Nothing framed until the list's own read has answered: only the route
  // knows whether this seat reads the firm's list or only its own rows,
  // and the firm's sentence and "+ Submit" drawn for three seconds over a
  // worker's page is a page that lied (sign-up walk, round seven, problem 5).
  const head = listHead({
    readOnce,
    ownSays,
    firmSays: !company?.kind
      ? ''
      : isClient
        ? framing.subtitle
        : direction === 'sent'
          ? 'Candidates you submitted to client job requests. Track each from submission to placement.'
          : 'Candidates other suppliers submitted to your job requests.',
  })
  if (head.state === 'LOADING') {
    return <LoadingState says="Loading…" />
  }
  const own = head.state === 'OWN'

  return (
    <>
      {/* Head — prototype pattern: eyebrow + serif h1 + prose subtitle + direction toggle */}
      {/* A seat that reads only its own rows is told whose they are,
          in the route's sentence, and never the firm's. */}
      <PageHead
        eyebrow={framing.eyebrow}
        title={framing.title}
        subtitle={head.says}
        actions={
        /* The firm's furniture — the Submit button and which way the
           firm's list faces — is a desk's, never a worker's. */
        !own ? (
        <>
          {/* Submit button — a client receives candidates, never submits
              them, and neither does a program office at a client's desk.
              The label and whether there is one at all come from the same
              framing as the heading (`lib/page-framing`), so the button
              cannot say "Submit" over a page headed "Candidates". */}
          {framing.create && (
            <button onClick={() => setShowSubmitModal(true)} className="btn-primary">
              + {framing.create}
            </button>
          )}

          {/* Direction toggle — prototype segmented control. Not on one
              job's list, which reads that job's candidates whichever way
              they came. */}
          {!urlRequirementId && (
          <div role="group" aria-label="Which way" className="flex bg-etyme-canvas rounded-md p-0.5">
            <button
              onClick={() => { faceThisWay('sent'); setStatusFilter('ALL') }}
              aria-pressed={direction === 'sent'}
              className={`px-4 py-2 text-[13px] font-medium rounded transition-colors ${
                direction === 'sent'
                  ? 'bg-white shadow-sm text-etyme-ink'
                  : 'text-etyme-muted hover:text-etyme-ink'
              }`}
            >
              Sent
            </button>
            <button
              onClick={() => { faceThisWay('received'); setStatusFilter('ALL') }}
              aria-pressed={direction === 'received'}
              className={`px-4 py-2 text-[13px] font-medium rounded transition-colors ${
                direction === 'received'
                  ? 'bg-white shadow-sm text-etyme-ink'
                  : 'text-etyme-muted hover:text-etyme-ink'
              }`}
            >
              Received
            </button>
          </div>
          )}
        </>
        ) : undefined}
      />

      {/* One job's candidates, named, with the way back to every job. */}
      {urlRequirementId && (
        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2 rounded-lg border border-etyme-rule bg-etyme-surface px-4 py-3">
          <p className="text-[14px] font-medium text-etyme-ink">{whoAppliedSays(job?.named ?? null)}</p>
          <Link href="/dashboard/submissions" className="text-[13px] text-etyme-action hover:underline">
            {EVERY_JOB_SAYS}
          </Link>
        </div>
      )}

      {/* Whose desk this is, where it is not the reader's own firm. */}
      {atDesk?.says && (
        <div className="mb-5 rounded-lg border border-etyme-rule bg-etyme-surface px-4 py-3">
          <p className="text-[13px] text-etyme-ink">{atDesk.says}</p>
        </div>
      )}

      {/* Stats row — prototype Stat component pattern. Drawn once the
          first read is back, never as zeros before it. */}
      {readOnce && !error && (
      <div className="grid grid-cols-2 gap-3 mb-6 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total" value={stats.total} sub="submissions" />
        <Stat label="Pending" value={stats.submitted} sub="awaiting review" tone={stats.submitted > 0 ? 'attention' : 'default'} />
        <Stat label="In process" value={stats.shortlisted + stats.interview} sub="shortlisted + interview" />
        <Stat label="Placed" value={stats.placed} sub="placements" tone="verified" />
      </div>
      )}

      {said && (
        <div className="mb-4">
          <FormMessage tone="ok">{said}</FormMessage>
        </div>
      )}

      {/* Data table */}
      <ListSurface<Submission>
        columns={columns}
        data={filtered}
        rowKey={(row) => row.id}
        loading={loading}
        error={error}
        searchFilter={searchFilter}
        searchPlaceholder="Search by consultant, job request, company, or status…"
        filters={
          <FilterChips<StatusFilter>
            label="Stage"
            value={statusFilter}
            onChange={setStatusFilter}
            options={statusOptions}
          />
        }
        emptyMessage={statusFilter !== 'ALL' ? `No ${statusFilter.toLowerCase()} submissions.` : own ? 'You have not been put forward yet.' : urlRequirementId ? 'Nobody has applied for this job yet.' : 'No submissions yet.'}
        emptyDetail={
          own
            ? undefined
            : statusFilter !== 'ALL'
            ? 'Try "All" to see every submission, or change the direction tab.'
            : direction === 'sent'
              ? 'Submit candidates from the Job requests page to see them here.'
              : 'Submissions from other vendors will appear here.'
        }
        onRowClick={(row) => router.push(`/dashboard/requirements/${row.requirement.id}` as any)}
        exportName={`submissions-${direction}`}
        selectable={!own}
        bulkActions={own ? undefined : (selected) => (
          <>
            <button
              onClick={() => handleBulkStatus(selected, 'SHORTLISTED')}
              disabled={acting}
              className="px-3 py-1.5 text-[12px] font-medium rounded-md
                         bg-etyme-attention text-white hover:bg-etyme-attention/90
                         transition-colors disabled:opacity-50"
            >
              {acting ? '…' : `Shortlist (${selected.size})`}
            </button>
            <button
              onClick={() => handleBulkStatus(selected, 'REJECTED')}
              disabled={acting}
              className="px-3 py-1.5 text-[12px] font-medium rounded-md
                         border border-red-300 text-red-600
                         hover:bg-red-50 transition-colors disabled:opacity-50"
            >
              {acting ? '…' : `Reject (${selected.size})`}
            </button>
          </>
        )}
        defaultPageSize={20}
      />

      {/* Footer count */}
      {!loading && filtered.length > 0 && (
        <p className="text-xs text-etyme-faint mt-3 tabular-nums">
          {filtered.length} submission{filtered.length !== 1 ? 's' : ''}
          {statusFilter !== 'ALL' && ` · ${statusFilter.toLowerCase()}`}
          {!own && ` · ${direction}`}
        </p>
      )}

      {/* Submit to Requirement modal */}
      {showSubmitModal && companyId && !own && (
        <SubmitToRequirementModal
          companyId={companyId}
          initialPersonId={preselectedPerson}
          initialRequirementId={preselectedJob}
          onClose={() => { setShowSubmitModal(false); setPreselectedPerson(null); setPreselectedJob(null) }}
          onCreated={() => {
            setToast({ message: 'Consultant submitted successfully', type: 'success' })
            setTimeout(() => setToast(null), 3500)
            fetchSubmissions()
          }}
        />
      )}

      {clientEmail && (
        <ClientEmailDialog
          submissionId={clientEmail.id}
          candidate={clientEmail.person.name}
          onCancel={() => setClientEmail(null)}
          onDone={(says) => {
            setSaid(says)
            setClientEmail(null)
            fetchSubmissions()
          }}
        />
      )}

      {/* Send on */}
      {sendOn && (
        <SendOnModal
          submission={sendOn}
          onClose={() => setSendOn(null)}
          onSent={(text) => {
            setSaid(text)
            setSendOn(null)
            fetchSubmissions()
          }}
        />
      )}

      {/* The thread with the other firm about one candidate. Which side
          the reader is on decides who may start it: the firm the
          candidate went to opens, the firm they came from answers. */}
      {talk && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-etyme-ink/30 p-4 md:p-8"
          onClick={() => setTalk(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`Messages about ${talk.person.name}`}
        >
          <div
            className="w-full max-w-2xl bg-etyme-surface border border-etyme-rule rounded-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 p-4 border-b border-etyme-rule">
              <div>
                <h2 className="font-serif text-lg text-etyme-ink">{talk.person.name}</h2>
                <p className="text-xs text-etyme-muted mt-0.5">
                  {talk.requirement.title} · with {direction === 'received' ? talk.fromCompany.name : talk.toCompany.name}
                </p>
              </div>
              <button onClick={() => setTalk(null)} className="text-sm text-etyme-muted hover:text-etyme-ink">Close</button>
            </div>
            <Thread
              topic="SUBMISSION"
              topicId={talk.id}
              title={`${talk.person.name} · ${talk.requirement.title}`}
              withCompany={direction === 'received' ? talk.fromCompany : talk.toCompany}
              canOpen={direction === 'received'}
              words={
                direction === 'received'
                  ? toSupplierAboutCandidate(talk.fromCompany.name, talk.person.name)
                  : answeringDemand(talk.toCompany.name, talk.person.name)
              }
            />
          </div>
        </div>
      )}

      {/* Asking for a round. One form, shared with the interviews page,
          so the two cannot drift. It posts for itself and hands back the
          sentence the route wrote. */}
      {propose && (
        <ProposeInterviewDialog
          submissionId={propose.row.id}
          candidate={propose.row.person.name}
          round={propose.round}
          // The requirement's panel, so round one opens with the room
          // already in it and nobody retypes four names per round.
          defaultInterviewers={propose.row.requirement.interviewers ?? []}
          onCancel={() => setPropose(null)}
          onDone={(says) => {
            setPropose(null)
            setSaid(says)
            fetchSubmissions()
          }}
        />
      )}

      {offerSubmission && (
        <OfferDialog
          submissionId={offerSubmission.id}
          candidate={offerSubmission.person.name}
          role={offerSubmission.requirement.title}
          onCancel={() => setOfferSubmission(null)}
          onDone={(says) => {
            setSaid(says)
            setOfferSubmission(null)
            fetchSubmissions()
          }}
        />
      )}

      {confirmSubmission && (
        <ConfirmationDialog
          submissionId={confirmSubmission.id}
          candidate={confirmSubmission.person.name}
          onCancel={() => setConfirmSubmission(null)}
          onDone={(says) => {
            setSaid(says)
            setConfirmSubmission(null)
            fetchSubmissions()
          }}
        />
      )}

      {placeSubmission && (
        <AwardDialog
          submissionId={placeSubmission.id}
          candidate={placeSubmission.person.name}
          role={placeSubmission.requirement.title}
          via={placeSubmission.kind === 'INTERNAL' ? 'their own employer' : placeSubmission.fromCompany.name}
          askedCents={placeSubmission.rate ?? null}
          says={placeSubmission.award?.says ?? null}
          onCancel={() => setPlaceSubmission(null)}
          onDone={(says) => {
            setSaid(says)
            setPlaceSubmission(null)
            fetchSubmissions()
          }}
        />
      )}

      {/* Toast */}
      {toast && (
        <div className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-lg shadow-lg text-sm font-medium animate-slide-up ${
          toast.type === 'success'
            ? 'bg-etyme-verified text-white'
            : 'bg-etyme-danger text-white'
        }`}>
          {toast.message}
        </div>
      )}
    </>
  )
}
