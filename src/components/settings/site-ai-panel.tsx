'use client'

import { useEffect, useState } from 'react'
import { readJson } from '@/lib/read-response'
import { FormMessage } from '@/components/ui'

/**
 * Record 167: "Ask Etyme to change your site". The Owner writes a request;
 * the reply is a proposal drawn beside the site as it is now. Nothing is
 * saved until the Owner says yes, and the yes is the same save every manual
 * change uses (PATCH /api/settings/site-branding).
 */

type Look = {
  template?: string
  branding?: { primaryColor?: string | null; secondaryColor?: string | null; fontPairing?: string | null; displayName?: string | null }
  tagline?: string | null
  pages?: { slug: string; title: string; body: string }[]
}
type Ask = { proposed: true; proposal: Look & { why: string }; now: Look & { firm: string }; dropped: string[]; apply: Record<string, unknown>; says: string }
type NotProposed = { proposed: false; status: string; says: string; manual: string }

const LAYOUT_NAME: Record<string, string> = { STATIC: 'Pages', PROFILE_FEED: 'Profile feed', RANKED_FEED: 'Ranked list', TIMELINE_FEED: 'Timeline', MARKETPLACE: 'Marketplace', JOB_BOARD: 'Job board', ASK_FIRST: 'Ask first', FEED: 'Feed', BOARD: 'Board' }

function fontsOf(v: string | null | undefined): { head: string; body: string } | null {
  if (!v || !v.startsWith('gf:')) return null
  const [head, body] = v.slice(3).split('|')
  return head && body ? { head, body } : null
}

/** A small drawing of a site: its name, tagline, colors, fonts and layout. */
function Swatch({ label, firm, look }: { label: string; firm: string; look: Look }) {
  const b = look.branding ?? {}
  const f = fontsOf(b.fontPairing)
  const primary = b.primaryColor ?? '#2B2A28'
  const accent = b.secondaryColor ?? primary
  return (
    <figure className="m-0 overflow-hidden rounded-[12px] border border-etyme-rule bg-etyme-raised" data-swatch={label}>
      {f && <link rel="stylesheet" href={`https://fonts.googleapis.com/css2?family=${encodeURIComponent(f.head).replace(/%20/g, '+')}:wght@600&family=${encodeURIComponent(f.body).replace(/%20/g, '+')}:wght@400&display=swap`} />}
      <div className="px-4 py-5 text-white" style={{ background: `linear-gradient(150deg, ${primary}, ${accent})` }}>
        <p className="m-0 font-mono text-[10.5px] uppercase tracking-[0.12em] opacity-80">{label} · {LAYOUT_NAME[look.template ?? ''] ?? look.template}</p>
        <p className="m-0 mt-2 text-[22px] font-semibold leading-tight" style={f ? { fontFamily: `'${f.head}', Georgia, serif` } : { fontFamily: 'var(--font-gelasio), Georgia, serif' }}>{b.displayName || firm}</p>
        <p className="m-0 mt-1 text-[13.5px] opacity-90" style={f ? { fontFamily: `'${f.body}', system-ui, sans-serif` } : undefined}>{look.tagline || 'No tagline yet'}</p>
      </div>
      <figcaption className="flex flex-wrap items-center gap-2 px-4 py-3 text-[12px] text-etyme-muted">
        <span className="inline-block h-3.5 w-3.5 rounded-full border border-etyme-rule" style={{ background: primary }} aria-label={`Primary ${primary}`} />
        <span className="inline-block h-3.5 w-3.5 rounded-full border border-etyme-rule" style={{ background: accent }} aria-label={`Accent ${accent}`} />
        <span>{f ? `${f.head} / ${f.body}` : 'Default fonts'}</span>
        <span className="ml-auto">{(look.pages ?? []).length} {(look.pages ?? []).length === 1 ? 'page' : 'pages'}</span>
      </figcaption>
    </figure>
  )
}

