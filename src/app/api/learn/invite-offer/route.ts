import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { readInvite } from '@/lib/bench-invite'
import { learnTenant } from '@/lib/training/learn-read'

/**
 * GET /api/learn/invite-offer?token=…
 *
 * The onboarding course offered on a bench invitation she has not answered
 * (Pax, 2026-12-12, Trainings integration piece 3). The signed invitation
 * link is the only key; no sign-in. Answers the firm's own learning site,
 * and only while that site is open and the invitation still waits.
 * Reading it changes nothing and sends nothing; lessons open signed out
 * (decision 181), so following it asks nothing of her either.
 */
export async function GET(request: NextRequest) {
  const invite = readInvite(request.nextUrl.searchParams.get('token'))
  const none = NextResponse.json({ data: null })
  if (!invite) return none
  const listing = await prisma.benchListing.findUnique({ where: { id: invite.listingId }, select: { state: true, revokedAt: true, company: { select: { slug: true } } } })
  if (!listing || listing.state !== 'INVITED' || listing.revokedAt) return none
  const site = await learnTenant(listing.company.slug)
  if (!site) return none
  return NextResponse.json({ data: { firm: site.name, href: `/learn/${site.slug}` } })
}
