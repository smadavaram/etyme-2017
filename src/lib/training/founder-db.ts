import { prisma } from '@/lib/db'
import { pluginOn } from '@/lib/plugins'
import { aiEditsFor } from '@/lib/site-settings-ai'
import {
  LANES, SECTIONS, buySignals, freedomNumber, insuranceChecklist, isBranch, marketAlignment, nextDepth, niche,
  partnersOrSolo, portalConfig, profitMath, lanesPage, snapshot,
  type Branch, type Depth, type FreedomResult, type PortalConfig, type SectionKey, type Sections, type StrengthsResult,
} from './founder-workbook'

/**
 * Decision 171: the founder workbook on the record. Every read is the
 * learner's own firm; every write is her own workbook. Applying it writes
 * her firm's tagline and one "What we supply" page, on her yes.
 */

export interface WorkbookView {
  branch: Branch
  sections: Sections
  approvedDepth: string | null
  appliedAt: string | null
  skippedAt: string | null
  config: PortalConfig
  depth: { next: Depth | null; says: string }
}

async function row(personId: string, companyId: string) {
  return prisma.founderWorkbook.upsert({
    where: { personId_companyId: { personId, companyId } },
    create: { personId, companyId },
    update: {},
  })
}

const laneMatch = (text: string, lane: string): boolean => {
  const l = LANES.find((x) => x.lane === lane)
  const t = text.toLowerCase()
  return Boolean(l?.keys.some((k) => t.includes(k)))
}

/** Open job requests in her record per lane: her own, and those sent to her firm. */
export async function laneCounts(companyId: string, lanes: string[]): Promise<Record<string, number>> {
  if (lanes.length === 0) return {}
  const reqs = await prisma.requirement.findMany({
    where: { status: 'OPEN', OR: [{ companyId }, { invitations: { some: { toCompanyId: companyId } } }] },
    select: { title: true, skills: true },
    take: 2000,
  })
  return Object.fromEntries(lanes.map((lane) => [lane, reqs.filter((r) => laneMatch(`${r.title} ${r.skills.join(' ')}`, lane)).length]))
}

/** Which service steps the record already shows, for the agent's next-step recommendation. */
async function activeDepth(companyId: string): Promise<Partial<Record<Depth, boolean>>> {
  const [placements, pods, training] = await Promise.all([
    prisma.sellContract.count({ where: { companyId } }),
    prisma.pod.count({ where: { companyId } }),
    pluginOn(companyId, 'TRAIN_TO_BENCH'),
  ])
  return { staffing: placements > 0, pods: pods > 0, training }
}

export async function readWorkbook(personId: string, companyId: string): Promise<WorkbookView> {
  const w = await row(personId, companyId)
  const sections = (w.sections ?? {}) as Sections
  return {
    branch: isBranch(w.branch) ? w.branch : 'EMPLOYED',
    sections,
    approvedDepth: w.approvedDepth,
    appliedAt: w.appliedAt?.toISOString() ?? null,
    skippedAt: w.skippedAt?.toISOString() ?? null,
    config: portalConfig(sections, w.appliedAt),
    depth: nextDepth(await activeDepth(companyId)),
  }
}

export type SaveResult = { ok: true; view: WorkbookView; says: string } | { ok: false; says: string; status: number }

