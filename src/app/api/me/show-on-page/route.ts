import { NextRequest, NextResponse } from 'next/server'
import { getSessionEmail } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { recordRefusal } from '@/lib/access-log'
import { SHOW_COPY, mayChangeShow, photoAddress, type ShowWhat } from '@/lib/consultant-portfolio/show-on-page'

/**
 * GET   /api/me/show-on-page — per firm, whether her name and photo show on its page
 * PATCH /api/me/show-on-page — { listingId, what: 'NAME' | 'PHOTO', on } or { photoUrl }
 *
 * Record 158, "Also ruled": her own yes, captured first, then written,
 * withdrawable at any time. Authenticated by session, never by a firm's
 * seat: the listing must be her own. Anybody else asking (the firm, its
 * Admin, its Owner) is refused, and the refusal is on the trail before
 * the 403 leaves. Every change is a BENCH_CONSENT_* row in her name.
 */

async function me() {
  const email = await getSessionEmail()
  if (!email) return null
  return prisma.person.findUnique({
    where: { primaryEmail: email },
    select: { id: true, name: true, consultant: { select: { id: true, photoUrl: true } } },
  })
}

const unauthenticated = () =>
  NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Not signed in' } }, { status: 401 })

export async function GET(_request: NextRequest) {
  const person = await me()
  if (!person) return unauthenticated()
  const listings = person.consultant
    ? await prisma.benchListing.findMany({
        where: { consultantId: person.consultant.id, state: 'GRANTED', revokedAt: null },
        orderBy: { grantedAt: 'desc' },
        select: { id: true, showNameOnPageAt: true, showPhotoOnPageAt: true, company: { select: { name: true } } },
      })
    : []
  return NextResponse.json({
    data: {
      photoUrl: person.consultant?.photoUrl ?? null,
      firms: listings.map((l) => ({
        listingId: l.id,
        firm: l.company.name,
        nameLabel: SHOW_COPY.name(l.company.name),
        photoLabel: SHOW_COPY.photo(l.company.name),
        showName: !!l.showNameOnPageAt,
        showPhoto: !!l.showPhotoOnPageAt,
      })),
    },
  })
}

export async function PATCH(request: NextRequest) {
  const person = await me()
  if (!person) return unauthenticated()
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) {
    return NextResponse.json({ error: { code: 'VALIDATION', message: 'Say what to change.' } }, { status: 422 })
  }

  // ── Her photo, on her own record ──────────────────────────────────
  if ('photoUrl' in body) {
    const removing = body.photoUrl === null || body.photoUrl === ''
    const url = removing ? null : photoAddress(body.photoUrl)
    if (!removing && !url) {
      return NextResponse.json(
        { error: { code: 'VALIDATION', field: 'photoUrl', message: 'Give an address that starts with https://.' } },
        { status: 422 }
      )
    }
    await prisma.$transaction([
      prisma.consultantProfile.upsert({
        where: { personId: person.id },
        create: { personId: person.id, skills: [], photoUrl: url },
        update: { photoUrl: url },
      }),
      // A photo removed shows nowhere, so every yes to show it goes with it.
      ...(removing && person.consultant
        ? [prisma.benchListing.updateMany({
            where: { consultantId: person.consultant!.id, showPhotoOnPageAt: { not: null } },
            data: { showPhotoOnPageAt: null },
          })]
        : []),
    ])
    return NextResponse.json({ data: { photoUrl: url } })
  }

  const what = body.what === 'NAME' || body.what === 'PHOTO' ? (body.what as ShowWhat) : null
  if (typeof body.listingId !== 'string' || !what || typeof body.on !== 'boolean') {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'Say which firm, name or photo, and yes or no.' } },
      { status: 422 }
    )
  }
  const on = body.on

  const listing = await prisma.benchListing.findUnique({
    where: { id: body.listingId },
    select: {
      id: true, companyId: true, state: true, revokedAt: true,
      consultant: { select: { personId: true, photoUrl: true } },
      company: { select: { name: true } },
    },
  })
  if (!listing || listing.consultant.personId !== person.id) {
    // Somebody else's listing, or none: only she may decide this.
    await recordRefusal([listing ? { personId: listing.consultant.personId } : { personId: person.id }], {
      actorPersonId: person.id,
      action: 'MARKETING_REQUEST',
      allowed: false,
      reason: listing
        ? `tried to set whether her ${what === 'NAME' ? 'name' : 'photo'} shows on ${listing.company.name}'s page; only she may`
        : `asked to change a page consent on listing ${String(body.listingId).slice(0, 40)}, which does not exist`,
    })
    return NextResponse.json({ error: { code: 'NOT_YOURS', message: SHOW_COPY.notYours } }, { status: 403 })
  }

  const may = mayChangeShow(what, on, listing, !!listing.consultant.photoUrl)
  if (!may.ok) {
    return NextResponse.json({ error: { code: 'NOT_ALLOWED', message: may.says } }, { status: 409 })
  }

  const column = what === 'NAME' ? 'showNameOnPageAt' : 'showPhotoOnPageAt'
  const firm = listing.company.name
  await prisma.$transaction([
    prisma.benchListing.update({ where: { id: listing.id }, data: { [column]: on ? new Date() : null } }),
    prisma.automationLog.create({
      data: {
        companyId: listing.companyId,
        action: on ? 'BENCH_CONSENT_GIVEN' : 'BENCH_CONSENT_DECLINED',
        summary: `${person.name} ${on ? 'agreed to' : 'withdrew'} showing her ${what === 'NAME' ? 'name' : 'photo'} on ${firm}'s page`,
        reason: 'She chose it herself, from her own page.',
        payload: { listingId: listing.id, personId: person.id, said: on ? `SHOW_${what}_ON_PAGE` : `HIDE_${what}_ON_PAGE` },
        // Her own choice. She changes it again on her own page; nobody undoes it for her.
        reversible: false,
      },
    }),
  ])
  return NextResponse.json({
    data: { listingId: listing.id, what, on, message: on ? SHOW_COPY.shown(what, firm) : SHOW_COPY.withdrawn(what, firm) },
  })
}
