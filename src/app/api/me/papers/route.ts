import { fileHash } from '@/lib/document-stages/degree'
import { startSentenceNow, startedOn } from '@/lib/document-stages/start-day'
import { paperNames } from '@/lib/document-stages/paper-names'
import { heldOnRecord, linesOfPerson } from '@/lib/document-stages/paper-record'
import { DEGREE_POSTED, degreeOnRecord } from '@/lib/document-stages/degree-check'
import { notifyBulk } from '@/lib/notify'
import { paperExaminersAt } from '@/lib/notify/paper-examiners'
import { firmsReadingHerPapers, tellTheWorkerAboutHerDegree } from '@/lib/document-stages/degree-told'
import { NextRequest, NextResponse } from 'next/server'
import { employmentOf } from '@/app/api/compliance/verifications/record'
import { linesForWorker } from '@/lib/document-stages/employer'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { itemsFollowArrival } from '@/lib/document-stages/arrived-papers'
import { firmsOnboardingHer } from '@/lib/candidate-onboarding/onboarding-papers'
import {
  answeredNotice,
  myPapers,
  outstandingItems,
  typeKeyForTemplate,
  type AskedPacket,
  type HeldKeyRecord,
  type HeldRecord,
  type OutstandingItem,
  type SentDocument,
} from '@/lib/document-request'
import { requirementsWhereWorkIsDone } from '@/lib/document-stages/where-work-is-done'
import { orderedNotCollected } from '@/lib/attestation'
import { credentialChaseNow } from '@/lib/contract-clearance'
import { CREDENTIAL_PACKET_KEY } from '@/lib/credential-chase'
import { humanKey, labelFor, typeByKey } from '@/lib/document-type'
import { OWN_PAPER_POSTED, keptPaperSays, mayFileOwnPaper, ownPaperInput, ownPaperMenu, type OwnPaperAbout } from '@/lib/document-stages/own-papers'
import { mayFileFirmPapers } from '@/lib/document-stages/firm-papers'
import { checkDocumentUpload, MAX_DOCUMENT_BYTES, sizeSaid, KEPT_BY_HOLDER } from '@/lib/document-request'
import { plainDate } from '@/lib/plain-date'
import { Prisma, VerificationType } from '@prisma/client'

/**
 * GET /api/me/papers — the documents asked of me, by whom, and what each needs.
 *
 * A consultant's own view: their W-9 for Pinnacle, the NDA Northbend wants
 * signed, the license renewal the nightly chase asked them for. Never
 * another person's, and nothing about what the companies say to each
 * other. A document sent for signature is answered from the same page
 * with /api/documents/:id/upload and /sign; a packet is answered at the
 * link it came with.
 *
 * ── Three tables, because two things ask and one thing already holds ──
 *
 * This read `DocInstance` only, and the nightly license chase raises a
 * `DocumentPacket` against the person — so an ICU nurse asked by email
 * for her renewal opened this page and found nothing on it. The page is
 * derived from everything that actually asks her for something now, which
 * is CLAUDE.md's rule for a list: fill from the work, not from data entry.
 *
 * ── Why no AccessLog row ──
 *
 * Every read of another person's data writes one. This is not one: both
 * halves are scoped to `caller.person.id`, so the only person whose
 * paperwork can come back is the caller's own. Reading your own file is
 * not a read of somebody else's, and logging it would bury the reads that
 * are — a log where every row is innocent is a log nobody audits.
 */
export async function GET(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const me = caller.person.id

  const params = new URL(request.url).searchParams
  if (params.get('view') === 'own') return ownView(caller)
  if (params.get('file')) return ownFile(caller, params.get('file')!)

  const [instances, packets, held] = await Promise.all([
    prisma.docInstance.findMany({
      where: {
        // A paper she kept on her own file before anybody asked is listed
        // under ?view=own, never as an answer to an ask.
        status: { not: KEPT_BY_HOLDER },
        OR: [
          { subjectType: 'PERSON', subjectId: me },
          { sellContract: { personId: me } },
          { buyContract: { candidates: { some: { personId: me, state: 'ACTIVE' } } } },
        ],
      },
      include: { template: { select: { name: true, needsSignature: true, company: { select: { name: true } } } } },
      orderBy: [{ sentAt: { sort: 'desc', nulls: 'last' } }],
    }),
    // Asked for through a packet: a renewal, a start pack, an immigration
    // filing. Only where the person is the subject — a packet about
    // somebody else, or about a company, is not theirs to read.
    prisma.documentPacket.findMany({
      where: { subjectPersonId: me },
      include: {
        company: { select: { name: true } },
        items: true,
      },
      orderBy: { createdAt: 'desc' },
    }),
    // ── What is already on file about them ──
    //
    // The same per-person query the client's compliance desk runs, read
    // from the other end. Until today a worker could see what somebody
    // had asked her for and never what she already held, so the day her
    // license runs out — the one fact about her own file she cannot get
    // anywhere else, and the one she is the only person who can fix —
    // was on a screen at the agency and on no screen of hers. The chase
    // does not fire until sixty days out; she can see it now.
    prisma.verification.findMany({
      where: { personId: me },
      select: {
        id: true, type: true, status: true, provider: true,
        // Read so her own page can say "Sterling, reference 4471"
        // rather than an unattributed green line. Nothing in production
        // writes it yet; the row says so when it does not.
        referenceId: true,
        issuedAt: true, validFrom: true, expiresAt: true,
        // For the renewal chase, re-said today (`credentialChaseNow`).
        verifiedAt: true, result: true,
      },
      orderBy: { type: 'asc' },
    }),
  ])

  const documents: SentDocument[] = instances.map((r) => ({
    id: r.id,
    status: r.status,
    templateName: r.template.name,
    needsSignature: r.template.needsSignature,
    issuerName: r.template.company.name,
    sentAt: r.sentAt,
    signedAt: r.signedAt,
    examinedAt: r.examinedAt,
  }))

  // A start sentence stored on an older request, said today (walk 7):
  // "due to start on 2026-08-09" in November reads as a day gone.
  const myStarts = packets.some((p) => p.reopenedReason && /due to start/.test(p.reopenedReason))
    ? await prisma.sellContract.findMany({ where: { personId: me }, select: { startDate: true, state: true }, take: 40 })
    : []
  const startToday = (reason: string | null) => startSentenceNow(reason, new Date(), (day) => startedOn(myStarts, day))

  const asked: AskedPacket[] = packets.map((p) => ({
    id: p.id,
    label: p.label,
    askedBy: p.company.name,
    recipientEmail: p.recipientEmail,
    token: p.token,
    expiresAt: p.expiresAt,
    cancelledAt: p.cancelledAt,
    createdAt: p.createdAt,
    // The sentence the person was given. `reopenedReason` is the chase's
    // own words, written to them in the second person — "your license
    // runs out in 24 days" — which is why it may be shown here.
    // A renewal request's sentence is said again today rather than as it
    // was stored, so its count of days matches the line above it.
    reason: p.packetKey === CREDENTIAL_PACKET_KEY ? (credentialChaseNow(held, new Date(), p.company.name) ?? p.reopenedReason) : startToday(p.reopenedReason),
    renewal: p.packetKey === CREDENTIAL_PACKET_KEY,
    items: p.items.map((i) => ({
      id: i.id,
      key: i.key,
      label: i.label,
      state: i.state,
      required: i.required,
      receivedAt: i.receivedAt,
      position: i.position,
    })),
  }))

  // The type dictionary decides what a row is called and whether a lapse
  // stops the work — the same door clearance reads, so the worker's page
  // and the refusal at activation cannot name the same document two
  // different things.
  const onFile: HeldRecord[] = held.map((v) => ({
    id: v.id,
    key: v.type,
    label: labelFor(v.type),
    status: v.status,
    provider: v.provider,
    reference: v.referenceId,
    validFrom: v.validFrom ?? v.issuedAt,
    expiresAt: v.expiresAt,
    stopsWork: typeByKey(v.type)?.blocks ?? false,
  }))

  // ── What the lines she is on require of her ────────────────────────
  //
  // The crack the release walk found on 2026-09-21: every chase letter
  // ends "upload it from your Paperwork page" and this route read three
  // tables, none of which is the one that says what a line requires. So
  // the document she was being chased for was not on her page at all.
  //
  // Read through the one door, `lib/document-requirements`, so the items
  // she is shown and the items the refusal at activation is built from
  // are the same items rather than two lists that agree by coincidence.
  const { owed, onFileKeys } = await whatSheOwes(me, held, instances, new Date())

  // Where a request has already been opened for one of them, the row is
  // that request's — it has an id, and the page answers it at
  // /api/documents/:id/upload like every other paper.
  //
  // The items she owes are handed to the matcher as the dictionary, so a
  // request opened for "Hot floor induction" reads back to the type the
  // client invented rather than to nothing. A paper nobody can identify
  // satisfies nothing and gets chased forever, which is the failure this
  // avoids rather than the one it causes.
  //
  // An answered request is still THE request for that document. Skipping
  // a SIGNED or UPLOADED one put the row back on `owed:<KEY>` the moment
  // she answered it, so the next press opened a second request for the
  // same paper — one document sent twice on a seeded walk. A request
  // that is still open is preferred over one already answered, because
  // that is the one there is anything left to do about.
  const asksByKey: Record<string, string> = {}
  // Every name the product gives each kind, so a request the placement
  // opened as "Signed non-disclosure agreement" is the NDA she owes (walk 7).
  const named = paperNames(owed.map((o) => ({ key: o.key, label: o.label })))
  const answered = ['SIGNED', 'UPLOADED']
  for (const takeAnswered of [false, true]) {
    for (const r of instances) {
      if (answered.includes(r.status) !== takeAnswered) continue
      const key = typeKeyForTemplate(r.template.name, named, { guess: false })
      if (key && !asksByKey[key]) asksByKey[key] = r.id
    }
  }

  return NextResponse.json({
    data: {
      papers: myPapers({
        myEmail: caller.person.primaryEmail ?? null,
        documents,
        packets: asked,
        held: onFile,
        owed,
        asksByKey,
        onFileKeys,
      }),
    },
  })
}

