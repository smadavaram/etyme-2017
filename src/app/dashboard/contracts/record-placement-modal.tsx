'use client'

/**
 * Record a placement: the one form that writes a sell line and its pay
 * line for work a firm is already running (POST /api/contracts). Moved
 * out of the Contracts page (D-007 rows 5 to 7, decision 151) so Add
 * expense and the invoice receipt form can open it in place from "+ Add".
 * What it asks and the route it calls are unchanged.
 */

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { readEveryContractPage, fetchPage } from '@/lib/money/contract-pages'
import { ErrorState, LoadingState } from '@/components/ui'
import { clientOptions, NO_CLIENTS_SAYS, NO_CLIENTS_HREF } from '@/lib/money/client-options'
import { ENGAGEMENT_TYPES, ENGAGEMENT_WORDS } from '@/lib/award/hire-terms'
import { callerCompanyIdFromMe } from '@/lib/money/caller-company'
import { agreedTermsFrom, withAgreed, stillAgreed, type AgreedTerms } from '@/lib/money/agreed-terms'
import { InlineAdd, withAdded } from '@/components/inline-add'

// ── Recording a placement ─────────────────────────────────

interface ClientCompanyOption {
  id: string
  name: string
}

interface ConsultantOption {
  personId: string
  name: string
  /** What she agreed to when she said yes to this firm's bench, if anything. */
  agreed: AgreedTerms | null
}

/** The currencies the form's pay box takes. */
const PAY_BOX_CURRENCIES = ['USD', 'CAD', 'GBP', 'EUR'] as const

/** The way to a box a sentence waits on, as the route gave it; null where the seat may not open it. */
export type StepLink = { href: string; label: string } | null

