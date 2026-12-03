'use client'

/**
 * Add consultant, inline from the placement form (D-007 row 1, Pax
 * answer 9). Posts the Add consultant body to POST /api/consultants with
 * forPlacement, so she is recorded as a candidate and nobody is emailed;
 * a person already on the list is chosen, never made twice. The full
 * Add consultant form lives inside the Candidates page and is not shared,
 * so this asks only the required name and email and three optional facts.
 */

import { useEffect, useState } from 'react'
import { ADD_CONSULTANT_FOR, invitationSays, type AddConsultantPurpose, inlineConsultantAnswer, inlineConsultantBody } from './rules'

const box = 'w-full px-3 py-2 text-sm border border-etyme-rule rounded-lg focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action'

export function AddConsultantInline({ onClose, onChosen, layer = 'z-[60]', purpose = 'PLACE' }: {
  onClose: () => void
  onChosen: (made: { id: string; name: string; says: string }) => void
  layer?: string
  /** Why she is added; decides the sentence and the button. */
  purpose?: AddConsultantPurpose
}) {
  const [form, setForm] = useState({ name: '', email: '', headline: '', skills: '', location: '' })
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  // Whether the invitation letter can leave (`mailLeaves`, read by the route
  // this dialog posts to). A failed read says no letter, never a promise.
  const [mail, setMail] = useState<boolean | null>(null)
  useEffect(() => {
    let live = true
    fetch('/api/consultants?limit=1')
      .then((r) => r.json())
      .then((b) => { if (live) setMail(b?.data?.mailLeaves === true) })
      .catch(() => { if (live) setMail(false) })
    return () => { live = false }
  }, [])
  const says = invitationSays(mail, purpose)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    // Drawn inside the form it sits beside: React carries a submit up its
    // own tree, so it is stopped here or it would save that form too.
    e.stopPropagation()
    const built = inlineConsultantBody(form)
    if ('says' in built) { setError(built.says); return }
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch('/api/consultants', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(built.body) })
      const body = await res.json().catch(() => ({}))
      const out = inlineConsultantAnswer(res.status, body)
      if ('says' in out) { setError(out.says); return }
      onChosen({ id: out.chosen.id, name: out.chosen.name || form.name.trim(), says: out.chosen.says })
      onClose()
    } catch {
      setError('They were not added. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const field = (id: keyof typeof form, label: string, type = 'text') => (
    <div>
      <label htmlFor={`inline-consultant-${id}`} className="block text-xs font-semibold text-etyme-muted mb-1">{label}</label>
      <input id={`inline-consultant-${id}`} type={type} value={form[id]} onChange={(e) => setForm({ ...form, [id]: e.target.value })} className={box} />
    </div>
  )

  return (
    <div className={`fixed inset-0 ${layer} flex items-center justify-center bg-black/30 p-4`} role="dialog" aria-modal="true" aria-labelledby="inline-consultant-title">
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-lg">
        <h2 id="inline-consultant-title" className="font-serif text-lg font-semibold text-etyme-ink">Add consultant</h2>
        {says && <p className="mt-1 text-[13px] text-etyme-muted">{says}</p>}
        <form onSubmit={save} noValidate className="mt-4 space-y-3">
          {field('name', 'Name *')}
          {field('email', 'Email *', 'email')}
          {field('headline', 'Headline')}
          {field('skills', 'Skills, separated by commas')}
          {field('location', 'Location')}
          {error && <p className="text-[13px] text-etyme-attention">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="px-3 py-2 text-sm text-etyme-muted">Cancel</button>
            <button type="submit" disabled={submitting} className="btn-primary disabled:opacity-50">
              {submitting ? 'Adding…' : ADD_CONSULTANT_FOR[purpose].button}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