/** A check that actually came back. Anything still running holds nothing. */
const CAME_BACK = ['CLEAR', 'CONDITIONAL']

/** Sent, and nobody has looked at it yet. */
const WITH_THEM = ['PENDING', 'IN_PROGRESS']

/**
 * A paper she put on her own record herself. It is with nobody: where a
 * line asks for it, the copy sent to that firm is the paper that is "with
 * them" (`papersAsHeld` reads it), and where none does it is on her record
 * and nothing more (the founder's tester, 2026-11-08).
 */
function keptOnHerOwnRecord(result: unknown): boolean {
  return !!result && typeof result === 'object' && (result as { selfFiled?: unknown }).selfFiled === true
}

/**
 * Every document this person owes on every line she is live on.
 *
 * Only `owedBy: 'WORKER'` — the firm's insurance and the customer's
 * agreement are on the same set and are not hers to produce, and putting
 * them on her page would ask her for somebody else's paperwork.
 *
 * Deduplicated by type: two placements that both want a background check
 * want one background check, and listing it twice reads as two chases.
 */
async function whatSheOwes(
  personId: string,
  held: { type: string; status: string; issuedAt: Date | null; validFrom: Date | null; expiresAt: Date | null; result?: unknown }[],
  papers: SignedPaperRow[],
  on: Date
): Promise<{ owed: OutstandingItem[]; onFileKeys: string[] }> {
  // Anything not finished. Said as what it is not, because the two
  // enums differ — a buy line has BENCH_PAID, INTERNAL and TRAINING and
  // a sell line has none of them — and a list of the live ones would go
  // stale on the next state somebody adds.
  const live = { notIn: ['ENDED', 'CANCELLED'] as never[] }

  // Her lines, and what is on file for her on each, through the one
  // reader the placement reads (lib/document-stages/paper-record): the
  // papers against the line, about her and about either firm on it, typed
  // by both firms' names, and what those firms asked her for and
  // accepted. The fourth screen walk, R3: her firm's NDA with Northbend
  // read "on file" on her placement and "Not on file" here, because this
  // page never read a paper about the firm. A file nobody has examined is
  // left to `papersAsHeld`, which says "sent, waiting" of it.
  const lines = await linesOfPerson(personId, { live: true })
  const onTheLines: HeldKeyRecord[] = (await heldOnRecord({ personId, firms: [], lines, examinedOnly: true }))
    .map((h) => ({ ...h, validFrom: h.validFrom ?? null, expiresAt: h.expiresAt ?? null }))
  const onFile: HeldKeyRecord[] = held.map((v) => ({
    key: v.type,
    validFrom: v.validFrom ?? v.issuedAt ?? null,
    expiresAt: v.expiresAt ?? null,
    accepted: CAME_BACK.includes(v.status),
    // Sent and with whoever asked. It holds nothing, and it is no longer
    // her move — asking her again for what is sitting in somebody's
    // queue is how a worker learns the page is not worth reading.
    received: WITH_THEM.includes(v.status) && !keptOnHerOwnRecord(v.result),
  }))

  const sets = await Promise.all(
    lines.map((l) => requirementsWhereWorkIsDone(l.sellContractId ? { sellContractId: l.sellContractId } : { buyContractId: l.buyContractId! }))
  )

  const byKey = new Map<string, OutstandingItem>()
  for (const set of sets) {
    if (!set) continue
    const items = outstandingItems({
      items: set.items,
      // Both halves of the paperwork, not one. A `Verification` is a
      // check somebody ran; a `DocInstance` is a paper somebody sent,
      // and a document she uploaded last night lives only in the second.
      // Reading the first alone is what asked her again this morning for
      // the file she had already sent — the exact failure the sent state
      // was built to prevent, arriving because nothing ever reached it.
      // The line's own set is the dictionary, so a paper filed against
      // "Hot floor induction" reads back to the type that asked for it.
      held: [...onFile, ...papersAsHeld(papers, set.items), ...onTheLines],
      owedBy: ['WORKER'],
      on,
    })
    for (const item of items) {
      const already = byKey.get(item.key)
      // Two lines can ask for the same document and disagree about
      // whether its absence stops the work. The stricter line wins: a
      // start that is blocked is blocked whatever the other order says.
      if (!already || (item.stopsWork && !already.stopsWork)) byKey.set(item.key, item)
    }
  }
  // What is on file and in date for her today, by kind, so a request still
  // asking for one of them is not shown to her as asked (R3).
  const inForce = (h: { validFrom: Date | null; expiresAt: Date | null }) =>
    !(h.validFrom && h.validFrom.getTime() > on.getTime()) && !(h.expiresAt && h.expiresAt.getTime() < on.getTime())
  const onFileKeys = [...new Set([...onFile, ...onTheLines].filter((h) => h.accepted && inForce(h)).map((h) => h.key))]
  return { owed: [...byKey.values()], onFileKeys }
}

