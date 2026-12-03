'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ListSurface, type Column } from '@/components/list-surface'
import { askTheBooks, booksSays, type BooksReading } from '@/lib/document-request'
import { complianceSubtitle, complianceView, owedSentence, sayCheckType, sayEnforcement, sayRule, sayRuleParameters, twoPopulations } from './says'
import { plainDate } from '@/lib/plain-date'
import { ComplianceRefused } from './refused'
import { RecordCheck, type RecordFor, type RecordKind } from './record-check'
import { i9RecordFor } from './record-for'
import { CPT_PAGE_FIELDS, CPT_PAGE_TYPE as CPT_RECORD, petitionBody } from '@/lib/document-stages/cpt-page'
import { usePageSection } from '@/components/page-section'
import { useSession } from '@/components/session-provider'
import { AddForPapers } from '../documents/add-for-papers'
import { EmptyState, LoadingState, PageHead, RefusedState } from '@/components/ui'

/**
 * Compliance Overview — Governance section
 *
 * Addendum E §E.6: "Every cleared requisition records the basis on
 * which it cleared. An auto-cleared requisition is not an unreviewed
 * one — it is one where the review was executed by rule and recorded."
 *
 * This is a working surface: dense, sortable, filterable, exportable.
 * Surfaces governance policies with BLOCK vs WARN enforcement,
 * recent evaluations, verification status, and compliance health.
 */

// ── Types ──────────────────────────────────────────────────

interface ComplianceData {
  client: { id: string; name: string }
  /** True where the reader is the client or sits in the client's seat. */
  viewerIsClient?: boolean
  /** People about to start whom the paperwork is holding up. */
  startsHeld?: HeldStart[]
  noAgreement?: { companyId: string; name: string; headcount: number }[]
  policies: PolicyGroup[]
  recentEvaluations: Evaluation[]
  verifications: {
    persons: VerificationSubject[]
    companies: VerificationSubject[]
  }
  health: {
    totalChecks: number
    clear: number
    pending: number
    flagged: number
    expired: number
    /** Of the flagged: a provider's answer that was not clear. */
    failed?: number
    /** Of the flagged: still holding, inside the chase window. */
    expiring?: number
    /** Of the flagged: run out, or not started yet. */
    lapsed?: number
    /** Null where nothing is on file. A rate over no checks is not 100%. */
    clearPercentage: number | null
  }
  evaluationSummary: {
    total: number
    pass: number
    warn: number
    block: number
    overridden: number
  }
  /** Suppliers who cannot submit anybody today because cover has lapsed. */
  lapsed: LapsedSupplier[]
  /** What this firm owes on the lines it is paid on. */
  owes?: OwedDocument[]
}

/** Somebody about to start, and what their paperwork says. */
interface HeldStart {
  contractId: string
  personId: string
  name: string
  supplier: string
  startDate: string
  outcome: string
  says: string
  fix: string | null
  blocking: string[]
  chasing: string[]
  /** True where this firm employs the person and completes their papers. */
  own?: boolean
  /** The customer the start is for, on the employer's own rows. */
  client?: string | null
  /** Whose these papers are, in a sentence to this reader. */
  whoFiles?: string
}

/** One document this firm, or somebody it placed, still owes. */
interface OwedDocument {
  lineId: string
  key: string
  label: string
  owedBy: string
  owedByName: string | null
  toName: string | null
  aboutName: string | null
  stopsWork: boolean
  state: string
  word: string
  asked: string
  waivedSays: string | null
  /** The person the line is for, where the worker owes it. */
  personId?: string | null
  /** An I-9 this firm records as the person's employer, from this row. */
  recordI9?: boolean
}

interface LapsedSupplier {
  companyId: string | null
  name: string
  outcome: string
  says: string
  fix: string | null
}

// ── Classification calls ───────────────────────────────────

interface ClassificationData {
  company: { id: string; name: string }
  calls: ClassificationCallRow[]
  review: {
    stale: StaleCall[]
    overdue: number
    noReviewDate: number
    dueSoon: number
  }
  superseded: number
}

interface ClassificationCallRow {
  id: string
  personId: string
  personName: string
  position: string
  reasons: string[]
  decidedAt: string
  decidedByName: string | null
  reviewBy: string | null
  testLabel: string | null
  testConcluded: string | null
  departed: boolean
  unknownCount: number | null
}

interface StaleCall {
  id: string
  personName: string
  position: string
  freshness: string
  daysOverdue: number | null
  says: string
}

interface PolicyGroup {
  id: string
  name: string
  description: string | null
  rules: GovernanceRule[]
}

interface GovernanceRule {
  id: string
  ruleType: string
  enforcementMode: string
  description: string | null
  parameters: any
  evaluationCount: number
}

interface Evaluation {
  id: string
  ruleType: string
  enforcementMode: string
  ruleDescription: string | null
  triggerPoint: string
  subjectType: string
  subjectId: string
  outcome: string
  reason: string | null
  overriddenBy: string | null
  overrideNote: string | null
  evaluatedAt: string
}

interface VerificationSubject {
  personId?: string
  companyId?: string | null
  name: string
  checks: VerificationCheck[]
  cover?: { outcome: string; says: string; fix: string | null } | null
  /** True where the name shown is who a sub-vendor comes through, not the firm itself. */
  nameWithheld?: boolean
  /**
   * Whether this person may practice today. Null where they hold no
   * license, which is most people and is an answer rather than a gap.
   */
  license?: { outcome: string; says: string | null; fix: string | null } | null
}

interface VerificationCheck {
  id?: string
  type: string
  status: string
  provider: string | null
  issuedAt: string | null
  /** The day it starts covering, where the paper says so. */
  validFrom?: string | null
  expiresAt: string | null
  /** What is true today, as against what the stored status claims. */
  standing?: string | null
  says?: string | null
  /** The credential named as somebody reads it aloud, where it is one. */
  named?: string | null
  licenseState?: string | null
  /** True where a lapse here stops the work rather than starting a chat. */
  stopsWork?: boolean
  /**
   * A screening company's answer, where the check is one a provider
   * renders: their name, their reference and the day, or a sentence
   * saying no provider is named. Null for a document somebody holds.
   */
  verdict?: { rendered: boolean; renderedBy: string | null; running: boolean; says: string } | null
}

// ── Status helpers ─────────────────────────────────────────

function outcomeChipClass(outcome: string): string {
  switch (outcome) {
    case 'PASS':  return 'chip--verified'
    case 'WARN':  return 'chip--attention'
    case 'BLOCK': return 'chip--danger'
    default:      return 'chip--passive'
  }
}

function enforcementChipClass(mode: string): string {
  return mode === 'BLOCK' ? 'chip--danger' : 'chip--attention'
}

