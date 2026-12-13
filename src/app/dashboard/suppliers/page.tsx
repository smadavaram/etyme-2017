'use client'

import { HelpTip } from '@/components/help-tip'
import Link from 'next/link'
import type { Route } from 'next'
import { readJson } from '@/lib/read-response'
import { addButtonSays, NO_WORK_YET_SAYS, contactShown, companyOpenHref } from '@/lib/supplier-list'
import { DataTable, type Column } from '@/components/data-table'
import { ViewToggle, FilterBar, Star, emptyWord, type View } from '@/components/network-view'
import { applyFilter, locationsOf, isRecent, type NetworkFilter } from '@/lib/network-filters'
import { useSession } from '@/components/session-provider'
import { deskEvidenceFor, deskEvidenceSays, SCREENING_OUTCOMES, type DeskEvidence } from '@/lib/attestation'
import { stageWordOf, stageAsks, stageVerb, recommendSays, linkSays, walkFor, type Walk, wantsDates, datesHelp, suppliedByWords, optionalWord, needsSignedCopy, needsEdition, editionHelp, type ChecklistItem, type EvidenceNote, type RequestState, type Stage, type Decision } from '@/lib/supplier-onboarding'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { SupplierPapersToCheck } from './papers-to-check-panel'
import { usePageSection } from '@/components/page-section'
import { PageHead, Lbl, Field, Input, SubmitButton, FormMessage, RefusedState, LoadingState, ErrorState, EmptyState } from '@/components/ui'

/**
 * Your suppliers.
 *
 * A client running contract staff already has twelve of them and an MSA
 * with each. This is the box they paste that list into — the one they
 * already email — and every firm in it becomes a supplier they can send
 * a role to today, whether or not that firm has heard of us.
 *
 * Two steps on purpose. Read first, create second: creating twelve
 * companies and then asking somebody to check them is the wrong way
 * round, and the wrong ones are hard to take back out.
 */

interface Row {
  company: string | null
  contactName: string | null
  email: string
  domain: string | null
  line: string
  needs: string[]
}

interface Pair {
  domain: string
  ok: boolean
  keep: { id: string; name: string } | null
  fold: { id: string; name: string } | null
  says: string
  moving: string[]
  button: string
}

interface Supplier {
  companyId: string
  name: string
  joined: boolean
  agreement: boolean
  /** When the agreement was signed. An unsigned record (a paste writes one) is no agreement on file. */
  signedAt?: string | null
  /** The domain it is known by, and its name with that domain beside it where another supplier shares the name. */
  domain?: string | null
  shownAs?: string
  /** The firm's own contacts there and whoever was invited; a contact may have a phone and no email. */
  contacts: { email: string | null; name: string | null; state: string }[]
  invitedAt: string | null
  where: string
  tier: string | null
  // A firm still in the pipeline, shown on the list with the desk it is on.
  pending?: { requestId: string; stageWord: string; recommendedAt: string }
  // The Network questions
  onSiteCount: number
  onSite: boolean
  lastEngagement: string | null
  favorite: boolean
  blocked: boolean
  blockedReason: string | null
  location: string | null
  /**
   * What this client's own orders require of the firm, that the firm
   * cannot be shown to hold. Named, in the words of the document.
   */
  owes: string[]
  /**
   * How many items its orders require that nothing here can evidence —
   * a document a client invented and files by hand. Counted rather than
   * reported as missing, because "we hold no record" and "they do not
   * have it" are opposite facts.
   */
  owesUnknown: number
}

interface SupplierRequest {
  id: string
  name: string
  domain: string | null
  contactName: string | null
  contactEmail: string | null
  reason: string
  skills: string[]
  state: RequestState
  stage: Stage
  stageWord: string
  /**
   * Each item, plus what became of it on the firm's compliance record —
   * null where there is nothing to say. An item a desk verified that no
   * desk in Etyme may render carries the sentence saying so, and must
   * not read as verified.
   */
  checklist: (ChecklistItem & { evidence?: EvidenceNote | null })[]
  decisions: Decision[]
  steps: { stage: Stage; word: string; status: 'done' | 'now' | 'next' | 'declined'; by: string | null; at: string | null; note: string | null }[]
  recommendedBy: string
  decidedBy: string | null
  decisionNote: string | null
  mine: boolean
  /** Approved for a firm on Etyme that has not said yes to linking: the press is offered. */
  awaitsLink?: boolean
  mayAct: boolean
  whyNot: string | null
  leadNamed: boolean
  /** A client's four roles, or a vendor's papers check of its own sub-vendor. */
  walk?: Walk
  createdAt: string
  readiness: { ok: boolean; held: number; of: number; missing: string[]; toVerify: string[]; says: string }
  link: string | null
  linkSentAt: string | null
  applied: string | null
  application: { legalName: string | null; experience: string | null; references: any[]; bank: { bankName: string; accountName: string; last4: string } | null; skills: string[] } | null
}

