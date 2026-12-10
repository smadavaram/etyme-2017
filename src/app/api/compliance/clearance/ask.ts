import { startDaySays, RUNNING_STATES } from '@/lib/document-stages/start-day'
import { randomBytes } from 'crypto'
import { prisma } from '@/lib/db'
import { emit } from '@/lib/events'
import { notify } from '@/lib/notify'
import { hasPermission } from '@/lib/permissions'
import { packetByKey, startPacketFor } from '@/lib/packets'
import { withStartRule } from '@/app/api/contracts/[id]/activate/papers'
import { startWaitsOnFor, withI9Held } from '@/app/api/contracts/[id]/activate/start-facts'
import { ADVERSE_STEPS, startPreview, hrNotice, lineExtras, papersAsked, countWord, type StartPreview } from '@/lib/contract-clearance'
import { possessive } from '@/lib/requisition-approval'
import { employerOfRecord } from '@/app/api/compliance/verifications/record'
import { employedElsewhere } from '@/lib/document-stages/employer'

/**
 * Asking for the papers when somebody is placed, not when somebody tries
 * to start them.
 *
 * ── The gap this closes ──────────────────────────────────────────────
 *
 * `contractClearance` was called from exactly one place: inside the
 * activate route, at the moment the contract manager pressed the button.
 * So the sequence was — the client awards, a draft contract appears, and
 * the first time anybody asks whether this person's paperwork is in
 * order is when somebody tries to start them. The answer then arrives as
 * a refusal, to whoever pressed the button, rather than as work to HR,
 * who is the desk that can actually do something about it.
 *
 * CLAUDE.md already has the sentence for this, learned on the client
 * dashboard: the desk that acts is the desk that hears.
 *
 * ── Two properties it has to have ────────────────────────────────────
 *
 * **Idempotent.** Running it twice asks nobody twice. The nightly
 * credential chase already works this way and for the same reason: a
 * consultant emailed the same link three times stops opening any of
 * them. The key is an open contract-start ask against this person from
 * this firm — not the contract, because the documents belong to the
 * person. An I-9 is not owed once per placement.
 *
 * **Never asks for what is already held.** The clearance resolves
 * against the person's verifications first, so a background check filed
 * in March is not asked for again in September.
 *
 * ── Who is asked for what ────────────────────────────────────────────
 *
 * The worker is asked for the documents a worker owes — the I-9, proof
 * of right to work, a background check, the license they practice on.
 * The firm's own papers — the NDA it writes, its own insurance — are
 * reported to HR as HR's work and no link is emailed, because nobody
 * sends a firm a link to ask itself. The supplier's insurance already
 * has a chase that owns it (`api/cron/watch`, `lib/cover-gap`) and
 * asking here as well would ask the same broker twice.
 */

/**
 * The two things the verdict now says out loud, on the record.
 *
 * Until today an unsigned non-disclosure agreement moved no verdict at
 * all — it sat as "needed" for ever, chased by nobody, and a system that
 * lists something and never acts on it is silently permitting it. And a
 * supplier whose certificate of good standing had lapsed was invisible,
 * because nothing anywhere refused on a type that shipped saying it
 * blocks.
 *
 * Both are recorded here, where the placement is first looked at, rather
 * than inside the arithmetic: a verdict is read on every screen that
 * shows a placement, and a log row written from a read would fire every
 * time somebody opened a page. This runs once, when the papers are asked
 * for, which is when a desk is being told.
 *
 * Neither row does anything. `GOOD_STANDING_LAPSED` records a refusal
 * that `supplierCoverGate` has already made; `NDA_UNSIGNED_WARNED`
 * records a warning that proceeds, with the reason in it. Both are
 * reversible: the moment the paper arrives the verdict changes on its
 * own.
 */