/** A `DocInstance` row, as the arithmetic needs it. */
type SignedPaperRow = {
  id: string
  status: string
  validFrom: Date | null
  expiresAt: Date | null
  signedAt: Date | null
  countersignedAt: Date | null
  template: { name: string }
  /** Who looked at it, and when: an upload holds once somebody did. */
  examinedAt?: Date | null
}

/**
 * What papers already sent amount to against a line's required set.
 *
 * Two statuses and they are not the same fact, which is why this is not
 * `heldFromDocInstances`:
 *
 *   SIGNED     she attested to it. There is nothing further for anybody
 *              to do, so it counts as held.
 *   UPLOADED   a file arrived and nobody has looked at it. It holds
 *              nothing — a document nobody has checked is not a document
 *              on file — and it is no longer HER move, which is the
 *              whole of the sent state.
 *
 * `lib/contract-clearance` counts both as held when it builds a verdict,
 * so nothing here blocks a start that was not blocked before: the
 * difference is what SHE is told about her own file, and telling her it
 * is confirmed when nobody has confirmed it is the 2017 bug wearing a
 * friendlier face.
 */
/**
 * The names a paper can be recognized by.
 *
 * An item for a type nobody defined arrives labeled with its own key —
 * SITE_RESPIRATOR_FIT_TEST — and the request opened for it was named
 * from the humanized label, "Site respirator fit test". So the two never
 * matched, and a document she had just sent went on reading "Not on
 * file" the moment she reloaded. Found on the walk, 2026-09-21.
 *
 * Both names, so the match is exact either way and still never a guess.
 */
function namesOf(items: { key: string; label: string }[]): { key: string; label: string }[] {
  return items.flatMap((i) =>
    i.label === i.key
      ? [i, { key: i.key, label: humanKey(i.key) }]
      : [i]
  )
}

function papersAsHeld(
  papers: SignedPaperRow[],
  items: { key: string; label: string }[]
): HeldKeyRecord[] {
  const out: HeldKeyRecord[] = []
  for (const r of papers) {
    if (r.status !== 'SIGNED' && r.status !== 'UPLOADED') continue
    // Never guessed. A paper is credited against a requirement only
    // where its own name IS that document's name — which it is, because
    // the request that opened it was named from the item it answers.
    // Guessing from a word in a title put one uploaded paper on two
    // rows of a worker's file, one of them reporting a document that
    // does not exist.
    const key = typeKeyForTemplate(r.template.name, paperNames(namesOf(items)), { guess: false })
    if (!key) continue
    const signed =
      r.countersignedAt && r.signedAt
        ? r.countersignedAt > r.signedAt
          ? r.countersignedAt
          : r.signedAt
        : (r.countersignedAt ?? r.signedAt ?? null)
    out.push({
      key,
      validFrom: r.validFrom ?? signed ?? null,
      expiresAt: r.expiresAt ?? null,
      // An upload the firm examined is on file, the way the placement
      // reads it; until somebody looks, it is with them (the release
      // walk, R3: her NDA read "Not on file" while the placement held it).
      accepted: r.status === 'SIGNED' || (r.status === 'UPLOADED' && !!r.examinedAt),
      received: r.status === 'UPLOADED' && !r.examinedAt,
    })
  }
  return out
}

// ── Sending the document she is being chased for ──────────────────────
//
// Found on 2026-09-21, after supply landed the worker's page against the
// outstanding list this route computes. Every chase letter ends "upload
// it from your Paperwork page", the page now names the document — and
// there was no door that received a file against a `DocumentRequirement`
// at all. `/api/documents/:id/upload` wants a `DocInstance`, and an
// outstanding row has no id of its own because nobody has asked yet.
//
// A requirement is a RULE and a request is an ACT, and the gap between
// them is the whole crack: the rule says the line needs a hot floor
// induction, and until some company opens a request nobody has asked
// anybody for anything. So this opens the request, on her own say-so,
// against the firm the line makes responsible for chasing her — and
// then the file goes to `/api/documents/:id/upload`, the same door and
// the same rule as every other paper. Nothing here records a file and
// nothing here verifies one: a worker attests, a desk verifies, and a
// route that did both would be the judgment this system does not make.

/**
 * POST /api/me/papers — open a request for a document I am being asked
 * for, so I have somewhere to send it.
 *
 * Body: `{ documentTypeKey }`. Returns `{ askId, uploadTo, says }`.
 *
 * Only a type she actually owes on a line she is actually on. A person
 * who could open a request for anything could put a document on her own
 * file that nobody asked for, against a firm she does not work for.
 */