export function RecordPlacementModal({ onClose, onCreated, layer = 'z-50' }: {
  onClose: () => void
  onCreated: (says: string, after: { says: string; link: StepLink } | null) => void
  /** The stacking layer: z-[60] where it opens over another dialog ("+ Add", D-007 rows 5 to 7). */
  layer?: string
}) {
  const [form, setForm] = useState({
    personId: '',
    clientCompanyId: '',
    endClientCompanyId: '',
    workLocationId: '',
    billRate: '',
    payRate: '',
    // How this firm engages the person, and whom it buys them from. The
    // same two questions the placement's terms page asks, refused by the
    // route under the same rule (`lib/money/recorded-line`).
    engagementType: '',
    boughtFromId: '',
    billCurrency: 'USD',
    payCurrency: 'USD',
    startDate: '',
    endDate: '',
  })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [errorLink, setErrorLink] = useState<StepLink>(null)
  const [companyId, setCompanyId] = useState<string | null>(null)
  const [consultants, setConsultants] = useState<ConsultantOption[]>([])
  const [clientCompanies, setClientCompanies] = useState<ClientCompanyOption[]>([])
  const [suppliers, setSuppliers] = useState<ClientCompanyOption[]>([])
  const [loadingOptions, setLoadingOptions] = useState(true)
  // The seat's permissions, as /api/me gives them: "+ Add" is drawn only
  // where the route it opens would take it from this seat (D-007).
  const [perms, setPerms] = useState<string[]>([])

  // Fetch company context, consultants, and client companies on mount
  useEffect(() => {
    async function loadOptions() {
      setLoadingOptions(true)
      try {
        const [meRes, consultantsRes, contractsRes, registerRes, clientsRes] = await Promise.all([
          fetch('/api/me'),
          fetch('/api/consultants?limit=100'),
          readEveryContractPage('sell', fetchPage),
          fetch('/api/counterparties'),
          fetch('/api/clients'),
        ])

        // Whom this firm buys from: the suppliers on its own register.
        if (registerRes.ok) {
          const body = await registerRes.json()
          const seen = new Map<string, string>()
          for (const r of body.data?.rows ?? []) {
            if (r.relationship === 'SUPPLIER' && r.otherCompanyId) seen.set(r.otherCompanyId, r.otherCompanyName)
          }
          setSuppliers(Array.from(seen.entries()).map(([id, name]) => ({ id, name })))
        }

        // The caller's company, read where every other page reads it:
        // the seat in use, else the first seat. `/api/me` has never
        // returned a bare companyId, so the old read was null for every
        // firm and the form refused to record anything (Tapin walk,
        // 2026-10-29). `callerCompanyIdFromMe` says which field.
        let homeCurrency: string | null = null
        if (meRes.ok) {
          const meBody = await meRes.json()
          setCompanyId(callerCompanyIdFromMe(meBody))
          setPerms(meBody?.data?.activeContext?.permissions ?? [])
          homeCurrency = meBody?.data?.activeContext?.company?.homeCurrency ?? meBody?.data?.contexts?.[0]?.company?.homeCurrency ?? null
        }

        // Get consultants for dropdown, each with the pay terms she agreed
        // to on this firm's bench, which start the form (Tapin walk).
        if (consultantsRes.ok) {
          const body = await consultantsRes.json()
          const mapped = (body.data?.consultants ?? []).map((c: any) => {
            const name = c.person?.name ?? c.name ?? 'Unknown'
            return {
              personId: c.personId,
              name,
              agreed: agreedTermsFrom(c.listings, name, homeCurrency, PAY_BOX_CURRENCIES),
            }
          })
          setConsultants(mapped)
        }

        // Whom this firm bills: the clients on its register first — the
        // ones it added from Companies, here or not — then any named on its
        // own sell contracts. Its first contract has no sell contracts to
        // read, so the register is the whole list (`lib/money/client-options`).
        const register = clientsRes.ok ? (await clientsRes.json()).data?.clients ?? [] : []
        const contracts = contractsRes.ok ? contractsRes.body?.data?.contracts ?? [] : []
        setClientCompanies(clientOptions(register, contracts))
      } catch {
        // Options loading is best-effort
      } finally {
        setLoadingOptions(false)
      }
    }
    loadOptions()
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    setErrorLink(null)

    if (!companyId) {
      setError('Could not determine your company. Please reload and try again.')
      setSubmitting(false)
      return
    }

    const billRateNum = parseFloat(form.billRate)
    if (isNaN(billRateNum) || billRateNum <= 0) {
      setError('Bill rate must be a positive number.')
      setSubmitting(false)
      return
    }

    const payload: Record<string, unknown> = {
      personId: form.personId,
      companyId,
      clientCompanyId: form.clientCompanyId,
      billRate: Math.round(billRateNum * 100), // convert $/hr to cents/hr
      billCurrency: form.billCurrency,
      startDate: form.startDate,
    }

    if (form.endClientCompanyId) {
      payload.endClientCompanyId = form.endClientCompanyId
    }
    if (form.workLocationId) {
      payload.workLocationId = form.workLocationId
    }
    if (form.endDate) {
      payload.endDate = form.endDate
    }

    // The rate goes as typed, and the route says what is wrong with it
    // in the same sentence the terms page uses — never a $0 line.
    if (form.engagementType) payload.engagementType = form.engagementType
    if (form.boughtFromId) payload.boughtFromId = form.boughtFromId
    if (form.payRate) {
      const payRateNum = parseFloat(form.payRate)
      payload.payRate = Number.isFinite(payRateNum) ? Math.round(payRateNum * 100) : 0
      payload.payCurrency = form.payCurrency
    }

    try {
      const res = await fetch('/api/contracts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      // Parsed on both paths now: the reply names the document this
      // line went on — raised, or found already open between the two
      // firms — and a person who is not told either way has to go
      // looking for a purchase order they did not know existed.
      const body = await res.json().catch(() => ({}) as any)
      if (!res.ok) {
        setError(body.error?.message ?? 'That placement could not be recorded')
        setErrorLink(body.error?.link ?? null)
        return
      }

      onCreated(body.data?.message ?? 'Recorded.', body.data?.firstDay ?? null)
      onClose()
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const inputClass = `w-full px-3 py-2 text-sm border border-etyme-rule rounded-lg
                      focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action`
  const selectClass = `w-full px-3 py-2 text-sm border border-etyme-rule rounded-lg bg-white
                       focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action`
  const labelClass = 'block text-xs font-semibold text-etyme-muted mb-1'

  return (
    <div className={`fixed inset-0 ${layer} flex items-center justify-center bg-black/30`} onClick={onClose}>
      <div className="card w-full max-w-2xl mx-4 animate-slide-up max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-lg font-semibold">Record a placement</h2>
            <p className="text-[12px] text-etyme-muted mt-0.5">
              For work already running. The line goes on the order open with this client, or on the purchase order you record.
            </p>
          </div>
          <button onClick={onClose} className="text-etyme-muted hover:text-etyme-ink p-1">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <path d="M5 5l10 10M15 5l-10 10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {error && <div className="mb-4"><ErrorState says={error} /></div>}
        {/* The act that unblocks the refusal, in a new tab so this form is
            not lost (Area E, 2026-11-14). Drawn only where the route said
            the seat may open it; otherwise the sentence names who to ask. */}
        {error && errorLink && (
          <p className="-mt-2 mb-4 text-sm">
            <a href={errorLink.href} target="_blank" rel="noopener noreferrer" className="text-etyme-action hover:underline">
              {errorLink.label}
            </a>
            <span className="text-etyme-muted"> opens in a new tab. Come back here and record it again.</span>
          </p>
        )}

        {loadingOptions ? (
          <LoadingState compact says="Loading options…" />
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Consultant */}
            <div>
              <div className="flex items-baseline justify-between">
                <label className={labelClass}>Consultant *</label>
                <InlineAdd field="CONSULTANT" permissions={perms} onAdded={(m) => {
                  setConsultants((opts) => opts.some((o) => o.personId === m.id) ? opts : [...opts, { personId: m.id, name: m.name, agreed: null }])
                  setForm((f) => ({ ...f, personId: m.id }))
                }} />
              </div>
              <select aria-label="Consultant"
                required
                value={form.personId}
                onChange={(e) => setForm(withAgreed(
                  form,
                  e.target.value,
                  consultants.find((c) => c.personId === form.personId)?.agreed ?? null,
                  consultants.find((c) => c.personId === e.target.value)?.agreed ?? null,
                ))}
                className={selectClass}
              >
                <option value="">Select consultant…</option>
                {consultants.map((c) => (
                  <option key={c.personId} value={c.personId}>{c.name}</option>
                ))}
              </select>
            </div>

            {/* Client (bill to) and End client */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-baseline justify-between">
                  <label className={labelClass}>Client (bill to) *</label>
                  <InlineAdd field="BILL_TO" permissions={perms} onAdded={(m) => {
                    setClientCompanies((opts) => withAdded(opts, m, (x) => ({ id: x.id, name: x.name })))
                    setForm((f) => ({ ...f, clientCompanyId: m.id }))
                  }} />
                </div>
                <select aria-label="Client (bill to)"
                  required
                  value={form.clientCompanyId}
                  onChange={(e) => setForm({ ...form, clientCompanyId: e.target.value })}
                  className={selectClass}
                >
                  <option value="">Select client…</option>
                  {clientCompanies.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                {!loadingOptions && clientCompanies.length === 0 && (
                  <p className="text-xs text-etyme-muted mt-1">
                    <Link href={NO_CLIENTS_HREF} className="text-etyme-action hover:underline">{NO_CLIENTS_SAYS}</Link>
                  </p>
                )}
              </div>
              <div>
                <div className="flex items-baseline justify-between">
                  <label className={labelClass}>End client (where consultant works)</label>
                  <InlineAdd field="END_CLIENT" permissions={perms} onAdded={(m) => {
                    setClientCompanies((opts) => withAdded(opts, m, (x) => ({ id: x.id, name: x.name })))
                    setForm((f) => ({ ...f, endClientCompanyId: m.id }))
                  }} />
                </div>
                <select aria-label="End client"
                  value={form.endClientCompanyId}
                  onChange={(e) => setForm({ ...form, endClientCompanyId: e.target.value })}
                  className={selectClass}
                >
                  <option value="">Same as billing client</option>
                  {clientCompanies.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <p className="text-[12px] text-etyme-faint mt-1">Leave empty if same as billing client</p>
              </div>
            </div>

            {/* Bill rate and currency */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="col-span-2">
                <label className={labelClass}>Bill rate ($/hr) *</label>
                <input aria-label="Bill rate per hour"
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  value={form.billRate}
                  onChange={(e) => setForm({ ...form, billRate: e.target.value })}
                  className={inputClass}
                  placeholder="125.00"
                />
              </div>
              <div>
                <label className={labelClass}>Currency</label>
                <select aria-label="Currency"
                  value={form.billCurrency}
                  onChange={(e) => setForm({ ...form, billCurrency: e.target.value })}
                  className={selectClass}
                >
                  <option value="USD">USD</option>
                  <option value="CAD">CAD</option>
                  <option value="GBP">GBP</option>
                  <option value="EUR">EUR</option>
                </select>
              </div>
            </div>

            {/* Bought from, and how they are engaged */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-baseline justify-between">
                  <label className={labelClass}>Bought from</label>
                  <InlineAdd field="SUPPLIER" permissions={perms} onAdded={(m) => {
                    setSuppliers((opts) => withAdded(opts, m, (x) => ({ id: x.id, name: x.name })))
                    setForm((f) => ({ ...f, boughtFromId: m.id, engagementType: '' }))
                  }} />
                </div>
                <select aria-label="Bought from"
                  value={form.boughtFromId}
                  onChange={(e) => setForm({ ...form, boughtFromId: e.target.value, engagementType: e.target.value ? '' : form.engagementType })}
                  className={selectClass}
                >
                  <option value="">Nobody — we pay them</option>
                  {suppliers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <p className="text-[12px] text-etyme-faint mt-1">
                  The supplier on your register you buy them from, if any
                </p>
              </div>
              {form.boughtFromId ? (
                <div>
                  <label className={labelClass}>How they are engaged</label>
                  <p className="text-sm text-etyme-muted py-2">
                    Between them and {suppliers.find((c) => c.id === form.boughtFromId)?.name ?? 'the supplier'}. You pay the supplier.
                  </p>
                </div>
              ) : (
                <div>
                  <label className={labelClass}>How they are engaged</label>
                  <select aria-label="How they are engaged"
                    value={form.engagementType}
                    onChange={(e) => setForm({ ...form, engagementType: e.target.value })}
                    className={selectClass}
                  >
                    <option value="">Not said yet</option>
                    {ENGAGEMENT_TYPES.map((t) => (
                      <option key={t} value={t}>{ENGAGEMENT_WORDS[t]}</option>
                    ))}
                  </select>
                  <p className="text-[12px] text-etyme-faint mt-1">
                    Left unsaid, there is no pay line and the placement cannot start until there is
                  </p>
                </div>
              )}
            </div>

            {/* Pay rate and currency */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="col-span-2">
                <label className={labelClass}>
                  {form.boughtFromId ? 'What you pay the supplier ($/hr)' : 'Pay rate ($/hr)'}
                </label>
                <input aria-label={form.boughtFromId ? 'What you pay the supplier per hour' : 'Pay rate per hour'}
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={form.payRate}
                  onChange={(e) => setForm({ ...form, payRate: e.target.value })}
                  className={inputClass}
                  placeholder="95.00"
                />
                <p className="text-[12px] text-etyme-faint mt-1">
                  Writes the buy line beside it. An empty rate is a missing rate, not a free placement
                </p>
              </div>
              <div>
                <label className={labelClass}>Pay currency</label>
                <select aria-label="Pay currency"
                  value={form.payCurrency}
                  onChange={(e) => setForm({ ...form, payCurrency: e.target.value })}
                  className={selectClass}
                >
                  <option value="USD">USD</option>
                  <option value="CAD">CAD</option>
                  <option value="GBP">GBP</option>
                  <option value="EUR">EUR</option>
                </select>
              </div>
            </div>

            {/* Where "engaged as" and the pay rate came from, while they
                still hold what her bench terms filled (Tapin walk). */}
            {(() => {
              const agreed = consultants.find((c) => c.personId === form.personId)?.agreed ?? null
              return agreed && !form.boughtFromId && stillAgreed(form, agreed)
                ? <p className="text-[12px] text-etyme-muted -mt-2">{agreed.says}</p>
                : null
            })()}

            {/* Dates */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Start date *</label>
                <input aria-label="Start date"
                  type="date"
                  required
                  value={form.startDate}
                  onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>End date</label>
                <input aria-label="End date"
                  type="date"
                  value={form.endDate}
                  onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                  className={inputClass}
                />
                <p className="text-[12px] text-etyme-faint mt-1">Leave empty for open-ended</p>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={onClose} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={submitting} className="btn-primary disabled:opacity-50">
                {submitting ? 'Recording…' : 'Record it'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
