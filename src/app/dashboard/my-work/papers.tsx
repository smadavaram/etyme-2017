'use client'

import { Fragment, useEffect, useState, useCallback } from 'react'
import { readJson } from '@/lib/read-response'
import { Chip } from '@/components/ui'
import {
  paperRows, outstanding, paperworkHeadline, paperworkIntro, rowsInSection, SECTIONS, requestsByFirm,
  isLicenseRow, licenseFieldsFor,
  type PaperRow, type LicenseFields,
} from './paperwork-rows'

/**
 * Your paperwork — the page every chase letter names.
 *
 * ── The crack this closes ──
 *
 * The letters say "Upload it from your Paperwork page." There was no
 * such page, and the section that existed listed the three documents
 * Helena Marsh already holds under a subtitle promising "…and what is
 * still being asked of you". So the one thing a worker is chased for was
 * the one thing her own page could not show her.
 *
 * It is now a page of its own at `/dashboard/my-work/paperwork`, so a
 * letter can name it and land her on it in one click, and the same
 * section still sits on her work page under `id="paperwork"` with a link
 * through. Both doors, one component, so they cannot disagree.
 *
 * ── Four kinds of row ──
 *
 * Something she owes reads as something to act on, with what happens if
 * it does not arrive said in words. Something on file reads as on file,
 * with the day it runs out. Something waived is marked, stays on the
 * list, and is not counted against her. Nothing here is a status code.
 *
 * ── Two kinds of ask are answered in different places ──
 *
 * A document sent for signature is answered here, through
 * `/api/documents/:id/:todo`. An ask that came in a packet is answered
 * at the packet's own link — its id is a packet item and there is no
 * document row behind it, so posting here would post to nothing.
 *
 * ── And the one the letters are actually about ──
 *
 * A requirement nobody has opened a request against had nowhere to post
 * to for a day, and this page said so rather than drawing a button that
 * would 404. `etyme-regulatory` built the door: the row carries
 * `openAskAt` and `documentTypeKey`, and one press asks for a request
 * and then sends the file to it. Two calls, one button, and she is told
 * what happened in the route's own sentence — including the refusal,
 * where she names a document nobody wants.
 */


function toneFor(r: PaperRow): 'attention' | 'verified' | 'action' | 'passive' {
  if (r.kind === 'OWED') return r.waived ? 'passive' : (r.stopsWork ? 'attention' : 'action')
  if (r.kind === 'HELD') return /Ran out|Runs out/.test(r.word) ? 'attention' : 'verified'
  return r.todo ? 'action' : 'passive'
}