export async function POST(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const me = caller.person.id

  const body = (await request.json().catch(() => ({}))) as { documentTypeKey?: string }
  const key = (body.documentTypeKey ?? '').trim()
  if (!key) {
    return refuse('Say which document you are sending. Every item on your list names one.', 400, 'NO_TYPE')
  }

  const [checks, papers] = await Promise.all([
    prisma.verification.findMany({
      where: { personId: me },
      select: { type: true, status: true, issuedAt: true, validFrom: true, expiresAt: true, result: true },
    }),
    // Read for the same reason the page reads them: a paper she sent is
    // a paper she has sent, and a door that cannot see it offers to open
    // a request for something already answered.
    prisma.docInstance.findMany({
      where: {
        OR: [
          { subjectType: 'PERSON', subjectId: me },
          { sellContract: { personId: me } },
          { buyContract: { candidates: { some: { personId: me, state: 'ACTIVE' } } } },
        ],
      },
      select: {
        id: true, status: true, validFrom: true, expiresAt: true, signedAt: true,
        countersignedAt: true, template: { select: { name: true } },
      },
    }),
  ])

  const found = await lineOwing(me, key, checks, papers, new Date())

  // ── A check she cannot produce ─────────────────────────────────────
  //
  // The founder, 2026-09-22: "background check companies are the ones
  // that confirm background pass or fail — the risk is passed there to
  // background check companies; our job would be to collect all info
  // and pass it to them to verify."
  //
  // So there is no file for her to attach. The screening company sends
  // the report to the firm that ordered it, and a door that took one
  // from her would be recording a document she cannot have obtained
  // honestly — and would let anybody put a clear background check on
  // their own file.
  //
  // Answered BEFORE "nobody is asking you for that", because this is
  // true whether or not a line requires one: a worker who reaches for
  // this needs to be told what is actually happening, not that nothing
  // is. Where a line does name a firm the sentence names it; where
  // none does, it says the firm placing you rather than inventing one.
  if (orderedNotCollected(key)) {
    const label = labelFor(key)
    const firm = found?.companyName ?? 'The firm placing you'
    return refuse(
      `${label.charAt(0).toUpperCase() + label.slice(1)} is not a document you hold. ` +
        `${firm} orders it from a screening company and the report goes to them — what you ` +
        `are asked for is your consent and the details it is run against, which they will ` +
        `come to you for. There is nothing for you to send here.`,
      409,
      'NOT_HERS_TO_SEND'
    )
  }

  if (!found) {
    return refuse(
      `Nobody is asking you for that. Your paperwork page lists what is still owed on the work you are ` +
        `on — if something is missing from it, whoever placed you is the one to tell.`,
      404,
      'NOT_ASKED'
    )
  }

  // Already answered, and still in date. There is nothing to open: the
  // paper is with them and the request that holds it is the request for
  // this document. Returning it rather than refusing her means a second
  // press lands on the row she already sent, where `mayAct` tells her it
  // is on file — which is the true thing to say.
  if (found.answeredBy && found.state === 'AWAITING_REVIEW') {
    return NextResponse.json({
      data: {
        askId: found.answeredBy,
        uploadTo: `/api/documents/${found.answeredBy}/upload`,
        says:
          `${found.label.charAt(0).toUpperCase() + found.label.slice(1)} is already with ` +
          `${found.companyName}. They have it and nobody has checked it yet — there is nothing ` +
          `further for you to do about it today.`,
      },
    })
  }

  // Already asked and not yet answered: that request is the one. Found
  // by type rather than by template, because a template renamed between
  // two presses left one document asked for twice on the walk that found
  // this, and a worker chased twice for one paper stops reading the
  // chases.
  if (found.openAsk) {
    return NextResponse.json({
      data: {
        askId: found.openAsk,
        uploadTo: `/api/documents/${found.openAsk}/upload`,
        says:
          `${found.label.charAt(0).toUpperCase() + found.label.slice(1)} is open for you to send to ` +
          `${found.companyName}. Attach the file and they will be told it has arrived. ` +
          `They record whether it is accepted — sending it is not the same as it being checked.`,
      },
    })
  }

  // One request per document per line. A second press is the same
  // request rather than a second one, so a worker who taps twice is not
  // chased twice for the paper she already sent.
  const template = await templateFor(found.companyId, found.label)
  const mine = {
    templateId: template.id,
    subjectType: 'PERSON',
    subjectId: me,
    ...(found.side === 'SELL' ? { sellContractId: found.lineId } : { buyContractId: found.lineId }),
  }

  // An answered request is still the request for that document. This
  // used to exclude SIGNED and UPLOADED, so a second press after an
  // upload opened a second request for the same paper — one document
  // sent twice on a seeded walk. Pressing send twice is one request;
  // `mayAct` is what says "it is already on file", and it says it about
  // the request that actually holds the file.
  //
  // The exception is a renewal. Where the paper on file has run out or
  // has not begun, the next one is a NEW paper — reusing the old request
  // would refuse her with "already on file" about a certificate that
  // expired in March, which is a refusal nobody can act on.
  const renewing = found.state === 'LAPSED' || found.state === 'NOT_YET_VALID'
  const existing = await prisma.docInstance.findFirst({
    where: renewing ? { ...mine, status: { notIn: ['SIGNED', 'UPLOADED'] } } : mine,
    // Whatever is still open first; an answered one only where there is
    // nothing open, so a reopened chase does not resolve to a closed row.
    orderBy: [{ status: 'asc' }, { sentAt: 'desc' }],
    select: { id: true },
  })

  const ask =
    existing ??
    (await prisma.docInstance.create({
      data: {
        templateId: template.id,
        subjectType: 'PERSON',
        subjectId: me,
        ...(found.side === 'SELL' ? { sellContractId: found.lineId } : { buyContractId: found.lineId }),
        status: 'SENT',
        sentAt: new Date(),
        note: `Opened by ${caller.person.name} from their own paperwork page, against ${found.asked}.`,
      },
      select: { id: true },
    }))

  return NextResponse.json({
    data: {
      askId: ask.id,
      uploadTo: `/api/documents/${ask.id}/upload`,
      says:
        `${found.label.charAt(0).toUpperCase() + found.label.slice(1)} is open for you to send to ` +
        `${found.companyName}. Attach the file and they will be told it has arrived. ` +
        `They record whether it is accepted — sending it is not the same as it being checked.`,
    },
  })
}

function refuse(message: string, status: number, code: string) {
  return NextResponse.json({ error: { code, message } }, { status })
}

/**
 * The line that asks this person for this document, where one does.
 *
 * Read through `lib/document-requirements` and `outstandingItems` — the
 * same two the page is drawn from — so a document she can send is
 * exactly a document she is shown, and neither can drift.
 */
async function lineOwing(
  personId: string,
  key: string,
  checks: { type: string; status: string; issuedAt: Date | null; validFrom: Date | null; expiresAt: Date | null; result?: unknown }[],
  papers: SignedPaperRow[],
  on: Date
): Promise<{
  side: 'SELL' | 'BUY'
  lineId: string
  companyId: string
  companyName: string
  label: string
  asked: string
  /** Where the item stands, so a renewal is not answered with "already on file". */
  state: string
  /**
   * The request that already holds a paper for this item, where one
   * does. Matched on the type rather than on the template, so a
   * template somebody renamed does not become a second request.
   */
  answeredBy: string | null
  /**
   * A request already open for this item and not yet answered. Matched
   * on the type for the same reason: a template renamed between two
   * presses left one document asked for twice on the walk that found it.
   */
  openAsk: string | null
} | null> {
  const live = { notIn: ['ENDED', 'CANCELLED'] as never[] }
  const [sellLines, buyCandidates] = await Promise.all([
    prisma.sellContract.findMany({
      where: { personId, state: live },
      select: { id: true, companyId: true, company: { select: { name: true } } },
      take: 20,
    }),
    prisma.buyContractCandidate.findMany({
      where: { personId, state: 'ACTIVE', buyContract: { state: live } },
      select: { buyContractId: true, buyContract: { select: { companyId: true, company: { select: { name: true } } } } },
      take: 20,
    }),
  ])

  const onFile: HeldKeyRecord[] = checks.map((v) => ({
    key: v.type,
    validFrom: v.validFrom ?? v.issuedAt ?? null,
    expiresAt: v.expiresAt ?? null,
    accepted: CAME_BACK.includes(v.status),
    received: WITH_THEM.includes(v.status) && !keptOnHerOwnRecord(v.result),
  }))

  const candidates: { side: 'SELL' | 'BUY'; lineId: string; companyId: string; companyName: string }[] = [
    ...sellLines.map((l) => ({ side: 'SELL' as const, lineId: l.id, companyId: l.companyId, companyName: l.company?.name ?? 'the firm that placed you' })),
    ...buyCandidates.map((c) => ({
      side: 'BUY' as const,
      lineId: c.buyContractId,
      companyId: c.buyContract.companyId,
      companyName: c.buyContract.company?.name ?? 'the firm that pays you',
    })),
  ]

  // Her employer's lines first, and a paper only the employer examines —
  // the I-9 — to the employer alone where the record names one. Until the
  // second Tapin walk (2026-10-30) the first line read won, so Ravi's I-9
  // went to Brightmoor, which sells his time, rather than to Tapin, which
  // employs him and completes the form with him.
  const { lines: chain, facts } = await employmentOf(personId)
  const tried = linesForWorker({ candidates, sellLines: chain, facts, key })

  for (const c of tried) {
    const set = await requirementsWhereWorkIsDone(c.side === 'SELL' ? { sellContractId: c.lineId } : { buyContractId: c.lineId })
    if (!set) continue
    const item = outstandingItems({
      items: set.items,
      held: [...onFile, ...papersAsHeld(papers, set.items)],
      owedBy: ['WORKER'],
      on,
    }).find(
      (i) => i.key === key && i.state !== 'WAIVED'
    )
    if (item) {
      // What already answers it, by type. A second press is that
      // request and not a new one, whatever the template ended up
      // called — `mayAct` is what says "it is already on file", and it
      // has to say it about the row that actually holds the file.
      const forThis = papers.filter(
        (r) => typeKeyForTemplate(r.template.name, namesOf(set.items), { guess: false }) === key
      )
      const answered = forThis.find((r) => r.status === 'SIGNED' || r.status === 'UPLOADED')
      const open = forThis.find((r) => r.status !== 'SIGNED' && r.status !== 'UPLOADED')
      return {
        ...c,
        label: item.label,
        asked: item.asked,
        state: item.state,
        answeredBy: answered?.id ?? null,
        openAsk: open?.id ?? null,
      }
    }
  }
  return null
}