/** One section's answers in; its result computed from them and the record; both written to her workbook. */
export async function saveSection(i: { personId: string; companyId: string; firm: string; section: SectionKey; answers: Record<string, unknown>; branch?: unknown }): Promise<SaveResult> {
  const w = await row(i.personId, i.companyId)
  const sections = (w.sections ?? {}) as Sections
  const branch: Branch = isBranch(i.branch) ? i.branch : isBranch(w.branch) ? w.branch : 'EMPLOYED'
  const a = i.answers
  let result: unknown
  switch (i.section) {
    case 'strengths':
      result = niche({ strengths: a.strengths, firm: i.firm })
      if ((result as StrengthsResult).lanes.length === 0) return { ok: false, status: 422, says: 'Name a few strengths we can match to a niche, such as data, nursing or warehouse.' }
      break
    case 'market': {
      const lanes = ((sections.strengths?.result as StrengthsResult | undefined)?.lanes) ?? []
      if (lanes.length === 0) return { ok: false, status: 422, says: 'Finish your strengths first, so we know which niche to check.' }
      result = marketAlignment({ lanes, recordCounts: await laneCounts(i.companyId, lanes), yours: a.evidence })
      break
    }
    case 'freedom': {
      const r = freedomNumber({ branch, ...a })
      if ('refused' in r) return { ok: false, status: 422, says: r.refused }
      result = r
      break
    }
    case 'signals': {
      const since = new Date(Date.now() - 90 * 86_400_000)
      const [leads, questions, jobRequests90d, ai] = await Promise.all([
        prisma.lead.count({ where: { companyId: i.companyId } }),
        prisma.pageAsk.count({ where: { companyId: i.companyId } }),
        prisma.requirementInvitation.count({ where: { toCompanyId: i.companyId, createdAt: { gte: since } } }),
        aiEditsFor(i.companyId),
      ])
      result = buySignals({ leads, questions, jobRequests90d, agentOn: ai.on })
      break
    }
    case 'profit': {
      const f = (sections.freedom?.result ?? null) as FreedomResult | null
      const r = profitMath({ ...a, paidThroughEtyme: a.paidThroughEtyme !== false, freedomMonthly: f?.monthly ?? null } as Parameters<typeof profitMath>[0])
      if ('refused' in r) return { ok: false, status: 422, says: r.refused }
      result = r
      break
    }
    case 'insurance':
      result = insuranceChecklist(a.have)
      break
    case 'partners':
      result = partnersOrSolo({ ownershipMultiplies: a.ownershipMultiplies })
      break
  }
  const next: Sections = { ...sections, [i.section]: { answers: a, result, doneAt: new Date().toISOString() } }
  await prisma.founderWorkbook.update({ where: { id: w.id }, data: { sections: next as object, branch } })
  return { ok: true, view: await readWorkbook(i.personId, i.companyId), says: 'Saved to your workbook.' }
}

/** The founder approves the agent's recommended next service step. */
export async function approveDepth(personId: string, companyId: string): Promise<SaveResult> {
  const v = await readWorkbook(personId, companyId)
  if (!v.depth.next) return { ok: false, status: 422, says: 'Every service step is already in place.' }
  await prisma.founderWorkbook.update({ where: { personId_companyId: { personId, companyId } }, data: { approvedDepth: v.depth.next } })
  return { ok: true, view: await readWorkbook(personId, companyId), says: `Approved: ${v.depth.next} is your next step.` }
}

/**
 * Portal-from-workbook, on her yes: the firm's tagline becomes her positioning
 * and its site gains one "What we supply" page listing her lanes. The tagline
 * and pages are not part of the branding yes, so her approved look stays.
 */
export async function applyToPortal(personId: string, companyId: string): Promise<SaveResult> {
  const v = await readWorkbook(personId, companyId)
  const page = lanesPage(v.config)
  if (!page) return { ok: false, status: 422, says: 'Finish your strengths first, so your portal knows what you supply.' }
  const firm = await prisma.company.findUniqueOrThrow({ where: { id: companyId }, select: { sitePages: true } })
  const pages = (Array.isArray(firm.sitePages) ? firm.sitePages : []) as { slug: string; title: string; body: string }[]
  const merged = [...pages.filter((p) => p.slug !== page.slug), page]
  await prisma.company.update({ where: { id: companyId }, data: { siteTagline: v.config.positioning, sitePages: merged } })
  await prisma.founderWorkbook.update({ where: { personId_companyId: { personId, companyId } }, data: { appliedAt: new Date() } })
  return { ok: true, view: await readWorkbook(personId, companyId), says: 'Your portal now shows your niche and what you supply.' }
}

/** Finish or skip: setup is never blocked. */
export async function skipCourse(personId: string, companyId: string): Promise<SaveResult> {
  await row(personId, companyId)
  await prisma.founderWorkbook.update({ where: { personId_companyId: { personId, companyId } }, data: { skippedAt: new Date() } })
  return { ok: true, view: await readWorkbook(personId, companyId), says: 'Skipped. You can come back to the course any time.' }
}

export async function exportSnapshot(personId: string, companyId: string, firm: string): Promise<Record<string, unknown>> {
  const v = await readWorkbook(personId, companyId)
  return snapshot({ firm, branch: v.branch, sections: v.sections, at: new Date() })
}

export const SECTION_KEYS: readonly SectionKey[] = SECTIONS