function verifDotClass(status: string): string {
  switch (status) {
    case 'CLEAR':       return 'evidence-dot'
    case 'PENDING':
    case 'IN_PROGRESS': return 'evidence-dot evidence-dot--pending'
    case 'FLAGGED':
    case 'FAILED':
    case 'CONDITIONAL': return 'evidence-dot evidence-dot--blocked'
    case 'EXPIRED':     return 'evidence-dot' // faint — override inline
    default:            return 'evidence-dot'
  }
}

function verifLabel(status: string): string {
  const labels: Record<string, string> = {
    CLEAR: 'Clear', PENDING: 'Pending', IN_PROGRESS: 'In progress',
    FLAGGED: 'Flagged', FAILED: 'Failed', CONDITIONAL: 'Conditional', EXPIRED: 'Expired',
  }
  return labels[status] ?? status
}

/**
 * What a check reads as on the screen.
 *
 * The computed standing wins over the stored status, because the stored
 * status is a claim about the day somebody last touched the row. A
 * certificate that lapsed in March reading "Clear" in July is the exact
 * 2017 bug, and it was a display problem as much as a sweep problem.
 */
function effectiveLabel(check: VerificationCheck): string {
  switch (check.standing) {
    case 'EXPIRED':            return 'Lapsed'
    case 'NOT_YET_VALID':      return 'Not started yet'
    case 'EXPIRING':           return 'Expiring'
    case 'NO_EXPIRY_RECORDED': return 'No expiry recorded'
    default:                   return verifLabel(check.status)
  }
}

function effectiveDotClass(check: VerificationCheck): string {
  // Cover that has not begun reads the same as cover that has run out,
  // because it stops the same thing. Left to the stored status it would
  // have read "Clear" — the 2017 display bug in a newer shape.
  if (check.standing === 'EXPIRED' || check.standing === 'NOT_YET_VALID') {
    return 'evidence-dot evidence-dot--blocked'
  }
  if (check.standing === 'EXPIRING' || check.standing === 'NO_EXPIRY_RECORDED') {
    return 'evidence-dot evidence-dot--pending'
  }
  return verifDotClass(check.status)
}

function coverChipClass(outcome: string): string {
  if (outcome === 'BLOCK') return 'chip--danger'
  if (outcome === 'WARN') return 'chip--attention'
  return 'chip--verified'
}

// ── Evaluation columns ─────────────────────────────────────

const EVAL_COLUMNS: Column<Evaluation>[] = [
  {
    key: 'ruleType',
    label: 'Rule',
    render: (row) => (
      <div>
        <div className="font-medium text-etyme-ink text-xs">{sayRule(row.ruleType)}</div>
        <span className={`chip ${enforcementChipClass(row.enforcementMode)} mt-0.5`}>
          {sayEnforcement(row.enforcementMode)}
        </span>
      </div>
    ),
    sortValue: (row) => row.ruleType,
  },
  {
    key: 'triggerPoint',
    label: 'Trigger',
    render: (row) => (
      <span className="text-etyme-muted">{row.triggerPoint.replace(/_/g, ' ').toLowerCase()}</span>
    ),
    sortValue: (row) => row.triggerPoint,
    hideOnMobile: true,
  },
  {
    key: 'outcome',
    label: 'Outcome',
    render: (row) => (
      <div>
        <span className={`chip ${outcomeChipClass(row.outcome)}`}>
          {row.outcome === 'PASS' ? 'Passed' : row.outcome === 'WARN' ? 'Warned' : row.outcome === 'BLOCK' ? 'Blocked' : row.outcome}
        </span>
        {row.overriddenBy && (
          <div className="text-[10px] text-etyme-action mt-0.5">
            Overridden{row.overrideNote ? `: ${row.overrideNote}` : ''}
          </div>
        )}
      </div>
    ),
    sortValue: (row) => {
      const order: Record<string, number> = { BLOCK: 0, WARN: 1, PASS: 2 }
      return order[row.outcome] ?? 3
    },
  },
  {
    key: 'reason',
    label: 'Reason',
    render: (row) => (
      <span className="text-etyme-muted text-xs max-w-[300px] block truncate">
        {row.reason ?? '—'}
      </span>
    ),
    sortable: false,
    hideOnMobile: true,
  },
  {
    key: 'evaluatedAt',
    label: 'Date',
    align: 'right',
    render: (row) => (
      <span className="text-etyme-muted tabular-nums whitespace-nowrap">
        {new Date(row.evaluatedAt).toLocaleDateString('en-US', {
          month: 'short', day: 'numeric', year: 'numeric',
        })}
      </span>
    ),
    sortValue: (row) => new Date(row.evaluatedAt).getTime(),
  },
]

// ── Page ───────────────────────────────────────────────────

type ComplianceTab = 'policies' | 'evaluations' | 'verifications' | 'classification' | 'visas'