export function SiteAiPanel({ canSet, empty, onApplied }: { canSet: boolean; empty: boolean; onApplied: () => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [ask, setAsk] = useState<Ask | null>(null)
  const [msg, setMsg] = useState<{ tone: 'error' | 'ok'; text: string } | null>(null)
  // AI edits run on the firm's own AI key (Pax, 2026-12-06). Off: the box says so; the form below still works.
  const [edits, setEdits] = useState<{ on: boolean; says: string; topUp?: string } | null>(null)
  useEffect(() => {
    if (!canSet) return
    fetch('/api/settings/site-branding/ask').then((r) => r.json()).then((j) => { if (j?.data) setEdits(j.data) }).catch(() => {})
  }, [canSet])
  const off = edits !== null && !edits.on

  async function send(draft: boolean) {
    setBusy(true); setMsg(null); setAsk(null)
    try {
      const d = (await readJson(await fetch('/api/settings/site-branding/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ request: text, draft }) }))).data as Ask | NotProposed
      if (d.proposed) setAsk(d)
      else setMsg({ tone: 'error', text: `${d.says} ${d.manual}` })
    } catch (e: any) { setMsg({ tone: 'error', text: e.message }) } finally { setBusy(false) }
  }

  async function yes() {
    if (!ask) return
    setBusy(true); setMsg(null)
    try {
      const d = (await readJson(await fetch('/api/settings/site-branding', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ask.apply) }))).data as { says?: string }
      setAsk(null); setText('')
      setMsg({ tone: 'ok', text: d.says ?? 'Applied. Your site shows the change.' })
      onApplied()
    } catch (e: any) { setMsg({ tone: 'error', text: e.message }) } finally { setBusy(false) }
  }

  if (!canSet) return null
  const after: Look | null = ask ? { template: ask.proposal.template ?? ask.now.template, branding: ask.proposal.branding ?? ask.now.branding, tagline: ask.proposal.tagline !== undefined ? ask.proposal.tagline : ask.now.tagline, pages: ask.proposal.pages ?? ask.now.pages } : null

  return (
    <section className="mt-4 rounded-[12px] border border-etyme-rule bg-etyme-surface p-4" aria-label="Ask Etyme to change your site" data-site-ai>
      <div className="flex items-center justify-between gap-3">
        <h3 className="m-0 text-[15px] font-semibold text-etyme-ink">Ask Etyme to change your site</h3>
        <span className="rounded-full bg-etyme-sunk px-2.5 py-0.5 text-[12px] text-etyme-muted" data-ai-edits={off ? 'off' : 'on'}>{off ? 'AI edits off' : 'Nothing saves without your yes'}</span>
      </div>
      {edits && <p className="mt-2 text-[13px] text-etyme-muted" data-ai-edits-says>{edits.says}{edits.topUp && <> <a className="underline" href={edits.topUp} data-top-up>Buy credits</a></>}</p>}
      <form className="mt-3 flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); send(false) }}>
        <label className="sr-only" htmlFor="site-ask">What should change</label>
        <input id="site-ask" className="min-w-0 flex-1 rounded-[8px] border border-etyme-rule bg-etyme-raised px-3 py-2 text-[14px] text-etyme-ink" placeholder="Warmer colors, add our tagline, use the job board layout" value={text} maxLength={600} onChange={(e) => setText(e.target.value)} disabled={busy || off} />
        <button type="submit" disabled={busy || off || !text.trim()} className="rounded-[8px] bg-etyme-action px-4 py-2 text-[14px] font-medium text-white disabled:opacity-60">{busy ? 'Asking…' : 'Ask'}</button>
      </form>
      {empty && (
        <button type="button" className="mt-2 text-[13px] text-etyme-action-press underline" disabled={busy || off || !text.trim()} onClick={() => send(true)}>Draft my site from this one sentence</button>
      )}
      {ask && after && (
        <div className="mt-4" data-site-proposal>
          <div className="grid gap-3 sm:grid-cols-2">
            <Swatch label="Now" firm={ask.now.firm} look={ask.now} />
            <Swatch label="Proposed" firm={ask.now.firm} look={after} />
          </div>
          <p className="mt-3 text-[13.5px] text-etyme-ink">{ask.proposal.why}</p>
          {ask.dropped.length > 0 && <ul className="mt-1 list-disc pl-5 text-[12.5px] text-etyme-muted">{ask.dropped.map((d) => <li key={d}>{d}</li>)}</ul>}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" onClick={yes} disabled={busy} className="rounded-[8px] bg-etyme-action px-4 py-2 text-[14px] font-medium text-white">Yes, apply it</button>
            <button type="button" onClick={() => setAsk(null)} disabled={busy} className="text-[13px] text-etyme-ink underline">Not now</button>
            <span className="text-[12px] text-etyme-muted">{ask.says}</span>
          </div>
        </div>
      )}
      {msg && <div className="mt-3"><FormMessage tone={msg.tone}>{msg.text}</FormMessage></div>}
    </section>
  )
}
