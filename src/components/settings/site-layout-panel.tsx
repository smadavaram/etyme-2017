'use client'

import { useCallback, useEffect, useState } from 'react'
import { readJson } from '@/lib/read-response'
import { FormMessage } from '@/components/ui'
import { LookWarnings } from '@/lib/public-site/site-look-panel'
import { SiteAiPanel } from './site-ai-panel'

/**
 * Settings → the site's layout, look and branding (record 164, decision 179).
 * One picker for the five layouts, one for the look over them, and one form
 * for the visual identity: three separate layers, saved through
 * PATCH /api/settings/site-branding. The Owner saves; an Admin reads.
 * A saved change to the branding clears the Owner's yes, and the reply says
 * so; the yes itself is given under "Before the site goes public". Colors
 * that are hard to read are warned about and kept as typed.
 */

type Social = { label: string; url: string }
type View = {
  template: string
  templateName: string
  templates: { key: string; name: string; says: string }[]
  /** Decision 179: the look over the layout. Null is the layout's own default look. */
  skin?: string | null
  skins?: { key: string; name: string; says: string }[]
  /** Decision 164: the firm's own opt-in to "Runs on Etyme" in its footer. Off unless turned on. */
  runsOnEtyme?: boolean
  tagline: string | null
  branding: {
    logoRef: string | null; primaryColor: string | null; secondaryColor: string | null; fontPairing: string | null
    displayName?: string | null; coverRef?: string | null; faviconRef?: string | null; showContact?: boolean; socialLinks?: Social[]
  }
  fontPairings: { key: string; name: string }[]
  brandingApproved: boolean
  canSet: boolean
  pages?: { slug: string; title: string; body: string }[]
  says?: string
}

const input = 'block w-full rounded-[8px] border border-etyme-rule bg-etyme-raised px-2.5 py-1.5 text-[14px] text-etyme-ink'
const label = 'block text-[12px] font-medium text-etyme-muted'

