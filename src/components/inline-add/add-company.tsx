'use client'

/**
 * Add company: the one create form for a company, used by the Companies
 * page and, inline, by every company field on another form (D-007,
 * Sharath, 2026-12-01). Moved here from app/dashboard/companies/page.tsx
 * unchanged in what it asks and which route it calls, so a field's
 * "+ Add" opens this form and never a second one.
 */

import { useState } from 'react'
import { refusalSentence } from '@/lib/refusal-words'
import { NEVER_EMAILS } from '@/lib/counterparty'
import { Select } from '@/components/ui'
import { ADD_AS, ADD_POSITIONS, CHOOSE_CUSTOMER_TYPE, addCompanyRequest, alreadyOnYourList, type AddPosition } from './rules'

export { ADD_AS, ADD_POSITIONS, type AddPosition }


export function AddCompanyModal({ onClose, onCreated, onOpenExisting, choices = ADD_POSITIONS, preset = 'NOT_CLASSIFIED', customerRow = false, layer = 'z-50', title = 'Add company' }: {
  onClose: () => void
  /** What the route said, and the company it wrote or linked, where it gave one. */
  onCreated: (msg: string, made?: { id: string; name: string }) => void
  /** Open a company already on this firm's list, by its id and its name as the route gave it (inline: select it). */
  onOpenExisting: (companyId: string, name: string) => void
  /** The answers "What are they to you?" offers. Inline, the field the + Add sits on narrows it (D-007). */
  choices?: readonly AddPosition[]
  /** The answer it opens on; null where the person must choose before saving (a bill-to customer, Pax answer 8). */
  preset?: AddPosition | null
  /** Every customer answer, MSP and Prime Vendor too, is written as a customer of that type through the clients door (a bill-to). */
  customerRow?: boolean
  /** Stacked over a form it was opened from. */
  layer?: string
  title?: string
}) {
  const [form, setForm] = useState({
    name: '',
    // "Company — not classified yet" is the first choice and the default
    // (founder, 2026-11-12): a firm you know is recorded by its name, and
    // nothing has to be said about what it is to you until work starts.
    // One chain-position field (record 147): what they are to you, or
    // not classified yet. The machine Kind and register row are read off it.
    position: (preset ?? '') as AddPosition | '',
    entityType: '',
    domain: '',
    slug: '',
    // A client is written down through the clients door, with the person
    // there: while the client is not on Etyme, that person is who may
    // approve a week by email for it.
    contactName: '',
    email: '',
    // Send their contact a link to take the record. Off by default: the
    // record is the supplier's own until the client wants it.
    invite: false,
  })
  const chosen = form.position === '' ? null : ADD_AS[form.position]
  const recording = form.position === 'NOT_CLASSIFIED'
  // The route and body this answer posts (`addCompanyRequest`): inline
  // from a bill-to, an MSP or a Prime Vendor is a customer of that type.
  const request = addCompanyRequest(form.position, form, customerRow)
  const formRelationship = request ? (request.url === '/api/clients' ? 'CLIENT' : ((request.body.relationship as string | undefined) ?? null)) : null
  // A customer above you is written down through the clients door, and is
  // not given an Etyme address until somebody there joins.
  const isClient = !recording && formRelationship === 'CLIENT'
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The same name on this firm's own list: said beside the name, with the
  // one already there to open (founder, 2026-11-12).
  const [twin, setTwin] = useState<{ id: string; name: string; says: string; field: 'name' | 'domain' } | null>(null)
  // A refusal about the domain is drawn at the Domain box, beside the
  // Etyme address box, so the next box to fill is the one in front of her
  // (walk, 2026-11-15).
  const [domainSays, setDomainSays] = useState<string | null>(null)
  // A firm already on Etyme: no copy, one click to ask them to link
  // (lib/trade-link, 2026-10-27). A company asked about as not classified
  // yet carries no relationship, so the person says which before asking.
  // The ask names the firm by what the person typed (name, domain,
  // address): the route found it and gives back no id of a firm the
  // caller does not work with (review, 2026-11-13).
  const [linkable, setLinkable] = useState<{ name: string; domain?: string; address?: string; relationship: string | null } | null>(null)
  const [linkAs, setLinkAs] = useState('SUPPLIER')

  // The Etyme address box is theirs, never guessed from the name: the
  // route uses it to find a firm already on Etyme (findFirm), and a guess
  // could name a stranger who happens to hold it (onboarding walk,
  // 2026-10-27).

  async function askToLink() {
    if (!linkable) return
    setSubmitting(true)
    try {
      const res = await fetch('/api/trade-links', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: linkable.name, domain: linkable.domain, address: linkable.address, relationship: linkable.relationship ?? linkAs }),
      })
      const body = await res.json().catch(() => ({}) as any)
      if (!res.ok) { setError(body.error?.message ?? 'The ask could not be sent.'); setLinkable(null); return }
      onCreated(body.data?.says ?? 'Asked. Nothing is on either list until they say yes.')
      onClose()
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    // Drawn inside the form it sits beside: React carries a submit up its
    // own tree, so it is stopped here or it would save that form too.
    e.stopPropagation()
    setLinkable(null)
    setTwin(null)
    setDomainSays(null)
    setError(null)
    // Said here rather than by a greyed button or a browser bubble.
    if (form.name.trim().length < 2) {
      setError('Give the company’s name, at least two letters.')
      return
    }
    if (!chosen || !request) {
      setError(CHOOSE_CUSTOMER_TYPE)
      return
    }
    setSubmitting(true)

    try {
      const res = await fetch(request.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request.body),
      })

      if (!res.ok) {
        // Parsed inside the failure branch, so an empty body threw
        // from the error handler itself and the message below never
        // ran.
        const body = await res.json().catch(() => ({}) as any)
        const e = body.error ?? {}
        const already = alreadyOnYourList(e, form.name)
        if (already) {
          setTwin(already)
          return
        }
        if (e.field === 'domain' && e.code !== 'ALREADY_ON_ETYME' && e.code !== 'ALREADY_HERE') {
          setDomainSays(refusalSentence(e.message, { what: 'Adding a company' }) || 'That domain could not be used.')
          return
        }
        setError(refusalSentence(body.error?.message, { what: 'Adding a company' }) || 'The company could not be added.')
        setLinkable(e.code === 'ALREADY_ON_ETYME' || e.code === 'ALREADY_HERE'
          ? {
              name: form.name.trim(),
              // A client form may have found the firm by its contact's email domain.
              domain: form.domain.trim() || (isClient && form.email.includes('@') ? form.email.trim().split('@')[1] : '') || undefined,
              address: form.slug.trim() || undefined,
              relationship: e.relationship ?? (recording ? null : formRelationship),
            }
          : null)
        return
      }

      const body = await res.json()
      // What was written or linked, so a form this was opened from can select it.
      const made = body.data?.client?.id
        ? { id: String(body.data.client.id), name: String(body.data.client.name ?? form.name) }
        : body.data?.company?.id ? { id: String(body.data.company.id), name: String(body.data.company.name ?? form.name) } : undefined
      if (isClient || recording) {
        onCreated(body.data?.message ?? `${form.name} is on your Companies list.`, made)
        onClose()
        return
      }
      const companyName = body.data?.company?.name ?? form.name
      // The route says what just happened — on your register, or a firm
      // of your own with you as its owner. Two different acts, and the
      // screen used to say "created successfully" for both.
      onCreated(body.data?.says ? `${companyName} — ${body.data.says}` : `${companyName} added`, made)
      onClose()
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className={`fixed inset-0 ${layer} flex items-center justify-center bg-black/30`} onClick={(e) => { e.stopPropagation(); onClose() }}>
      <div className="card w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto animate-slide-up" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="text-etyme-muted hover:text-etyme-ink p-1">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <path d="M5 5l10 10M15 5l-10 10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {error && (
          <div className="mb-4 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
            {linkable && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {linkable.relationship == null && (
                  <Select aria-label="Ask them to link as" value={linkAs} onChange={(e) => setLinkAs(e.target.value)} className="w-auto">
                    <option value="SUPPLIER">as your supplier</option>
                    <option value="CLIENT">as your customer</option>
                  </Select>
                )}
                <button type="button" className="btn-primary" disabled={submitting} onClick={askToLink}>Ask them to link</button>
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor="add-company-name" className="block text-xs font-semibold text-etyme-muted mb-1">Company name *</label>
            <input
                id="add-company-name"
              type="text"
              required
              aria-required="true"
              aria-invalid={twin ? true : undefined}
              value={form.name}
              onChange={(e) => { setTwin(null); setForm({ ...form, name: e.target.value }) }}
              className="w-full px-3 py-2 text-sm border border-etyme-rule rounded-lg
                         focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action"
              placeholder="Name as on their contract"
            />
            {twin?.field === 'name' && (
              <p className="mt-1 text-[12px] text-etyme-attention">
                {twin.says}{' '}
                <button type="button" className="underline text-etyme-action" onClick={() => { onOpenExisting(twin.id, twin.name); onClose() }}>
                  Open it
                </button>
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="add-company-position" className="block text-xs font-semibold text-etyme-muted mb-1">What are they to you? *</label>
              <select
                id="add-company-position"
                value={form.position}
                onChange={(e) => setForm({ ...form, position: e.target.value as AddPosition | '' })}
                className="w-full px-3 py-2 text-sm border border-etyme-rule rounded-lg bg-white
                           focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action"
              >
                {preset === null && <option value="">Choose…</option>}
                {choices.map((p) => <option key={p} value={p}>{ADD_AS[p].word}</option>)}
              </select>
              <p className="mt-1 text-[12px] text-etyme-muted">{chosen ? chosen.means : 'Choose before saving. A customer added here is never left with its type unsaid.'}</p>
            </div>
            {/* Kept on every door, a client's too (2026-11-15): never a box whose answer is thrown away. */}
            <div>
              <label htmlFor="add-company-entity-type" className="block text-xs font-semibold text-etyme-muted mb-1">Entity type</label>
              <input
                id="add-company-entity-type"
                type="text"
                value={form.entityType}
                onChange={(e) => setForm({ ...form, entityType: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-etyme-rule rounded-lg
                           focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action"
                placeholder="LLC, Corp, GmbH…"
              />
            </div>
          </div>

          {recording && (
            <p className="text-xs text-etyme-muted">
              Only the name is needed. Extend it to Supplier or Customer from its row when you start working together.
            </p>
          )}

          {isClient && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="add-company-contact" className="block text-xs font-semibold text-etyme-muted mb-1">Their contact</label>
                <input
                id="add-company-contact"
                  type="text"
                  value={form.contactName}
                  onChange={(e) => setForm({ ...form, contactName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-etyme-rule rounded-lg
                             focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action"
                  placeholder="First and last name"
                />
              </div>
              <div>
                <label htmlFor="add-company-email" className="block text-xs font-semibold text-etyme-muted mb-1">Their email</label>
                <input
                id="add-company-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-etyme-rule rounded-lg
                             focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action"
                  placeholder="name@company.example"
                />
              </div>
              <p className="sm:col-span-2 text-xs text-etyme-muted">
                This is your own record of them until they join. The person you name here can approve
                your timesheets by email.
              </p>
              <label className="sm:col-span-2 flex items-center gap-2 text-sm text-etyme-ink">
                <input
                  type="checkbox"
                  checked={form.invite}
                  disabled={form.email.trim() === ''}
                  onChange={(e) => setForm({ ...form, invite: e.target.checked })}
                />
                Invite them to Etyme
                {form.email.trim() === '' && <span className="text-xs text-etyme-faint">— give their email first</span>}
              </label>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="add-company-domain" className="block text-xs font-semibold text-etyme-muted mb-1">Domain</label>
              <input
                id="add-company-domain"
                type="text"
                value={form.domain}
                aria-invalid={domainSays || twin?.field === 'domain' ? true : undefined}
                onChange={(e) => { setDomainSays(null); if (twin?.field === 'domain') setTwin(null); setForm({ ...form, domain: e.target.value }) }}
                className="w-full px-3 py-2 text-sm border border-etyme-rule rounded-lg
                           focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action"
                placeholder="company.example"
              />
              {domainSays && <p className="mt-1 text-[12px] text-etyme-attention">{domainSays}</p>}
              {twin?.field === 'domain' && (
                <p className="mt-1 text-[12px] text-etyme-attention">
                  {twin.says}{' '}
                  <button type="button" className="underline text-etyme-action" onClick={() => { onOpenExisting(twin.id, twin.name); onClose() }}>
                    Open it
                  </button>
                </p>
              )}
            </div>
            <div>
              <label htmlFor="add-company-address" className="block text-xs font-semibold text-etyme-muted mb-1">Their Etyme address, if they have one</label>
              <div className="flex items-center">
                <input
                id="add-company-address"
                  type="text"
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })}
                  className="w-full px-3 py-2 text-sm border border-etyme-rule rounded-lg
                             focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action
                             text-etyme-muted"
                  placeholder="their-address"
                />
              </div>
              {form.slug ? (
                <p className="text-[10px] text-etyme-faint mt-1">{form.slug}.etyme.com</p>
              ) : (
                <p className="text-[11px] text-etyme-faint mt-1">The first part of the address their Etyme page opens at, before .etyme.com.</p>
              )}
            </div>
          </div>

          {/* Always, whatever is chosen above (founder, 2026-11-12). The
              invitation box above is the one thing that writes to anybody,
              and it is off until somebody ticks it. */}
          <p className="text-sm text-etyme-ink">
            {NEVER_EMAILS}
            {isClient && form.invite && ' The one exception is the invitation you ticked above. Untick it and nothing is sent.'}
          </p>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="btn-primary disabled:opacity-50">
              {submitting ? 'Saving…' : 'Add company'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

