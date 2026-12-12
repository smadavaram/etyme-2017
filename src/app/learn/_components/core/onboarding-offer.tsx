'use client'
import { useEffect, useState } from 'react'

/**
 * On a bench invitation she has not answered: the firm's onboarding course,
 * free, while she decides (Pax, 2026-12-12, piece 3). One line and a link;
 * nothing here answers the invitation.
 */
export function OnboardingOffer({ token }: { token: string }) {
  const [offer, setOffer] = useState<{ firm: string; href: string } | null>(null)
  useEffect(() => {
    let live = true
    void fetch(`/api/learn/invite-offer?token=${encodeURIComponent(token)}`).then(async (r) => { const d = r.ok ? (await r.json()).data : null; if (live) setOffer(d) }).catch(() => {})
    return () => { live = false }
  }, [token])
  if (!offer) return null
  return (
    <p className="mt-6 max-w-[46ch] text-[13px] text-etyme-muted" data-onboarding-offer>
      While you decide: <a href={offer.href} className="text-etyme-action-text underline">{offer.firm}’s onboarding course</a>, free.
    </p>
  )
}