async function recordWhatIsOutstanding(
  contract: { id: string; companyId: string; personId: string; person: { name: string }; company: { name: string } | null },
  preview: StartPreview,
  clientName: string | null
): Promise<void> {
  /** Once per placement per fact. A log that repeats is a log nobody reads. */
  const alreadySaid = async (action: string): Promise<boolean> =>
    !!(await prisma.automationLog.findFirst({
      where: { action, payload: { path: ['contractId'], equals: contract.id } },
      select: { id: true },
    }))

  const nda = [...preview.blocking, ...preview.chasing].find((i) => i.key === 'NDA' || i.key === 'NCA')
  if (nda && !(await alreadySaid('NDA_UNSIGNED_WARNED'))) {
    await prisma.automationLog.create({
      data: {
        companyId: contract.companyId,
        action: 'NDA_UNSIGNED_WARNED',
        summary: `${contract.person.name} is due to start${clientName ? ` at ${clientName}` : ''} with ${nda.label} unsigned`,
        reason:
          `${nda.label} is ${nda.asked ?? 'required before the first day'} and nobody has signed it. ` +
          `The start can go ahead with a reason recorded; the signature is still owed.`,
        payload: { contractId: contract.id, personId: contract.personId, key: nda.key, outcome: preview.outcome },
        reversible: true,
      },
    })
  }

  const standing = preview.coverOutstanding.find(
    (c) => c.key === 'GOOD_STANDING' && (c.standing === 'EXPIRED' || c.standing === 'NOT_YET_VALID')
  )
  if (standing && !(await alreadySaid('GOOD_STANDING_LAPSED'))) {
    await prisma.automationLog.create({
      data: {
        companyId: contract.companyId,
        action: 'GOOD_STANDING_LAPSED',
        summary: `${possessive(contract.company?.name ?? 'The supplier')} certificate of good standing does not cover today`,
        reason:
          `${standing.says} Nobody starts through ${contract.company?.name ?? 'this supplier'} until the state ` +
          `that registered it says it may trade again.`,
        payload: { contractId: contract.id, companyId: contract.companyId, key: standing.key, standing: standing.standing },
        reversible: true,
      },
    })
  }
}

/** The verdict in the clearance's own words, and what was done about it. */
export interface ClearanceAskResult {
  contractId: string
  personName: string
  clientName: string | null
  roleTitle: string | null
  startDate: Date | null
  preview: StartPreview
  /** The packet raised, where one was. */
  packetId: string | null
  /** True where an open ask was already in hand and nothing new went out. */
  alreadyAsked: boolean
  /** Who at the firm was told, by person id. */
  told: string[]
  /** What happened, in a sentence. Never a code. */
  says: string
}

const CERTS = ['INSURANCE_GL', 'INSURANCE_WC', 'INSURANCE_EO', 'INSURANCE_CYBER'] as const

/**
 * Every column the arithmetic reads.
 *
 * Written once and shared by both queries, because a floor read on one
 * side and not the other is how this went wrong before: `validFrom` says
 * when a document starts covering, and `provider` and `result` carry the
 * license number and the state a refusal has to name.
 */
const FLOOR_AND_CEILING = {
  type: true, status: true, issuedAt: true, validFrom: true, expiresAt: true,
  verifiedAt: true, provider: true, result: true, formEdition: true,
} as const

/** Everything the preview needs about one placement. */
async function factsFor(contractId: string) {
  const contract = await prisma.sellContract.findUnique({
    where: { id: contractId },
    select: {
      id: true, companyId: true, personId: true, state: true,
      startDate: true, endDate: true,
      person: { select: { id: true, name: true, primaryEmail: true } },
      company: { select: { id: true, name: true } },
      clientCompany: { select: { id: true, name: true } },
      endClientCompany: { select: { id: true, name: true } },
      requirement: { select: { title: true } },
    },
  })
  if (!contract) return null

  const [personVerifications, supplierCertificates, documentTypes] = await Promise.all([
    prisma.verification.findMany({ where: { personId: contract.personId }, select: { ...FLOOR_AND_CEILING, ...ADVERSE_STEPS } }),
    prisma.verification.findMany({
      where: { companyId: contract.companyId, type: { in: [...CERTS] } },
      select: FLOOR_AND_CEILING,
    }),
    prisma.documentType.findMany({ where: { companyId: contract.companyId } }).catch(() => []),
  ])

  return { contract, personVerifications, supplierCertificates, documentTypes }
}