export default function CompliancePage() {
  // The section on the reader's own menu; nothing while it is not known.
  const section = usePageSection('/dashboard/compliance')
  const [data, setData] = useState<ComplianceData | null>(null)
  const [calls, setCalls] = useState<ClassificationData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [callsError, setCallsError] = useState<string | null>(null)
  const [tab, setTab] = useState<ComplianceTab>('policies')

  const [readAt, setReadAt] = useState(0)
  // Recording the I-9 straight from a held start of somebody this firm
  // employs (the second Tapin walk, 2026-10-30).
  const [recordingStart, setRecordingStart] = useState<RecordFor | null>(null)
  const [startRecorded, setStartRecorded] = useState<string | null>(null)
  useEffect(() => {
    fetch('/api/compliance')
      .then(r => r.json())
      .then(body => {
        if (body.error) throw new Error(body.error.message)
        setData(body.data)
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [readAt])

  // Opened for one person from another screen's refusal ("Record the I-9
  // on Compliance", the screen walk of 2026-11-01): once, when the page
  // has read whom this firm records an I-9 for.
  const [askedFor] = useState(() => {
    if (typeof window === 'undefined') return null
    const q = new URLSearchParams(window.location.search)
    return q.get('record') === 'I9' ? q.get('person') : null
  })
  const [openedFor, setOpenedFor] = useState(false)
  useEffect(() => {
    if (!askedFor || openedFor || !data) return
    setOpenedFor(true)
    const who = i9RecordFor(data, askedFor)
    if (who) setRecordingStart(who)
  }, [askedFor, openedFor, data])

  useEffect(() => {
    fetch('/api/compliance/classification')
      .then(r => r.json())
      .then(body => {
        if (body.error) throw new Error(body.error.message)
        setCalls(body.data)
      })
      .catch(e => setCallsError(e.message))
  }, [])

  if (!data && !loading && !error) return null

  // A refusal is its own screen: the route's sentence alone, never a
  // page of zeros that reads as "nothing on file".
  const view = complianceView({ loading, error, hasData: !!data })
  if (view.show === 'refused') return <ComplianceRefused says={view.says} />
  // Nor are zeros drawn while the figures are still on their way.
  if (view.show === 'loading') {
    return (
      <>
        <PageHead eyebrow={section} title="Compliance overview" subtitle={complianceSubtitle(null)} />
        <LoadingState says="Reading the checks on file…" />
      </>
    )
  }

  const health = data?.health ?? { totalChecks: 0, clear: 0, pending: 0, flagged: 0, expired: 0, clearPercentage: null }
  const evalSummary = data?.evaluationSummary ?? { total: 0, pass: 0, warn: 0, block: 0, overridden: 0 }
  const lapsed = data?.lapsed ?? []
  const owes = data?.owes ?? []
  const needsReview = calls?.review.stale ?? []
  const stopsWork = owes.filter(o => o.stopsWork && o.state !== 'WAIVED').length
  const startsHeld = data?.startsHeld ?? []
  const standing = twoPopulations(owes.length, stopsWork, health.totalChecks, health.clearPercentage, {
    heldStarts: startsHeld.length,
    blockedStarts: startsHeld.filter(s => s.outcome === 'BLOCK').length,
    flagged: health.flagged,
    client: data?.viewerIsClient ?? false,
    noAgreement: data?.noAgreement?.length ?? 0,
  })

  return (
    <>
      {/* Head */}
      <PageHead eyebrow={section} title="Compliance overview" subtitle={complianceSubtitle(data?.client.name)} />

      {/* ── What the page counted, before any number is shown ──
          Two populations were drawn side by side and neither said what
          it counted: a clear rate of a hundred percent over twelve
          checks, above a banner reading "5 documents are still owed, 2
          stop work". A compliance officer read the hundred and went
          home. The numbers were both right; the screen said two things
          and looked like one. */}
      {data && (
        <p className="text-[13px] text-etyme-ink mb-6">{standing}</p>
      )}

      {startRecorded && (
        <div className="mb-4 px-4 py-3 rounded-lg bg-etyme-verified/10 text-sm text-etyme-verified flex justify-between">
          <span>{startRecorded}</span>
          <button onClick={() => setStartRecorded(null)} className="text-etyme-verified/70">Close</button>
        </div>
      )}
      {recordingStart && (
        <RecordCheck
          kind="I9"
          who={recordingStart}
          onClose={() => setRecordingStart(null)}
          onDone={(says) => { setRecordingStart(null); setStartRecorded(says); setReadAt((n) => n + 1) }}
        />
      )}

      {/* ── Starts the paperwork is holding up ──
          The dashboard said Ingrid Sørensen could not start without her
          I-9 while this page said nothing was outstanding. The same
          verdict now reaches both, from the same function. */}
      {startsHeld.length > 0 && (
        <div className="mb-6 border border-etyme-rule rounded-[6px] overflow-hidden">
          <div className="px-4 py-3 border-b border-etyme-rule bg-etyme-surface">
            <h3 className="text-sm font-semibold text-etyme-ink">
              {startsHeld.length === 1
                ? 'One start is held up by paperwork'
                : `${startsHeld.length} starts are held up by paperwork`}
            </h3>
            <p className="text-[12px] text-etyme-muted mt-0.5">
              The same check the start button runs. Right to work and lapsed cover stop a start;
              everything else warns and records a reason.
            </p>
          </div>
          <div className="divide-y divide-etyme-rule">
            {startsHeld.map(s => (
              <div key={s.contractId} className="px-4 py-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`chip ${s.outcome === 'BLOCK' ? 'chip--danger' : 'chip--attention'}`}>
                    {s.outcome === 'BLOCK' ? 'Cannot start' : 'Starts with a warning'}
                  </span>
                  <span className="font-medium text-etyme-ink text-[13px]">{s.name}</span>
                  <span className="text-[12px] text-etyme-muted">
                    {s.own
                      ? `you employ them${s.client ? ` · for ${s.client}` : ''} · starts ${plainDate(s.startDate)}`
                      : `through ${s.supplier} · starts ${plainDate(s.startDate)}`}
                  </span>
                </div>
                <p className="text-[12px] text-etyme-muted mt-1">{s.says}</p>
                {s.fix && <p className="text-[12px] text-etyme-action mt-1">{s.fix}</p>}
                {/* Who does the fixing. The employer completes the I-9 and
                    holds the documents behind it; a client collecting a
                    contractor's passport is excessive collection and
                    co-employment exposure at once, and a prime buying a
                    sub-vendor's W2 is not the employer either. */}
                {s.whoFiles && (s.own || (data?.viewerIsClient && s.blocking.length > 0)) && (
                  <p className="text-[12px] text-etyme-muted mt-1">{s.whoFiles}</p>
                )}
                {s.own && [...s.blocking, ...s.chasing].some(l => /\bI-9\b/.test(l)) && (
                  <div className="mt-2 flex flex-wrap gap-3 text-[12px]">
                    <button
                      className="text-etyme-action hover:underline"
                      onClick={() => setRecordingStart({ contractId: s.contractId, personId: s.personId, name: s.name })}
                    >
                      Record the I-9
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Suppliers with people on site and no agreement on file — the
          other thing the program dashboard counts in "N things need you".
          Said here too, so the two pages give one number. */}
      {(data?.noAgreement?.length ?? 0) > 0 && (
        <div className="mb-6 border border-etyme-rule rounded-[6px] overflow-hidden">
          <div className="px-4 py-3 border-b border-etyme-rule bg-etyme-surface">
            <h3 className="text-sm font-semibold text-etyme-ink">
              {data!.noAgreement!.length === 1
                ? 'One supplier has people on site with no agreement on file'
                : `${data!.noAgreement!.length} suppliers have people on site with no agreement on file`}
            </h3>
          </div>
          <div className="divide-y divide-etyme-rule">
            {data!.noAgreement!.map(v => (
              <div key={v.companyId} className="px-4 py-3">
                <span className="font-medium text-etyme-ink text-[13px]">{v.name}</span>
                <p className="text-[12px] text-etyme-muted mt-1">
                  {v.headcount === 1 ? '1 person is' : `${v.headcount} people are`} on site through {v.name}, and no agreement with them is on file.
                </p>
                <Link href="/dashboard/program/agreements" className="text-[12px] text-etyme-action mt-1 inline-block">Put one on file</Link>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Lapsed cover — lifted out of the table, because a lapse buried in
          forty vendors is a lapse nobody sees, and this one stops work. */}
      {lapsed.length > 0 && (
        <div className="mb-6 border border-etyme-rule rounded-[6px] overflow-hidden">
          <div className="px-4 py-3 border-b border-etyme-rule bg-etyme-surface">
            <h3 className="text-sm font-semibold text-etyme-ink">
              {lapsed.length === 1
                ? 'One supplier cannot submit anybody today'
                : `${lapsed.length} suppliers cannot submit anybody today`}
            </h3>
            <p className="text-[12px] text-etyme-muted mt-0.5">
              Lapsed cover, and a firm the state no longer says may trade, are among the few things
              that block rather than warn.
            </p>
          </div>
          <div className="divide-y divide-etyme-rule">
            {lapsed.map((s, i) => (
              <div key={s.companyId ?? `withheld-${i}`} className="px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="chip chip--danger">Blocked</span>
                  <span className="font-medium text-etyme-ink text-[13px]">{s.name}</span>
                </div>
                <p className="text-[12px] text-etyme-muted mt-1">{s.says}</p>
                {s.fix && <p className="text-[12px] text-etyme-action mt-1">{s.fix}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── What this firm owes ──
          Wrenfield Technical read "clear rate 100%, total checks 0" here
          while owing its customer an agreement and its contractor an
          induction. The page answered a different question from the one
          its reader had. */}
      {owes.length > 0 && (
        <div className="panel mb-6 p-0 overflow-hidden">
          <div className="px-4 py-3 border-b border-etyme-rule">
            <h3 className="text-sm font-semibold text-etyme-ink">
              {owes.length === 1
                ? 'One document is still owed on the lines this firm is paid on'
                : `${owes.length} documents are still owed on the lines this firm is paid on`}
            </h3>
            <p className="text-[12px] text-etyme-muted mt-0.5">
              Read from the same set the refusal at activation is built from, so what is listed
              here and what stops a start are the same items.
            </p>
          </div>
          <div className="divide-y divide-etyme-rule">
            {owes.map(o => (
              <div key={`${o.key}-${o.lineId}`} className="px-4 py-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`chip ${o.state === 'WAIVED' ? 'chip--passive' : o.stopsWork ? 'chip--danger' : 'chip--attention'}`}>
                    {o.state === 'WAIVED' ? 'Waived' : o.stopsWork ? 'Stops work' : 'Owed'}
                  </span>
                  <span className="font-medium text-etyme-ink text-[13px]">{o.label}</span>
                  <span className="text-[12px] text-etyme-muted">{o.word}</span>
                </div>
                <p className="text-[12px] text-etyme-muted mt-1">{owedSentence(o)}</p>
                {o.waivedSays && <p className="text-[12px] text-etyme-muted mt-1">{o.waivedSays}</p>}
                <div className="flex flex-wrap gap-3 text-[12px]">
                  {/* The employer records the I-9 from here, whether or not a
                      start is listed as held (the screen walk, 2026-11-01). */}
                  {o.recordI9 && o.personId && (
                    <button
                      className="text-etyme-action hover:underline"
                      onClick={() => setRecordingStart({ contractId: o.lineId, personId: o.personId!, name: o.aboutName ?? 'this person' })}
                    >
                      Record the I-9
                    </button>
                  )}
                  <a
                    className="text-etyme-action hover:underline"
                    href={`/dashboard/documents/requirements?sellContractId=${o.lineId}`}
                  >
                    See everything this line asks for
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Health stats */}
      <p className="lbl mb-2">Checks recorded on people and firms</p>
      <div className="flex gap-3 mb-6 flex-wrap">
        <div className="panel flex-1 min-w-[100px]">
          <p className="stat-label">Clear rate</p>
          {/* A percentage of an empty set is not good news — it is the
              absence of news. This page read 100% over zero checks for a
              firm that owed its customer an agreement. */}
          {health.clearPercentage === null ? (
            <>
              <p className="stat-value text-etyme-muted">—</p>
              <p className="text-[10px] text-etyme-faint mt-0.5">Nothing on file yet</p>
            </>
          ) : (
            <>
              <p className={`stat-value ${
                health.clearPercentage >= 90 ? 'text-etyme-verified' :
                health.clearPercentage >= 70 ? 'text-etyme-attention' : 'text-etyme-danger'
              }`}>
                {health.clearPercentage}%
              </p>
              {/* Of the checks, and of nothing else. A rate that does not
                  say what it is a rate of is read as a rate of
                  everything. */}
              <p className="text-[10px] text-etyme-faint mt-0.5">
                of {health.totalChecks} check{health.totalChecks === 1 ? '' : 's'}, not of what the lines require
              </p>
            </>
          )}
        </div>
        <div className="panel flex-1 min-w-[100px]">
          <p className="stat-label">Total checks</p>
          <p className="stat-value text-etyme-ink">{health.totalChecks}</p>
        </div>
        <div className="panel flex-1 min-w-[100px]">
          <p className="stat-label">Clear</p>
          <p className="stat-value text-etyme-verified">{health.clear}</p>
        </div>
        <div className="panel flex-1 min-w-[100px]">
          <p className="stat-label">Pending</p>
          <p className={`stat-value ${health.pending > 0 ? 'text-etyme-attention' : 'text-etyme-ink'}`}>
            {health.pending}
          </p>
        </div>
        <div className="panel flex-1 min-w-[100px]">
          <p className="stat-label">Flagged</p>
          <p className={`stat-value ${health.flagged > 0 ? 'text-etyme-danger' : 'text-etyme-ink'}`}>
            {health.flagged}
          </p>
          {/* What the flag is made of. A certificate running out in nineteen
              days is flagged here, not counted clear. */}
          {health.flagged > 0 && (
            <p className="text-[10px] text-etyme-faint mt-0.5">
              {[
                health.expiring ? `${health.expiring} running out` : null,
                health.lapsed ? `${health.lapsed} run out` : null,
                health.failed ? `${health.failed} not clear` : null,
              ].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
        <div className="panel flex-1 min-w-[100px]">
          <p className="stat-label">Evaluations</p>
          <p className="stat-value text-etyme-ink">{evalSummary.total}</p>
          <p className="text-[10px] text-etyme-faint mt-0.5">
            {evalSummary.pass} passed · {evalSummary.warn} warned · {evalSummary.block} blocked
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 mb-6">
        {([
          { key: 'policies' as const, label: 'Policies' },
          { key: 'evaluations' as const, label: `Evaluations (${evalSummary.total})` },
          { key: 'verifications' as const, label: `Verifications (${health.totalChecks})` },
          { key: 'classification' as const, label: `Classification (${calls?.calls.length ?? 0})` },
          { key: 'visas' as const, label: 'Visas' },
        ]).map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`filter-tab ${tab === t.key ? 'filter-tab--active' : 'filter-tab--inactive'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {tab === 'policies' && <PoliciesTab policies={data?.policies ?? []} loading={loading} error={error} />}
      {tab === 'evaluations' && (
        <ListSurface
          columns={EVAL_COLUMNS}
          data={data?.recentEvaluations ?? []}
          rowKey={(row) => row.id}
          loading={loading}
          error={error}
          searchPlaceholder="Search evaluations…"
          searchFilter={(row, q) =>
            sayRule(row.ruleType).toLowerCase().includes(q) ||
            row.outcome.toLowerCase().includes(q) ||
            (row.reason?.toLowerCase().includes(q) ?? false)
          }
          emptyMessage="No evaluations in the last 90 days."
          exportName={`evaluations-${data?.client.name ?? 'export'}`}
        />
      )}
      {tab === 'verifications' && <VerificationsTab data={data} loading={loading} error={error} onChanged={() => setReadAt(n => n + 1)} />}
      {tab === 'visas' && <VisasTab />}
      {tab === 'classification' && (
        <ClassificationTab calls={calls} stale={needsReview} error={callsError} />
      )}
    </>
  )
}

// ── Classification calls — the evidence, never a verdict ───

/**
 * What position was taken about each person, what it was taken from, and
 * when it has to be looked at again.
 *
 * Deliberately not a status column on a person. A classification is an
 * event with a date and an author, the same shape as a verification — the
 * moment it becomes an attribute of a human being it reads as a judgment
 * Etyme made, and Etyme does not make it.
 */
function ClassificationTab({
  calls,
  stale,
  error,
}: {
  calls: ClassificationData | null
  stale: StaleCall[]
  error: string | null
}) {
  if (error) {
    return (
      <RefusedState says={error} />
    )
  }

  if (!calls) {
    return (
      <LoadingState says="Opening this tab…" />
    )
  }

  if (calls.calls.length === 0) {
    return (
      <EmptyState
        says="No classification calls recorded."
        detail="A sole trader with no call on file is the exposure with nothing behind it."
      />
    )
  }

  return (
    <div className="space-y-6">
      {stale.length > 0 && (
        <div className="border border-etyme-rule rounded-[6px] overflow-hidden">
          <div className="px-4 py-3 border-b border-etyme-rule bg-etyme-surface">
            <h3 className="text-sm font-semibold text-etyme-ink">
              {stale.length === 1 ? 'One call needs looking at again' : `${stale.length} calls need looking at again`}
            </h3>
            <p className="text-[12px] text-etyme-muted mt-0.5">
              {calls.review.overdue} overdue · {calls.review.noReviewDate} with no review date ·{' '}
              {calls.review.dueSoon} due soon
            </p>
          </div>
          <div className="divide-y divide-etyme-rule">
            {stale.map(s => (
              <div key={s.id} className="px-4 py-2.5">
                <span
                  className={`chip ${s.freshness === 'OVERDUE' ? 'chip--danger' : 'chip--attention'}`}
                >
                  {s.freshness === 'OVERDUE'
                    ? 'Overdue'
                    : s.freshness === 'NO_REVIEW_DATE'
                      ? 'No review date'
                      : 'Due soon'}
                </span>
                <span className="text-[12px] text-etyme-muted ml-2">{s.says}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-etyme-surface border border-etyme-rule rounded-[6px] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table w-full text-[13px]">
            <thead>
              <tr>
                <th>Person</th>
                <th>Position</th>
                <th>Test</th>
                <th>Carried by</th>
                <th>Decided</th>
                <th style={{ textAlign: 'right' }}>Review by</th>
              </tr>
            </thead>
            <tbody>
              {calls.calls.map(c => (
                <tr key={c.id}>
                  <td><span className="font-medium text-etyme-ink">{c.personName}</span></td>
                  <td>
                    <span className={`chip ${c.position === 'EMPLOYEE' ? 'chip--attention' : 'chip--passive'}`}>
                      {c.position === 'EMPLOYEE' ? 'Employee' : 'Independent'}
                    </span>
                  </td>
                  <td>
                    <span className="text-etyme-muted">{c.testLabel ?? '—'}</span>
                    {c.departed && (
                      <div className="text-[10px] text-etyme-attention mt-0.5">
                        Departs from the test, with a written reason
                      </div>
                    )}
                    {c.testConcluded === 'UNCLEAR' && (
                      <div className="text-[10px] text-etyme-faint mt-0.5">
                        Test unclear{c.unknownCount ? ` · ${c.unknownCount} unanswered` : ''}
                      </div>
                    )}
                  </td>
                  <td>
                    <span className="text-etyme-muted text-xs max-w-[320px] block">
                      {c.reasons[0] ?? '—'}
                    </span>
                  </td>
                  <td>
                    <span className="text-etyme-muted tabular-nums whitespace-nowrap">
                      {new Date(c.decidedAt).toLocaleDateString('en-US', {
                        month: 'short', day: 'numeric', year: 'numeric',
                      })}
                    </span>
                    {c.decidedByName && (
                      <div className="text-[10px] text-etyme-faint">{c.decidedByName}</div>
                    )}
                  </td>
                  <td style={{ textAlign: 'right' }} className="tabular-nums whitespace-nowrap">
                    {c.reviewBy
                      ? new Date(c.reviewBy).toLocaleDateString('en-US', {
                          month: 'short', day: 'numeric', year: 'numeric',
                        })
                      : <span className="text-etyme-attention">not set</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {calls.superseded > 0 && (
        <p className="text-[11px] text-etyme-faint">
          {calls.superseded} earlier call{calls.superseded === 1 ? '' : 's'} superseded. Only the
          latest one per person speaks.
        </p>
      )}
    </div>
  )
}

// ── Policies tab — rules are grouped, not flat ────────────

function PoliciesTab({
  policies,
  loading,
  error,
}: {
  policies: PolicyGroup[]
  loading: boolean
  error: string | null
}) {
  if (loading) {
    return (
      <LoadingState says="Opening this tab…" />
    )
  }

  if (error) {
    return (
      <RefusedState says={error} />
    )
  }

  if (policies.length === 0) {
    return (
      <EmptyState says="No governance policies configured." />
    )
  }

  return (
    <div className="space-y-6">
      {policies.map(policy => (
        <div key={policy.id} className="bg-etyme-surface border border-etyme-rule rounded-[6px] overflow-hidden">
          <div className="px-4 py-3 border-b border-etyme-rule">
            <h3 className="text-sm font-semibold text-etyme-ink">{policy.name}</h3>
            {policy.description && (
              <p className="text-[12px] text-etyme-muted mt-0.5">{policy.description}</p>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="data-table w-full text-[13px]">
              <thead>
                <tr>
                  <th>Rule</th>
                  <th>What happens</th>
                  <th>Description</th>
                  <th>Set to</th>
                  <th style={{ textAlign: 'right' }}>Times checked</th>
                </tr>
              </thead>
              <tbody>
                {policy.rules.map(rule => (
                  <tr key={rule.id}>
                    <td>
                      <span className="font-medium text-etyme-ink">{sayRule(rule.ruleType)}</span>
                    </td>
                    <td>
                      <span className={`chip ${enforcementChipClass(rule.enforcementMode)}`}>
                        {sayEnforcement(rule.enforcementMode)}
                      </span>
                    </td>
                    <td>
                      <span className="text-etyme-muted">{rule.description ?? '—'}</span>
                    </td>
                    <td>
                      <span className="text-[12px] text-etyme-muted">
                        {sayRuleParameters(rule.ruleType, rule.parameters)}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }} className="tabular-nums">
                      {rule.evaluationCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  )
}

// ── Verifications tab — person + company groups ───────────

function VerificationsTab({
  data,
  loading,
  error,
  onChanged,
}: {
  data: ComplianceData | null
  loading: boolean
  error: string | null
  onChanged?: () => void
}) {
  // Recording a check from the screen (the walk on screens, 2026-10-22).
  const [recording, setRecording] = useState<{ kind: RecordKind; who: RecordFor } | null>(null)
  const [recorded, setRecorded] = useState<string | null>(null)

  if (loading) {
    return (
      <LoadingState says="Opening this tab…" />
    )
  }

  if (error) {
    return (
      <RefusedState says={error} />
    )
  }

  const persons = data?.verifications.persons ?? []
  const companies = data?.verifications.companies ?? []
  // Somebody about to start, keyed by person, so their row says what the
  // start is waiting on — including a row with nothing recorded at all.
  const startOf = new Map((data?.startsHeld ?? []).map(s => [s.personId, s]))

  if (persons.length === 0 && companies.length === 0) {
    return (
      <EmptyState says="No verifications found." />
    )
  }

  return (
    <div className="space-y-6">
      {recorded && (
        <div className="px-4 py-3 rounded-lg bg-etyme-verified/10 text-sm text-etyme-verified flex justify-between">
          <span>{recorded}</span>
          <button onClick={() => setRecorded(null)} className="text-etyme-verified/70">Close</button>
        </div>
      )}
      {recording && (
        <RecordCheck
          kind={recording.kind}
          who={recording.who}
          onClose={() => setRecording(null)}
          onDone={(says) => { setRecording(null); setRecorded(says); onChanged?.() }}
        />
      )}
      {/* Person verifications */}
      {persons.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-etyme-ink mb-3">Contractor verifications</h3>
          <div className="bg-etyme-surface border border-etyme-rule rounded-[6px] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="data-table w-full text-[13px]">
                <thead>
                  <tr>
                    <th>Person</th>
                    <th>Checks</th>
                  </tr>
                </thead>
                <tbody>
                  {persons.map(person => (
                    <tr key={person.personId}>
                      <td>
                        <span className="font-medium text-etyme-ink">{person.name}</span>
                        {startOf.has(person.personId ?? "") && (
                          <div className="text-[11px] text-etyme-muted mt-0.5">
                            starts {plainDate(startOf.get(person.personId ?? "")!.startDate)}
                          </div>
                        )}
                      </td>
                      <td>
                        {person.checks.length === 0 && (
                          <p className="text-[12px] text-etyme-muted">Nothing on file yet.</p>
                        )}
                        <div className="flex flex-wrap gap-2">
                          {person.checks.map((check, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1.5 text-[11px] bg-etyme-canvas/80 rounded px-2 py-1"
                              title={check.says ?? undefined}
                            >
                              {/*
                                The computed standing, never the stored
                                status. A license that lapsed in March
                                reading "Clear" in July is the 2017 bug,
                                and a person's row showed exactly that
                                until 2026-09-17 while the company rows
                                beside it did not.
                              */}
                              <span
                                className={effectiveDotClass(check)}
                                style={check.status === 'EXPIRED' && !check.standing ? { background: 'var(--color-faint)' } : undefined}
                              />
                              <span className="text-etyme-muted">
                                {check.licenseState ? `${sayCheckType(check.type)} · ${check.licenseState}` : sayCheckType(check.type)}
                              </span>
                              <span className="text-etyme-faint">·</span>
                              {/* A check a screening company renders carries
                                  its name, never a bare "Clear": the verdict
                                  is theirs, and a desk here renders none. */}
                              <span className="font-medium text-etyme-ink">
                                {check.verdict
                                  ? check.verdict.rendered
                                    ? `${check.verdict.renderedBy}: ${effectiveLabel(check).toLowerCase()}`
                                    : check.verdict.running
                                      ? 'Not back yet'
                                      : 'No provider named'
                                  : effectiveLabel(check)}
                              </span>
                            </span>
                          ))}
                        </div>
                        {/* The provider's own words, with their reference and
                            the day — "Sterling reported clear on Mar 6, 2026,
                            reference 4471" — or a sentence saying nobody is
                            named on it. */}
                        {person.checks.filter(c => c.verdict).map((c, i) => (
                          <p key={`v${i}`} className="mt-1.5 text-[12px] text-etyme-muted">
                            {sayCheckType(c.type)}: {c.verdict!.says}
                          </p>
                        ))}
                        {startOf.has(person.personId ?? "") && (
                          <p className={`mt-2 text-[12px] ${startOf.get(person.personId ?? "")!.outcome === 'BLOCK' ? 'text-etyme-attention' : 'text-etyme-muted'}`}>
                            {startOf.get(person.personId ?? "")!.says}
                          </p>
                        )}
                        {/* An I-9 this firm owes as the employer, with no start listed
                            as held: the same form, from the line it is owed on. */}
                        {!startOf.has(person.personId ?? "") && person.personId && (() => {
                          const who = i9RecordFor(data, person.personId)
                          return who ? (
                            <div className="mt-2 flex flex-wrap gap-3 text-[12px]">
                              <button className="text-etyme-action hover:underline" onClick={() => setRecording({ kind: 'I9', who })}>Record the I-9</button>
                            </div>
                          ) : null
                        })()}
                        {startOf.has(person.personId ?? "") && (() => {
                          const start = startOf.get(person.personId ?? "")!
                          const who: RecordFor = { contractId: start.contractId, personId: start.personId, name: start.name }
                          const flagged = person.checks.find(c => (c.status === 'FLAGGED' || c.status === 'FAILED') && c.id)
                          return (
                            <div className="mt-2 flex flex-wrap gap-3 text-[12px]">
                              <button className="text-etyme-action hover:underline" onClick={() => setRecording({ kind: 'I9', who })}>Record the I-9</button>
                              <button className="text-etyme-action hover:underline" onClick={() => setRecording({ kind: 'VERDICT', who })}>Record a screening company’s report</button>
                              {flagged && (
                                <button
                                  className="text-etyme-action hover:underline"
                                  onClick={() => setRecording({ kind: 'ADVERSE', who: { ...who, verificationId: flagged.id!, provider: flagged.provider } })}
                                >
                                  Next step after {flagged.provider ?? 'the'} report
                                </button>
                              )}
                            </div>
                          )
                        })()}
                        {/*
                          A license is the one check on this row whose
                          lapse stops the work, so it gets a sentence
                          rather than a chip. The same sentence the
                          activation refusal gives, from the same
                          function, so the screen and the button cannot
                          disagree.
                        */}
                        {person.license && person.license.says && (
                          <p
                            className={`mt-2 text-[12px] ${person.license.outcome === 'BLOCK' ? 'text-etyme-attention' : 'text-etyme-muted'}`}
                          >
                            {person.license.says}
                            {person.license.fix ? ` ${person.license.fix}` : ''}
                          </p>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Company verifications */}
      {companies.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-etyme-ink mb-3">Vendor verifications</h3>
          <div className="bg-etyme-surface border border-etyme-rule rounded-[6px] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="data-table w-full text-[13px]">
                <thead>
                  <tr>
                    <th>Vendor</th>
                    <th>Can submit today</th>
                    {/* Cover and good standing sit in the same column, because
                        they answer the same question about a firm and a client
                        reading one without the other has half the answer. */}
                    <th>Cover and standing</th>
                  </tr>
                </thead>
                <tbody>
                  {companies.map((company, i) => (
                    <tr key={company.companyId ?? `withheld-${i}`}>
                      <td>
                        <span className="font-medium text-etyme-ink">{company.name}</span>
                      </td>
                      <td>
                        {company.cover ? (
                          <>
                            <span className={`chip ${coverChipClass(company.cover.outcome)}`}>
                              {company.cover.outcome === 'BLOCK'
                                ? 'No — cover does not hold today'
                                : company.cover.outcome === 'WARN'
                                  ? 'Yes, with something to chase'
                                  : 'Yes'}
                            </span>
                            <div className="text-[11px] text-etyme-muted mt-0.5 max-w-[320px]">
                              {company.cover.says}
                            </div>
                            {/* The desk that sees cover running out asks for the
                                renewal from here. Never to a firm whose name is
                                the prime's to keep: the client asks the firm it
                                pays. */}
                            {company.cover.outcome !== 'PASS' && !company.nameWithheld && company.companyId && (
                              <a
                                className="text-[11px] text-etyme-action hover:underline"
                                href={`/dashboard/packets?ask=1&packetKey=COMPLIANCE_ANNUAL&subjectCompanyId=${company.companyId}`}
                              >
                                Ask {company.name} for the renewal
                              </a>
                            )}
                          </>
                        ) : (
                          <span className="text-etyme-faint">—</span>
                        )}
                      </td>
                      <td>
                        <div className="flex flex-wrap gap-2">
                          {company.checks.map((check, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1.5 text-[11px] bg-etyme-canvas/80 rounded px-2 py-1"
                              title={check.says ?? undefined}
                            >
                              <span className={effectiveDotClass(check)} />
                              <span className="text-etyme-muted">{sayCheckType(check.type)}</span>
                              <span className="text-etyme-faint">·</span>
                              <span className="font-medium text-etyme-ink">{effectiveLabel(check)}</span>
                              {check.standing === 'NOT_YET_VALID' && check.validFrom ? (
                                <>
                                  <span className="text-etyme-faint">·</span>
                                  <span className="text-etyme-faint tabular-nums">
                                    starts {new Date(check.validFrom).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                                  </span>
                                </>
                              ) : check.expiresAt ? (
                                <>
                                  <span className="text-etyme-faint">·</span>
                                  <span className="text-etyme-faint tabular-nums">
                                    exp {new Date(check.expiresAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
                                  </span>
                                </>
                              ) : null}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Visas ─────────────────────────────────────────────────────────────

interface Petition {
  id: string
  person: { id: string; name: string }
  type: string
  country: string
  status: string
  word: string
  filedAt: string | null
  expiresAt: string | null
  moves: { move: string; word: string }[]
  events: { what: string; when: string; notes: string | null }[]
}

/**
 * The petitions of the people on this firm's books, each with the moves
 * open on it. A vendor's problem before anybody else's: a consultant on
 * an expiring visa is a placement about to end whatever the contract
 * says.
 *
 * ── Nobody could be filed for, at any firm ────────────────────────────
 *
 * "File a petition for" read the bench answer's `data.listings` — a key
 * `/api/bench` has never sent — coalesced `undefined` to `[]`, and drew
 * an empty dropdown. A compliance officer opening this tab saw nobody to
 * file for and concluded there was nobody, and nothing failed, because
 * an empty list is a valid-looking answer.
 *
 * The population was wrong as well as unread. A `BenchListing` is a
 * consultant consenting to be marketed, and a firm files an H-1B for
 * somebody it **employs** — no listing anywhere in that. So the picker
 * asks `askTheBooks` in `lib/document-request`, which is the payroll and
 * the listings read through one door, and which says why when it cannot
 * read a side rather than offering nobody.
 */
function VisasTab() {
  const { permissions } = useSession()
  const [rows, setRows] = useState<Petition[]>([])
  const [books, setBooks] = useState<BooksReading>({ people: [], why: null, whole: true })
  const [form, setForm] = useState<Record<string, string>>({ personId: '', type: 'H1B', country: 'US' })
  const [ask, setAsk] = useState<{ id: string; move: string; word: string; expiresAt: string; notes: string } | null>(null)
  const [said, setSaid] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const load = async () => {
    try {
      const [p, whoWeMayFileFor] = await Promise.all([
        fetch('/api/compliance/petitions').then((r) => r.json()),
        askTheBooks(),
      ])
      if (p?.error) throw new Error(p.error.message)
      setRows(p?.data?.petitions ?? [])
      setBooks(whoWeMayFileFor)
    } catch (e: any) { setErr(e.message) }
  }
  useEffect(() => { load() }, [])

  async function post(url: string, body: unknown) {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    const j = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(j?.error?.message ?? `HTTP ${res.status}`)
    return j
  }

  async function file(e: React.FormEvent) {
    e.preventDefault()
    setErr(null)
    try {
      const j = await post('/api/compliance/petitions', petitionBody(form))
      setSaid(j.data.says)
      setForm({ personId: '', type: 'H1B', country: 'US' })
      await load()
    } catch (e: any) { setErr(e.message) }
  }

  async function move(e: React.FormEvent) {
    e.preventDefault()
    if (!ask) return
    setErr(null)
    try {
      const j = await post(`/api/compliance/petitions/${ask.id}`, { move: ask.move, expiresAt: ask.expiresAt || undefined, notes: ask.notes })
      setSaid(j.data.says)
      setAsk(null)
      await load()
    } catch (e: any) { setErr(e.message) }
  }

  return (
    <div>
      {said && <p className="mb-3 text-sm text-etyme-verified">{said}</p>}
      {err && <p className="mb-3 text-sm text-etyme-attention">{err}</p>}

      <form onSubmit={file} className="mb-6 bg-etyme-surface border border-etyme-rule rounded-lg p-4 flex flex-wrap gap-3 items-end">
        <label className="flex-1 min-w-[200px]">
          <span className="block text-[10px] uppercase tracking-[0.12em] text-etyme-faint font-medium mb-1">File a petition for</span>
          <select value={form.personId} onChange={(e) => setForm({ ...form, personId: e.target.value })} required
            disabled={books.people.length === 0}
            className="w-full border border-etyme-rule rounded px-3 py-2 text-sm bg-etyme-raised disabled:opacity-50">
            <option value="">{books.people.length === 0 ? 'Nobody to file for' : 'Somebody on your books'}</option>
            {books.people.map((p) => <option key={p.personId} value={p.personId}>{p.name} · {p.because}</option>)}
          </select>
          {/* Three states, never collapsed into an empty dropdown: a
              reading that failed, a firm with nobody yet, and a list that
              is short because half of it would not read. */}
          {booksSays(books) && <span className="block mt-1 text-xs text-etyme-attention">{booksSays(books)}</span>}
        </label>
        {/* D-007 row 25: she is asked onto the bench and never chosen; a petition waits on her yes. */}
        <AddForPapers picker="PETITION" permissions={permissions ?? []} onSays={setSaid} />
        <label>
          <span className="block text-[10px] uppercase tracking-[0.12em] text-etyme-faint font-medium mb-1">Visa</span>
          <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="border border-etyme-rule rounded px-3 py-2 text-sm bg-etyme-raised">
            {['H1B', 'L1', 'TN', 'GC', 'SKILLED_WORKER'].map((t) => <option key={t} value={t}>{t.replace('_', ' ')}</option>)}
            {/* A student's CPT page is a status record, not a petition, and
                the start rule reads the employer it names and the school's
                dates (walk 7, 2026-11-08). */}
            <option value={CPT_RECORD}>F-1 student’s CPT page (I-20)</option>
          </select>
        </label>
        {form.type === CPT_RECORD && CPT_PAGE_FIELDS.map((f) => (
          <label key={f.name} className={f.type === 'text' ? 'flex-1 min-w-[200px]' : ''}>
            <span className="block text-[10px] uppercase tracking-[0.12em] text-etyme-faint font-medium mb-1">{f.label}</span>
            <input type={f.type} value={form[f.name] ?? ''} onChange={(e) => setForm({ ...form, [f.name]: e.target.value })} required
              aria-describedby={`cpt-${f.name}-hint`}
              className="w-full border border-etyme-rule rounded px-3 py-2 text-sm bg-etyme-raised" />
            <span id={`cpt-${f.name}-hint`} className="block mt-1 text-xs text-etyme-muted">{f.hint}</span>
          </label>
        ))}
        <label>
          <span className="block text-[10px] uppercase tracking-[0.12em] text-etyme-faint font-medium mb-1">Country</span>
          <input value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} className="w-20 border border-etyme-rule rounded px-3 py-2 text-sm bg-etyme-raised" />
        </label>
        <button type="submit" disabled={!form.personId} className="px-4 py-2 bg-etyme-action text-white rounded text-sm font-medium hover:opacity-90 disabled:opacity-50">{form.type === CPT_RECORD ? 'Record it' : 'File it'}</button>
      </form>

      <div className="bg-etyme-surface border border-etyme-rule rounded-lg divide-y divide-etyme-rule">
        {rows.length === 0 && <p className="p-4 text-sm text-etyme-muted">No petitions on file for anybody on your books.</p>}
        {rows.map((p) => (
          <div key={p.id} className="p-4 flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[220px]">
              <div className="text-sm text-etyme-ink">{p.person.name} <span className="text-etyme-muted">· {p.type.replace('_', ' ')} · {p.country}</span></div>
              <div className="text-xs text-etyme-faint tabular-nums mt-0.5">
                {p.word}{p.expiresAt ? ` · runs out ${new Date(p.expiresAt).toLocaleDateString()}` : ''}{p.filedAt ? ` · filed ${new Date(p.filedAt).toLocaleDateString()}` : ''}
              </div>
            </div>
            {p.moves.map((m) => (
              <button key={m.move} onClick={() => setAsk({ id: p.id, move: m.move, word: m.word, expiresAt: '', notes: '' })} className="text-xs text-etyme-action hover:underline">
                {m.word}
              </button>
            ))}
          </div>
        ))}
      </div>

      {ask && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-etyme-ink/30 p-4 md:p-8" onClick={() => setAsk(null)} role="dialog" aria-modal="true" aria-label={ask.word}>
          <form onSubmit={move} onClick={(e) => e.stopPropagation()} className="w-full max-w-md bg-etyme-surface border border-etyme-rule rounded-lg p-5 space-y-4">
            <h2 className="font-serif text-lg text-etyme-ink">{ask.word}</h2>
            {ask.move === 'APPROVED' && (
              <label className="block">
                <span className="block text-[10px] uppercase tracking-[0.12em] text-etyme-faint font-medium mb-1">Runs out on</span>
                <input type="date" value={ask.expiresAt} onChange={(e) => setAsk({ ...ask, expiresAt: e.target.value })} required className="border border-etyme-rule rounded px-3 py-2 text-sm bg-etyme-raised" />
              </label>
            )}
            <label className="block">
              <span className="block text-[10px] uppercase tracking-[0.12em] text-etyme-faint font-medium mb-1">Notes</span>
              <input value={ask.notes} onChange={(e) => setAsk({ ...ask, notes: e.target.value })} className="w-full border border-etyme-rule rounded px-3 py-2 text-sm bg-etyme-raised" placeholder="Receipt number, attorney, anything worth keeping" />
            </label>
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setAsk(null)} className="text-sm text-etyme-muted">Cancel</button>
              <button type="submit" className="px-4 py-2 bg-etyme-action text-white rounded text-sm font-medium hover:opacity-90">Record</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
