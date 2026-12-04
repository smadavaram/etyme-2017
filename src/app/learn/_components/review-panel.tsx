'use client'
import { useEffect, useState } from 'react'

type Mine = { stars: number; text: string; consentName: boolean; consentTrack: boolean; publishedAt: string | null; withdrawnAt: string | null }

/**
 * At the end of a finished track: her stars, her review, and her own yes to
 * publishing it. Nothing is published unless she ticks it, and her name and
 * the track show only where she ticks those too. What she writes is kept as
 * written; she can withdraw it, and it stops showing.
 */
export function ReviewPanel({ tenant, track }: { tenant: string; track: string }) {
  const [mine, setMine] = useState<Mine | null | undefined>(undefined)
  const [stars, setStars] = useState(0)
  const [text, setText] = useState('')
  const [publish, setPublish] = useState(false)
  const [showName, setShowName] = useState(false)
  const [showTrack, setShowTrack] = useState(false)
  const [says, setSays] = useState<string | null>(null)
  const load = () => fetch(`/api/learn/${tenant}/review?track=${track}`, { credentials: 'same-origin' })
    .then(async (r) => { if (r.ok) { const j = await r.json(); setMine(j.data.complete ? j.data.review : undefined) } })
    .catch(() => {})
  useEffect(() => { load() }, [tenant, track]) // eslint-disable-line react-hooks/exhaustive-deps
  async function send() {
    const r = await fetch(`/api/learn/${tenant}/review`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ track, stars, text, publish, showName, showTrack }) })
    const j = await r.json().catch(() => null)
    if (r.ok) { setSays(null); load() } else setSays(j?.error?.message ?? 'That did not go through.')
  }
  async function withdraw() {
    const r = await fetch(`/api/learn/${tenant}/review?track=${track}`, { method: 'DELETE' })
    const j = await r.json().catch(() => null)
    if (r.ok) { setSays(null); load() } else setSays(j?.error?.message ?? 'That did not go through.')
  }
  if (mine === undefined) return null
  return (
    <div className="learn-example mt-4" data-review-panel>
      <h2 className="text-lg font-semibold">Review this track</h2>
      {mine ? (
        <>
          <p className="mt-1" aria-label={`${mine.stars} of 5 stars`}>{'★'.repeat(mine.stars)}{'☆'.repeat(5 - mine.stars)}</p>
          <p className="mt-1 whitespace-pre-line">{mine.text}</p>
          <p className="mt-2">{mine.withdrawnAt ? 'Withdrawn. It is not shown anywhere.' : mine.publishedAt ? 'Published as you wrote it.' : 'Not published. Only you see it.'}</p>
          {mine.publishedAt && !mine.withdrawnAt && <button className="underline mt-2" onClick={withdraw}>Withdraw it</button>}
        </>
      ) : (
        <>
          <div className="mt-2 flex gap-1" role="radiogroup" aria-label="Stars">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n} of 5 stars`} onClick={() => setStars(n)}>{n <= stars ? '★' : '☆'}</button>
            ))}
          </div>
          <label className="block mt-2">Your review
            <textarea className="block w-full mt-1" rows={4} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <p className="mt-2">It is kept exactly as you write it. Nobody edits it.</p>
          <label className="block mt-2"><input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} /> Yes, publish my review on the course page</label>
          {publish && (
            <>
              <label className="block ml-6"><input type="checkbox" checked={showName} onChange={(e) => setShowName(e.target.checked)} /> Show my name</label>
              <label className="block ml-6"><input type="checkbox" checked={showTrack} onChange={(e) => setShowTrack(e.target.checked)} /> Show the track I finished</label>
            </>
          )}
          <button className="learn-run mt-2" onClick={send}>Send my review</button>
        </>
      )}
      {says && <p className="learn-no mt-2">{says}</p>}
    </div>
  )
}
