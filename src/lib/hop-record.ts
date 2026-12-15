/**
 * Each hop in a submission chain approves on the record (decision 215,
 * release 2; Pax, 2026-12-14).
 *
 * A chain runs firm → layer → layer → client. Every hop on it writes who
 * approved it, when, and at which hop, as rows that are only ever added
 * (`HopSignoff`). Three parties can approve a hop:
 *
 *   SENDER    the firm sending her on: the seat that pressed send, or the
 *             supplier's standing offer of her to its network, or a key
 *             acting for the firm.
 *   CANDIDATE her own yes to this hop (`lib/hop-approval`), or, where her
 *             own employer sends her, the employment, or, to a client off
 *             Etyme, her yes to being put forward there.
 *   RECEIVER  the firm she was sent to, where the hop carries a
 *             non-solicit: its click-accept.
 *
 * The chain's history is then read from these rows alone (`chainRecord`),
 * and any hop missing an approval it should carry is named, never filled
 * in from somewhere else.
 */
import { prisma } from '@/lib/db'
import { formatDay } from '@/lib/format-date'

export type HopParty = 'SENDER' | 'CANDIDATE' | 'RECEIVER'

/** How the approval was given. */
export type HopVia =
  | 'PERSON'          // a seat at the sending firm pressed send
  | 'SERVICE'         // a key acting for the sending firm, no person
  | 'SIGNED_LINK'     // the sending firm answered a job by its emailed link, no sign-in
  | 'NETWORK_OFFER'   // the supplier's standing offer of her to its network
  | 'HER_YES'         // her yes to this one hop
  | 'EMPLOYMENT'      // her own employer sent her: the employment is the consent
  | 'REPRESENTATION'  // her yes to being put forward at a client off Etyme
  | 'CLICK_ACCEPT'    // the receiving firm accepted the non-solicit

export type Signoff = {
  submissionId: string
  hop: number
  party: HopParty
  via: HopVia
  companyId?: string | null
  approvedById?: string | null
  hopApprovalId?: string | null
  toCompanyId?: string | null
  toEmail?: string | null
  approvedAt?: Date
}

/** No chain is this deep; the guard stops a bad parent link looping. */
const DEEPEST = 12

type Db = Pick<typeof prisma, 'submission' | 'hopSignoff' | 'hopApproval'>

/** Which hop this submission is: 1 for the first firm sending her, counting up. */
export async function hopNumber(submissionId: string, db: Db = prisma): Promise<number> {
  let n = 1
  let at: string | null = submissionId
  for (let i = 0; i < DEEPEST && at; i++) {
    const row: { parentSubmissionId: string | null } | null = await db.submission.findUnique({
      where: { id: at },
      select: { parentSubmissionId: true },
    })
    if (!row?.parentSubmissionId) break
    n++
    at = row.parentSubmissionId
  }
  return n
}

/** Her yes, as it stands on her row: given by her, when she gave it. */
export async function herYes(hopApprovalId: string, db: Db = prisma): Promise<{ approvedById: string; approvedAt: Date } | null> {
  const row = await db.hopApproval.findUnique({
    where: { id: hopApprovalId },
    select: { personId: true, state: true, decidedAt: true },
  })
  if (!row || row.state !== 'APPROVED' || !row.decidedAt) return null
  return { approvedById: row.personId, approvedAt: row.decidedAt }
}

/**
 * Write approvals on the record. Only ever adds: the first approval of a
 * party at a hop stands, and a second write of it changes nothing.
 */
export async function recordHop(rows: Signoff[], db: Db = prisma): Promise<void> {
  if (!rows.length) return
  await db.hopSignoff.createMany({
    data: rows.map((r) => ({
      submissionId: r.submissionId,
      hop: r.hop,
      party: r.party,
      via: r.via,
      companyId: r.companyId ?? null,
      approvedById: r.approvedById ?? null,
      hopApprovalId: r.hopApprovalId ?? null,
      toCompanyId: r.toCompanyId ?? null,
      toEmail: r.toEmail ?? null,
      ...(r.approvedAt ? { approvedAt: r.approvedAt } : {}),
    })),
    skipDuplicates: true,
  })
}

/** Her side of a hop: her yes where there is one, her employer otherwise. */
export async function candidateSignoff(
  hop: { submissionId: string; hop: number; fromCompanyId: string; toCompanyId?: string | null; toEmail?: string | null },
  hopApprovalId: string | null,
  employedBySender: boolean,
  db: Db = prisma,
): Promise<Signoff | null> {
  if (hopApprovalId) {
    const yes = await herYes(hopApprovalId, db)
    if (!yes) return null
    return { ...base(hop), party: 'CANDIDATE', via: 'HER_YES', hopApprovalId, ...yes }
  }
  if (employedBySender) return { ...base(hop), party: 'CANDIDATE', via: 'EMPLOYMENT', companyId: hop.fromCompanyId }
  return null
}

