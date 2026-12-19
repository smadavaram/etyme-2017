/**
 * A colleague's seat, with the Member role at once.
 *
 * Decided by the founder, 2026-10-07: a colleague who signs in on a
 * claimed domain gets a seat with a default role at once, and the owner
 * is told who joined and what to give them. Member reads the holder's own
 * work and nothing else (lib/company-defaults), so a stranger who shares a
 * domain learns nothing about the firm, and a real colleague is not left
 * looking at a page that refuses them while somebody remembers to act.
 *
 * Two doors seat a colleague this way: a Microsoft or Google sign-in on a
 * claimed domain (`app/api/onboarding`), and a password sign-up naming a
 * company's Etyme address from the owner's own email domain
 * (`lib/password-door`). One function, so both seat the same way.
 *
 * A company formed before Member existed gets it here, the same way the
 * access screen would give it to them (ensureDefaultRoles).
 *
 * A firm on a lifetime plan stops at its seat limit on this door too
 * (Fable review, 2026-12-14). A seat needs the firm's own domain AND an
 * internal role (owner ruling, 2026-12-14), and Member holds no role, so a
 * colleague joining as Member takes no seat; the limit bites when somebody
 * gives them one. The check stays here so a firm whose Member was edited
 * into a real role is still held. A refusal is written before it is
 * returned, in the plan's own words, and the colleague reads whom to ask.
 */

import { prisma } from '@/lib/db'
import { MEMBER_ROLE } from '@/lib/company-defaults'
import { ensureDefaultRoles } from '@/lib/company-roles'
import { tellOwnerSomebodyJoined } from '@/lib/notify/joined'
import { recordRefusal } from '@/lib/access-log'
import { lifetimeSeatRoom } from '@/lib/money/appsumo-db'
import { joinCapSays } from '@/lib/money/appsumo'

export async function seatAsMember(personId: string, companyId: string): Promise<{ ok: true; roleName: string } | { ok: false; says: string }> {
  // Always, not only when Member is missing: a company formed before
  // 2026-10-08 holds a Member that read the firm's contracts and hours,
  // and the colleague arriving now is seated on the corrected one.
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { kind: true, name: true } })
  await ensureDefaultRoles(companyId, company?.kind ?? 'VENDOR')
  const role = await prisma.role.findFirst({ where: { companyId, name: MEMBER_ROLE }, select: { id: true, name: true, permissions: true } })
  const joiner = await prisma.person.findUnique({ where: { id: personId }, select: { primaryEmail: true } })
  const room = await lifetimeSeatRoom({ companyId, type: 'EMPLOYEE', role: role ? { name: role.name, permissions: role.permissions as string[] | null } : null, email: joiner?.primaryEmail ?? null })
  if (!room.ok) {
    await recordRefusal([{ companyId }], { actorPersonId: personId, action: 'DESK_CHANGE', reason: room.says })
    return { ok: false, says: joinCapSays(company?.name ?? 'This firm') }
  }
  await prisma.context.create({
    data: { personId, type: 'EMPLOYEE', companyId, roleId: role?.id ?? null },
  })
  // Conversation's notice: every owner and admin, and the joiner. Never throws.
  void tellOwnerSomebodyJoined(companyId, personId, MEMBER_ROLE)
  return { ok: true, roleName: MEMBER_ROLE }
}