/**
 * The template a request for this document hangs off.
 *
 * Named exactly as the document is — "hot floor induction", not "Form
 * 7" — because `typeKeyForTemplate` reads a signed paper back to its
 * type off its own name, and a paper nobody can identify satisfies
 * nothing and gets chased forever.
 */
async function templateFor(companyId: string, label: string) {
  const name = label.charAt(0).toUpperCase() + label.slice(1)
  const found = await prisma.docTemplate.findFirst({
    where: { companyId, name },
    select: { id: true },
  })
  if (found) return found
  return prisma.docTemplate.create({
    data: { companyId, name, audience: 'CANDIDATE', needsSignature: false },
    select: { id: true },
  })
}


// ── Her own papers, put on file before anybody asks ────────────────────
//
// Found by the release walk, 2026-10-27: a one-person firm had nowhere to
// put her own W-9, insurance or license, and a candidate who signed up
// herself read "no document is asked of you" with no way to keep the
// license she holds. What may be filed, and what it needs, is
// `lib/document-stages/own-papers`; this writes it.
//
// Two rows, each the existing home for its half:
//
//   a `DocInstance` with the file, under her own firm's template, at
//   status KEPT — on file, examined by nobody, so it answers no ask and
//   clears no start (`ON_FILE` does not include it). Only where she has a
//   firm of her own: a template belongs to a company, and an employer's
//   template is not hers to keep her papers under.
//
//   where she has no firm, the copy is kept on the verification itself
//   (`VerificationDoc.bytes`, 2026-10-27) and read back through
//   GET ?file=<verification id>, by her and nobody else.
//
//   a `Verification` at PENDING, where the type is one the compliance
//   record knows, carrying the number, the issuer and the dates. PENDING
//   because nobody examined it: no gate reads it as held.

type Caller = NonNullable<Awaited<ReturnType<typeof getCallerContext>>['caller']>

const VERIFICATION_TYPES = new Set<string>(Object.values(VerificationType))

/**
 * Where the copy of this paper lives for this caller: under her firm's
 * template (DOC), on the verification itself (VERIFICATION), or nowhere.
 * A degree has no verification type, so with no firm it has no home yet.
 */
function copyHome(key: string, hasFirm: boolean, about: OwnPaperAbout = 'ME', teamFirm = false): 'DOC' | 'VERIFICATION' | null {
  if (hasFirm) return 'DOC'
  // A firm's own paper, filed by its Owner, Admin, HR or Compliance
  // Officer: kept under the firm's template. A staffer's own license is
  // hers, never kept under her employer's.
  if (about === 'MY_FIRM' && teamFirm) return 'DOC'
  return VERIFICATION_TYPES.has(key) ? 'VERIFICATION' : null
}

/**
 * GET /api/me/papers?file=<verification id> — the copy of a paper she
 * filed herself, kept on her record. Hers alone: anybody else is told it
 * is not here, the same refusal the file door gives, which confirms
 * nothing. Reading her own file is not a read of somebody else's data, so
 * no access log row (see the GET above).
 */
async function ownFile(caller: Caller, verificationId: string) {
  const firm = ownFirm(caller) ?? teamFirm(caller)
  const doc = await prisma.verificationDoc.findFirst({
    where: {
      verificationId,
      bytes: { not: null },
      verification: { uploadedById: caller.person.id, OR: [{ personId: caller.person.id }, ...(firm ? [{ companyId: firm.id }] : [])] },
    },
    select: { fileName: true, contentType: true, bytes: true },
  })
  if (!doc?.bytes) return refuse('That document is not here.', 404, 'NOT_FOUND')
  return new NextResponse(new Uint8Array(doc.bytes), {
    headers: {
      'content-type': doc.contentType ?? 'application/octet-stream',
      'content-disposition': `inline; filename="${doc.fileName.replace(/"/g, '')}"`,
      'cache-control': 'private, no-store',
    },
  })
}

/** Her own firm, where she is a one-person firm. Never an employer's. */
function ownFirm(caller: Caller): { id: string; name: string } | null {
  const c = caller.company
  return c && c.kind === 'CONSULTANT_CORP' ? { id: c.id, name: c.name } : null
}

/**
 * The firm with a team whose own papers this seat files: its Owner, an
 * Admin, HR or the Compliance Officer (`mayFileFirmPapers`). Found by the
 * Tapin walk, 2026-10-29: only a one-person firm had anywhere to file its
 * W-9, insurance and good standing.
 */
function teamFirm(caller: Caller): { id: string; name: string } | null {
  const c = caller.company
  if (!c || c.kind === 'CONSULTANT_CORP' || caller.context.type === 'CONSULTANT') return null
  const may = mayFileFirmPapers({ companyKind: c.kind, companyName: c.name, isOnePersonFirm: false, permissions: caller.permissions ?? [] })
  return may.ok ? { id: c.id, name: c.name } : null
}