function base(h: { submissionId: string; hop: number; toCompanyId?: string | null; toEmail?: string | null }) {
  return { submissionId: h.submissionId, hop: h.hop, toCompanyId: h.toCompanyId ?? null, toEmail: h.toEmail ?? null }
}

// ── Reading the chain back ─────────────────────────────────────────────

export type SignoffRead = { via: HopVia; by: string | null; byId: string | null; at: Date }

export type HopRead = {
  hop: number
  submissionId: string
  fromCompanyId: string
  from: string
  toCompanyId: string | null
  to: string
  sentAt: Date
  sender: SignoffRead | null
  candidate: SignoffRead | null
  /** Only where the hop carries a non-solicit. */
  receiverNeeded: boolean
  receiver: SignoffRead | null
  /** The approvals this hop should carry and the record does not hold. */
  missing: HopParty[]
  /** Approvals still to come: the receiving firm has not accepted the non-solicit yet. */
  waiting: HopParty[]
}

/**
 * The approvals a hop should carry and does not (missing), and the one
 * still to come (waiting): a non-solicit the receiving firm has not
 * accepted yet is not a gap, it is the hop waiting. One accepted with no
 * approval on the record is a gap. Pure.
 */
export function hopGaps(h: { sender: unknown; candidate: unknown; receiverNeeded: boolean; receiverAccepted: boolean; receiver: unknown }): { missing: HopParty[]; waiting: HopParty[] } {
  const missing: HopParty[] = []
  const waiting: HopParty[] = []
  if (!h.sender) missing.push('SENDER')
  if (!h.candidate) missing.push('CANDIDATE')
  if (h.receiverNeeded && !h.receiver) (h.receiverAccepted ? missing : waiting).push('RECEIVER')
  return { missing, waiting }
}

const VIA_SAYS: Record<HopVia, string> = {
  PERSON: '',
  SERVICE: 'by a key acting for the firm',
  SIGNED_LINK: 'by answering the job from its emailed link',
  NETWORK_OFFER: 'on its standing offer to its network',
  HER_YES: '',
  EMPLOYMENT: 'as her employer',
  REPRESENTATION: 'on her yes to being put forward there',
  CLICK_ACCEPT: '',
}

/** One hop in plain words, as the record holds it. Pure. */
export function hopLine(h: HopRead): string {
  const parts: string[] = [`Hop ${h.hop}: ${h.from} sent the candidate to ${h.to} on ${formatDay(h.sentAt)}.`]
  if (h.sender) {
    const who = h.sender.by ? `${h.sender.by} approved it` : `${h.from} approved it`
    const how = VIA_SAYS[h.sender.via]
    parts.push(`${who}${how ? ` ${how}` : ''} on ${formatDay(h.sender.at)}.`)
  }
  if (h.candidate) {
    parts.push(
      h.candidate.via === 'HER_YES'
        ? `The candidate said yes on ${formatDay(h.candidate.at)}.`
        : `The candidate's consent: ${VIA_SAYS[h.candidate.via]}.`,
    )
  }
  if (h.receiver) {
    parts.push(`${h.receiver.by ?? h.to} accepted the non-solicit for ${h.to} on ${formatDay(h.receiver.at)}.`)
  }
  if (h.missing.length) {
    const say: Record<HopParty, string> = {
      SENDER: 'who at the sending firm approved it',
      CANDIDATE: "the candidate's yes",
      RECEIVER: "the receiving firm's non-solicit accept",
    }
    parts.push(`Not on the record: ${h.missing.map((m) => say[m]).join(', ')}.`)
  }
  if (h.waiting.includes('RECEIVER')) parts.push(`Waiting on ${h.to} to accept the non-solicit.`)
  return parts.join(' ')
}

type ChainRow = {
  id: string
  parentSubmissionId: string | null
  fromCompanyId: string
  toCompanyId: string
  submittedAt: Date
  forwardedVia: string | null
  forwardedAt: Date | null
  forwardedToEmail: string | null
  nonSolicitRequired: boolean
  nonSolicitAcceptedAt: Date | null
  fromCompany: { name: string }
  toCompany: { name: string }
}

const CHAIN_SELECT = {
  id: true, parentSubmissionId: true, fromCompanyId: true, toCompanyId: true, submittedAt: true,
  forwardedVia: true, forwardedAt: true, forwardedToEmail: true, nonSolicitRequired: true, nonSolicitAcceptedAt: true,
  fromCompany: { select: { name: true } }, toCompany: { select: { name: true } },
} as const

