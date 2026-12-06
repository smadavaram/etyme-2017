'use client'

import { useEffect, useState } from 'react'
import { initialOf, type SeatBrand } from '@/lib/one-login'

/**
 * A firm's mark beside its name (decision 161): its logo where its branding
 * yes holds, else its initial on the sunk surface. Look only, drawn as saved.
 */
export function FirmMark({ name, logoUrl, size = 20 }: { name: string; logoUrl: string | null; size?: number }) {
  const box = { width: size, height: size }
  if (logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={logoUrl} alt="" aria-hidden="true" style={box} className="shrink-0 rounded object-contain bg-etyme-raised" />
  }
  return (
    <span aria-hidden="true" style={{ ...box, fontSize: Math.round(size * 0.5) }}
      className="shrink-0 rounded bg-etyme-sunk text-etyme-muted font-semibold grid place-items-center">
      {initialOf(name)}
    </span>
  )
}

/** The session's own seats with their firms' logos, read once (GET /api/auth/doors?seats=1). Empty until it answers. */
export function useSeatBrands(): { seats: SeatBrand[]; staff: boolean; loaded: boolean; signedIn: boolean } {
  const [state, setState] = useState({ seats: [] as SeatBrand[], staff: false, loaded: false, signedIn: false })
  useEffect(() => {
    let off = false
    fetch('/api/auth/doors?seats=1')
      .then((r) => r.json())
      .then((b) => { if (!off) setState({ seats: b?.data?.seats ?? [], staff: !!b?.data?.staff, loaded: true, signedIn: !!b?.data?.signedIn }) })
      .catch(() => { if (!off) setState((s) => ({ ...s, loaded: true })) })
    return () => { off = true }
  }, [])
  return state
}