export function YourPapers({ standalone = false, onRows }: {
  standalone?: boolean
  /**
   * The rows, once read, for the line at the top of Your work that names
   * a paper that stops the work. One read, so the line and the rows below
   * it cannot disagree.
   */
  onRows?: (rows: PaperRow[]) => void
}) {
  const [rows, setRows] = useState<PaperRow[] | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [fileUrl, setFileUrl] = useState<Record<string, string>>({})
  const [said, setSaid] = useState<string | null>(null)
  const [refused, setRefused] = useState<{ id: string; says: string } | null>(null)
  const [picked, setPicked] = useState<Record<string, File>>({})
  // Which upload forms she opened. Folded by default (founder,
  // 2026-10-19): an asked-for paper is one row with one button, not two
  // open forms with a file chooser and a paste box each.
  const [opened, setOpened] = useState<Record<string, boolean>>({})
  // What she typed in answer to a question asked before any offer.
  const [typed, setTyped] = useState<Record<string, string>>({})
  // A renewed license: its number, who issued it and the new expiry date.
  const [license, setLicense] = useState<Record<string, LicenseFields>>({})
  const licenseOf = (id: string): LicenseFields => license[id] ?? { number: '', issuedBy: '', expiresOn: '' }

  const load = useCallback(async () => {
    setFailed(null)
    try {
      const j = await readJson(await fetch('/api/me/papers'))
      const read = paperRows(j?.data ?? {})
      setRows(read)
      onRows?.(read)
    } catch (e: any) {
      // A page that cannot read its own file says so. An empty list here
      // would tell somebody she owes nothing, which is the one wrong
      // answer that costs her a start.
      setRows(null)
      setFailed(e?.message || 'Your paperwork could not be loaded just now. Try again in a moment.')
    }
    // `onRows` is the page's setter, the same function on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => { load() }, [load])

  const post = (url: string, body: unknown) =>
    fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })

  async function answer(r: PaperRow) {
    setBusy(r.id)
    setSaid(null)
    setRefused(null)
    try {
      // Nobody has opened a request for this one, so the first press
      // opens it and the second half of the same press sends the file.
      // A refusal here — a document nobody is asking her for — lands on
      // the page as the route's own sentence and stops before any file
      // is sent anywhere.
      let id = r.askId ?? (r.id.startsWith('owed:') ? null : r.id)
      if (!id && r.openAskAt && r.documentTypeKey) {
        const opened = await readJson(await post(r.openAskAt, { documentTypeKey: r.documentTypeKey }))
        id = opened?.data?.askId ?? null
        if (!id) throw new Error('Nothing came back to send it to. Try again in a moment.')
      }
      if (!id) throw new Error('There is nowhere to send this one yet.')

      // A question asked before any offer, in place of a document nobody
      // may ask for yet. Her words are the answer, sent as her signed
      // answer, so whoever asked reads what she said and not a tick.
      if (r.todo === 'answer') {
        const words = (typed[r.id] ?? '').trim()
        if (!words) throw new Error('Type your answer first.')
        const j = await readJson(await post(`/api/documents/${id}/sign`, { attests: true, note: words }))
        setSaid(j?.data?.says ?? 'Sent. They will be told you answered.')
        setTyped({ ...typed, [r.id]: '' })
        await load()
        return
      }

      const to = `/api/documents/${id}/${r.todo === 'sign' ? 'sign' : 'upload'}`

      // A license goes on file only with its number, the board that issued
      // it and the day it runs out. They go as fields; where one is missing
      // or the day has passed, the route refuses in its own sentence, which
      // lands beside this row like any other refusal.
      const facts = r.todo === 'upload' && isLicenseRow(r) ? licenseFieldsFor(licenseOf(r.id)) : null

      // She chose a file. It goes as the file — a photograph of a
      // certificate is what somebody standing in a corridor actually
      // has, and for a day this could only be a link to one. The route
      // keeps the bytes and says what it kept, so the page repeats its
      // sentence rather than writing a cheerier one of its own: "Site
      // respirator fit test is on file. Thank you. Kept as image, 1KB."
      //
      // A file too big or of a kind nobody can open comes back 422 or
      // 413 with its own sentence, and `readJson` throws it to the
      // catch below, where it lands beside this row. Nothing is written
      // on either, so there is nothing to undo.
      const file = picked[r.id]
      if (file && r.todo !== 'sign') {
        const form = new FormData()
        form.append('file', file)
        if (facts) for (const [k, v] of Object.entries(facts)) form.append(k, v)
        const sent = await readJson(await fetch(to, { method: 'POST', body: form }))
        setSaid(sent?.data?.says ?? 'Sent. They will be told it has arrived.')
        setPicked(Object.fromEntries(Object.entries(picked).filter(([k]) => k !== r.id)))
        await load()
        return
      }

      // A signature is her word; a link goes as a link, with a license's
      // three facts beside it where the row is a license.
      const body = r.todo === 'sign'
        ? { attests: true }
        : { fileUrl: fileUrl[r.id] ?? '', fileName: file?.name ?? undefined, ...(facts ?? {}) }
      const j = await readJson(await post(to, body))
      setSaid(j?.data?.says ?? 'Sent. They will be told it has arrived.')
      setFileUrl({ ...fileUrl, [r.id]: '' })
      await load()
    } catch (e: any) {
      // A refusal is a sentence about this row, beside this row, and not
      // a green line at the top of the page pretending something worked.
      setRefused({ id: r.id, says: e?.message || 'That did not go through.' })
    } finally {
      setBusy(null)
    }
  }

  const Wrapper = standalone ? 'div' : 'section'

  // ── Loading ───────────────────────────────────────────────────────
  if (rows === null && !failed) {
    return (
      <Wrapper id="paperwork" className="mb-8">
        <h2 className="font-serif text-lg text-etyme-ink mb-1">Your paperwork</h2>
        <p className="text-sm text-etyme-muted">Reading your file…</p>
      </Wrapper>
    )
  }

  // ── Error ─────────────────────────────────────────────────────────
  if (failed) {
    return (
      <Wrapper id="paperwork" className="mb-8">
        <h2 className="font-serif text-lg text-etyme-ink mb-1">Your paperwork</h2>
        <p className="text-sm text-etyme-attention mb-3">{failed}</p>
        <button onClick={load} className="px-4 py-2 border border-etyme-action text-etyme-action bg-transparent rounded text-sm font-medium">
          Try again
        </button>
      </Wrapper>
    )
  }

  const all = rows ?? []
  const todo = outstanding(all)
  const headline = paperworkHeadline(all)
  const intro = paperworkIntro(all)

  return (
    <Wrapper id="paperwork" className="mb-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
        {/* On its own page the h1 above already says it; a second
            heading with the same words reads as two sections. */}
        {!standalone && <h2 className="font-serif text-lg text-etyme-ink">Your paperwork</h2>}
        {!standalone && (
          <a href="/dashboard/my-work/paperwork" className="text-sm text-etyme-action hover:underline">
            Open your paperwork
          </a>
        )}
      </div>
      {intro && <p className="text-sm text-etyme-muted mb-2">{intro}</p>}
      {/* The sentence that was missing: she is told where she stands
          before she reads a single row. */}
      <p className={`text-sm mb-3 ${todo.length ? 'text-etyme-attention' : 'text-etyme-muted'}`}>{headline}</p>

      {said && <p className="mb-2 text-sm text-etyme-verified">{said}</p>}

      {/* ── Empty ───────────────────────────────────────────────────
          Nothing on file and nothing owed. The headline above already
          says so in one sentence (`EMPTY_PAPERWORK`); a box under it
          saying the same thing again in other words was the bug. */}

      {/* The headings come from one list, in reading order, and a row's
          heading is decided by `sectionOf` rather than by its kind — a
          document she has already sent is not still needed from her. */}
      {SECTIONS.map((g) => {
        const group = rowsInSection(all, g.key)
        if (group.length === 0) return null
        // A link names the firm that sent it, one line per firm; every
        // other heading reads its own line once.
        const parts = g.key === 'REQUEST'
          ? requestsByFirm(group)
          : [{ firm: null, says: g.blurb, rows: group }]
        return (
          <div key={g.key} className="mb-5">
            <div className="text-[11px] uppercase tracking-[0.12em] text-etyme-faint font-medium mb-1">{g.title}</div>
            {parts.map((part) => (
            <Fragment key={part.firm ?? ''}>
            <p className="text-xs text-etyme-muted mb-2">{part.says}</p>
            <div className={`bg-etyme-surface border rounded-lg divide-y divide-etyme-rule mb-3 ${
              g.key === 'OWED' && part.rows.some((r) => !r.waived) ? 'border-etyme-attention/30' : 'border-etyme-rule'
            }`}>
              {part.rows.map((r) => (
                <div key={`${r.kind}:${r.id}`} className="p-4 flex flex-wrap items-start gap-3">
                  <div className="flex-1 min-w-[220px]">
                    <div className="text-etyme-ink flex items-center gap-2">
                      {r.name}
                      <Chip tone={toneFor(r)}>{r.word}</Chip>
                    </div>
                    {/* Who asked for it, in their own words. A worker who
                        does not know who wants a document cannot send it
                        to anybody. */}
                    {/* The question itself, in full: she cannot answer a form's name. */}
                    {r.question && <div className="text-sm text-etyme-ink mt-1">{r.question}</div>}
                    {r.from && <div className="text-xs text-etyme-muted mt-1">{r.from}</div>}
                    {!r.from && r.askedBy && <div className="text-xs text-etyme-muted mt-1">{r.askedBy}</div>}
                    {/* What happens if it does not arrive, in a sentence. */}
                    {r.consequence && (
                      <div className={`text-xs mt-1 ${r.stopsWork && !r.waived && !r.awaiting ? 'text-etyme-attention' : 'text-etyme-muted'}`}>
                        {r.consequence}
                      </div>
                    )}
                    {refused?.id === r.id && (
                      <div className="text-xs text-etyme-attention mt-1">{refused.says}</div>
                    )}
                  </div>

                  {r.todo === 'open' && r.link && (
                    <a href={r.link}
                      className="px-4 py-2 border border-etyme-action text-etyme-action bg-transparent rounded text-sm font-medium hover:opacity-90">
                      Answer it
                    </a>
                  )}
                  {r.todo === 'upload' && (!opened[r.id] ? (
                    // Folded: one button. The form below opens on it,
                    // exactly as it was.
                    <button onClick={() => setOpened({ ...opened, [r.id]: true })}
                      className="px-4 py-2 border border-etyme-action text-etyme-action bg-transparent rounded text-sm font-medium hover:opacity-90">
                      Upload
                    </button>
                  ) : (
                    <div className="flex flex-col gap-2 min-w-[260px]">
                      {/* The first way, and the one somebody standing in
                          a hospital corridor actually has: the photo on
                          her phone. */}
                      <label className="text-xs text-etyme-muted">
                        Take a photo or choose a file — up to 10MB
                        <input
                          type="file"
                          accept="image/*,application/pdf,.doc,.docx"
                          onChange={(e) => {
                            const f = e.target.files?.[0]
                            if (f) setPicked({ ...picked, [r.id]: f })
                          }}
                          className="mt-1 block w-full text-sm text-etyme-ink file:mr-3 file:px-3 file:py-2 file:rounded file:border-0 file:text-sm file:font-medium file:bg-transparent file:text-etyme-action file:border file:border-etyme-action"
                        />
                      </label>
                      {/* A license: the three things that make it checkable. */}
                      {isLicenseRow(r) && (
                        <>
                          <label className="text-xs text-etyme-muted">
                            License number
                            <input
                              value={licenseOf(r.id).number}
                              onChange={(e) => setLicense({ ...license, [r.id]: { ...licenseOf(r.id), number: e.target.value } })}
                              className="mt-1 block w-full border border-etyme-rule rounded px-3 py-2 text-sm bg-etyme-raised"
                            />
                          </label>
                          <label className="text-xs text-etyme-muted">
                            Issued by (state or board)
                            <input
                              value={licenseOf(r.id).issuedBy}
                              onChange={(e) => setLicense({ ...license, [r.id]: { ...licenseOf(r.id), issuedBy: e.target.value } })}
                              placeholder="The board or agency that issued it"
                              className="mt-1 block w-full border border-etyme-rule rounded px-3 py-2 text-sm bg-etyme-raised"
                            />
                          </label>
                          <label className="text-xs text-etyme-muted">
                            New expiry date
                            <input
                              type="date"
                              value={licenseOf(r.id).expiresOn}
                              onChange={(e) => setLicense({ ...license, [r.id]: { ...licenseOf(r.id), expiresOn: e.target.value } })}
                              className="mt-1 block w-full border border-etyme-rule rounded px-3 py-2 text-sm bg-etyme-raised"
                            />
                          </label>
                        </>
                      )}
                      {/* The second way, and the one that works today. */}
                      <label className="text-xs text-etyme-muted">
                        Or paste a link to it
                        <input
                          value={fileUrl[r.id] ?? ''}
                          onChange={(e) => setFileUrl({ ...fileUrl, [r.id]: e.target.value })}
                          placeholder="https://…"
                          className="mt-1 block w-full border border-etyme-rule rounded px-3 py-2 text-sm bg-etyme-raised"
                        />
                      </label>
                      <button onClick={() => answer(r)}
                        disabled={busy === r.id || (!picked[r.id] && !(fileUrl[r.id] ?? '').trim())}
                        className="px-4 py-2 border border-etyme-action text-etyme-action bg-transparent rounded text-sm font-medium hover:opacity-90 disabled:opacity-50">
                        {busy === r.id ? 'Sending…' : 'Send it in'}
                      </button>
                    </div>
                  ))}
                  {r.todo === 'answer' && (
                    <div className="flex flex-col gap-2 min-w-[260px] w-full sm:w-auto">
                      <label className="text-xs text-etyme-muted">
                        Your answer
                        <textarea
                          value={typed[r.id] ?? ''}
                          onChange={(e) => setTyped({ ...typed, [r.id]: e.target.value })}
                          rows={3}
                          maxLength={500}
                          className="mt-1 block w-full border border-etyme-rule rounded px-3 py-2 text-sm bg-etyme-raised text-etyme-ink"
                        />
                      </label>
                      <button onClick={() => answer(r)}
                        disabled={busy === r.id || !(typed[r.id] ?? '').trim()}
                        className="px-4 py-2 border border-etyme-action text-etyme-action bg-transparent rounded text-sm font-medium hover:opacity-90 disabled:opacity-50">
                        {busy === r.id ? 'Sending…' : 'Send my answer'}
                      </button>
                    </div>
                  )}
                  {r.todo === 'sign' && (
                    <button onClick={() => answer(r)} disabled={busy === r.id}
                      className="px-4 py-2 border border-etyme-action text-etyme-action bg-transparent rounded text-sm font-medium hover:opacity-90 disabled:opacity-50">
                      Sign as myself
                    </button>
                  )}
                </div>
              ))}
            </div>
            </Fragment>
            ))}
          </div>
        )
      })}
    </Wrapper>
  )
}