/**
 * The whole chain this submission is on, hop by hop, from the record.
 * Every approval comes from `HopSignoff` and nothing else.
 */
export async function chainRecord(submissionId: string, db: Pick<typeof prisma, 'submission' | 'hopSignoff' | 'person'> = prisma): Promise<{ personId: string; hops: HopRead[] } | null> {
  const first = await db.submission.findUnique({ where: { id: submissionId }, select: { personId: true, parentSubmissionId: true } })
  if (!first) return null

  // Up to the first hop.
  let rootId = submissionId
  let parent = first.parentSubmissionId
  for (let i = 0; i < DEEPEST && parent; i++) {
    rootId = parent
    const up: { parentSubmissionId: string | null } | null = await db.submission.findUnique({ where: { id: parent }, select: { parentSubmissionId: true } })
    parent = up?.parentSubmissionId ?? null
  }

  // Then down every branch, each hop one deeper than the one it came from.
  const rows: ChainRow[] = []
  const depth = new Map<string, number>()
  let level = (await db.submission.findMany({ where: { id: rootId }, select: CHAIN_SELECT })) as ChainRow[]
  for (const r of level) depth.set(r.id, 1)
  for (let i = 0; i < DEEPEST && level.length; i++) {
    rows.push(...level)
    const next = (await db.submission.findMany({
      where: { parentSubmissionId: { in: level.map((r) => r.id) } },
      select: CHAIN_SELECT,
    })) as ChainRow[]
    for (const r of next) depth.set(r.id, (depth.get(r.parentSubmissionId!) ?? 1) + 1)
    level = next
  }

  const signoffs = await db.hopSignoff.findMany({
    where: { submissionId: { in: rows.map((r) => r.id) } },
    select: { submissionId: true, hop: true, party: true, via: true, approvedById: true, approvedAt: true, companyId: true },
  })
  const people = await db.person.findMany({
    where: { id: { in: [...new Set(signoffs.map((s) => s.approvedById).filter((x): x is string => !!x))] } },
    select: { id: true, name: true },
  })
  const nameOf = new Map(people.map((p) => [p.id, p.name]))
  const read = (sid: string, hop: number, party: HopParty): SignoffRead | null => {
    const s = signoffs.find((x) => x.submissionId === sid && x.hop === hop && x.party === party)
    if (!s) return null
    // Her own name is never read out here: she is "the candidate".
    const by = party === 'CANDIDATE' ? null : (s.approvedById ? nameOf.get(s.approvedById) ?? null : null)
    return { via: s.via as HopVia, by, byId: s.approvedById, at: s.approvedAt }
  }

  const hops: HopRead[] = []
  const add = (h: Omit<HopRead, 'missing' | 'waiting'> & { receiverAccepted: boolean }) => {
    const { receiverAccepted, ...hop } = h
    hops.push({ ...hop, ...hopGaps(h) })
  }
  for (const r of rows) {
    const hop = depth.get(r.id) ?? 1
    add({
      hop, submissionId: r.id,
      fromCompanyId: r.fromCompanyId, from: r.fromCompany.name,
      toCompanyId: r.toCompanyId, to: r.toCompany.name,
      sentAt: r.submittedAt,
      sender: read(r.id, hop, 'SENDER'),
      candidate: read(r.id, hop, 'CANDIDATE'),
      receiverNeeded: r.nonSolicitRequired,
      receiverAccepted: !!r.nonSolicitAcceptedAt,
      receiver: read(r.id, hop, 'RECEIVER'),
    })
    // A forward by email to a client off Etyme is a hop of its own,
    // written on the submission it went out from. Who sent it is the
    // firm on its sender row; without one, the firm that received it.
    if (r.forwardedVia === 'EMAIL' && r.forwardedToEmail) {
      const by = signoffs.find((x) => x.submissionId === r.id && x.hop === hop + 1 && x.party === 'SENDER')?.companyId
      const fromId = by ?? r.toCompanyId
      add({
        hop: hop + 1, submissionId: r.id,
        fromCompanyId: fromId, from: fromId === r.fromCompanyId ? r.fromCompany.name : r.toCompany.name,
        toCompanyId: null, to: r.forwardedToEmail,
        sentAt: r.forwardedAt ?? r.submittedAt,
        sender: read(r.id, hop + 1, 'SENDER'),
        candidate: read(r.id, hop + 1, 'CANDIDATE'),
        receiverNeeded: false,
        receiverAccepted: false,
        receiver: null,
      })
    }
  }
  hops.sort((a, b) => a.hop - b.hop || a.sentAt.getTime() - b.sentAt.getTime())
  return { personId: first.personId, hops }
}