/** The preview for one placement, on a given day. */
export async function previewFor(contractId: string, now = new Date()): Promise<
  { contract: NonNullable<Awaited<ReturnType<typeof factsFor>>>['contract']; preview: StartPreview } | null
> {
  const facts = await factsFor(contractId)
  if (!facts) return null
  const { contract } = facts

  // The client the person actually stands in front of. Where a prime
  // buys from a sub, the end client is the site and the sentence names it.
  const clientName = contract.endClientCompany?.name ?? contract.clientCompany?.name ?? null

  // What THIS line requires, from the order it is on and from the line
  // itself — the client's own document types included, which is how a
  // furnace floor induction reaches a placement without a migration.
  // Spread last on purpose: it carries the firm's whole standing rather
  // than its insurance alone, and the company dictionaries of both
  // firms rather than the supplier's alone.
  const extras = await lineExtras({ sellContractId: contract.id })

  const preview = startPreview({
    personName: contract.person.name,
    personVerifications: facts.personVerifications as any,
    supplierName: contract.company?.name ?? 'the supplier',
    supplierCertificates: facts.supplierCertificates as any,
    clientName,
    // Read on the first day where that is still ahead — a certificate
    // that lapses the week before the start does not clear the start.
    on: contract.startDate && contract.startDate > now ? contract.startDate : now,
    today: now,
    through: contract.endDate,
    role: contract.requirement?.title ?? null,
    documentTypes: facts.documentTypes as any,
    startDate: contract.startDate ?? null,
    ...extras,
  })

  // Decision 207: the start rule, so HR's preview and the Activate refusal
  // say the same sentences.
  // Background check first (SEQUENCE_AFTER_BGC): the I-9 is not asked of
  // her until the check result is in.
  const rule = await startWaitsOnFor(contract, now)
  const held = withStartRule(preview, rule)
  return { contract, preview: { ...held, askOfPerson: withI9Held(held.askOfPerson, rule.i9MayIssue) } }
}

/**
 * Raise the clearance request for one placement, and tell HR.
 *
 * Safe to call from the award, from the papering of the contract, from
 * a screen, or twice in the same second. `actorPersonId` is whoever
 * caused it — the person who awarded — so the log says who, and null
 * where the system did it on its own.
 */
