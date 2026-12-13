'use client'

import { useCallback, useEffect, useState } from 'react'
import { readJson } from '@/lib/read-response'

/**
 * The client's own book on its vendor portal (decision 170), drawn only for
 * a signed-in seat at that firm; anyone else sees nothing here, because the
 * route refuses them. The free compliance check comes first: one press reads
 * every approved supplier's insurance standing from the record.
 */

interface Book {
  firm: string
  suppliers: { id: string; name: string; standing: { onFile: number; of: number; current: boolean } }[]
  openJobs: { id: string; title: string; openedOn: string }[]
  pipeline: { stage: string; label: string; count: number }[]
  submitted: number
}

/**
 * The line a visitor reads where the book would be: one sentence, at the
 * foot of the page, never a heading over an empty space at its top.
 */
export function bookSignInLine(firm: string): string {
  return `Work at ${firm}?`
}

export function PortalBookView({ slug, firm, signedIn }: { slug: string; firm: string; signedIn: boolean }) {
  const [book, setBook] = useState<Book | null>(null)
  const [checked, setChecked] = useState(false)

  const load = useCallback(async () => {
    // Signed out, the page asks nobody: a visitor's browser never sends a
    // request that is refused (UI defect R5, "portal 401", 2026-12-13).
    if (!signedIn) return
    const r = await fetch(`/api/portal/${encodeURIComponent(slug)}/book`, { cache: 'no-store' })
    if (!r.ok) return
    const j = await readJson(r)
    if (j?.data) setBook(j.data as Book)
  }, [slug, signedIn])
  useEffect(() => { void load() }, [load])

  // Signed out, or not a seat here: the menu's "Your book" still lands, on one line that says how in.
  // Decision 213: no gray band around one link. UI defect R5 (2026-12-13): no heading over an empty
  // space either; one quiet line, which the page puts at its foot for a visitor.
  if (!book) return (
    <section id="book" data-section="book-signed-out" className="sec plain">
      <div className="in">
        <p className="meta">{bookSignInLine(firm)} <a href={`/login?next=${encodeURIComponent(`/portal/${slug}#book`)}`} className="underline">Sign in to your book</a></p>
      </div>
    </section>
  )
  const missing = book.suppliers.filter((s) => !s.standing.current)
  const top = Math.max(1, ...book.pipeline.map((p) => p.count))
  return (
    <>
      <section id="book" data-section="compliance" className="sec soft">
        <div className="in">
          <h2 className="sec-h">Free compliance check</h2>
          <div className="sec-body">
            {!checked ? (
              <div className="card" data-compliance-start>
                <p className="row-h"><b>{book.suppliers.length} approved {book.suppliers.length === 1 ? 'supplier' : 'suppliers'}</b></p>
                <p className="meta">Reads each supplier&apos;s insurance on file and its expiry date from the record.</p>
                <div className="ctas"><button type="button" className="btn btn-fill" data-run-check onClick={() => setChecked(true)}>Run the compliance check</button></div>
              </div>
            ) : (
              <div className="card flush" data-compliance-result>
                <p className="row-h pad"><b>{missing.length === 0 ? 'Every supplier has insurance on file' : `${missing.length} of ${book.suppliers.length} need insurance on file`}</b></p>
                <div className="overflow-scroll-x"><table className="w-full text-[14px]">
                  <thead><tr><th className="text-left p-3 text-[12px] uppercase tracking-wide opacity-60">Supplier</th><th className="text-left p-3 text-[12px] uppercase tracking-wide opacity-60">Insurance on file</th><th className="text-left p-3 text-[12px] uppercase tracking-wide opacity-60">Standing</th></tr></thead>
                  <tbody>
                    {book.suppliers.map((s) => (
                      <tr key={s.id} data-supplier={s.name} className="border-t">
                        <td className="p-3">{s.name}</td>
                        <td className="p-3 tabular-nums">{s.standing.onFile} of {s.standing.of}</td>
                        <td className="p-3"><span className={`kind ${s.standing.current ? 'k-placed' : ''}`}>{s.standing.current ? 'On file' : 'Missing'}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>
              </div>
            )}
          </div>
        </div>
      </section>
      <section data-section="pipeline" className="sec plain">
        <div className="in">
          <h2 className="sec-h">Submissions · {book.submitted}</h2>
          <div className="sec-body">
            <ol className="grid gap-2" data-pipeline>
              {book.pipeline.map((p) => (
                <li key={p.stage} data-stage={p.stage} className="grid grid-cols-1 sm:grid-cols-[110px_1fr_40px] items-center gap-1 sm:gap-3">
                  <span className="meta">{p.label}</span>
                  <span className="h-3 rounded-full" style={{ width: `${Math.max(2, (p.count / top) * 100)}%`, background: 'var(--t-primary)', opacity: p.count === 0 ? 0.15 : 1 }} />
                  <b className="tabular-nums text-right">{p.count}</b>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>
      <section data-section="your-jobs" className="sec soft">
        <div className="in">
          <h2 className="sec-h">Your open jobs · {book.openJobs.length}</h2>
          <div className="sec-body">
            {book.openJobs.length === 0
              ? <p className="meta">No job is open now.</p>
              : <ul className="grid gap-2 sm:grid-cols-2">{book.openJobs.map((j) => <li key={j.id} className="card" data-your-job={j.id}><b>{j.title}</b><span className="meta">Opened {j.openedOn}</span></li>)}</ul>}
          </div>
        </div>
      </section>
    </>
  )
}
