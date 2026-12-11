/**
 * One door for a firm acting on a candidate's record by its id
 * (decision 211: the public link's ask, the onboarding request, the résumé
 * reading).
 *
 *  - A firm that neither employs her nor lists her is a stranger. It is
 *    answered as a record that does not exist, and its try is logged
 *    first. Her name is never sent to it.
 *  - A firm whose bench invitation she has not answered reads only what
 *    it typed (`firmReadsAt`, lib/consultant-portfolio/before-her-yes).
 *    Every sentence names her as the firm typed her. Routes that would
 *    read her record or her page refuse it with one sentence that does not
 *    move with anything of hers.
 *  - A firm that employs her, or that she said yes to, goes on.
 */
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getCallerContext } from '@/lib/api-context'
import { hasPermission } from '@/lib/permissions'
import { accessActor, recordRefusal } from '@/lib/access-log'
import { firmReadsAt } from '@/lib/consultant-portfolio/before-her-yes'

export type FirmStanding = 'STRANGER' | 'BEFORE_HER_YES' | 'KNOWS_HER'

/** Where a firm stands with her. Pure. */
export function firmStanding(f: { seatHere: boolean; hasLiveListing: boolean; onlyTyped: boolean }): FirmStanding {
  if (!f.seatHere && !f.hasLiveListing) return 'STRANGER'
  if (!f.seatHere && f.onlyTyped) return 'BEFORE_HER_YES'
  return 'KNOWS_HER'
}

/** The one sentence before her yes. It names her as the firm typed her, and nothing of hers. Pure. */
export function beforeHerYesSays(typedName: string, firm: string): string {
  return `${typedName} has not answered ${firm}’s bench invitation yet. This opens after their yes.`
}

type Caller = NonNullable<Awaited<ReturnType<typeof getCallerContext>>['caller']>

export type FirmDoor =
  | { error: NextResponse }
  | {
      caller: Caller
      companyId: string
      firm: string
      standing: Exclude<FirmStanding, 'STRANGER'>
      /** Her name as this firm reads it: what it typed before her yes, her own after. */
      name: string
      profile: { id: string; personId: string }
      /** This firm's listing not taken back, where it has one. */
      listingId: string | null
    }

const notFound = () => NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Consultant not found' } }, { status: 404 })

export async function firmDoor(request: NextRequest, id: string, o: { doing: string; refusedSays: string }): Promise<FirmDoor> {
  const { caller, error } = await getCallerContext(request)
  if (error) return { error: error as NextResponse }
  if (!hasPermission(caller.permissions, 'consultants.write')) {
    return { error: NextResponse.json({ error: { code: 'FORBIDDEN', message: o.refusedSays } }, { status: 403 }) }
  }
  const companyId = caller.company?.id ?? null
  if (!companyId) return { error: notFound() }
  const profile = await prisma.consultantProfile.findUnique({
    where: { id },
    select: {
      id: true, personId: true,
      person: { select: { name: true } },
      listings: { where: { companyId, revokedAt: null }, select: { id: true } },
    },
  })
  if (!profile) return { error: notFound() }

  const seat = await prisma.context.findFirst({ where: { personId: profile.personId, companyId, revokedAt: null }, select: { id: true } })
  const typed = (await firmReadsAt({ companyId, callerPersonId: caller.person.id, consultantIds: [profile.id] })).get(profile.id)?.typed ?? null
  const standing = firmStanding({ seatHere: !!seat, hasLiveListing: profile.listings.length > 0, onlyTyped: typed != null })
  if (standing === 'STRANGER') {
    await recordRefusal([profile.personId], {
      ...accessActor(caller),
      action: 'PROFILE_VIEW',
      reason: `Refused ${o.doing}: the firm neither employs this person nor lists them.`,
    })
    return { error: notFound() }
  }
  return {
    caller: caller as Caller,
    companyId,
    firm: caller.company?.name ?? 'Your firm',
    standing,
    name: typed ? typed.name : profile.person.name,
    profile: { id: profile.id, personId: profile.personId },
    listingId: profile.listings[0]?.id ?? null,
  }
}

/** Refuses a firm that stands before her yes: logged first, one sentence, nothing of hers. */
export async function refuseBeforeHerYes(d: Extract<FirmDoor, { standing: unknown }>, doing: string): Promise<NextResponse> {
  await recordRefusal([d.profile.personId], {
    ...accessActor(d.caller),
    action: 'PROFILE_VIEW',
    reason: `Refused ${doing}: she has not answered this firm's bench invitation.`,
  })
  return NextResponse.json({ error: { code: 'BEFORE_HER_YES', message: beforeHerYesSays(d.name, d.firm) } }, { status: 403 })
}