export async function askForClearance(input: {
  contractId: string
  actorPersonId?: string | null
  now?: Date
}): Promise<ClearanceAskResult | { contractId: string; says: string; preview: null }> {
  const now = input.now ?? new Date()
  const found = await previewFor(input.contractId, now)
  if (!found) {
    return {
      contractId: input.contractId,
      preview: null,
      says: 'There is no placement with that id, so there is nothing to ask for.',
    }
  }
  const { contract, preview } = found
  const clientName = contract.endClientCompany?.name ?? contract.clientCompany?.name ?? null
  const roleTitle = contract.requirement?.title ?? null

  await recordWhatIsOutstanding(contract, preview, clientName)

  const base = {
    contractId: contract.id,
    personName: contract.person.name,
    clientName,
    roleTitle,
    startDate: contract.startDate ?? null,
    preview,
  }

  // ── Already in hand ────────────────────────────────────────────────
  //
  // An open contract-start ask against this person from this firm is the
  // ask. Keyed on the person rather than the contract because the
  // documents are the person's: an I-9 is not owed once per placement,
  // and two placements in one week must not produce two emails.
  const already = await prisma.documentPacket.findFirst({
    where: {
      companyId: contract.companyId,
      subjectPersonId: contract.personId,
      purpose: 'CONTRACT_START',
      completedAt: null,
      cancelledAt: null,
      expiresAt: { gt: now },
    },
    select: { id: true, items: { select: { label: true, state: true } } },
  })

  if (already) {
    return {
      ...base,
      packetId: already.id,
      alreadyAsked: true,
      told: [],
      says: `${contract.person.name} has already been asked for their start paperwork, so nothing was sent again.`,
    }
  }

  // ── Somebody else's employee ───────────────────────────────────────
  //
  // The second Tapin walk, 2026-10-30: Brightmoor sells Ravi's time to
  // Northbend and buys it from Tapin, which employs him. The papers a
  // worker owes go to the firm that employs her, which completes the I-9
  // with her; a prime asking a sub-vendor's W2 directly asks him twice
  // and is told when he answers, which is the wrong firm hearing. So the
  // seller above the employer asks the worker for nothing and says who
  // does; its own papers and its own cover are still its own.
  const employer = preview.askOfPerson.length > 0 ? await employerOfRecord(contract.personId, contract.id) : null
  if (employer && employedElsewhere(employer, contract.companyId)) {
    const told = await tellHR(contract, preview, [], now)
    return {
      ...base,
      packetId: null,
      alreadyAsked: false,
      told,
      says:
        `${employer.name} employs ${contract.person.name} and asks for the start papers. ` +
        `${contract.company?.name ?? 'This firm'} reads them on the placement once they are on file. ${preview.says}`,
    }
  }

  if (preview.askOfPerson.length === 0) {
    // Nothing to ask the worker for. HR still hears where the firm's own
    // papers or its own cover are outstanding — that is its work, and a
    // silent PASS on a placement with lapsed cover is the 2017 bug.
    const told = await tellHR(contract, preview, [], now)
    return {
      ...base,
      packetId: null,
      alreadyAsked: false,
      told,
      says:
        preview.outcome === 'PASS'
          ? `${contract.person.name} has everything on file. Nobody was asked for anything.`
          : `Nothing is ${possessive(contract.person.name)} to produce. ${preview.says}`,
    }
  }

  // ── Somebody to record as having asked ─────────────────────────────
  //
  // HR first, because it is HR's chase; the account owner where a firm
  // has not seated an HR person yet. A firm with nobody at all cannot be
  // recorded as asking, and saying so is better than a packet created by
  // a person who does not exist.
  const staff = await prisma.context.findMany({
    where: { companyId: contract.companyId, revokedAt: null },
    select: { personId: true, role: { select: { permissions: true } } },
  })
  const hr = staff.filter((s) => hasPermission(s.role?.permissions ?? [], 'consultants.write'))
  const creatorId = input.actorPersonId ?? hr[0]?.personId ?? staff[0]?.personId ?? null
  if (!creatorId) {
    return {
      ...base,
      packetId: null,
      alreadyAsked: false,
      told: [],
      says:
        `Nobody at ${contract.company?.name ?? 'the supplier'} has a seat yet, so there is nobody to record as ` +
        `asking for ${possessive(contract.person.name)} paperwork. Invite the person who does HR here, then ask again.`,
    }
  }

  if (!contract.person.primaryEmail) {
    const told = await tellHR(contract, preview, [], now)
    return {
      ...base,
      packetId: null,
      alreadyAsked: false,
      told,
      says:
        `${contract.person.name} has no email address on file, so there is nowhere to send the request. ` +
        `Add an address, then ask again.`,
    }
  }

  const spec = packetByKey(startPacketFor(roleTitle))
  const label = spec?.label ?? 'Starting somebody'
  // "three papers … an I-9, a background check and a professional
  // license": counted in a word and named, never "3 document(s)".
  const papers = papersAsked(preview.askOfPerson)

  // Why they are being asked, written to them. Not "your contract is in
  // DRAFT" — the worker has no idea what that is.
  // The day through the one formatter, and said as past where it is
  // (release walk three: "due to start on 2026-08-09" in November).
  const whenPhrase = contract.startDate
    ? ` ${startDaySays({ startDate: contract.startDate, now, running: RUNNING_STATES.includes(contract.state), clientName })}`
    : ''
  const reason =
    `You have been placed${roleTitle ? ` as ${roleTitle}` : ''}${clientName ? ` at ${clientName}` : ''}.` +
    `${whenPhrase} These are the papers we need before your first day.`

  const packet = await prisma.documentPacket.create({
    data: {
      companyId: contract.companyId,
      packetKey: spec?.key ?? 'CONTRACT_START_W2',
      label,
      purpose: 'CONTRACT_START',
      direction: 'COLLECT',
      subjectPersonId: contract.personId,
      recipientEmail: contract.person.primaryEmail,
      recipientName: contract.person.name,
      token: randomBytes(32).toString('base64url'),
      // Long enough to cover a start that is weeks out, and never open
      // for ever: a link with no end outlives the reason it was sent.
      expiresAt: new Date(now.getTime() + 60 * 86_400_000),
      createdById: creatorId,
      reopenedReason: reason,
      items: {
        create: preview.askOfPerson.map((a, position) => ({
          key: a.key,
          label: a.label,
          hint: a.hint,
          required: a.required,
          position,
          state: 'PENDING',
        })),
      },
    },
    select: { id: true },
  })

  await prisma.automationLog.create({
    data: {
      companyId: contract.companyId,
      action: 'PACKET_REQUESTED',
      summary:
        `Asked ${contract.person.name} for ${papers.counted} before the start` +
        `${clientName ? ` at ${clientName}` : ''}: ${papers.named}`,
      reason:
        `The placement was made, so the papers are asked for now rather than when somebody tries to start them. ` +
        preview.says,
      payload: {
        packetId: packet.id,
        contractId: contract.id,
        personId: contract.personId,
        asked: preview.askOfPerson.map((a) => a.key),
        blocking: preview.blocking.map((b) => b.key),
        outcome: preview.outcome,
        startDate: contract.startDate?.toISOString() ?? null,
      },
      // Cancelling the request undoes this entirely.
      reversible: true,
    },
  })

  void emit({
    type: 'packet.requested',
    companyId: contract.companyId,
    subjectType: 'DocumentPacket',
    subjectId: packet.id,
    actorPersonId: input.actorPersonId ?? null,
    payload: {
      atPlacement: true,
      contractId: contract.id,
      subjectPersonId: contract.personId,
      itemCount: preview.askOfPerson.length,
      outcome: preview.outcome,
    },
  })

  // The worker hears, on their own channel, with the link that is theirs.
  void notify({
    personId: contract.personId,
    companyId: contract.companyId,
    type: 'SYSTEM',
    // The job leads the body and is in the title, so the notice says what
    // it is about wherever it is read, the greeting's one line included.
    title:
      `${contract.company?.name ?? 'Your agency'} needs ${papers.counted} before you start` +
      `${roleTitle ? ` as ${roleTitle}` : ''}: ${papers.named}`,
    body:
      `${roleTitle ?? 'Your placement'}${clientName ? ` at ${clientName}` : ''}` +
      `${contract.startDate ? `, starting ${contract.startDate.toISOString().slice(0, 10)}` : ''}. ` +
      (papers.count === 1 ? `This is the paper we need before your first day: ${papers.named}.` : `These are the papers we need before your first day: ${papers.named}.`),
    entityId: packet.id,
    channel: 'EMAIL',
  })

  const told = await tellHR(contract, preview, preview.askOfPerson.map((a) => a.label), now)

  return {
    ...base,
    packetId: packet.id,
    alreadyAsked: false,
    told,
    says:
      `Asked ${contract.person.name} for ${papers.counted}: ${papers.named}. ` +
      (told.length === 0
        ? 'Nobody else here needed telling.'
        : `Told ${countWord(told.length)} ${told.length === 1 ? 'person' : 'people'} here that the placement needs clearing.`),
  }
}