export function SiteLayoutPanel({ onChanged }: { onChanged?: () => void }) {
  const [v, setV] = useState<View | null>(null)
  const [form, setForm] = useState<View['branding'] & { tagline: string; headFont?: string; bodyFont?: string }>({ logoRef: null, primaryColor: null, secondaryColor: null, fontPairing: null, tagline: '' })
  const [msg, setMsg] = useState<{ tone: 'error' | 'ok'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const take = (d: View) => {
    setV(d)
    const gf = d.branding.fontPairing?.startsWith('gf:') ? d.branding.fontPairing.slice(3).split('|') : null
    setForm({ ...d.branding, socialLinks: d.branding.socialLinks ?? [], showContact: d.branding.showContact !== false, tagline: d.tagline ?? '', headFont: gf?.[0] ?? '', bodyFont: gf?.[1] ?? '' })
  }
  const load = useCallback(async () => {
    try { take((await readJson(await fetch('/api/settings/site-branding'))).data) } catch (e: any) { setMsg({ tone: 'error', text: e.message }) }
  }, [])
  useEffect(() => { load() }, [load])

  async function save(body: unknown, done: string) {
    setBusy(true); setMsg(null)
    try {
      const d = (await readJson(await fetch('/api/settings/site-branding', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }))).data as View
      take(d)
      setMsg({ tone: 'ok', text: d.says ?? done })
      onChanged?.()
    } catch (e: any) { setMsg({ tone: 'error', text: e.message }) } finally { setBusy(false) }
  }

  if (!v) return msg ? <FormMessage tone={msg.tone}>{msg.text}</FormMessage> : null
  const set = (k: string, val: unknown) => setForm((f) => ({ ...f, [k]: val }))
  const social = form.socialLinks ?? []
  const { tagline, ...branding } = form

  const empty = !v.tagline && !v.branding.primaryColor && (v.pages ?? []).length === 0
  return (
    <div className="mt-4 space-y-5 border-t border-etyme-rule pt-3" aria-label="Layout and branding">
      <SiteAiPanel canSet={v.canSet} empty={empty} onApplied={() => { load(); onChanged?.() }} />
      <fieldset>
        <legend className="text-[14px] font-medium text-etyme-ink">Layout · {v.templateName}</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {v.templates.map((t) => (
            <label key={t.key} className={`flex cursor-pointer gap-2 rounded-[8px] border p-3 ${v.template === t.key ? 'border-etyme-ink bg-etyme-surface' : 'border-etyme-rule bg-etyme-raised'}`}>
              <input type="radio" name="site-layout" value={t.key} checked={v.template === t.key} disabled={!v.canSet || busy} onChange={() => save({ template: t.key }, `Layout set to ${t.name}.`)} />
              <span><span className="block text-[14px] text-etyme-ink">{t.name}</span><span className="block text-[12px] text-etyme-muted">{t.says}</span></span>
            </label>
          ))}
        </div>
      </fieldset>

      {v.skins && v.skins.length > 0 && (
        <fieldset>
          <legend className="text-[14px] font-medium text-etyme-ink">Look · {v.skins.find((k) => k.key === v.skin)?.name ?? 'The layout\'s own'}</legend>
          <p className="text-[12px] text-etyme-muted">A look changes surfaces and type size over any layout. Your colors and logo stay your own.</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {[{ key: '', name: 'The layout\'s own', says: 'The look each layout starts with.' }, ...v.skins].map((k) => (
              <label key={k.key || 'default'} className={`flex cursor-pointer gap-2 rounded-[8px] border p-3 ${(v.skin ?? '') === k.key ? 'border-etyme-ink bg-etyme-surface' : 'border-etyme-rule bg-etyme-raised'}`}>
                <input type="radio" name="site-skin" value={k.key} checked={(v.skin ?? '') === k.key} disabled={!v.canSet || busy} onChange={() => save({ skin: k.key || null }, `Look set to ${k.name}.`)} />
                <span><span className="block text-[14px] text-etyme-ink">{k.name}</span><span className="block text-[12px] text-etyme-muted">{k.says}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {v.runsOnEtyme !== undefined && (
        <label className="flex items-center gap-2 text-[14px] text-etyme-ink">
          <input type="checkbox" checked={v.runsOnEtyme} disabled={!v.canSet || busy} onChange={(e) => save({ runsOnEtyme: e.target.checked }, e.target.checked ? 'Your footer now says "Runs on Etyme".' : 'Your footer no longer names Etyme.')} />
          Show &ldquo;Runs on Etyme&rdquo; in your site&rsquo;s footer (off unless you turn it on)
        </label>
      )}

      <form
        className="space-y-3"
        aria-label="Branding"
        onSubmit={(e) => { e.preventDefault(); save({ branding, tagline: tagline || null }, 'Branding saved.') }}
      >
        <div className="flex items-center justify-between gap-3">
          <span className="text-[14px] font-medium text-etyme-ink">Branding</span>
          <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-medium ${v.brandingApproved ? 'bg-etyme-verified-wash text-etyme-verified' : 'bg-etyme-attention-wash text-etyme-attention'}`}>
            {v.brandingApproved ? 'Approved' : 'Not approved'}
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={label}>Display name<input className={input} value={form.displayName ?? ''} onChange={(e) => set('displayName', e.target.value)} disabled={!v.canSet} /></label>
          <label className={label}>Tagline<input className={input} value={tagline} maxLength={140} onChange={(e) => set('tagline', e.target.value)} disabled={!v.canSet} /></label>
          <label className={label}>Logo (https address)<input className={input} value={form.logoRef ?? ''} onChange={(e) => set('logoRef', e.target.value)} disabled={!v.canSet} /></label>
          <label className={label}>Cover image (https address)<input className={input} value={form.coverRef ?? ''} onChange={(e) => set('coverRef', e.target.value)} disabled={!v.canSet} /></label>
          <label className={label}>Favicon (https address)<input className={input} value={form.faviconRef ?? ''} onChange={(e) => set('faviconRef', e.target.value)} disabled={!v.canSet} /></label>
          <label className={label}>Font pairing (quick pick)
            <select className={input} value={form.fontPairing && !form.fontPairing.startsWith('gf:') ? form.fontPairing : ''} onChange={(e) => setForm((f) => ({ ...f, fontPairing: e.target.value || null, headFont: '', bodyFont: '' }))} disabled={!v.canSet}>
              <option value="">{form.headFont ? 'Your own fonts below' : 'Default'}</option>
              {v.fontPairings.map((f) => <option key={f.key} value={f.key}>{f.name}</option>)}
            </select>
          </label>
          <label className={label}>Heading font (any Google Fonts name)<input className={input} placeholder="Playfair Display" value={form.headFont ?? ''} onChange={(e) => set('headFont', e.target.value)} disabled={!v.canSet} /></label>
          <label className={label}>Body font (any Google Fonts name)<input className={input} placeholder="Source Sans 3" value={form.bodyFont ?? ''} onChange={(e) => set('bodyFont', e.target.value)} disabled={!v.canSet} /></label>
          <label className={label}>Primary color<input className={input} placeholder="#1F3A5F" value={form.primaryColor ?? ''} onChange={(e) => set('primaryColor', e.target.value)} disabled={!v.canSet} /></label>
          <label className={label}>Accent color<input className={input} placeholder="#C0622E" value={form.secondaryColor ?? ''} onChange={(e) => set('secondaryColor', e.target.value)} disabled={!v.canSet} /></label>
        </div>
        <LookWarnings branding={{ primaryColor: /^#[0-9a-f]{6}$/i.test(form.primaryColor ?? '') ? form.primaryColor : null, secondaryColor: /^#[0-9a-f]{6}$/i.test(form.secondaryColor ?? '') ? form.secondaryColor : null }} />
        <label className="flex items-center gap-2 text-[14px] text-etyme-ink">
          <input type="checkbox" checked={form.showContact !== false} onChange={(e) => set('showContact', e.target.checked)} disabled={!v.canSet} /> Show the contact block
        </label>
        <fieldset className="space-y-2">
          <legend className={label}>Social links · {social.length} of 6</legend>
          {social.map((l, n) => (
            <div key={n} className="grid grid-cols-[120px_1fr_auto] gap-2">
              <input aria-label={`Link ${n + 1} label`} className={input} value={l.label} onChange={(e) => set('socialLinks', social.map((x, i) => (i === n ? { ...x, label: e.target.value } : x)))} disabled={!v.canSet} />
              <input aria-label={`Link ${n + 1} address`} className={input} value={l.url} onChange={(e) => set('socialLinks', social.map((x, i) => (i === n ? { ...x, url: e.target.value } : x)))} disabled={!v.canSet} />
              <button type="button" className="text-[13px] underline text-etyme-ink" onClick={() => set('socialLinks', social.filter((_, i) => i !== n))} disabled={!v.canSet}>Remove</button>
            </div>
          ))}
          {v.canSet && social.length < 6 && <button type="button" className="text-[13px] underline text-etyme-ink" onClick={() => set('socialLinks', [...social, { label: '', url: '' }])}>+ Add a link</button>}
        </fieldset>
        {v.canSet && <button type="submit" disabled={busy} className="rounded-[8px] bg-etyme-action px-4 py-2 text-[14px] font-medium text-white">Save branding</button>}
      </form>
      {msg && <FormMessage tone={msg.tone}>{msg.text}</FormMessage>}
    </div>
  )
}
