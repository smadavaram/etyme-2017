import { prisma } from '@/lib/db'
import { currentLegal, type LegalKind } from './site-legal'

/**
 * The legal page a firm's door shows for one kind, read from that firm's own
 * record by its own slug (the one `publicSite` resolved). Never another
 * firm's: the versions are read under that firm's id only.
 */
export async function readSiteLegal(slug: string, firm: string, kind: LegalKind) {
  const company = await prisma.company.findFirst({ where: { slug }, select: { id: true } })
  const versions = company
    ? await prisma.siteLegalText.findMany({
        where: { companyId: company.id, kind },
        orderBy: { version: 'desc' },
        take: 1,
        select: { version: true, body: true, writtenById: true, writtenAt: true },
      })
    : []
  return currentLegal(kind, firm, versions)
}