/**
 * Tell the desk that clears a start that one is coming.
 *
 * `consultants.write` is HR's permission at a staffing firm — the same
 * one the recruiter and the resource manager hold, which is right: those
 * are the three desks that look after the firm's own people. Everyone
 * who holds it hears once, by email as well as in the app, because a
 * person who cannot start is worth leaving the app for.
 *
 * Nobody is told where the paperwork is already in order. A notice that
 * fires on every placement is a click, not a notice.
 */
async function tellHR(
  contract: { id: string; companyId: string; person: { name: string }; requirement: { title: string } | null },
  preview: StartPreview,
  askedOfPerson: string[],
  _now: Date
): Promise<string[]> {
  const notice = hrNotice(preview, {
    personName: contract.person.name,
    roleTitle: contract.requirement?.title ?? null,
    askedOfPerson,
  })
  if (!notice) return []

  const staff = await prisma.context.findMany({
    where: { companyId: contract.companyId, revokedAt: null },
    select: { personId: true, role: { select: { permissions: true } } },
  })
  const hr = staff.filter((s) => hasPermission(s.role?.permissions ?? [], 'consultants.write'))

  const seen = new Set<string>()
  const told: string[] = []
  for (const s of hr) {
    if (seen.has(s.personId)) continue
    seen.add(s.personId)
    told.push(s.personId)
    void notify({
      personId: s.personId,
      companyId: contract.companyId,
      type: 'CONTRACT',
      title: notice.title,
      body: notice.body,
      entityId: contract.id,
      channel: 'EMAIL',
      data: { contractId: contract.id, outcome: preview.outcome },
    })
  }
  return told
}

