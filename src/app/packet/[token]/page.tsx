'use client'

import { readJson } from '@/lib/read-response'
import { plainDate } from '@/lib/plain-date'
import { TokenPageFrame } from '@/lib/public-site/token-page-frame'
import { TYPE } from '@/lib/public-site/grid'

import { useEffect, useState, useCallback } from 'react'

/**
 * The page a stranger opens.
 *
 * No sign-in, no account, no navigation into the rest of the system. A
 * supplier's office manager has a certificate of insurance in their
 * downloads folder and ninety seconds of goodwill, and every step between
 * those two facts loses some of it.
 *
 * So: what you need, why, and a button per item. Nothing else.
 */

interface Item {
  id: string
  label: string
  hint: string
  required: boolean
  state: string
  fileName: string | null
  fileUrl: string | null
  receivedAt: string | null
  note: string | null
}

interface Packet {
  /** COLLECT — they are asking us. SEND — they are giving us theirs. */
  direction: string
  label: string
  from: string
  about: string | null
  greeting: string | null
  reopenedReason: string | null
  expiresAt: string
  complete: boolean
  progress: { total: number; received: number; complete: boolean; examined?: boolean; summary: string }
  items: Item[]
}

export default function PacketPage({ params }: { params: { token: string } }) {
  const { token } = params
  const [packet, setPacket] = useState<Packet | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [flash, setFlash] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/packet/${token}`)
      const body = await readJson(res)
      setPacket(body.data)
      setError(null)
    } catch (e: any) {
      setError(e.message)
    }
  }, [token])

  useEffect(() => { load() }, [load])

  async function send(item: Item, file: File) {
    setBusy(item.id)
    setFlash(null)
    try {
      // The file itself, as a form. Until 2026-10-21 this sent the file's
      // name and nothing else, and the request read as answered.
      const form = new FormData()
      form.set('itemId', item.id)
      form.set('file', file, file.name)
      const res = await fetch(`/api/packet/${token}`, { method: 'POST', body: form })
      const body = await readJson(res)
      setFlash(body.data.message)
      await load()
    } catch (e: any) {
      setError(e.message)
    } finally {
      setBusy(null)
    }
  }

  if (error && !packet) return <TokenPageFrame heading="This link is not usable" lead={error} />
  if (!packet) return <TokenPageFrame heading="Loading…" />

  return (
    <TokenPageFrame heading={packet.label}>
      <div>
        <p className={`${TYPE.eyebrow} text-etyme-faint`}>{packet.from}</p>
        {packet.about && (
          <p className="text-etyme-muted mt-1 text-sm">About {packet.about}</p>
        )}

        {packet.reopenedReason && (
          <div className="mt-5 rounded-lg border border-etyme-attention/30 bg-etyme-attention/5 p-4">
            <p className="text-[13px] text-etyme-ink">{packet.reopenedReason}</p>
          </div>
        )}

        <p className="text-etyme-muted mt-4 text-[15px] leading-relaxed">
          {packet.progress.summary}
        </p>

        {flash && (
          <div className="mt-4 rounded-lg border border-etyme-verified/30 bg-etyme-verified/5 p-3">
            <p className="text-[13px] text-etyme-verified">{flash}</p>
          </div>
        )}
        {error && (
          <div className="mt-4 rounded-lg border border-etyme-attention/30 bg-etyme-attention/5 p-3">
            <p className="text-[13px] text-etyme-attention">{error}</p>
          </div>
        )}

        {packet.direction === 'SEND' && (
          <div className="mt-8 space-y-3">
            {packet.items.map((item) => (
              <div key={item.id} className="bg-etyme-surface border border-etyme-rule rounded-lg p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-[15px] text-etyme-ink">{item.label}</p>
                    {/* The standing at the moment it was sent. Stated so
                        nobody has to open the PDF to find the date. */}
                    <p className="text-[13px] text-etyme-muted mt-0.5">{item.hint}</p>
                  </div>
                  <div className="shrink-0">
                    {item.fileUrl ? (
                      <a
                        href={item.fileUrl}
                        className="inline-block text-[13px] font-semibold text-etyme-action-press underline underline-offset-4 hover:opacity-90"
                      >
                        Download
                      </a>
                    ) : (
                      <span className="text-[12px] text-etyme-faint">On file</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {packet.direction !== 'SEND' && (
        <div className="mt-8 space-y-3">
          {packet.items.map((item) => {
            const done = item.state === 'RECEIVED' || item.state === 'ACCEPTED'
            return (
              <div
                key={item.id}
                className={`bg-etyme-surface border rounded-lg p-4 ${
                  item.state === 'REJECTED' ? 'border-etyme-attention/40' : 'border-etyme-rule'
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-[15px] text-etyme-ink">
                      {item.label}
                      {!item.required && (
                        <span className="ml-2 text-[12px] text-etyme-faint">optional</span>
                      )}
                    </p>
                    <p className="text-[13px] text-etyme-muted mt-0.5">{item.hint}</p>

                    {item.state === 'ACCEPTED' && (
                      <p className="text-[12px] text-etyme-verified mt-1.5">
                        Accepted{item.fileName ? ` — ${item.fileName}` : ''}
                      </p>
                    )}
                    {item.state === 'RECEIVED' && (
                      <p className="text-[12px] text-etyme-muted mt-1.5">
                        Sent{item.fileName ? ` — ${item.fileName}` : ''}. Waiting to be looked at.
                      </p>
                    )}
                    {item.state === 'REJECTED' && (
                      <p className="text-[12px] text-etyme-attention mt-1.5">
                        Sent back: {item.note}
                      </p>
                    )}
                  </div>

                  <div className="shrink-0">
                    <label
                      className={`inline-block px-3 py-1.5 rounded text-[13px] font-medium cursor-pointer transition-colors ${
                        done
                          ? 'border border-etyme-rule text-etyme-muted hover:text-etyme-ink'
                          : 'border border-etyme-rule text-etyme-ink hover:border-etyme-ink'
                      } ${busy === item.id ? 'opacity-50 pointer-events-none' : ''}`}
                    >
                      {busy === item.id ? 'Sending…' : done ? 'Replace' : 'Attach'}
                      <input
                        type="file"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0]
                          if (f) send(item, f)
                          e.target.value = ''
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
        )}

        <p className="text-[12px] text-etyme-faint mt-8">
          {packet.direction === 'SEND' ? (
            <>
              This link works until {plainDate(packet.expiresAt)}, and never longer than the earliest document
              inside it — so nothing here can be read as current after it has lapsed. Ask {packet.from}{' '}
              for a fresh link if you need these again.
            </>
          ) : (
            <>
              This link works until {plainDate(packet.expiresAt)} and only for this request. If it stops working,
              ask {packet.from} for a new one — nothing you have already sent is lost.
            </>
          )}
        </p>
      </div>
    </TokenPageFrame>
  )
}
