'use client'

import { useCallback, useEffect, useState } from 'react'
import { readJson } from '@/lib/read-response'
import { FormMessage } from '@/components/ui'
import { formatDayLong } from '@/lib/format-date'

/**
 * Settings → Terms and Privacy (Sharath, 2026-12-15). Every door has both
 * pages from day one, on the platform's standard text until the firm writes
 * its own. It is the firm's text: the Owner edits or replaces it here, and
 * every save is kept as a version with who and when. An Admin reads.
 */

type Version = { version: number; writtenAt: string; writtenBy: string; isStandard: boolean; body: string | null }
type Page = { kind: 'TERMS' | 'PRIVACY'; title: string; href: string | null; body: string; isStandard: boolean; standard: string; versions: Version[] }
type View = { pages: Page[]; canSet: boolean }

const URL = '/api/settings/site-legal'

export function SiteLegalPanel() {
  const [v, setV] = useState<View | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [msg, setMsg] = useState<{ tone: 'error' | 'ok'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const take = (d: View) => { setV(d); setDrafts(Object.fromEntries(d.pages.map((p) => [p.kind, p.body]))) }
  const load = useCallback(async () => {
    try { take((await readJson(await fetch(URL))).data) } catch (e: any) { setMsg({ tone: 'error', text: e.message }) }
  }, [])
  useEffect(() => { load() }, [load])

  async function save(kind: Page['kind'], body: string | null, done: string) {
    setBusy(true); setMsg(null)
    try {
      take((await readJson(await fetch(URL, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, body }) }))).data)
      setMsg({ tone: 'ok', text: done })
    } catch (e: any) { setMsg({ tone: 'error', text: e.message }) } finally { setBusy(false) }
  }

  if (!v) return msg ? <FormMessage tone={msg.tone}>{msg.text}</FormMessage> : null
  return (
    <div className="mt-4 space-y-5 border-t border-etyme-rule pt-3" aria-label="Terms and Privacy" data-site-legal-panel="">
      <p className="text-[13px] text-etyme-muted max-w-2xl">
        Your site links to its own Terms and Privacy pages from every page. They start on the platform&rsquo;s standard text. Edit or replace them with your own; every saved version is kept.
      </p>
      {v.pages.map((p) => {
        const draft = drafts[p.kind] ?? ''
        const changed = draft.trim() !== p.body.trim()
        return (
          <fieldset key={p.kind} data-legal-kind={p.kind}>
            <legend className="text-[14px] font-medium text-etyme-ink">
              {p.title} · {p.isStandard ? 'standard text' : 'your own text'}
              {p.href && <> · <a className="underline" href={p.href} target="_blank" rel="noreferrer">See it on your site</a></>}
            </legend>
            <textarea
              aria-label={p.title}
              className="mt-2 block w-full min-h-[220px] rounded-[8px] border border-etyme-rule bg-etyme-raised px-2.5 py-1.5 text-[14px] text-etyme-ink"
              value={draft}
              readOnly={!v.canSet}
              onChange={(e) => setDrafts((d) => ({ ...d, [p.kind]: e.target.value }))}
            />
            {v.canSet ? (
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" disabled={busy || !changed} className="rounded-[8px] bg-etyme-ink px-3 py-1.5 text-[14px] text-white disabled:opacity-50" onClick={() => save(p.kind, draft, `${p.title} saved as a new version.`)}>
                  Save {p.title}
                </button>
                {!p.isStandard && (
                  <button type="button" disabled={busy} className="rounded-[8px] border border-etyme-rule px-3 py-1.5 text-[14px]" onClick={() => save(p.kind, null, `${p.title} is back on the standard text. Your earlier versions are kept.`)}>
                    Use the standard text
                  </button>
                )}
              </div>
            ) : (
              <p className="mt-2 text-[13px] text-etyme-muted">The Owner edits this page.</p>
            )}
            {p.versions.length > 0 && (
              <details className="mt-2 text-[13px]">
                <summary className="cursor-pointer text-etyme-muted">Earlier versions ({p.versions.length})</summary>
                <ul className="mt-1 space-y-1" data-legal-versions="">
                  {p.versions.map((x) => (
                    <li key={x.version}>
                      Version {x.version}, {formatDayLong(x.writtenAt.slice(0, 10))}, by {x.writtenBy}: {x.isStandard ? 'back to the standard text' : 'own text'}
                      {v.canSet && x.body !== null && x.body !== draft && (
                        <> · <button type="button" className="underline" onClick={() => setDrafts((d) => ({ ...d, [p.kind]: x.body! }))}>Put this text back in the editor</button></>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </fieldset>
        )
      })}
      {msg && <FormMessage tone={msg.tone}>{msg.text}</FormMessage>}
    </div>
  )
}