// ── HR's queue ────────────────────────────────────────────────────────

/** One placement waiting on HR, in the words HR reads. */
export interface ClearanceQueueRow {
  contractId: string
  personId: string
  personName: string
  clientName: string | null
  roleTitle: string | null
  startDate: string | null
  daysUntilStart: number | null
  outcome: 'WARN' | 'BLOCK'
  /** The clearance's own sentence — the same one activation refuses with. */
  says: string
  fix: string | null
  headline: string
  outstanding: string | null
  /** True where the worker has already been sent a link. */
  asked: boolean
}

/**
 * Every placement at this firm that has not started and is not clear.
 *
 * Exported for whoever draws a queue — HR's own page, and the decisions
 * route, which is etyme-demand's file. Returns the rows and nothing
 * about how they are rendered; a caller adds its own kind and its own
 * permission gate.
 *
 * A placement whose paperwork is in order is not in the list. Work is
 * what is left to do.
 */
export async function clearanceQueue(
  companyId: string,
  opts: { now?: Date; limit?: number } = {}
): Promise<ClearanceQueueRow[]> {
  const now = opts.now ?? new Date()
  const limit = opts.limit ?? 25

  const contracts = await prisma.sellContract.findMany({
    where: {
      companyId,
      // Before the first day, and before anybody pressed activate. Once a
      // contract is running, clearance is a different question and the
      // activate route already refused or recorded a reason.
      state: { in: ['DRAFT', 'PENDING_VERIFICATION', 'VERIFIED'] },
    },
    orderBy: { startDate: 'asc' },
    take: limit,
    select: { id: true, personId: true },
  })

  const rows: ClearanceQueueRow[] = []
  for (const c of contracts) {
    const found = await previewFor(c.id, now)
    if (!found) continue
    const { contract, preview } = found
    if (preview.outcome === 'PASS') continue

    const asked = await prisma.documentPacket.findFirst({
      where: {
        companyId,
        subjectPersonId: contract.personId,
        purpose: 'CONTRACT_START',
        cancelledAt: null,
      },
      select: { id: true },
    })

    rows.push({
      contractId: contract.id,
      personId: contract.personId,
      personName: contract.person.name,
      clientName: contract.endClientCompany?.name ?? contract.clientCompany?.name ?? null,
      roleTitle: contract.requirement?.title ?? null,
      startDate: contract.startDate?.toISOString() ?? null,
      daysUntilStart: preview.daysUntilStart,
      outcome: preview.outcome as 'WARN' | 'BLOCK',
      says: preview.says,
      fix: preview.fix,
      headline: preview.headline,
      outstanding: preview.outstanding,
      asked: !!asked,
    })
  }

  // What stops a start first, then what starts soonest. A desk opening
  // this page should read the refusals before the warnings.
  return rows.sort((a, b) => {
    if (a.outcome !== b.outcome) return a.outcome === 'BLOCK' ? -1 : 1
    return (a.daysUntilStart ?? 9999) - (b.daysUntilStart ?? 9999)
  })
}
