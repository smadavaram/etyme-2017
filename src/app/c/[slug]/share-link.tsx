'use client'

import { useState } from 'react'

/** Copies the page's own address. Nothing is sent anywhere; she shares it herself. */
export function ShareLink({ path }: { path: string }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${path}`)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }
  return (
    <button type="button" className="btn btn-light sm" style={{ marginLeft: 'auto' }} data-share-page onClick={() => void copy()}>
      {copied ? 'Link copied' : 'Share'}
    </button>
  )
}