async function ownView(caller: Caller) {
  const me = caller.person.id
  const firm = ownFirm(caller)
  const team = firm ? null : teamFirm(caller)
  const firmId = firm?.id ?? team?.id ?? null
  const rows = await prisma.verification.findMany({
    where: {
      // Her own papers she filed; the firm's papers whoever at the firm filed them.
      OR: [{ personId: me, uploadedById: me }, ...(firmId ? [{ companyId: firmId }] : [])],
      result: { path: ['selfFiled'], equals: true },
    },
    select: {
      id: true, type: true, status: true, personId: true, provider: true, referenceId: true,
      validFrom: true, expiresAt: true, formEdition: true, createdAt: true,
      documents: { select: { fileName: true, fileUrl: true }, take: 1 },
    },
    orderBy: { createdAt: 'desc' },
  })
  const kept = await prisma.docInstance.findMany({
    where: {
      status: KEPT_BY_HOLDER,
      OR: [{ subjectType: 'PERSON', subjectId: me, signedById: me }, ...(firmId ? [{ subjectType: 'COMPANY', subjectId: firmId }] : [])],
    },
    select: {
      id: true, subjectType: true, fileName: true, validFrom: true, expiresAt: true, edition: true, signedAt: true, note: true,
      examinedAt: true, examinedById: true, template: { select: { name: true } },
    },
    orderBy: { signedAt: 'desc' },
  })
  // Her own papers sent on to the firm a line asks them for (sendToTheFirmThatAsks).
  const forwarded = firmId ? [] : await prisma.docInstance.findMany({
    where: { subjectType: 'PERSON', subjectId: me, signedById: me, status: { in: ['UPLOADED', 'SIGNED'] } },
    select: { examinedAt: true, template: { select: { name: true, company: { select: { name: true } } } } },
    orderBy: { signedAt: 'desc' },
    take: 50,
  })
  // A kept file with a verification behind it is one paper, not two rows.
  const linked = new Set(rows.flatMap((r) => r.documents.map((d) => d.fileUrl)))

  // ── Who examined it, read off the paper itself ──
  //
  // The second Tapin walk, 2026-10-30: Brightmoor accepted Tapin's
  // insurance on its Paperwork, the award cleared, and this list still
  // said "On file, not examined", because it read the row Tapin wrote and
  // never the examination Brightmoor wrote on the paper. Both screens now
  // read the one examination (`keptPaperSays`).
  const keptByFile = new Map(kept.map((k) => [`/api/documents/${k.id}/file`, k]))
  const examinerIds = [...new Set(kept.map((k) => k.examinedById).filter((v): v is string => !!v))]
  const [examiners, examinerSeats] = examinerIds.length
    ? await Promise.all([
        prisma.person.findMany({ where: { id: { in: examinerIds } }, select: { id: true, name: true } }),
        prisma.context.findMany({
          where: { personId: { in: examinerIds }, revokedAt: null, companyId: { not: firmId ?? undefined }, type: { not: 'CONSULTANT' } },
          select: { personId: true, company: { select: { name: true } } },
          orderBy: { id: 'asc' },
        }),
      ])
    : [[], []]
  const examinerName = new Map(examiners.map((p) => [p.id, p.name]))
  const examinerFirm = new Map<string, string>()
  for (const c of examinerSeats) if (c.company && !examinerFirm.has(c.personId)) examinerFirm.set(c.personId, c.company.name)
  const examinedSays = (k: (typeof kept)[number] | undefined, checkStatus: string | null, mine?: { label: string } | null) => {
    // A worker's own paper with no firm of hers: where it went, or that it
    // is on her record and nowhere else (the founder's tester, 2026-11-08).
    const sent = mine ? forwarded.find((f) => f.template.name.toLowerCase() === mine.label.toLowerCase()) : undefined
    return keptPaperSays({
      examinedAt: k?.examinedAt ?? sent?.examinedAt ?? null,
      examinedBy: k?.examinedById ? examinerName.get(k.examinedById) ?? null : null,
      examinedFor: k?.examinedById ? examinerFirm.get(k.examinedById) ?? null : sent?.examinedAt ? sent.template.company.name : null,
      checkStatus,
      sentTo: sent ? sent.template.company.name : null,
      ownRecord: !!mine,
    })
  }

  const onFile = [
    ...rows.map((r) => ({
      id: r.id,
      key: r.type,
      label: labelFor(r.type),
      about: (r.personId ? 'ME' : 'MY_FIRM') as OwnPaperAbout,
      number: r.referenceId,
      issuer: r.provider,
      validFrom: r.validFrom?.toISOString().slice(0, 10) ?? null,
      expiresAt: r.expiresAt?.toISOString().slice(0, 10) ?? null,
      edition: r.formEdition,
      fileName: r.documents[0]?.fileName ?? null,
      fileUrl: r.documents[0]?.fileUrl ?? null,
      ...examinedSays(keptByFile.get(r.documents[0]?.fileUrl ?? ''), r.status, r.personId && !firmId ? { label: labelFor(r.type) } : null),
    })),
    ...kept
      .filter((k) => !linked.has(`/api/documents/${k.id}/file`))
      .map((k) => ({
        id: k.id,
        key: null as string | null,
        label: k.template.name,
        about: (k.subjectType === 'COMPANY' ? 'MY_FIRM' : 'ME') as OwnPaperAbout,
        number: null, issuer: null,
        validFrom: k.validFrom?.toISOString().slice(0, 10) ?? null,
        expiresAt: k.expiresAt?.toISOString().slice(0, 10) ?? null,
        edition: k.edition,
        fileName: k.fileName,
        fileUrl: `/api/documents/${k.id}/file`,
        ...examinedSays(k, null),
      })),
  ]

  return NextResponse.json({
    data: {
      firm,
      // A firm with a team whose papers this seat files, under Company paperwork.
      teamFirm: team,
      canKeepCopy: true,
      // A paper with nowhere to keep its copy for her is not offered.
      menu: ownPaperMenu({ firm: !!firm || !!team }).filter((m) => copyHome(m.key, !!firm, m.about, !!team) !== null),
      onFile,
      says: null,
    },
  })
}

/**
 * PUT /api/me/papers — put a paper of my own on file, before anybody asks.
 *
 * Multipart: `key`, `about` (ME · MY_FIRM), `file`, and what is printed on
 * it — `number`, `issuer`, `validFrom`, `validUntil`, `edition`. The file
 * is required: nothing goes on file with no copy behind it.
 */
