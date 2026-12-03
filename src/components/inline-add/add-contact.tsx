'use client'

/**
 * Add contact, inline from a field that already names the company (D-007,
 * CONTACT). The company is fixed, so the dialog asks only the name and
 * email it needs to choose the person, and two optional facts. Posts to
 * POST /api/contacts, the Contacts page's own route, which emails nobody;
 * a refusal is shown in the route's own sentence (a company not on this
 * firm's list, a person already on file).
 */

import { useState } from 'react'
import { CONTACT_NOBODY_EMAILED, inlineContactAnswer, inlineContactBody } from './rules'

const box = 'w-full px-3 py-2 text-sm border border-etyme-rule rounded-lg focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action'

export function AddContactInline({ atCompanyId, atCompanyName, onClose, onChosen, layer = 'z-[60]' }: {
  atCompanyId: string
  atCompanyName?: string
  onClose: () => void
  onChosen: (made: { id: string; name: string; email: string; says: string }) => void
  layer?: string
}) {
  const [form, setForm] = useState({ name: '', email: '', title: '', phone: '' })
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    // Drawn inside the form it sits beside: React carries a submit up its
    // own tree, so it is stopped here or it would save that form too.
    e.stopPropagation()
    const built = inlineContactBody(form, atCompanyId)
    if ('says' in built) { setError(built.says); return }
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch('/api/contacts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(built.body) })
      const body = await res.json().catch(() => ({}))
      const out = inlineContactAnswer(res.status, body)
      if ('says' in out) { setError(out.says); return }
      onChosen({ ...out.chosen, name: out.chosen.name || form.name.trim() })
      onClose()
    } catch {
      setError('They were not added. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const field = (id: keyof typeof form, label: string, type = 'text') => (
    <div>
      <label htmlFor={`inline-contact-${id}`} className="block text-xs font-semibold text-etyme-muted mb-1">{label}</label>
      <input id={`inline-contact-${id}`} type={type} value={form[id]} onChange={(e) => setForm({ ...form, [id]: e.target.value })} className={box} />
    </div>
  )

  return (
    <div className={`fixed inset-0 ${layer} flex items-center justify-center bg-black/30 p-4`} role="dialog" aria-modal="true" aria-labelledby="inline-contact-title">
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-lg">
        <h2 id="inline-contact-title" className="font-serif text-lg font-semibold text-etyme-ink">Add contact{atCompanyName ? ` at ${atCompanyName}` : ''}</h2>
        <p className="mt-1 text-[13px] text-etyme-muted">{CONTACT_NOBODY_EMAILED}</p>
        <form onSubmit={save} noValidate className="mt-4 space-y-3">
          {field('name', 'Name *')}
          {field('email', 'Email *', 'email')}
          {field('title', 'Job title')}
          {field('phone', 'Phone', 'tel')}
          {error && <p className="text-[13px] text-etyme-attention">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="px-3 py-2 text-sm text-etyme-muted">Cancel</button>
            <button type="submit" disabled={submitting} className="btn-primary disabled:opacity-50">
              {submitting ? 'Adding…' : 'Add and choose'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