function when(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

const STANDING: { value: string; word: string }[] = [
  { value: 'PROBATION', word: 'On probation' },
  { value: 'APPROVED', word: 'Approved' },
  { value: 'PREFERRED', word: 'Preferred' },
]

export default function SuppliersPage() {
  // The reader's own kind decides the walk a firm it recommends takes.
  const { company } = useSession()
  const [text, setText] = useState('')

  /** A word from a short list, saved on the register row for that firm. */
  async function setStanding(companyId: string, tier: string) {
    const res = await fetch('/api/counterparties', {
      method: 'PATCH', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ otherCompanyId: companyId, relationship: 'SUPPLIER', tier }),
    })
    const j = await res.json().catch(() => ({}))
    if (!res.ok) { setError(j?.error?.message ?? 'That could not be saved.'); return }
    setSuppliers((cur) => cur.map((x) => (x.companyId === companyId ? { ...x, tier: tier || null } : x)))
  }
  const [rows, setRows] = useState<Row[] | null>(null)
  const [readSummary, setReadSummary] = useState('')
  const [skipped, setSkipped] = useState<string[]>([])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [pairs, setPairs] = useState<Pair[]>([])
  const [mayJoin, setMayJoin] = useState(false)
  const [mayNotJoinSays, setMayNotJoinSays] = useState('')
  const [listSummary, setListSummary] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The door's own sentence when it refused this reader, drawn alone
  // (sign-up walk, round four, problem 3).
  const [refused, setRefused] = useState<string | null>(null)
  // Whether the list's first read has answered, so "Who you buy from" says
  // it is opening rather than drawing an empty list that is not empty.
  const [readOnce, setReadOnce] = useState(false)
  // The section this page sits under on the reader's own menu: Supply for
  // a program office, Network for a client (round four, problem 15).
  const section = usePageSection('/dashboard/suppliers')
  const [done, setDone] = useState<string | null>(null)
  /** The paste's own answer, drawn under the paste box, and the companies to set the kind of. */
  const [pasteSaid, setPasteSaid] = useState<{ tone: 'ok' | 'error'; says: string; setKind: { name: string; companyId: string | null }[] } | null>(null)
  /**
   * What a desk is told when its click recorded nothing.
   *
   * Apart from `done`, which is drawn in the verified color: "nothing
   * went on the compliance record" read in green is the same silence
   * one shade quieter.
   */
  const [told, setTold] = useState<string | null>(null)
  /**
   * Pasted rows that are firms on Etyme and do not work with this company
   * yet. Nothing was written for them; each carries the route's sentence
   * and the ask to link, with only what was typed (review, 2026-11-13).
   */
  const [linkAsks, setLinkAsks] = useState<{ name: string; domain: string | null; email: string; says: string; answer?: string; failed?: boolean; requestId?: string }[]>([])
  const [requests, setRequests] = useState<SupplierRequest[]>([])
  const [mayRecommend, setMayRecommend] = useState(false)
  const [mayDecide, setMayDecide] = useState(false)
  const [recommending, setRecommending] = useState(false)
  const [rec, setRec] = useState({ name: '', contactName: '', contactEmail: '', reason: '', skills: '' })
  const [noteFor, setNoteFor] = useState<string | null>(null)
  const [noteText, setNoteText] = useState('')
  /**
   * The two dates on the certificate this desk is about to call verified.
   *
   * Asked here rather than assumed, because a verdict with no dates
   * cannot become a `Verification` and the compliance page would go on
   * saying the firm has no cover — which is the crack this desk's yes is
   * supposed to close. Prefilled with whatever the firm typed off its
   * own certificate; the desk corrects it against the document in front
   * of them.
   */
  const [datesFor, setDatesFor] = useState<string | null>(null)
  const [dateForm, setDateForm] = useState({ validFrom: '', validUntil: '' })
  /**
   * The edition of a reissued form, asked at the moment the desk verifies
   * it — the W-9's revision date is printed on the form in front of them.
   */
  const [editionFor, setEditionFor] = useState<string | null>(null)
  const [editionText, setEditionText] = useState('')
  // What stands behind "on file" for somebody else's result: a vendor
  // screening, a D&B report, a reference check (lib/attestation).
  const [evidenceFor, setEvidenceFor] = useState<string | null>(null)
  const [evidenceForm, setEvidenceForm] = useState<DeskEvidence>({})
  const [view, setView] = useState<View>('feed')
  const [filter, setFilter] = useState<NetworkFilter>('ALL')
  const [place, setPlace] = useState<string | null>(null)
  const [now] = useState(() => new Date())

  // The star: a firm this client would send the next role to first.
  async function star(s: Supplier) {
    const on = !s.favorite
    setSuppliers((cur) => cur.map((x) => (x.companyId === s.companyId ? { ...x, favorite: on } : x)))
    try {
      await readJson(await fetch('/api/favorites', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ targetType: 'COMPANY', targetId: s.companyId, on }),
      }))
    } catch (err: any) {
      setSuppliers((cur) => cur.map((x) => (x.companyId === s.companyId ? { ...x, favorite: !on } : x)))
      setError(err.message)
    }
  }

  // A firm in the pipeline is on the list too, marked Pending with the
  // desk it is on — so "do we have them?" has one answer, not two.
  const listed = useMemo<Supplier[]>(() => [
    ...suppliers,
    ...requests.filter((r) => r.state === 'RECOMMENDED' || r.state === 'IN_REVIEW').map((r) => ({
      companyId: `pending-${r.id}`, name: r.name, joined: false, agreement: false,
      contacts: r.contactEmail ? [{ email: r.contactEmail, name: r.contactName, state: 'PENDING' }] : [],
      invitedAt: null, where: `Pending · ${r.stageWord}. Recommended by ${r.recommendedBy}.`, tier: null,
      pending: { requestId: r.id, stageWord: r.stageWord, recommendedAt: r.createdAt },
      // A pending firm has no engagement yet: its date is the day it was recommended.
      onSiteCount: 0, onSite: false, lastEngagement: null, favorite: false, blocked: false, blockedReason: null, location: null,
      // A firm still walking the desks owes its paperwork to the
      // checklist, item by item, on the card below — not to this column,
      // which would say the same thing twice in weaker words.
      owes: [], owesUnknown: 0,
    })),
  ], [suppliers, requests])
  const places = useMemo(() => locationsOf(listed), [listed])
  const shown = useMemo(() => applyFilter(listed, filter, place, now), [listed, filter, place, now])
  const counts = useMemo(() => ({
    ALL: listed.filter((r) => !r.blocked).length,
    ON_SITE: listed.filter((r) => r.onSite && !r.blocked).length,
    RECENT: listed.filter((r) => isRecent(r.lastEngagement, now) && !r.blocked).length,
    FAVORITES: listed.filter((r) => r.favorite && !r.blocked).length,
    PENDING: listed.filter((r) => !!r.pending).length,
    BLOCKED: listed.filter((r) => r.blocked).length,
  }), [listed, now])

  const loadRequests = useCallback(async () => {
    try {
      const body = await readJson(await fetch('/api/supplier-requests'))
      setRequests(body.data.requests)
      // A firm approved and not linked yet keeps its press after a reload.
      const waiting = (body.data.requests as SupplierRequest[]).filter((r) => r.awaitsLink)
      if (waiting.length > 0) {
        setLinkAsks((all) => [
          ...all.filter((a) => !a.requestId || !waiting.some((r) => r.id === a.requestId)),
          ...waiting.map((r) => all.find((a) => a.requestId === r.id) ?? {
            name: r.name, domain: null, email: '', requestId: r.id,
            says: 'Approved. It is on Etyme already and becomes your supplier once it says yes to linking with you.',
          }),
        ])
      }
      setMayRecommend(body.data.mayRecommend)
      setMayDecide(body.data.mayDecide)
    } catch (err: any) {
      setError(err.message)
    }
  }, [])

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/suppliers')
      if (res.status === 403) {
        const said = await res.json().catch(() => ({}))
        setRefused(said.error?.message ?? 'Suppliers are not part of your seat. Ask your company\'s owner if you need them.')
        return
      }
      const body = await readJson(res)
      setSuppliers(body.data.suppliers)
      setListSummary(body.data.summary)
      loadRequests()

      // The same firm listed twice. Two clients each list Tecwyn and
      // neither knows the other did — a real state, and one somebody has
      // to be able to fix.
      const dup = await fetch('/api/suppliers/join').then((r) => r.json()).catch(() => null)
      setPairs(dup?.data?.pairs ?? [])
      setMayJoin(dup?.data?.mayJoin === true)
      setMayNotJoinSays(dup?.data?.mayNotJoinSays ?? '')
    } catch (err: any) {
      setError(err.message)
    } finally {
      setReadOnce(true)
    }
  }, [loadRequests])

  useEffect(() => { load() }, [load])

  // ── Recommend, mark, approve, decline ─────────────────────────────
  async function recommend() {
    setBusy(true); setError(null); setDone(null)
    try {
      const body = await readJson(await fetch('/api/supplier-requests', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(rec),
      }))
      setDone(body.data.says)
      setRec({ name: '', contactName: '', contactEmail: '', reason: '', skills: '' })
      setRecommending(false)
      loadRequests()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function act(id: string, payload: Record<string, unknown>) {
    setBusy(true); setError(null); setDone(null); setTold(null)
    try {
      const body = await readJson(await fetch(`/api/supplier-requests/${id}`, {
        method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
      }))
      // A mark speaks through the checklist itself; only a decision gets a banner.
      if (body.data.says && payload.action !== 'mark') setDone(body.data.says)
      // An approval for a firm already on Etyme sends it nothing; the
      // press to ask it to link is offered here, and only the press asks.
      if (payload.action === 'approve' && body.data.askToLink) {
        const a = body.data.askToLink as { requestId: string; name: string }
        setLinkAsks((all) => [...all.filter((x) => x.requestId !== a.requestId), {
          name: a.name, domain: null, email: '', requestId: a.requestId,
          says: 'Approved. It is on Etyme already and becomes your supplier once it says yes to linking with you.',
        }])
      }
      // Except a mark that recorded nothing. The item keeps the desk's
      // note and the firm's file, and the desk is told out loud that no
      // compliance record came of it and whose verdict it would take —
      // a tick going green over a gate that refused is how a desk ends
      // up believing it verified something.
      if (payload.action === 'mark' && body.data.recorded && body.data.recorded.onRecord === false) {
        setTold(body.data.recorded.says)
      }
      setNoteFor(null); setNoteText('')
      setDatesFor(null); setDateForm({ validFrom: '', validUntil: '' })
      setEditionFor(null); setEditionText('')
      setEvidenceFor(null); setEvidenceForm({})
      await loadRequests()
      if (payload.action === 'approve') load()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  /** The desk attaches the signed copy of an agreement it papers itself. */
  async function attach(id: string, key: string, file: File) {
    setBusy(true); setError(null); setDone(null); setTold(null)
    try {
      const form = new FormData()
      form.append('key', key)
      form.append('file', file)
      const body = await readJson(await fetch(`/api/supplier-requests/${id}/file`, { method: 'POST', body: form }))
      setTold(body.data.says)
      await loadRequests()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function read() {
    setBusy(true)
    setError(null)
    setDone(null)
    try {
      const res = await fetch('/api/suppliers/read', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text }),
      })
      const body = await readJson(res)
      setRows(body.data.rows)
      setReadSummary(body.data.summary)
      setSkipped(body.data.skipped)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function add() {
    if (!rows) return
    setBusy(true)
    setError(null)
    setPasteSaid(null)
    setLinkAsks([])
    try {
      const res = await fetch('/api/suppliers', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ rows }),
      })
      // A paste where every row was refused answers 409 with the rows it
      // refused, so the body is read here rather than thrown away.
      const body = await res.json().catch(() => null)
      const refusedRows: any[] = body?.data?.refused ?? body?.error?.refused ?? []
      setLinkAsks(
        refusedRows
          .filter((r) => r?.askToLink)
          .map((r) => ({ name: String(r.askToLink.name), domain: r.askToLink.domain ?? null, email: String(r.email ?? ''), says: String(r.says) })),
      )
      // Each company nobody classified, once, with its id where it is on
      // this firm's own Companies list, so the link opens that one company.
      const setKind = [...new Map(
        refusedRows
          .filter((r) => r?.code === 'NOT_CLASSIFIED')
          .map((r) => [String(r.name), { name: String(r.name), companyId: r.onYourList && r.companyId ? String(r.companyId) : null }] as const)
      ).values()]
      if (!res.ok) {
        const others = refusedRows.filter((r) => !r?.askToLink)
        if (others.length > 0 || refusedRows.length === 0) {
          setPasteSaid({ tone: 'error', says: body?.error?.message ?? 'The list was not added. Try again in a minute.', setKind })
        }
        if (refusedRows.length > 0) { setRows(null); setText('') }
        return
      }
      setPasteSaid({ tone: 'ok', says: body.data.summary, setKind })
      setRows(null)
      setText('')
      load()
    } catch (err: any) {
      setPasteSaid({ tone: 'error', says: err.message, setKind: [] })
    } finally {
      setBusy(false)
    }
  }

  /** Ask a firm already on Etyme to link as a supplier: the ask Companies makes, with what was typed. */
  async function askToLink(i: number) {
    const ask = linkAsks[i]
    if (!ask) return
    setBusy(true)
    try {
      const res = ask.requestId
        ? await fetch(`/api/supplier-requests/${ask.requestId}`, {
            method: 'PATCH', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'ask_to_link' }),
          })
        : await fetch('/api/trade-links', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: ask.name, domain: ask.domain, relationship: 'SUPPLIER' }),
          })
      const body = await res.json().catch(() => ({}) as any)
      const answer = res.ok
        ? body.data?.says ?? 'Asked. Nothing is on either list until they say yes.'
        : body.error?.message ?? 'The ask could not be sent. Try again in a minute.'
      setLinkAsks((all) => all.map((a, j) => (j === i ? { ...a, answer, failed: !res.ok } : a)))
    } catch {
      setLinkAsks((all) => all.map((a, j) => (j === i ? { ...a, answer: 'Network error. Please try again.', failed: true } : a)))
    } finally {
      setBusy(false)
    }
  }

  async function join(keepId: string, foldId: string) {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/suppliers/join', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ keepId, foldId }),
      })
      const body = await readJson(res)
      setDone(body.data.says)
      load()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  function edit(i: number, field: 'company' | 'contactName', value: string) {
    if (!rows) return
    const next = [...rows]
    next[i] = {
      ...next[i],
      [field]: value || null,
      needs: field === 'company' && value ? [] : next[i].needs,
    }
    setRows(next)
  }

  const needFirm = rows?.filter((r) => !r.company).length ?? 0

  /** A signed agreement on file. The unsigned record a paste writes is not one (record 60). */
  const signed = (s: Supplier): boolean => s.agreement && !!s.signedAt
  /** The name as the list shows it: with its domain where another supplier shares it. */
  const named = (s: Supplier): string => s.shownAs ?? s.name
  /** Who the firm knows there: her name first, with her address beside it (`contactShown`). */
  const contactLine = (s: Supplier): string =>
    s.contacts.map((c) => contactShown(c)).filter(Boolean).join(' · ') || 'No contact on file'

  /**
   * What "no agreement" means to the person reading it.
   *
   * Sharper where somebody is on site: a contractor working at your
   * building under a purchase order and nothing else is the exposure the
   * whole record exists to show, and "No agreement" on its own reads as
   * a missing field rather than as a risk.
   */
  const noAgreement = (s: Supplier): string =>
    s.onSiteCount > 0
      ? `${s.onSiteCount} ${s.onSiteCount === 1 ? 'person is' : 'people are'} on site through ` +
        `${s.name} with no agreement on file — a purchase order and nothing behind it. ` +
        'Get one signed.'
      : `No agreement with ${s.name} on file. One is signed before the first person starts.`

  /**
   * What the firm owes on this client's own orders, in the words of the
   * documents.
   *
   * The register used to say one thing — "No agreement" — and a client
   * whose purchase orders require a certificate of insurance and a
   * certificate of good standing learned about the gap when somebody was
   * due to start. The sentence names the documents, so the crack is read
   * before the start rather than at it.
   */
  const owesSays = (s: Supplier): string | null => {
    if (s.owes.length === 0) return null
    const list = s.owes.length === 1 ? s.owes[0] : `${s.owes.slice(0, -1).join(', ')} and ${s.owes[s.owes.length - 1]}`
    const who = s.onSiteCount > 0
      ? `${s.onSiteCount} ${s.onSiteCount === 1 ? 'person is' : 'people are'} on site through ${s.name}, and your orders`
      : 'Your orders'
    return `${who} require ${list} of ${s.name} — not on file here. Ask for ${s.owes.length === 1 ? 'it' : 'them'}.`
  }

  const standingSelect = (s: Supplier) => (
    <select
      aria-label={`Standing of ${s.name}`}
      value={s.tier ?? ''}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setStanding(s.companyId, e.target.value)}
      className="border border-etyme-rule rounded px-2 py-1 text-[12px] bg-etyme-raised"
    >
      <option value="">{signed(s) ? 'Approved by agreement' : 'Not rated'}</option>
      {STANDING.map((o) => <option key={o.value} value={o.value}>{o.word}</option>)}
    </select>
  )

  const columns: Column<Supplier>[] = [
    {
      key: 'name', label: 'Supplier',
      render: (s) => (
        <div>
          <p className="text-etyme-ink">{named(s)}</p>
          <p className="text-[11px] text-etyme-faint">{contactLine(s)}</p>
        </div>
      ),
    },
    { key: 'tier', label: 'Standing', render: (s) => (s.pending ? <span className="text-[12px] text-etyme-faint">—</span> : standingSelect(s)), sortValue: (s) => s.tier ?? '' },
    { key: 'onSiteCount', label: 'On site', align: 'right', render: (s) => <span className="tabular-nums">{s.onSiteCount}</span> },
    { key: 'lastEngagement', label: 'Last engagement', render: (s) => <span className="tabular-nums text-etyme-muted">{s.pending ? `Recommended ${when(s.pending.recommendedAt)}` : s.lastEngagement ? when(s.lastEngagement) : 'None yet'}</span>, sortValue: (s) => s.lastEngagement ?? s.pending?.recommendedAt ?? '', hideOnMobile: true },
    { key: 'location', label: 'Location', render: (s) => <span className="text-etyme-muted">{s.location ?? '—'}</span>, hideOnMobile: true },
    {
      key: 'owes', label: 'Owes on your orders',
      render: (s) => (s.pending ? <span className="text-[12px] text-etyme-faint">—</span>
        : s.owes.length === 0 ? <span className="text-[12px] text-etyme-muted">Nothing outstanding</span>
        : <span className="chip chip--attention" title={owesSays(s) ?? ''}>{s.owes.join(', ')}</span>),
      sortValue: (s) => s.owes.length,
    },
    {
      key: 'agreement', label: 'Agreement',
      render: (s) => (s.pending ? <span className="text-[12px] text-etyme-faint">—</span>
        : signed(s) ? <span className="text-[12px] text-etyme-muted">On file</span>
        : <span className="chip chip--attention" title={noAgreement(s)}>No agreement</span>),
      sortValue: (s) => (signed(s) ? 1 : 0),
    },
    { key: 'joined', label: 'Here', render: (s) => <span className={`chip ${s.pending ? 'chip--attention' : s.joined ? 'chip--verified' : 'chip--passive'}`}>{s.pending ? `Pending · ${s.pending.stageWord}` : s.joined ? 'Signed in' : 'Listed'}</span>, sortValue: (s) => (s.pending ? -1 : s.joined ? 1 : 0) },
    {
      key: 'favorite', label: 'First call', align: 'center', sortValue: (s) => (s.favorite ? 1 : 0),
      render: (s) => (s.pending ? null : <Star on={s.favorite} onClick={(e) => { e.stopPropagation(); star(s) }} name={s.name} />),
    },
  ]

  if (refused) {
    return <RefusedState says={refused} />
  }

  return (
    <div className="mx-auto max-w-[980px] space-y-6 px-4 py-6">
      <PageHead
        eyebrow={section}
        title="Suppliers"
        subtitle={<>
          Who you buy from, and where each stands. A firm becomes a supplier when your lead, Procurement, HR and
          Finance have each said yes — anybody who raises a job request can recommend one.
        </>}
        actions={mayRecommend && !recommending ? (
          <button onClick={() => setRecommending(true)} className="btn-primary">
            Recommend a supplier
          </button>
        ) : undefined}
      />

      {/* The supplier records its insurance; Procurement checks it here (hire-to-pay walk, D1). */}
      <SupplierPapersToCheck companyId={company?.id ?? null} />

      {/* ── Recommend one ───────────────────────────────────────────── */}
      {recommending && (
        <section className="panel space-y-3">
          <Lbl>Recommend a supplier</Lbl>
          <p className="text-[13px] text-etyme-muted">
            {recommendSays(walkFor(company?.kind))}
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Firm">
              <Input value={rec.name} onChange={(e) => setRec({ ...rec, name: e.target.value })} placeholder="Firm" />
            </Field>
            <Field label="Contact email (optional)">
              <Input type="email" value={rec.contactEmail} onChange={(e) => setRec({ ...rec, contactEmail: e.target.value })} placeholder="Contact email (optional)" />
            </Field>
            <Field label="Contact name (optional)">
              <Input value={rec.contactName} onChange={(e) => setRec({ ...rec, contactName: e.target.value })} placeholder="Contact name (optional)" />
            </Field>
            <Field label="What they supply" help="Jobs and skills. HR reads this.">
              <Input value={rec.skills} onChange={(e) => setRec({ ...rec, skills: e.target.value })} placeholder="What they supply — jobs, skills (HR reads this)" />
            </Field>
            <Field label="Why" className="sm:col-span-2">
              <Input value={rec.reason} onChange={(e) => setRec({ ...rec, reason: e.target.value })} placeholder="Why — who they placed for you, what they are good at" />
            </Field>
          </div>
          <div className="flex items-center gap-3">
            <SubmitButton type="button" onClick={recommend} pending={busy} pendingLabel="Sending…" disabled={!rec.name.trim() || !rec.reason.trim()}>
              Recommend
            </SubmitButton>
            <button onClick={() => setRecommending(false)} className="text-[12px] text-etyme-muted hover:underline">Not now</button>
          </div>
        </section>
      )}

      {/* ── In the pipeline ─────────────────────────────────────────── */}
      {requests.some((r) => r.state === 'RECOMMENDED' || r.state === 'IN_REVIEW') && (
        <section className="space-y-3">
          <Lbl>In the pipeline</Lbl>
          {requests.filter((r) => r.state === 'RECOMMENDED' || r.state === 'IN_REVIEW').map((r) => (
            <article key={r.id} className="panel space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <div>
                  <p className="text-[15px] font-semibold text-etyme-ink">{r.name}</p>
                  <p className="text-[12px] text-etyme-faint">
                    Recommended by {r.recommendedBy} {when(r.createdAt)}{r.contactEmail ? ` · ${r.contactEmail}` : ''}
                    {r.skills.length > 0 && ` · supplies ${r.skills.join(', ')}`}
                  </p>
                </div>
                <span className="chip chip--passive">Pending · {r.stageWord}</span>
              </div>
              <p className="text-[13px] text-etyme-muted">“{r.reason}”</p>

              {/* The walk */}
              <ol className="flex flex-wrap gap-2">
                {r.steps.map((s) => (
                  <li key={s.stage} className={`rounded-full border px-3 py-1 text-[12px] ${
                    s.status === 'done' ? 'border-etyme-verified/40 bg-etyme-verified/10 text-etyme-verified'
                    : s.status === 'now' ? 'border-etyme-ink bg-etyme-ink text-white'
                    : s.status === 'declined' ? 'border-etyme-attention bg-etyme-attention/10 text-etyme-attention'
                    : 'border-etyme-rule text-etyme-faint'}`}
                    title={s.by ? `${s.by}${s.note ? `: ${s.note}` : ''}` : undefined}>
                    {s.status === 'done' ? '✓ ' : ''}{s.word}{s.by && s.status === 'done' ? ` · ${s.by.split(' ')[0]}` : ''}
                  </li>
                ))}
              </ol>
              {r.decisions.length > 0 && (
                <ul className="space-y-0.5">
                  {r.decisions.map((d, i) => (
                    <li key={i} className="text-[12px] text-etyme-muted">{d.byName} ({stageWordOf(d.stage, r.leadNamed, r.walk)}) {d.outcome === 'APPROVED' ? 'said yes' : 'declined'}{d.note ? `: ${d.note.replace(/\.$/, '')}` : ''}.</li>
                  ))}
                </ul>
              )}

              {/* What this desk is asked, and what it can see */}
              {r.stage !== 'DONE' && <p className="text-[13px] text-etyme-ink">{stageAsks(r.stage, r.walk)}</p>}

              {(r.stage === 'LEAD' || r.stage === 'PROCUREMENT') && (
                <div className="rounded-lg border border-etyme-rule bg-etyme-surface px-3 py-2 text-[12.5px]">
                  <p className="text-etyme-muted">What they supply, in the recommender’s words: <span className="text-etyme-ink">{r.skills.length ? r.skills.join(', ') : 'not said'}</span></p>
                  {r.application?.skills?.length ? <p className="text-etyme-muted">In their own words: <span className="text-etyme-ink">{r.application.skills.join(', ')}</span></p> : null}
                </div>
              )}

              {(r.stage === 'PROCUREMENT' || r.stage === 'HR' || r.stage === 'FINANCE') && (
                <>
                  <div className="flex flex-wrap items-center gap-3 text-[12px] text-etyme-muted">
                    <span>
                      {linkSays(r, (iso) => when(iso))}
                    </span>
                    {r.contactEmail && r.mayAct && (
                      <button onClick={() => act(r.id, { action: 'resend' })} disabled={busy} className="rounded border border-etyme-rule px-2 py-0.5 text-[11px] hover:border-etyme-action">Send the link again</button>
                    )}
                    {r.link && <a href={r.link} target="_blank" rel="noreferrer" className="inline-flex min-h-[24px] items-center text-[11px] text-etyme-action hover:underline">Open their page</a>}
                  </div>
                  {r.application && (
                    <div className="grid grid-cols-1 gap-2 rounded-lg border border-etyme-rule bg-etyme-surface px-3 py-2 text-[12.5px] sm:grid-cols-2">
                      <p><span className="text-etyme-faint">Legal name</span> <span className="text-etyme-ink">{r.application.legalName ?? '—'}</span></p>
                      {r.stage === 'FINANCE' && <p><span className="text-etyme-faint">Bank</span> <span className="text-etyme-ink">{r.application.bank ? `${r.application.bank.bankName} · ${r.application.bank.accountName} · ····${r.application.bank.last4}` : '—'}</span></p>}
                      {r.stage === 'PROCUREMENT' && <p className="sm:col-span-2"><span className="text-etyme-faint">Experience</span> <span className="text-etyme-ink">{r.application.experience ?? '—'}</span></p>}
                      {r.stage === 'PROCUREMENT' && <p className="sm:col-span-2"><span className="text-etyme-faint">References</span> <span className="text-etyme-ink">{(r.application.references ?? []).map((x: any) => `${x.name}, ${x.company}`).join(' · ') || '—'}</span></p>}
                    </div>
                  )}
                  <p className="text-[11px] uppercase tracking-[0.12em] text-etyme-faint">{stageWordOf(r.stage, r.leadNamed, r.walk)} verifies</p>
                  <ul className="divide-y divide-etyme-rule rounded-lg border border-etyme-rule bg-etyme-surface">
                    {r.checklist.filter((item) => item.desk === r.stage).map((item) => {
                      // An item this desk marked verified that no desk in
                      // Etyme may render. It is still on the checklist as
                      // the desk's own note, with the file the firm sent —
                      // the honest record of what the firm sent — and it
                      // may not read as verified, because nothing went on
                      // the compliance record.
                      const nothingRecorded = !!item.evidence && !item.evidence.onRecord
                      return (
                      <li key={item.key} className="flex flex-wrap items-center gap-2 px-3 py-2 text-[12.5px]">
                        <span className={`w-5 text-center ${nothingRecorded ? 'text-etyme-attention' : item.state === 'HELD' ? 'text-etyme-verified' : item.state === 'PROVIDED' ? 'text-etyme-action' : item.state === 'WAIVED' ? 'text-etyme-attention' : 'text-etyme-faint'}`}>
                          {nothingRecorded ? '!' : item.state === 'HELD' ? '✓' : item.state === 'PROVIDED' ? '•' : item.state === 'WAIVED' ? '~' : '○'}
                        </span>
                        <span className={`flex-1 min-w-[200px] ${item.state === 'MISSING' ? 'text-etyme-ink' : 'text-etyme-muted'}`}>
                          {item.label}
                          {optionalWord(item) && <span className="text-etyme-faint"> · {optionalWord(item)}</span>}
                          <span className="text-etyme-faint"> · {suppliedByWords(item)}</span>
                          {item.fileName && (item.fileUrl
                            ? <> — <a href={item.fileUrl} target="_blank" rel="noreferrer" className="text-etyme-action underline">{item.fileName}</a></>
                            : <span className="text-etyme-faint"> — {item.fileName}</span>)}
                          {item.state === 'PROVIDED' && <span className="text-etyme-action"> · received, verify</span>}
                          {item.edition && <span className="text-etyme-faint"> · edition {item.edition}</span>}
                          {item.note && <span className="text-etyme-faint"> — {item.note}</span>}
                          {/* Whose order asked for it, where it is not
                              one of the eleven every firm is asked for. */}
                          {item.says && <span className="block text-[11px] text-etyme-faint">{item.says}</span>}
                          {/* What became of it on the compliance record.
                              Said in the door's own words, which name the
                              party whose verdict it is — so the desk
                              leaves with somebody to ask. */}
                          {nothingRecorded && (
                            <span className="text-etyme-attention"> · your note, not a compliance record</span>
                          )}
                          {item.evidence && (
                            <span className={`block text-[11px] ${nothingRecorded ? 'text-etyme-attention' : 'text-etyme-faint'}`}>
                              {item.evidence.says}
                            </span>
                          )}
                          {/* What stands behind it, once on file: the provider's result, the report, who was spoken to. */}
                          {item.state === 'HELD' && item.deskEvidence && deskEvidenceSays(item.key, item.deskEvidence) && (
                            <span className="block text-[11px] text-etyme-faint">{deskEvidenceSays(item.key, item.deskEvidence)}</span>
                          )}
                        </span>
                        {r.mayAct && (item.state === 'MISSING' || item.state === 'PROVIDED') && (
                          <span className="flex gap-1">
                            {/* An agreement is on file only with the copy
                                both firms signed. Until one is attached the
                                desk is offered the file, not the tick. */}
                            {needsSignedCopy(item) && !item.fileUrl ? (
                              <label className="cursor-pointer rounded border border-etyme-rule px-2 py-0.5 text-[11px] text-etyme-ink hover:border-etyme-action">
                                Attach signed copy
                                <input
                                  type="file"
                                  className="sr-only"
                                  aria-label={`Signed copy of ${item.label}`}
                                  disabled={busy}
                                  onChange={(e) => { const f = e.target.files?.[0]; if (f) attach(r.id, item.key, f); e.target.value = '' }}
                                />
                              </label>
                            ) : (
                            <>
                            {/* A D&B report is on file as the report itself: attach it. */}
                            {deskEvidenceFor(item.key)?.fields.some((f) => f.name === 'fileUrl') && (
                              <label className="cursor-pointer rounded border border-etyme-rule px-2 py-0.5 text-[11px] text-etyme-ink hover:border-etyme-action">
                                {item.fileUrl ? 'Replace the report' : 'Attach the report'}
                                <input
                                  type="file"
                                  className="sr-only"
                                  aria-label={`${item.label} file`}
                                  disabled={busy}
                                  onChange={(e) => { const f = e.target.files?.[0]; if (f) attach(r.id, item.key, f); e.target.value = '' }}
                                />
                              </label>
                            )}
                            <button
                              onClick={() =>
                                deskEvidenceFor(item.key)
                                  ? (setEvidenceFor(`${r.id}:${item.key}`), setEvidenceForm({ ...(item.deskEvidence ?? {}) }))
                                  : wantsDates(item)
                                  ? (setDatesFor(`${r.id}:${item.key}`),
                                     setDateForm({
                                       validFrom: item.validFrom ? item.validFrom.slice(0, 10) : '',
                                       validUntil: item.validUntil ? item.validUntil.slice(0, 10) : '',
                                     }))
                                  : needsEdition(item)
                                    ? (setEditionFor(`${r.id}:${item.key}`), setEditionText(item.edition ?? ''))
                                    : act(r.id, { action: 'mark', key: item.key, state: 'HELD' })
                              }
                              disabled={busy}
                              className="rounded border border-etyme-rule px-2 py-0.5 text-[11px] text-etyme-ink hover:border-etyme-action">{item.state === 'PROVIDED' ? 'Verified' : 'On file'}</button>
                            </>
                            )}
                            <button onClick={() => { setNoteFor(`${r.id}:${item.key}`); setNoteText('') }} disabled={busy}
                              className="rounded border border-etyme-rule px-2 py-0.5 text-[11px] text-etyme-muted hover:border-etyme-action">Waive…</button>
                          </span>
                        )}
                        {r.mayAct && (item.state === 'HELD' || item.state === 'WAIVED') && (
                          <button onClick={() => act(r.id, { action: 'mark', key: item.key, state: 'MISSING' })} disabled={busy}
                            className="text-[11px] text-etyme-faint hover:underline">undo</button>
                        )}
                        {/* The two dates, at the one moment somebody has the
                            certificate open in front of them. What this desk
                            types here is what the compliance record carries,
                            and what the nightly watch chases before it runs
                            out — a row filed with no expiry passes every
                            check until the day somebody audits it. */}
                        {datesFor === `${r.id}:${item.key}` && (
                          <form
                            className="flex w-full flex-wrap items-center gap-2 pl-7"
                            onSubmit={(e) => {
                              e.preventDefault()
                              act(r.id, { action: 'mark', key: item.key, state: 'HELD', validFrom: dateForm.validFrom, validUntil: dateForm.validUntil })
                            }}
                          >
                            <span className="w-full text-[11px] text-etyme-faint">
                              {datesHelp(item.key)}
                            </span>
                            <label className="flex items-center gap-1 text-[12px] text-etyme-muted">
                              Starts
                              <input autoFocus type="date" value={dateForm.validFrom}
                                onChange={(e) => setDateForm((f) => ({ ...f, validFrom: e.target.value }))}
                                aria-label={`${item.label} starts`}
                                className="rounded border border-etyme-rule px-2 py-1 text-[12px]" />
                            </label>
                            <label className="flex items-center gap-1 text-[12px] text-etyme-muted">
                              Runs out
                              <input type="date" value={dateForm.validUntil}
                                onChange={(e) => setDateForm((f) => ({ ...f, validUntil: e.target.value }))}
                                aria-label={`${item.label} runs out`}
                                className="rounded border border-etyme-rule px-2 py-1 text-[12px]" />
                            </label>
                            <button type="submit" disabled={!dateForm.validFrom || !dateForm.validUntil || busy}
                              className="rounded bg-etyme-action px-2 py-1 text-[11px] text-white disabled:opacity-40">Verified</button>
                            <button type="button" onClick={() => setDatesFor(null)} className="text-[11px] text-etyme-muted">Not now</button>
                          </form>
                        )}
                        {/* The edition printed on a reissued form, read off
                            the copy in front of the desk. An old edition is
                            the finding in an audit. */}
                        {editionFor === `${r.id}:${item.key}` && (
                          <form
                            className="flex w-full flex-wrap items-center gap-2 pl-7"
                            onSubmit={(e) => { e.preventDefault(); act(r.id, { action: 'mark', key: item.key, state: 'HELD', edition: editionText }) }}
                          >
                            <span className="w-full text-[11px] text-etyme-faint">{editionHelp(item)}</span>
                            <input autoFocus value={editionText} onChange={(e) => setEditionText(e.target.value)}
                              placeholder="Rev. March 2024" aria-label={`Edition of ${item.label}`}
                              className="min-w-[180px] rounded border border-etyme-rule px-2 py-1 text-[12px]" />
                            <button type="submit" disabled={!editionText.trim() || busy}
                              className="rounded bg-etyme-action px-2 py-1 text-[11px] text-white disabled:opacity-40">Verified</button>
                            <button type="button" onClick={() => setEditionFor(null)} className="text-[11px] text-etyme-muted">Not now</button>
                          </form>
                        )}
                        {/* The fields "on file" needs for this item, beside it:
                            never a tick with nothing behind it. */}
                        {evidenceFor === `${r.id}:${item.key}` && deskEvidenceFor(item.key) && (
                          <form
                            className="flex w-full flex-wrap items-end gap-2 pl-7"
                            onSubmit={(e) => { e.preventDefault(); act(r.id, { action: 'mark', key: item.key, state: 'HELD', evidence: evidenceForm }) }}
                          >
                            <span className="w-full text-[11px] text-etyme-faint">{deskEvidenceFor(item.key)!.says}</span>
                            {deskEvidenceFor(item.key)!.fields.filter((f) => f.name !== 'fileUrl').map((f) => (
                              <label key={f.name} className="flex flex-col gap-0.5 text-[11px] text-etyme-muted" title={f.help}>
                                {f.label}
                                {f.name === 'outcome' ? (
                                  <select value={evidenceForm.outcome ?? ''} onChange={(e) => setEvidenceForm((v) => ({ ...v, outcome: e.target.value }))}
                                    className="rounded border border-etyme-rule px-2 py-1 text-[12px]">
                                    <option value="">—</option>
                                    {SCREENING_OUTCOMES.map((o) => <option key={o} value={o}>{o === 'CLEAR' ? 'Clear' : o === 'CONDITIONAL' ? 'Clear with conditions' : o === 'FLAGGED' ? 'Flagged' : 'Not clear'}</option>)}
                                  </select>
                                ) : (
                                  <input type={f.name === 'on' ? 'date' : 'text'} value={(evidenceForm[f.name] as string | null | undefined) ?? ''}
                                    onChange={(e) => setEvidenceForm((v) => ({ ...v, [f.name]: e.target.value }))}
                                    className="rounded border border-etyme-rule px-2 py-1 text-[12px]" />
                                )}
                              </label>
                            ))}
                            <button type="submit" disabled={busy} className="rounded bg-etyme-action px-2 py-1 text-[11px] text-white disabled:opacity-40">On file</button>
                            <button type="button" onClick={() => setEvidenceFor(null)} className="text-[11px] text-etyme-muted">Not now</button>
                          </form>
                        )}
                        {noteFor === `${r.id}:${item.key}` && (
                          <form className="flex w-full flex-wrap gap-2 pl-7" onSubmit={(e) => { e.preventDefault(); act(r.id, { action: 'mark', key: item.key, state: 'WAIVED', note: noteText }) }}>
                            <input aria-label="Why this can be waived" autoFocus value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Why this can be waived — it stays on the record"
                              className="flex-1 min-w-[220px] rounded border border-etyme-rule px-2 py-1 text-[12px]" />
                            <button type="submit" disabled={!noteText.trim() || busy} className="rounded bg-etyme-attention px-2 py-1 text-[11px] text-white disabled:opacity-40">Waive</button>
                            <button type="button" onClick={() => setNoteFor(null)} className="text-[11px] text-etyme-muted">Not now</button>
                          </form>
                        )}
                      </li>
                      )
                    })}
                  </ul>
                  <p className={`text-[12.5px] ${r.readiness.ok ? 'text-etyme-verified' : 'text-etyme-muted'}`}>{r.readiness.says}</p>
                </>
              )}
              {r.stage === 'LEAD' && (
                <div className="flex flex-wrap items-center gap-3 text-[12px] text-etyme-muted">
                  <span>{linkSays(r, (iso) => when(iso))}</span>
                  {r.link && <a href={r.link} target="_blank" rel="noreferrer" className="inline-flex min-h-[24px] items-center text-[11px] text-etyme-action hover:underline">Open their page</a>}
                </div>
              )}

              {/* The decision, for whoever holds this desk */}
              {r.mayAct ? (
                <div className="flex flex-wrap items-center gap-2">
                  {noteFor === `${r.id}:approve` ? (
                    <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); act(r.id, { action: 'approve', note: noteText }) }}>
                      <input aria-label="A line for the record" autoFocus value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="A line for the record (optional)"
                        className="min-w-[260px] rounded border border-etyme-rule px-2 py-1 text-[12px]" />
                      <button type="submit" disabled={busy || !r.readiness.ok} className="rounded-lg bg-etyme-action px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-40">
                        {r.stage === 'DONE' ? 'Done' : stageVerb(r.stage, r.walk)}
                      </button>
                      <button type="button" onClick={() => setNoteFor(null)} className="text-[12px] text-etyme-muted">Not now</button>
                    </form>
                  ) : (
                    <button onClick={() => { setNoteFor(`${r.id}:approve`); setNoteText('') }} disabled={busy || !r.readiness.ok}
                      title={!r.readiness.ok ? r.readiness.says : undefined}
                      className="rounded-lg bg-etyme-action px-4 py-2 text-[13px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">
                      {r.stage === 'DONE' ? 'Done' : stageVerb(r.stage, r.walk)}
                    </button>
                  )}
                  {noteFor === `${r.id}:decline` ? (
                    <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); act(r.id, { action: 'decline', note: noteText }) }}>
                      <input aria-label="Why" autoFocus value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Why — the recommender reads this"
                        className="min-w-[220px] rounded border border-etyme-rule px-2 py-1 text-[12px]" />
                      <button type="submit" disabled={!noteText.trim() || busy} className="rounded bg-etyme-attention px-3 py-1 text-[12px] text-white disabled:opacity-40">Decline</button>
                      <button type="button" onClick={() => setNoteFor(null)} className="text-[12px] text-etyme-muted">Not now</button>
                    </form>
                  ) : (
                    <button onClick={() => { setNoteFor(`${r.id}:decline`); setNoteText('') }} disabled={busy} className="text-[12px] text-etyme-muted hover:underline">Decline…</button>
                  )}
                </div>
              ) : (
                <p className="text-[12px] text-etyme-faint">{r.whyNot}</p>
              )}
            </article>
          ))}
        </section>
      )}

      {/* ── Not approved ────────────────────────────────────────────── */}
      {requests.some((r) => r.state === 'DECLINED') && (
        <section className="space-y-2">
          <Lbl>Not approved</Lbl>
          {requests.filter((r) => r.state === 'DECLINED').slice(0, 5).map((r) => (
            <p key={r.id} className="text-[12.5px] text-etyme-muted">
              <span className="text-etyme-ink">{r.name}</span> — {r.decidedBy ?? 'an approver'}: {r.decisionNote}
            </p>
          ))}
        </section>
      )}

      {error && <ErrorState says={error} />}

      {told && <FormMessage tone="error">{told}</FormMessage>}
      {done && <FormMessage tone="ok">{done}</FormMessage>}
      {linkAsks.length > 0 && (
        <section className="space-y-2">
          {linkAsks.map((a, i) => (
            <div key={`${a.email}-${i}`} className="rounded-lg border border-etyme-rule bg-etyme-surface px-3 py-2 text-[13px]">
              <p className="text-etyme-ink"><span className="font-medium">{a.name}</span>{a.email ? ` · ${a.email}` : ''}</p>
              <p className="mt-1 text-etyme-muted">{a.says}</p>
              {a.answer ? (
                <p className={`mt-1 ${a.failed ? 'text-etyme-danger' : 'text-etyme-verified'}`}>{a.answer}</p>
              ) : (
                <button type="button" onClick={() => askToLink(i)} disabled={busy}
                  className="mt-2 rounded border border-etyme-rule px-2 py-0.5 text-[12px] text-etyme-ink hover:border-etyme-action">
                  Ask them to link
                </button>
              )}
            </div>
          ))}
        </section>
      )}

      {/* ── The same firm, listed twice ───────────────────────────── */}
      {pairs.length > 0 && (
        <section className="space-y-3">
          <Lbl>The same firm, listed twice</Lbl>
          {pairs.map((p) => (
            <article key={p.domain} className="panel">
              <p className="text-[13px] text-etyme-ink">{p.says}</p>
              {/* Said before the button, not after. A dialog that only
                  says "this cannot be undone" is one people click
                  through. */}
              {p.moving.length > 0 && (
                <p className="mt-1 text-[12px] text-etyme-muted">
                  Moving: {p.moving.join(', ')}.
                </p>
              )}
              {p.ok && p.keep && p.fold && !mayJoin ? (
                // Shown the pair, not a button the route would refuse.
                <p className="mt-2 text-[12px] text-etyme-muted">{mayNotJoinSays}</p>
              ) : p.ok && p.keep && p.fold ? (
                <button
                  onClick={() => join(p.keep!.id, p.fold!.id)}
                  disabled={busy}
                  className="mt-3 rounded border border-etyme-rule px-3 py-1.5 text-[12px]
                             text-etyme-ink hover:border-etyme-action disabled:opacity-40"
                >
                  {p.button}
                </button>
              ) : (
                <p className="mt-2 text-[12px] text-etyme-faint">{p.button}</p>
              )}
            </article>
          ))}
        </section>
      )}

      {/* ── Who you buy from ──────────────────────────────────────── */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <Lbl>Who you buy from</Lbl>
            <p className="text-[13px] text-etyme-muted">{listSummary}</p>
          </div>
          {suppliers.length > 0 && <ViewToggle view={view} onChange={setView} />}
        </div>

        {suppliers.length > 0 && (
          <FilterBar filter={filter} onFilter={setFilter} counts={counts} places={places} place={place} onPlace={setPlace} />
        )}

        {!readOnce && !error && <LoadingState compact says="Opening your suppliers…" />}

        {suppliers.length > 0 && shown.length === 0 && (
          <EmptyState
            says={emptyWord(filter, place).replace(/^Nobody/, 'No supplier')}
            action={{ label: 'Show everyone', onClick: () => { setFilter('ALL'); setPlace(null) } }}
          />
        )}

        {view === 'table' && suppliers.length > 0 && (
          <DataTable<Supplier>
            columns={columns}
            data={shown}
            rowKey={(s) => s.companyId}
            searchPlaceholder="Search by firm, contact or place…"
            searchFilter={(s, q) => `${named(s)} ${s.contacts.map((c) => `${c.name ?? ''} ${c.email ?? ''}`).join(' ')} ${s.location ?? ''}`.toLowerCase().includes(q.toLowerCase())}
            exportName="suppliers"
            defaultPageSize={50}
            emptyMessage={emptyWord(filter, place).replace(/^Nobody/, 'No supplier')}
            rowClassName={(s) => (s.blocked ? 'opacity-70' : '')}
          />
        )}

        {view === 'feed' && shown.map((s) => (
          <article key={s.companyId} className="panel">
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-etyme-ink">
                  {named(s)}
                  {s.location && <span className="ml-2 text-[12px] font-normal text-etyme-faint">{s.location}</span>}
                </p>
                <p className="text-[12px] text-etyme-faint">
                  {contactLine(s)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {s.pending ? (
                  <span className="chip chip--attention">Pending · {s.pending.stageWord}</span>
                ) : (
                  <>
                    <Star on={s.favorite} onClick={() => star(s)} name={s.name} />
                    {/* Their standing with you. The VENDOR_TIER rule reads it;
                        an agreement on file counts as approved until you say
                        otherwise. */}
                    {standingSelect(s)}
                    {/* A firm with somebody on site and no agreement
                        behind them is the exposure this page exists to
                        show. It was already known here — `agreement`
                        came back on every row — and was used for
                        nothing but the wording of a dropdown option. */}
                    {!signed(s) && <span className="chip chip--attention">No agreement</span>}
                    <span className={`chip ${s.joined ? 'chip--verified' : 'chip--passive'}`}>
                      {s.joined ? 'Signed in' : 'Listed'}
                    </span>
                  </>
                )}
              </div>
            </div>
            {/* Status as chips, the sentence behind the "?" (decision 213, round 4 item 11). */}
            <p className="mt-2 flex flex-wrap items-center gap-2 text-[12px]" data-supplier-status>
              {s.onSiteCount > 0 && signed(s) && <span className="chip chip--verified">{s.onSiteCount} on site</span>}
              <span className="chip chip--passive tabular-nums">
                {s.pending ? `Recommended ${when(s.pending.recommendedAt)}` : s.lastEngagement ? `Last ${when(s.lastEngagement)}` : 'No work yet'}
              </span>
              <HelpTip label={`Where ${s.name} stands`}>{s.pending || s.lastEngagement ? s.where : `${NO_WORK_YET_SAYS} ${s.where}`}</HelpTip>
            </p>
            {/* The badge says it; the surface adds a count and one plain link, the sentence sits behind the "?" (decision 213). */}
            {!s.pending && !signed(s) && (
              <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px]" data-no-agreement>
                {s.onSiteCount > 0 && <span className="chip chip--attention">{s.onSiteCount} on site</span>}
                <a href="/dashboard/program/agreements" className="text-etyme-action hover:underline">Get agreement signed</a>
                <HelpTip label={`About ${s.name}’s agreement`}>{noAgreement(s)}</HelpTip>
              </p>
            )}
            {!s.pending && owesSays(s) && (
              <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px]">
                <span className="chip chip--attention">{s.owes.length} {s.owes.length === 1 ? 'document' : 'documents'} owed</span>
                <HelpTip label={`What ${s.name} owes`}>{owesSays(s)}</HelpTip>
              </p>
            )}
            {/* Said out loud rather than left off the screen. A document a
                client invented and files by hand has no record here that
                could answer "is it on file" — and reporting silence as
                compliance is how a gap stays a gap. */}
            {!s.pending && s.owesUnknown > 0 && (
              <p className="mt-1 text-[12px] text-etyme-faint">
                {s.owesUnknown === 1 ? 'One more item your orders' : `${s.owesUnknown} more items your orders`} require of {s.name}
                {s.owesUnknown === 1 ? ' is' : ' are'} evidenced outside Etyme — nothing here can say whether {s.owesUnknown === 1 ? 'it is' : 'they are'} on file.
              </p>
            )}
            {s.blocked && (
              <p className="mt-1 text-[12px] text-etyme-attention">Blocked{s.blockedReason ? ` — ${s.blockedReason}` : ''}. Nothing is sent to them.</p>
            )}
          </article>
        ))}
      </section>

      {/* ── Import, for Procurement ─────────────────────────────────── */}
      {mayDecide && (
        <details className="panel">
          <summary className="cursor-pointer text-[13px] text-etyme-muted">
            Import the suppliers you already have — a pasted list, for firms Procurement has approved before
          </summary>
          <div className="mt-3 space-y-3">
        <textarea
          aria-label="Suppliers to import, one per line"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={7}
          placeholder={
            /* etyme-market, 2026-09-17. A cross-domain line in etyme-demand's
               file, on the precedent of c126c1c4 and f901e914: the second
               example named Vertex, which is a real firm and also collided
               with Vertex Global in the seeded world. The sheet in
               docs/demo-names.md moves it to Veritan Talent. The three
               addresses were at buyable domains, which is the seeds' own
               hazard — joining beats creating, so whoever registers one could
               be seated at a firm we invented — and now sit at reserved names
               under RFC 2606. Nothing else in this file was touched — the
               paste parser, the desks and the import are etyme-demand's and
               are unchanged. */
            'Tecwyn, Ravi Menon, ravi@tecwyn.example\n' +
            'Veritan Talent Ltd, priya@veritantalent.example\n' +
            'Brightmoor Staffing <hello@brightmoor.example>'
          }
          className="w-full rounded-lg border border-etyme-rule bg-white p-3 font-mono
                     text-[12px] leading-relaxed text-etyme-ink placeholder:text-etyme-muted"
        />
        <div className="flex items-center gap-3">
          <button
            onClick={read}
            disabled={busy || text.trim().length === 0}
            className="rounded-lg bg-etyme-action px-4 py-2 text-[13px] font-semibold text-white
                       disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? 'Reading…' : 'Read the list'}
          </button>
          <span className="text-[12px] text-etyme-faint">
            A spreadsheet column, a signature block, or the To: line of an email.
          </span>
        </div>

      {/* ── What it made of the paste ─────────────────────────────── */}
      {rows && (
        <section className="space-y-3">
          <p className="text-[14px] text-etyme-ink">{readSummary}</p>

          {rows.length > 0 && (
            <div className="panel space-y-2">
              {rows.map((r, i) => (
                <div
                  key={r.email}
                  className="grid grid-cols-1 lg:grid-cols-[1fr_1fr_1.2fr] items-center gap-2 border-b
                             border-etyme-rule pb-2 last:border-0 last:pb-0"
                >
                  <input aria-label="Firm"
                    value={r.company ?? ''}
                    onChange={(e) => edit(i, 'company', e.target.value)}
                    placeholder="Which firm?"
                    className={`rounded border px-2 py-1 text-[13px] ${
                      r.company ? 'border-etyme-rule' : 'border-etyme-attention'
                    }`}
                  />
                  <input aria-label="Contact"
                    value={r.contactName ?? ''}
                    onChange={(e) => edit(i, 'contactName', e.target.value)}
                    placeholder="Contact"
                    className="rounded border border-etyme-rule px-2 py-1 text-[13px]"
                  />
                  <span className="font-mono text-[12px] text-etyme-muted">{r.email}</span>
                </div>
              ))}
            </div>
          )}

          {skipped.length > 0 && (
            <p className="text-[12px] text-etyme-faint">
              Ignored, no address in them: {skipped.slice(0, 4).join(' · ')}
              {skipped.length > 4 && ` and ${skipped.length - 4} more`}
            </p>
          )}

          {rows.length > 0 && (
            <div className="flex items-center gap-3">
              <button
                onClick={add}
                disabled={busy || needFirm > 0}
                className="rounded-lg bg-etyme-action px-4 py-2 text-[13px] font-semibold text-white
                           disabled:cursor-not-allowed disabled:opacity-40"
              >
                {busy ? 'Adding…' : addButtonSays(rows)}
              </button>
              {needFirm > 0 && (
                <span className="text-[12px] text-etyme-attention">
                  {needFirm} still {needFirm === 1 ? 'needs' : 'need'} a firm — a personal
                  address does not say which.
                </span>
              )}
            </div>
          )}
        </section>
      )}

          {/* What the paste did, beside the box it was pasted in. A
              company nobody has said the kind of is refused; the link
              opens Companies, where its row sets the kind. */}
          {pasteSaid && (
            <div className="space-y-1">
              <FormMessage tone={pasteSaid.tone}>{pasteSaid.says}</FormMessage>
              {pasteSaid.setKind.length > 0 && (
                <p className="text-[12px] text-etyme-muted">
                  {/* Straight to the one company on Companies, where its Kind is set
                      (`?open=<id>`); the whole list only where no id is known. */}
                  To set the kind, open{' '}
                  {pasteSaid.setKind.map((k, i) => (
                    <span key={k.name}>
                      {i > 0 && ', '}
                      <Link href={(k.companyId ? companyOpenHref(k.companyId) : '/dashboard/companies') as Route} className="text-etyme-action underline">{k.name}</Link>
                    </span>
                  ))}
                  {' '}on Companies and choose its Kind. Then paste again.
                </p>
              )}
            </div>
          )}

          </div>
        </details>
      )}
    </div>
  )
}
