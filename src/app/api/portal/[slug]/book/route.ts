import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { accessActor, recordRefusal, type AccessAction } from '@/lib/access-log'
import { prisma } from '@/lib/db'
import { hasPermission } from '@/lib/permissions'
import { portalBook } from '@/lib/public-site/three-doors-db'

/**
 * GET /api/portal/<slug>/book — a client's own book for its vendor portal
 * (decision 170): its approved suppliers with their standing, its open
 * jobs, and who was put forward as counts by stage. A seat at that firm
 * that reads its jobs only. Never a rate, never a firm below one of its
 * suppliers. Any other caller is refused in a sentence, logged first.
 */
const READ = 'VENDOR_PORTAL_READ' as string as AccessAction
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const company = await prisma.company.findFirst({ where: { slug }, select: { id: true, name: true } })
  const mine = company && caller.company?.id === company.id
  if (!company || !mine || !hasPermission(caller.permissions, 'requirements.read')) {
    await recordRefusal([company ? { companyId: company.id } : caller.person.id], {
      ...accessActor(caller), action: READ,
      reason: !company ? 'Refused a vendor portal: no such firm.' : !mine ? 'Refused a vendor portal: another firm’s book.' : 'Refused a vendor portal: the seat does not read jobs.',
    })
    return NextResponse.json(
      { error: { code: 'FORBIDDEN', message: company && mine ? 'Your role does not read jobs. Ask your Owner for access.' : 'A firm’s portal book is read only by its own team.' } },
      { status: 403, headers: NO_STORE },
    )
  }
  const book = await portalBook(company.id)
  return NextResponse.json({ data: { firm: company.name, ...book } }, { headers: NO_STORE })
}
