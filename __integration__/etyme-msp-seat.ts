import { prisma } from './harness'
import { ensureEtymeTenant } from '@/lib/money/etyme-tenant'

/**
 * SETUP for fee tests (decision 210): Etyme's fee applies only where Etyme is
 * the MSP in the flow, so a story about the fee first seats Etyme's own record
 * in the client's whole program, from long before the story's first day.
 * Written here as rows; granting a seat on a screen is the seat door's test.
 */
export async function seatEtymeAsMsp(clientCompanyId: string, validFrom: Date = new Date(Date.UTC(2020, 0, 1))): Promise<string> {
  const staff = await prisma.person.upsert({ where: { primaryEmail: 'staff@etyme-msp-seat.example' }, update: {}, create: { name: 'Etyme Staff', primaryEmail: 'staff@etyme-msp-seat.example' } })
  const etyme = await ensureEtymeTenant(prisma, staff.id)
  const role = await prisma.role.findFirstOrThrow({ where: { companyId: clientCompanyId }, select: { id: true } })
  const by = await prisma.context.findFirstOrThrow({ where: { companyId: clientCompanyId }, select: { personId: true } })
  const held = await prisma.programSeat.findFirst({ where: { clientCompanyId, officeCompanyId: etyme.id, orgUnitId: null, revokedAt: null }, select: { id: true } })
  if (!held) {
    await prisma.programSeat.create({
      data: { clientCompanyId, officeCompanyId: etyme.id, roleId: role.id, grantedById: by.personId, grantedAt: validFrom, validFrom, reason: 'Etyme runs our contingent program as the MSP.' },
    })
  }
  return etyme.id
}
