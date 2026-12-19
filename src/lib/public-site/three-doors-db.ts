/**
 * The three doors' readers (decision 170). Each reads the one record and
 * hands the pure rules in `./three-doors` what they need. Nothing here
 * writes, and nothing reads a firm below the one a client pays.
 */
import { issuedInForce, publicCertifications, publicProfileOf, type PublicCertification } from '@/lib/public-profile-link'
import { prisma } from '@/lib/db'
import { isOn } from '@/lib/plugins'
import { pageIsLive, type Portfolio } from '@/lib/consultant-portfolio'
import { portfolioOf } from '@/lib/portfolio-data'
import { trackOf } from '@/lib/training/courses'
import {
  confirmedTracks, pipelineStages, portalSuppliers, publicPodCard, sectionsShown, supplierStanding,
  doorsOf, type Door, type PodCard, type PipelineStage, type ResumeSection,
} from './three-doors'

/** A firm's listed teams, where its Project teams plugin is on. Empty otherwise. */
export async function listedPods(companyId: string, pluginsOn: readonly string[] | null): Promise<PodCard[]> {
  if (!isOn(pluginsOn, 'PODS')) return []
  const pods = await prisma.pod.findMany({
    where: { companyId, archivedAt: null, publicListedAt: { not: null } },
    orderBy: { name: 'asc' },
    select: {
      name: true, description: true, archivedAt: true, publicListedAt: true,
      roles: { orderBy: { sortOrder: 'asc' }, select: { title: true, headcount: true, skills: true, members: { select: { id: true } } } },
    },
  })
  return pods.map(publicPodCard).filter((p): p is PodCard => p !== null)
}

export type PortalBook = {
  suppliers: { id: string; name: string; standing: { onFile: number; of: number; current: boolean } }[]
  openJobs: { id: string; title: string; openedOn: string }[]
  pipeline: { stage: PipelineStage; label: string; count: number }[]
  submitted: number
}

/** A client's own book for its vendor portal: counts and names it may read, never a rate. */
export async function portalBook(companyId: string, now = new Date()): Promise<PortalBook> {
  const [register, msas, jobs, subs] = await Promise.all([
    prisma.counterparty.findMany({
      where: { companyId, relationship: 'SUPPLIER', status: 'ACTIVE' },
      select: { otherCompany: { select: { id: true, name: true } } },
    }),
    prisma.masterAgreement.findMany({ where: { clientId: companyId }, select: { vendor: { select: { id: true, name: true } } } }),
    prisma.requirement.findMany({
      where: { companyId, status: 'OPEN' },
      orderBy: { createdAt: 'desc' },
      take: 12,
      select: { id: true, title: true, createdAt: true },
    }),
    prisma.submission.findMany({ where: { requirement: { companyId } }, select: { status: true } }),
  ])
  const suppliers = portalSuppliers([...register.map((r) => r.otherCompany), ...msas.map((m) => m.vendor)])
  const verifs = suppliers.length
    ? await prisma.verification.findMany({
        where: { companyId: { in: suppliers.map((s) => s.id) } },
        select: { companyId: true, type: true, status: true, expiresAt: true },
      })
    : []
  return {
    suppliers: suppliers.map((s) => ({
      ...s,
      standing: supplierStanding(verifs.filter((v) => v.companyId === s.id).map((v) => ({ type: v.type, status: v.status, expiresAt: v.expiresAt })), now),
    })),
    openJobs: jobs.map((j) => ({ id: j.id, title: j.title, openedOn: j.createdAt.toISOString().slice(0, 10) })),
    pipeline: pipelineStages(subs),
    submitted: subs.length,
  }
}

export type Resume = {
  slug: string
  photoUrl: string | null
  portfolio: Portfolio
  shown: ResumeSection[]
  /** Courses she finished with every project confirmed by a person (decision 168). */
  completions: { title: string }[]
  /** Decision 211 addition 3: education lines and certification titles, never the résumé quote or the file. */
  education: string[]
  /** Each with its grade: Proven, Evidenced or Claimed (Pax, 2026-12-15). */
  certifications: PublicCertification[]
}

/** A worker's own page with only the sections she turned on. Null when the page is off. */
export async function resumeOf(slug: string): Promise<Resume | null> {
  const profile = await prisma.consultantProfile.findFirst({
    where: { slug },
    select: {
      slug: true, pageLiveAt: true, personId: true, photoUrl: true,
      showSkillsAt: true, showCompletionsAt: true, showPlacementsAt: true,
      showEducationAt: true, showCertificationsAt: true, education: true, certifications: true,
      person: { select: { name: true } },
    },
  })
  if (!profile || !pageIsLive(profile)) return null
  const portfolio = await portfolioOf(slug)
  if (!portfolio) return null
  const [enrollments, graded] = await Promise.all([
    prisma.enrollment.findMany({
      where: { personId: profile.personId, completedAt: { not: null } },
      select: { trackKey: true, completedAt: true, course: { select: { title: true } } },
    }),
    prisma.projectSubmission.findMany({
      where: { personId: profile.personId },
      select: { trackKey: true, levelKey: true, status: true, score: true, passMark: true },
    }),
  ])
  const ok = confirmedTracks(enrollments, graded, (k) => trackOf(k)?.levels.map((l) => l.key) ?? [])
  const completions = enrollments
    .filter((e) => e.trackKey && ok.includes(e.trackKey))
    .map((e) => ({ title: e.course.title }))
  const certs = await prisma.certification.findMany({ where: { enrollment: { personId: profile.personId } }, select: { title: true, expiresAt: true } })
  // An allow-list (`publicProfileOf`): nothing else on her record reaches this page.
  const pub = publicProfileOf({
    name: profile.person.name,
    headline: portfolio.headline,
    skills: [],
    education: profile.education,
    certifications: publicCertifications({ issued: issuedInForce(certs, new Date()), typedByHer: profile.certifications }),
  })
  return {
    slug: profile.slug!, photoUrl: profile.photoUrl, portfolio, shown: sectionsShown(profile), completions,
    education: pub.education, certifications: pub.certifications,
  }
}

/**
 * The doors a firm holds, read from its relationships (decision 170): it
 * sells where it is a supplier to anybody or keeps a bench, and it buys
 * where it has suppliers of its own or is a client. One firm may hold both,
 * on one record and one sign-in.
 */
export async function doorsHeld(slug: string): Promise<{ id: string; doors: Door[] } | null> {
  const c = await prisma.company.findFirst({ where: { slug }, select: { id: true, kind: true } })
  if (!c) return null
  const [buysFrom, msaAsClient, sellsTo, sellLines] = await Promise.all([
    prisma.counterparty.count({ where: { companyId: c.id, relationship: 'SUPPLIER' } }),
    prisma.masterAgreement.count({ where: { clientId: c.id } }),
    prisma.counterparty.count({ where: { otherCompanyId: c.id, relationship: 'SUPPLIER' } }),
    prisma.sellContract.count({ where: { companyId: c.id } }),
  ])
  const buys = c.kind === 'CLIENT' || c.kind === 'MSP' || buysFrom + msaAsClient > 0
  const sells = c.kind !== 'CLIENT' && (sellsTo + sellLines > 0 || c.kind === 'VENDOR' || c.kind === 'GSI')
  return { id: c.id, doors: doorsOf({ sells, buys }) }
}