export async function PUT(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const me = caller.person.id
  const firm = ownFirm(caller)
  const team = firm ? null : teamFirm(caller)

  const isForm = (request.headers.get('content-type') ?? '').includes('multipart/form-data')
  const fields: Record<string, string | null> = {}
  let file: { name: string; type: string; bytes: Buffer } | null = null
  if (isForm) {
    const form = await request.formData().catch(() => null)
    if (!form) return refuse('That did not arrive. Pick the file again and send it.', 422, 'FILE_REQUIRED')
    for (const k of [...OWN_PAPER_POSTED, ...DEGREE_POSTED]) {
      const v = form.get(k)
      fields[k] = typeof v === 'string' && v.trim() ? v.trim().slice(0, 200) : null
    }
    const picked = form.get('file')
    if (picked instanceof File) {
      const verdict = checkDocumentUpload({ name: picked.name, type: picked.type, size: picked.size })
      if (!verdict.ok) return refuse(verdict.says, 422, 'FILE_REFUSED')
      const bytes = Buffer.from(await picked.arrayBuffer())
      if (bytes.byteLength > MAX_DOCUMENT_BYTES) {
        return refuse(`That arrived as ${sizeSaid(bytes.byteLength)} and ten megabytes is the limit. Send a smaller copy.`, 413, 'FILE_REFUSED')
      }
      file = { name: picked.name.slice(0, 200), type: picked.type, bytes }
    }
  } else {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    for (const k of [...OWN_PAPER_POSTED, ...DEGREE_POSTED]) {
      const v = body[k]
      fields[k] = typeof v === 'string' && v.trim() ? v.trim().slice(0, 200) : null
    }
  }

  const about: OwnPaperAbout = fields.about === 'MY_FIRM' ? 'MY_FIRM' : 'ME'
  const on = new Date()
  // Read the way the form's own test reads it (ownPaperInput), so a field
  // on the "Put on file" form and the rule's question are one name.
  const verdict = mayFileOwnPaper(ownPaperInput(fields, {
    isOnePersonFirm: !!firm,
    filesForFirm: !!team,
    canKeepCopy: copyHome(fields.key ?? '', !!firm, about, !!team) !== null,
    fileName: file?.name ?? null,
  }), on)
  if (!verdict.ok) {
    return NextResponse.json({ error: { code: verdict.code, message: verdict.message, field: verdict.field ?? null } }, { status: 422 })
  }
  const row = verdict.row
  const label = labelFor(row.key)

  const filer = about === 'MY_FIRM' ? (firm ?? team) : firm
  const written = await prisma.$transaction(async (tx) => {
    let docId: string | null = null
    if (file && filer) {
      const firm = filer
      const name = label.charAt(0).toUpperCase() + label.slice(1)
      const template =
        (await tx.docTemplate.findFirst({ where: { companyId: firm.id, name }, select: { id: true } })) ??
        (await tx.docTemplate.create({ data: { companyId: firm.id, name, audience: 'GENERAL', needsSignature: false }, select: { id: true } }))
      const doc = await tx.docInstance.create({
        data: {
          templateId: template.id,
          subjectType: about === 'MY_FIRM' ? 'COMPANY' : 'PERSON',
          subjectId: about === 'MY_FIRM' ? firm.id : me,
          status: KEPT_BY_HOLDER,
          signedById: me,
          signedAt: on,
          fileName: file.name,
          note: 'Put on file by its holder. Not examined.',
          validFrom: row.validFrom,
          expiresAt: row.expiresAt,
          edition: row.edition,
          file: { create: { fileName: file.name, contentType: file.type || 'application/octet-stream', sizeBytes: file.bytes.byteLength, bytes: file.bytes, uploadedById: me, fileHash: fileHash(file.bytes) } },
        },
        select: { id: true },
      })
      docId = doc.id
    }
    let verificationId: string | null = null
    if (VERIFICATION_TYPES.has(row.key)) {
      const v = await tx.verification.create({
        data: {
          ...(about === 'MY_FIRM' ? { companyId: filer!.id } : { personId: me }),
          type: row.key as VerificationType,
          status: 'PENDING',
          provider: row.issuer,
          referenceId: row.number,
          issuedAt: row.issuedAt,
          validFrom: row.validFrom,
          expiresAt: row.expiresAt,
          formEdition: row.edition,
          // What a degree says beyond the school and the year, as she
          // confirmed it (founder, 2026-11-03): read against her résumé.
          ...(row.key === 'DEGREE'
            ? { qualification: fields.qualification ?? null, fieldOfStudy: fields.fieldOfStudy ?? null, nameOnDocument: fields.nameOnDocument ?? null, honors: fields.honors ?? null }
            : {}),
          uploadedById: me,
          // `credentialDetail` in lib/contract-clearance reads the number
          // and the state from here, so the renewal sentence can name them.
          result: {
            selfFiled: true,
            ...(row.number ? { license: row.number } : {}),
            ...(row.issuer ? { state: row.issuer } : {}),
          } as Prisma.InputJsonValue,
          ...(docId && file ? { documents: { create: { fileName: file.name, fileUrl: `/api/documents/${docId}/file` } } } : {}),
        },
        select: { id: true },
      })
      verificationId = v.id
      // No firm of her own: the copy is kept on her record itself.
      if (!docId && file) {
        await tx.verificationDoc.create({
          data: {
            verificationId: v.id, fileName: file.name, fileUrl: `/api/me/papers?file=${v.id}`,
            contentType: file.type || 'application/octet-stream', sizeBytes: file.bytes.byteLength, bytes: file.bytes,
            fileHash: fileHash(file.bytes),
          },
        })
      }
    }
    return { docId, verificationId }
  })

  // ── Sent to the firm that asks her for it ──
  // A paper she keeps on her own record, where a line she is on asks for
  // it, also goes to the firm that line makes responsible for her papers,
  // as a paper that arrived and nobody examined: on that firm's Paperwork,
  // counted for its examiners, and answering its request for it. Until
  // the founder's tester (2026-11-08) it stayed on her record alone while
  // her page said it was "with them, waiting to be checked", and no seat
  // anywhere could check it.
  const toLine = about === 'ME' && !filer && file ? await sendToTheFirmThatAsks(caller, row, label, file, on) : null

  // ── Sent to the firms onboarding her ──
  // Decision 215, release 2: a paper she files while a firm onboards her
  // lands on her record at that firm, as arrived and not examined, like a
  // paper a line asks for. Only a firm whose onboarding she accepted and
  // that still holds her yes to its bench; never twice for one file.
  const toOnboarding = about === 'ME' && !filer && file
    ? await sendToTheOnboardingFirms(caller, row.key, label, file, on, toLine?.firmId ?? null)
    : []
  const sentTo = toLine ?? toOnboarding[0] ?? null
  const sentToAll = [...(toLine ? [toLine] : []), ...toOnboarding]

  // ── A degree she put on her own record, read against it ──
  // The fifth screen walk (2026-11-04): Rosa Delgado's 2016 certificate
  // against a 2014 résumé line warned HR and told her nothing. Where the
  // rules warn, HR at each firm reading her papers hears the sentence and
  // its doors, and she hears in her own words which firm is checking it
  // and why, in the same press (`degree-told`).
  //
  // Read once for each firm, with that firm's own record (walk 8,
  // 2026-11-09): read once for everybody, Pinnacle's HR was told the
  // names of two workers at other firms whose copy of the file matched,
  // and the job titles of other clients' chains. Each firm now hears only
  // the people it already holds and the jobs on its own chain, and the
  // check is in its own access log.
  //
  // And a firm that is warned has the paper in front of it: the same walk
  // found the notice pointing at a degree no list of Pinnacle's carried,
  // because a degree on her own record is no paper of the firm's. So it
  // lands on that firm's Paperwork as arrived and not examined, the way a
  // paper a line asks for does, with the sentence and the three doors
  // beside it there. A degree nothing warns about goes to nobody who did
  // not ask for it.
  const degreeForYou: string[] = []
  if (row.key === 'DEGREE' && about === 'ME') {
    const hashes = file ? [fileHash(file.bytes)] : []
    for (const f of await firmsReadingHerPapers(me)) {
      const atFirm = await degreeOnRecord({ personId: me, fileHashes: hashes, firmId: f.id, on })
      if (!atFirm.findings.length || atFirm.verified) continue
      const paperId = sentToAll.find((t) => t.firmId === f.id)?.paperId ?? (file ? await degreeBeforeHr(caller, f.id, label, file, on) : null)
      const staff = await paperExaminersAt(f.id, me)
      if (atFirm.says) {
        void notifyBulk(staff.map((personId) => ({
          personId, companyId: f.id, type: 'SYSTEM' as const,
          title: `${caller.person.name} put a degree certificate on file`,
          body: atFirm.says!,
          ...(paperId ? { entityId: paperId } : {}),
        })))
      }
      degreeForYou.push(...await tellTheWorkerAboutHerDegree({ personId: me, firms: [f], reading: atFirm, entityId: written.verificationId }))
    }
  }

  return NextResponse.json({
    data: {
      ...written,
      key: row.key,
      about,
      expiresAt: row.expiresAt ? plainDate(row.expiresAt.toISOString()) : null,
      sentTo,
      says: [row.says, sentToAll.length ? `It went to ${sentToAll.map((t) => t.firm).join(' and ')}, whose HR looks at it before it counts.` : null, ...degreeForYou].filter(Boolean).join(' '),
    },
  }, { status: 201 })
}

/**
 * Put the copy she filed in front of the firm a line she is on makes
 * responsible for this paper: that firm's open request for it where one
 * is open, else a new one, at "arrived, not examined". Nothing where no
 * line asks for it, or where she already sent one that waits.
 */
async function sendToTheFirmThatAsks(
  caller: Caller,
  row: { key: string; validFrom: Date | null; expiresAt: Date | null; edition: string | null },
  label: string,
  file: { name: string; type: string; bytes: Buffer },
  on: Date,
): Promise<{ firm: string; firmId: string; paperId: string } | null> {
  const me = caller.person.id
  const [checks, papers] = await Promise.all([
    prisma.verification.findMany({ where: { personId: me }, select: { type: true, status: true, issuedAt: true, validFrom: true, expiresAt: true, result: true } }),
    prisma.docInstance.findMany({
      where: {
        status: { not: KEPT_BY_HOLDER },
        OR: [
          { subjectType: 'PERSON', subjectId: me },
          { sellContract: { personId: me } },
          { buyContract: { candidates: { some: { personId: me, state: 'ACTIVE' } } } },
        ],
      },
      select: { id: true, status: true, validFrom: true, expiresAt: true, signedAt: true, countersignedAt: true, template: { select: { name: true } } },
    }),
  ])
  const found = await lineOwing(me, row.key, checks, papers, on)
  if (!found || found.answeredBy) return null
  const data = {
    status: 'UPLOADED', signedAt: on, signedById: me, fileName: file.name,
    signedFileUrl: 'file://on-record',
    note: `Sent by ${caller.person.name} from their own paperwork page. Not examined.`,
    validFrom: row.validFrom, expiresAt: row.expiresAt, edition: row.edition,
  }
  const paperId = await prisma.$transaction(async (tx) => {
    const id = found.openAsk
      ? (await tx.docInstance.update({ where: { id: found.openAsk }, data, select: { id: true } })).id
      : (await tx.docInstance.create({
          data: {
            templateId: (await templateFor(found.companyId, found.label)).id,
            subjectType: 'PERSON', subjectId: me, sentAt: on,
            ...(found.side === 'SELL' ? { sellContractId: found.lineId } : { buyContractId: found.lineId }),
            ...data,
          },
          select: { id: true },
        })).id
    const bytes = { fileName: file.name, contentType: file.type || 'application/octet-stream', sizeBytes: file.bytes.byteLength, bytes: file.bytes, fileHash: fileHash(file.bytes), uploadedById: me }
    await tx.docFile.upsert({ where: { docInstanceId: id }, create: { docInstanceId: id, ...bytes }, update: { ...bytes, uploadedAt: on } })
    return id
  })
  await itemsFollowArrival({ docId: paperId, firmId: found.companyId, personId: me, key: row.key, paperName: label, fileName: file.name, now: on })
  const staff = await paperExaminersAt(found.companyId, me)
  const told = answeredNotice({ who: caller.person.name, paper: label, signed: false, before: 0, note: null })
  void notifyBulk(staff.map((personId) => ({ personId, companyId: found.companyId, type: 'SYSTEM' as const, title: told.title, body: told.body, entityId: paperId })))
  return { firm: found.companyName, firmId: found.companyId, paperId }
}

/**
 * Put the copy she filed in front of each firm onboarding her (decision
 * 215, release 2): a paper at that firm about her, arrived and not
 * examined, on its Paperwork and on her card there, counted for its
 * examiners and answering its open request for it. A firm her line
 * already sent it to is skipped, and so is a copy that already waits
 * there unexamined.
 */
async function sendToTheOnboardingFirms(
  caller: Caller,
  key: string,
  label: string,
  file: { name: string; type: string; bytes: Buffer },
  on: Date,
  alreadySentTo: string | null,
): Promise<{ firm: string; firmId: string; paperId: string }[]> {
  const me = caller.person.id
  const hash = fileHash(file.bytes)
  const out: { firm: string; firmId: string; paperId: string }[] = []
  for (const f of await firmsOnboardingHer(me)) {
    if (f.id === alreadySentTo) continue
    const waiting = await prisma.docInstance.findFirst({
      where: {
        template: { companyId: f.id }, subjectType: 'PERSON', subjectId: me,
        status: { in: ['UPLOADED', 'SIGNED'] }, examinedAt: null, file: { fileHash: hash },
      },
      select: { id: true },
    })
    let paperId = waiting?.id ?? null
    if (!paperId) {
      const template = await templateFor(f.id, label)
      paperId = (await prisma.docInstance.create({
        data: {
          templateId: template.id, subjectType: 'PERSON', subjectId: me, sentAt: on,
          status: 'UPLOADED', signedAt: on, signedById: me, fileName: file.name,
          signedFileUrl: 'file://on-record',
          note: `Sent by ${caller.person.name} from their own paperwork page during onboarding. Not examined.`,
          file: { create: { fileName: file.name, contentType: file.type || 'application/octet-stream', sizeBytes: file.bytes.byteLength, bytes: file.bytes, fileHash: hash, uploadedById: me } },
        },
        select: { id: true },
      })).id
      await itemsFollowArrival({ docId: paperId, firmId: f.id, personId: me, key, paperName: label, fileName: file.name, now: on })
      const staff = await paperExaminersAt(f.id, me)
      const told = answeredNotice({ who: caller.person.name, paper: label, signed: false, before: 0, note: null })
      void notifyBulk(staff.map((personId) => ({ personId, companyId: f.id, type: 'SYSTEM' as const, title: told.title, body: told.body, entityId: paperId! })))
    }
    out.push({ firm: f.name, firmId: f.id, paperId })
  }
  return out
}

/**
 * Her degree, put in front of a firm whose HR is warned about it: a paper
 * at that firm, arrived and not examined, carrying the copy she sent, so
 * it is on the firm's Paperwork with its sentence and doors, counts on
 * its examiners' "waiting on you", and answers that firm's open request
 * for a degree where one is open. Never twice for one file: where she
 * already sent this copy and nobody has looked, that paper is the one.
 * Her own record keeps its copy as before; the firm's look is the firm's.
 */
async function degreeBeforeHr(
  caller: Caller,
  firmId: string,
  label: string,
  file: { name: string; type: string; bytes: Buffer },
  on: Date,
): Promise<string> {
  const me = caller.person.id
  const hash = fileHash(file.bytes)
  const waiting = await prisma.docInstance.findFirst({
    where: {
      template: { companyId: firmId }, subjectType: 'PERSON', subjectId: me,
      status: { in: ['UPLOADED', 'SIGNED'] }, examinedAt: null, file: { fileHash: hash },
    },
    select: { id: true },
  })
  if (waiting) return waiting.id
  const template = await templateFor(firmId, label)
  const paper = await prisma.docInstance.create({
    data: {
      templateId: template.id, subjectType: 'PERSON', subjectId: me,
      status: 'UPLOADED', signedAt: on, signedById: me, fileName: file.name,
      signedFileUrl: 'file://on-record',
      note: `Sent by ${caller.person.name} from their own paperwork page. Not examined.`,
      file: { create: { fileName: file.name, contentType: file.type || 'application/octet-stream', sizeBytes: file.bytes.byteLength, bytes: file.bytes, fileHash: hash, uploadedById: me } },
    },
    select: { id: true },
  })
  await itemsFollowArrival({ docId: paper.id, firmId, personId: me, key: 'DEGREE', paperName: label, fileName: file.name, now: on })
  return paper.id
}
