/**
 * Take back what earlier seeds wrote outside the demo world.
 *
 * ── Why this exists ──────────────────────────────────────────────────
 *
 * Until 2026-09-29 several seed steps read the whole database rather than
 * the world's roster, and on production each of them wrote into records
 * that were not the demo's: a file record behind a real person's check, a
 * CV for every visitor who tried the candidate demo, journal entries in a
 * real firm's books, a payment run on the desk of whichever firm had the
 * most approved bills, a credit note and a waived check on the first paid
 * invoice by number, and visa petitions for the first eight H-1B profiles
 * in the database. The seed was fixed (`__integration__/seed-stays-in-
 * its-world`); the rows it had already written stayed. This takes them
 * back, and nothing else.
 *
 * ── The rule ─────────────────────────────────────────────────────────
 *
 * A row is deleted only when BOTH hold:
 *
 *   1. it carries the seed's own marker — something the seed wrote and
 *      no product path writes (each kind below says what, and why no
 *      product path can have written it); and
 *   2. it belongs to an owner outside the demo world.
 *
 * Never a person, never a company. A row without the marker is not
 * touched however much it looks like one. A marked row the product has
 * since built on — a CV a submission went out with, a payment run that
 * was paid, a journal entry already exported to somebody's own ledger —
 * is held rather than deleted, and the plan says why, because deleting it
 * would take a real act with it.
 *
 * ── The demo world ───────────────────────────────────────────────────
 *
 * Companies: the seed's roster (`WORLD_SLUGS`), every company
 * `lib/demo-company` calls a demo by its seats or a reserved domain, and
 * every visitor sandbox (`isDemo`). Sandboxes count as demo on purpose:
 * everything in one is made up, it has its own reaper, and treating it as
 * real could only make this delete more. People: everybody at an address
 * nobody can register (`.example`, `.invalid`, `.local`). A visitor who
 * signed in with their own address is a real person, even inside their
 * own sandbox — which is exactly who the seeded CVs landed on.
 *
 * ── Found and not taken back, because no marker stands behind it ────
 *
 * The same audit found four more writes with no marker a deletion could
 * stand on. They are written down so nobody thinks they were missed:
 *
 *   - a passport, green card or visa `Verification` and the
 *     `DocumentBacking` joining it to a real person's I-9, and the form
 *     edition stamped on that I-9. The evidence row carries a real
 *     issuer's name and nothing that says a seed wrote it.
 *   - a hold (`Representation`) with a consent recorded on a real firm's
 *     live submission. The product's own hold writer produces the same
 *     row, key and channel.
 *   - postings a real firm's signed weeks got through `postAssertion`,
 *     which is the product's own writer: an upsert that would have
 *     written the same rows when the week was signed.
 *   - an order number and a remit-to stamped onto a real firm's
 *     invoices. Updates, not rows; there is nothing to delete, and
 *     blanking the columns could erase a value somebody set since.
 *
 * ── How ──────────────────────────────────────────────────────────────
 *
 * `planCleanup()` reads and writes nothing: per kind, the ids it would
 * delete and the ids it holds with a reason. `runCleanup(plan)` deletes
 * exactly the ids in the plan, dependents first, in one transaction, and
 * refuses — deleting nothing — if any delete removes a different number
 * of rows than the plan listed. It writes one `AutomationLog` row, not
 * reversible, in the same transaction.
 */

import type { Prisma, PrismaClient } from '@prisma/client'
import { prisma } from '@/lib/db'
import { WORLD_SLUGS } from '@/lib/seed-world'
import { isDemoCompany } from '@/lib/demo-company'
import { reservedAddress, RESERVED_SUFFIXES } from '@/lib/demo-session'
import { SCALE_EMAIL_SUFFIX } from '@/lib/seed-scale/types'
import { DEFAULT_ACCOUNTS } from '@/lib/gl'
import { describeCompanies, describePeople, type OwnerWords } from '@/lib/seed-owners'

type Db = PrismaClient | Prisma.TransactionClient

/** What the caller has to type. A sentence, so it cannot be sent by accident. */
/** Sources only lib/money/ledger-events books under; never taken as seed. */
export const PRODUCT_LEDGER_SOURCES = new Set(['PAYMENT', 'PAYMENT_RUN', 'CREDIT_NOTE', 'VENDOR_BILL', 'PAYROLL'])

/**
 * Sources both the product and the seed book under, since record 196: a
 * bill sent (INVOICE) and an acceptance or its reversal (TIMESHEET,
 * REVERSAL), each keyed on the record it books. Such an entry is taken as
 * the seed's only where that record is a seed record being deleted, never
 * by its source.
 */
export const SHARED_LEDGER_SOURCES = new Set(['INVOICE', 'TIMESHEET', 'REVERSAL'])

export const CLEANUP_PHRASE = 'delete seed rows outside the demo world'

// ── The markers, each exactly what a seed wrote ──────────────────────

/** `seed-standing` wrote `seed:<verificationId>` as a stand-in hash. A real upload is a SHA-256. */
export const SEED_FILE_HASH = 'seed:'

/**
 * The CV `seed-pipeline` wrote, whole: name, headline, skills, work
 * authorization, and one line of experience nobody wrote. Matched on the
 * entire text, not a phrase inside it, so a real CV that happens to say
 * "contract assignments delivering" is never taken.
 */
export const SEED_CV_TEXT =
  /^[^\n]*\n[^\n]*\n\nSkills: [^\n]*\nWork authorization: [^\n]*\n\nExperience\nContract assignments delivering [^\n]* work for enterprise clients\.\n$/

/** `seed-order-to-cash` §6, word for word. */
export const SEED_CREDIT_NOTE =
  'Four hours on the Thursday were the client’s own outage. Credited back rather than argued about.'
export const SEED_MATCH_OVERRIDE =
  'Four hours on the Thursday were our own outage and they have credited them back. Paying the invoice against the credit note rather than asking for it to be reissued.'

/** `seed-standing` §10: the first event on every petition it walked, and the three files it attached. */
export const SEED_VISA_FILED_NOTE = 'Filed with premium processing.'
export const SEED_VISA_FILES = ['lca-certified.pdf', 'i797-approval-notice.pdf', 'visa-stamp.jpg'] as const

/** `seed-order-to-cash` §9 raised its run a day before "today" and scheduled it three days after. */
const DAY = 86_400_000
const RUN_LEAD_MS = 4 * DAY

// ── The plan ─────────────────────────────────────────────────────────

export const CLEANUP_KINDS = [
  'verificationFiles',
  'resumes',
  'journalEntries',
  'ledgerAccounts',
  'paymentRuns',
  'creditNotes',
  'matchOverrides',
  'visaPetitions',
] as const
export type CleanupKind = (typeof CLEANUP_KINDS)[number]

export interface KindPlan {
  /** What the rows are, in a sentence. */
  says: string
  /** The rows to delete. */
  ids: string[]
  /** Marked rows outside the world that are kept, and why. */
  held: { id: string; why: string }[]
}

export interface CleanupPlan {
  kinds: Record<CleanupKind, KindPlan>
  /** Rows under the listed ones that go with them, by model. */
  dependents: {
    journalLines: string[]
    paymentRunItems: string[]
    visaEvents: string[]
    visaDocuments: string[]
  }
  /** Rows the plan deletes, dependents included. */
  total: number
  /** One line a person can read. */
  says: string
  /**
   * The same rows, by whose record they sit on — a company by name and
   * domain, a person by name and a masked address, with where they are
   * seated — so a visitor's sandbox reads differently from a customer.
   */
  byOwner: OwnerGroup[]
  /** How many owners of each standing, in a sentence. */
  owners: string
}

export interface OwnerGroup {
  owner: string
  kind: 'Company' | 'Person'
  standing: string
  /** Rows it would take back, per kind. */
  counts: Partial<Record<CleanupKind, number>>
  total: number
  /** Marked rows on this owner that are kept, with the reason on the kind. */
  held: number
}

const SAYS: Record<CleanupKind, string> = {
  verificationFiles: 'File records a seed put behind a check that belongs to a real person or firm.',
  resumes: 'CVs a seed wrote for a real person.',
  journalEntries: 'Journal entries a seed posted in a real firm’s books, with their lines.',
  ledgerAccounts: 'Ledger accounts a seed opened for a real firm, left with nothing on them.',
  paymentRuns: 'A payment run a seed raised on a real firm’s books, with its items.',
  creditNotes: 'A credit note a seed wrote against a real firm’s invoice.',
  matchOverrides: 'A waived match check a seed recorded on a real firm’s invoice.',
  visaPetitions: 'Visa petitions a seed walked for a real person, with their events and files.',
}

/** Which companies and people are the demo world's. */
export async function demoOwners(db: Db = prisma): Promise<{ companies: Set<string>; isDemoPerson: (email: string | null | undefined) => boolean }> {
  const facts = (await db.$queryRawUnsafe(
    `SELECT c."id", c."slug", c."isDemo", c."domain", c."domainVerified",
            count(x."id")::int AS seats,
            count(x."id") FILTER (WHERE NOT (lower(p."primaryEmail") LIKE ANY($1::text[])) OR lower(p."primaryEmail") LIKE ('%' || $2::text))::int AS "realSeats"
       FROM "Company" c
       LEFT JOIN "Context" x ON x."companyId" = c."id"
       LEFT JOIN "Person" p ON p."id" = x."personId"
      GROUP BY c."id"`,
    RESERVED_SUFFIXES.map((s) => `%${s}`),
    // The generated world's seats count as its own firms' people, so no
    // base clean-up or rebuild takes a generated firm for the demo's
    // (lib/seed-scale; it is dropped with its own database).
    SCALE_EMAIL_SUFFIX
  )) as { id: string; slug: string; isDemo: boolean; domain: string | null; domainVerified: boolean; seats: number; realSeats: number }[]
  const roster = new Set(WORLD_SLUGS)
  const companies = new Set(
    facts
      .filter((c) => roster.has(c.slug) || c.isDemo || isDemoCompany(c))
      .map((c) => c.id)
  )
  // The generated world's people are never the base demo's.
  return { companies, isDemoPerson: (email) => !!email && reservedAddress(email) && !email.toLowerCase().endsWith(SCALE_EMAIL_SUFFIX) }
}

const empty = (kind: CleanupKind): KindPlan => ({ says: SAYS[kind], ids: [], held: [] })

/**
 * What would be deleted, and what is held, per kind. Reads only.
 */
export async function planCleanup(db: Db = prisma): Promise<CleanupPlan> {
  const { companies: demo, isDemoPerson } = await demoOwners(db)
  const realCompany = (id: string | null | undefined) => !!id && !demo.has(id)
  const kinds = Object.fromEntries(CLEANUP_KINDS.map((k) => [k, empty(k)])) as Record<CleanupKind, KindPlan>
  const dependents: CleanupPlan['dependents'] = { journalLines: [], paymentRunItems: [], visaEvents: [], visaDocuments: [] }

  // ── Verification files ────────────────────────────────────────────
  //
  // Real when every owner the check names is real: a real person, and a
  // real firm where one is named. A check a world firm holds on a real
  // person is the world's, and the current seed writes its file on
  // purpose.
  for (const d of await db.verificationDoc.findMany({
    where: { fileHash: { startsWith: SEED_FILE_HASH } },
    select: {
      id: true, fileHash: true, verificationId: true,
      verification: { select: { personId: true, companyId: true, person: { select: { primaryEmail: true } } } },
    },
    orderBy: { id: 'asc' },
  })) {
    const v = d.verification
    const personReal = v.personId ? !isDemoPerson(v.person?.primaryEmail) : true
    const companyReal = v.companyId ? realCompany(v.companyId) : true
    if (!v.personId && !v.companyId) continue
    if (personReal && companyReal) kinds.verificationFiles.ids.push(d.id)
  }

  // ── CVs ───────────────────────────────────────────────────────────
  for (const r of await db.resume.findMany({
    where: { textExtract: { contains: 'Contract assignments delivering ' }, fileName: { endsWith: '-cv.pdf' } },
    select: {
      id: true, textExtract: true,
      person: { select: { primaryEmail: true } },
      _count: { select: { submissions: true } },
    },
    orderBy: { id: 'asc' },
  })) {
    if (!r.textExtract || !SEED_CV_TEXT.test(r.textExtract)) continue
    if (isDemoPerson(r.person.primaryEmail)) continue
    if (r._count.submissions > 0) {
      kinds.resumes.held.push({
        id: r.id,
        why: `A submission went out with this CV (${r._count.submissions}), and a client may have read it.`,
      })
    } else kinds.resumes.ids.push(r.id)
  }

  // ── Journal entries ───────────────────────────────────────────────
  //
  // Two writers book entries: the seed, and the product's money events
  // (lib/money/ledger-events: payments, credit notes, receipts, payment
  // runs). Where an entry sits is therefore no marker. The key is: each
  // entry is checked against the key the seed wrote it under, the
  // product's own sources are refused outright, and an entry that does
  // not match is held and said. `__tests__/invariants/seed-cleanup.test.ts`
  // names both writers and fails on a third.
  const entries = await db.journalEntry.findMany({
    where: { companyId: { notIn: [...demo] } },
    select: { id: true, companyId: true, source: true, sourceId: true, exportedAt: true, exportedTo: true, reverses: { select: { id: true } } },
    orderBy: { id: 'asc' },
  })
  const sourceIds = entries.map((e) => e.sourceId?.replace(/^gr:/, '')).filter((s): s is string => !!s)
  const [postings, invoices, payments] = await Promise.all([
    db.orderPosting.findMany({ where: { id: { in: sourceIds } }, select: { id: true, source: true } }),
    db.invoice.findMany({ where: { id: { in: sourceIds } }, select: { id: true } }),
    db.payment.findMany({ where: { id: { in: sourceIds } }, select: { id: true } }),
  ])
  const postingSource = new Map(postings.map((p) => [p.id, p.source as string]))
  const invoiceIds = new Set(invoices.map((i) => i.id))
  const paymentIds = new Set(payments.map((p) => p.id))
  const seedKey = (e: { source: string; sourceId: string | null }) => {
    const s = e.sourceId
    if (!s) return false
    // The product's own bookings (lib/money/ledger-events) are never the seed's.
    if (PRODUCT_LEDGER_SOURCES.has(e.source)) return false
    if (e.source === 'INVOICE' && invoiceIds.has(s)) return true
    if (e.source === 'MANUAL' && paymentIds.has(s)) return true
    if (e.source === 'REVERSAL' && s.startsWith('credit:')) return true
    // An acceptance's goods receipt in the buyer's books is keyed `gr:<posting>`.
    return postingSource.get(s.replace(/^gr:/, '')) === e.source
  }
  const takenEntries = new Set<string>()
  for (const e of entries) {
    if (!seedKey(e)) {
      kinds.journalEntries.held.push({ id: e.id, why: 'Not keyed the way the seed wrote its entries, so it is not taken as one.' })
      continue
    }
    if (e.exportedAt) {
      kinds.journalEntries.held.push({
        id: e.id,
        why: `Already sent to ${e.exportedTo ?? 'the firm’s own system'}; deleting ours would hide what was sent.`,
      })
      continue
    }
    takenEntries.add(e.id)
  }
  // An entry another entry reverses stays with it: the reversal is a fact
  // about it, and the two go together or not at all.
  for (let moved = true; moved; ) {
    moved = false
    for (const e of entries) {
      if (!takenEntries.has(e.id)) continue
      const rev = e.reverses?.id
      if (rev && !takenEntries.has(rev)) {
        takenEntries.delete(e.id)
        kinds.journalEntries.held.push({ id: e.id, why: 'Another entry that stays reverses it.' })
        moved = true
      }
    }
  }
  kinds.journalEntries.ids = [...takenEntries]
  const lines = takenEntries.size
    ? await db.journalLine.findMany({ where: { entryId: { in: [...takenEntries] } }, select: { id: true } })
    : []
  dependents.journalLines = lines.map((l) => l.id)

  // ── Ledger accounts, once their entries are gone ──────────────────
  //
  // The seed's chart and nothing else: the default code and name, at a
  // real firm, with no line left on it after the entries above go and no
  // mapping to anybody's own system.
  const chart = new Set(DEFAULT_ACCOUNTS.map((a) => `${a.code}:${a.name}`))
  const accounts = await db.ledgerAccount.findMany({
    where: { companyId: { notIn: [...demo] } },
    select: { id: true, code: true, name: true, _count: { select: { mappings: true } } },
    orderBy: { id: 'asc' },
  })
  const going = new Set(dependents.journalLines)
  for (const a of accounts) {
    if (!chart.has(`${a.code}:${a.name}`)) continue
    const staying = await db.journalLine.count({ where: { accountId: a.id, id: { notIn: [...going] } } })
    if (staying > 0) {
      kinds.ledgerAccounts.held.push({ id: a.id, why: `${staying} journal line${staying === 1 ? '' : 's'} still on it.` })
    } else if (a._count.mappings > 0) {
      kinds.ledgerAccounts.held.push({ id: a.id, why: 'Mapped to an account in the firm’s own system.' })
    } else kinds.ledgerAccounts.ids.push(a.id)
  }

  // ── Payment runs ──────────────────────────────────────────────────
  for (const run of await db.paymentRun.findMany({
    where: { companyId: { notIn: [...demo] } },
    select: {
      id: true, status: true, paidAt: true, createdAt: true, scheduledFor: true,
      items: {
        select: { id: true, remittance: true, vendorBill: { select: { number: true, vendorCompany: { select: { name: true } } } } },
      },
    },
    orderBy: { id: 'asc' },
  })) {
    const created = run.createdAt.getTime()
    const marked =
      created % DAY === 0 &&
      run.scheduledFor.getTime() - created === RUN_LEAD_MS &&
      run.items.length > 0 &&
      run.items.every((i) => i.vendorBill != null && i.remittance === `${i.vendorBill.number} — ${i.vendorBill.vendorCompany.name}`)
    if (!marked) continue
    if (run.status !== 'APPROVED' || run.paidAt) {
      kinds.paymentRuns.held.push({ id: run.id, why: `Somebody has acted on it since: it is ${run.status.toLowerCase()}.` })
      continue
    }
    kinds.paymentRuns.ids.push(run.id)
    dependents.paymentRunItems.push(...run.items.map((i) => i.id))
  }

  // ── A credit note and a waived check, on the seller's invoice ─────
  const sellerOf = async (invoiceId: string): Promise<string[]> =>
    (await db.invoiceLine.findMany({
      where: { invoiceId, sellContractId: { not: null } },
      select: { sellContract: { select: { companyId: true } } },
    })).map((l) => l.sellContract!.companyId)
  const onRealInvoice = async (invoiceId: string) => {
    const sellers = await sellerOf(invoiceId)
    return sellers.length > 0 && sellers.every((s) => realCompany(s))
  }
  for (const n of await db.creditNote.findMany({
    where: { note: SEED_CREDIT_NOTE, reasonCode: 'HOURS_DISPUTED' },
    select: { id: true, invoiceId: true },
    orderBy: { id: 'asc' },
  })) {
    if (await onRealInvoice(n.invoiceId)) kinds.creditNotes.ids.push(n.id)
  }
  for (const o of await db.invoiceMatchOverride.findMany({
    where: { reason: SEED_MATCH_OVERRIDE, code: 'QUANTITY' },
    select: { id: true, invoiceId: true },
    orderBy: { id: 'asc' },
  })) {
    if (await onRealInvoice(o.invoiceId)) kinds.matchOverrides.ids.push(o.id)
  }

  // ── Visa petitions ────────────────────────────────────────────────
  //
  // All three files at the paths the seed built from the petition's own
  // id, and the filing note — together, never one alone.
  for (const p of await db.visaPetition.findMany({
    where: { events: { some: { notes: SEED_VISA_FILED_NOTE } } },
    select: {
      id: true,
      person: { select: { primaryEmail: true } },
      events: { select: { id: true } },
      documents: { select: { id: true, fileUrl: true } },
    },
    orderBy: { id: 'asc' },
  })) {
    const urls = new Set(p.documents.map((d) => d.fileUrl))
    if (!SEED_VISA_FILES.every((f) => urls.has(`/files/visas/${p.id}/${f}`))) continue
    if (isDemoPerson(p.person.primaryEmail)) continue
    kinds.visaPetitions.ids.push(p.id)
    dependents.visaEvents.push(...p.events.map((e) => e.id))
    dependents.visaDocuments.push(...p.documents.map((d) => d.id))
  }

  const total =
    CLEANUP_KINDS.reduce((n, k) => n + kinds[k].ids.length, 0) +
    dependents.journalLines.length + dependents.paymentRunItems.length +
    dependents.visaEvents.length + dependents.visaDocuments.length
  const held = CLEANUP_KINDS.reduce((n, k) => n + kinds[k].held.length, 0)
  const parts = CLEANUP_KINDS.filter((k) => kinds[k].ids.length > 0).map((k) => `${kinds[k].ids.length} ${LABEL[k]}`)
  const says =
    (total === 0
      ? 'Nothing a seed wrote is left outside the demo world.'
      : `${parts.join(', ')} outside the demo world, ${total} rows in all with what hangs off them.`) +
    (held ? ` ${held} marked row${held === 1 ? ' is' : 's are'} kept, each with the reason.` : '')

  const byOwner = await groupByOwner(db, kinds, demo)
  return { kinds, dependents, total, says, byOwner, owners: ownersSay(byOwner) }
}

// ── Whose ─────────────────────────────────────────────────────────────

type OwnerRef = { kind: 'Company' | 'Person'; id: string }

/** Which person or company each listed row sits on. */
async function ownersOf(db: Db, kind: CleanupKind, ids: string[]): Promise<Map<string, OwnerRef>> {
  const out = new Map<string, OwnerRef>()
  if (!ids.length) return out
  const where = { id: { in: ids } }
  const co = (id: string, companyId: string | null | undefined) => companyId && out.set(id, { kind: 'Company', id: companyId })
  const pe = (id: string, personId: string | null | undefined) => personId && out.set(id, { kind: 'Person', id: personId })
  switch (kind) {
    case 'verificationFiles':
      for (const d of await db.verificationDoc.findMany({ where, select: { id: true, verification: { select: { personId: true, companyId: true } } } })) {
        if (d.verification.personId) pe(d.id, d.verification.personId)
        else co(d.id, d.verification.companyId)
      }
      break
    case 'resumes':
      for (const r of await db.resume.findMany({ where, select: { id: true, personId: true } })) pe(r.id, r.personId)
      break
    case 'visaPetitions':
      for (const v of await db.visaPetition.findMany({ where, select: { id: true, personId: true } })) pe(v.id, v.personId)
      break
    case 'journalEntries':
      for (const e of await db.journalEntry.findMany({ where, select: { id: true, companyId: true } })) co(e.id, e.companyId)
      break
    case 'ledgerAccounts':
      for (const a of await db.ledgerAccount.findMany({ where, select: { id: true, companyId: true } })) co(a.id, a.companyId)
      break
    case 'paymentRuns':
      for (const r of await db.paymentRun.findMany({ where, select: { id: true, companyId: true } })) co(r.id, r.companyId)
      break
    case 'creditNotes':
    case 'matchOverrides': {
      const rows =
        kind === 'creditNotes'
          ? await db.creditNote.findMany({ where, select: { id: true, invoiceId: true } })
          : await db.invoiceMatchOverride.findMany({ where, select: { id: true, invoiceId: true } })
      for (const r of rows) {
        const line = await db.invoiceLine.findFirst({
          where: { invoiceId: r.invoiceId, sellContractId: { not: null } },
          select: { sellContract: { select: { companyId: true } } },
        })
        co(r.id, line?.sellContract?.companyId)
      }
      break
    }
  }
  return out
}

async function groupByOwner(db: Db, kinds: Record<CleanupKind, KindPlan>, demo: Set<string>): Promise<OwnerGroup[]> {
  const groups = new Map<string, { ref: OwnerRef; counts: Partial<Record<CleanupKind, number>>; total: number; held: number }>()
  const at = (ref: OwnerRef) => {
    const k = `${ref.kind}:${ref.id}`
    let g = groups.get(k)
    if (!g) groups.set(k, (g = { ref, counts: {}, total: 0, held: 0 }))
    return g
  }
  for (const kind of CLEANUP_KINDS) {
    const taken = await ownersOf(db, kind, kinds[kind].ids)
    for (const id of kinds[kind].ids) {
      const ref = taken.get(id)
      if (!ref) continue
      const g = at(ref)
      g.counts[kind] = (g.counts[kind] ?? 0) + 1
      g.total++
    }
    const held = await ownersOf(db, kind, kinds[kind].held.map((h) => h.id))
    for (const ref of held.values()) at(ref).held++
  }
  const refs = [...groups.values()].map((g) => g.ref)
  const words = new Map<string, OwnerWords>([
    ...(await describeCompanies(db, refs.filter((r) => r.kind === 'Company').map((r) => r.id), demo)),
    ...(await describePeople(db, refs.filter((r) => r.kind === 'Person').map((r) => r.id), demo)),
  ])
  return [...groups.values()]
    .map((g) => {
      const w = words.get(g.ref.id)
      return {
        owner: w?.says ?? `a ${g.ref.kind.toLowerCase()} no longer on the record`,
        kind: g.ref.kind,
        standing: w?.standing ?? 'GONE',
        counts: g.counts,
        total: g.total,
        held: g.held,
      }
    })
    .sort((a, b) => b.total - a.total || b.held - a.held || a.owner.localeCompare(b.owner))
}

const STANDING_WORDS: Record<string, string> = {
  SANDBOX_VISITOR: 'visitors seated only in their own demo sandbox',
  AT_A_COMPANY: 'people seated at a company outside the demo world',
  NO_SEAT: 'people with no seat at any company',
  IN_THE_DEMO_ONLY: 'people seated only at demo companies',
  MADE_UP: 'people at made-up addresses',
  OUTSIDE: 'companies outside the demo world',
  CENSUS_SANDBOX: 'census sandboxes',
  VISITOR_SANDBOX: 'visitor sandboxes',
  DEMO: 'demo companies',
  GONE: 'owners no longer on the record',
}

function ownersSay(groups: OwnerGroup[]): string {
  if (!groups.length) return 'Nobody outside the demo world holds a seed row.'
  const n = new Map<string, number>()
  for (const g of groups) n.set(g.standing, (n.get(g.standing) ?? 0) + 1)
  return (
    `${groups.length} ${groups.length === 1 ? 'owner' : 'owners'}: ` +
    [...n].sort((a, b) => b[1] - a[1]).map(([s, k]) => `${STANDING_WORDS[s] ?? s}: ${k}`).join('; ') +
    '.'
  )
}

const LABEL: Record<CleanupKind, string> = {
  verificationFiles: 'verification files',
  resumes: 'CVs',
  journalEntries: 'journal entries',
  ledgerAccounts: 'ledger accounts',
  paymentRuns: 'payment runs',
  creditNotes: 'credit notes',
  matchOverrides: 'waived checks',
  visaPetitions: 'visa petitions',
}

export class CleanupDrifted extends Error {}

/**
 * Delete exactly what the plan lists, dependents first, in one
 * transaction. If any delete removes a different number of rows than the
 * plan listed — something moved since the plan was read — nothing is
 * deleted at all.
 */
export async function runCleanup(plan: CleanupPlan, opts: { by?: string } = {}): Promise<{ deleted: number; says: string }> {
  if (plan.total === 0) return { deleted: 0, says: plan.says }
  const k = plan.kinds
  const d = plan.dependents
  return prisma.$transaction(
    async (tx) => {
      let deleted = 0
      const step = async (what: string, ids: string[], run: (ids: string[]) => Promise<{ count: number }>) => {
        if (ids.length === 0) return
        const { count } = await run(ids)
        if (count !== ids.length) {
          throw new CleanupDrifted(
            `The plan listed ${ids.length} ${what} and ${count} were there to delete. Something changed since the plan was read; nothing was deleted.`
          )
        }
        deleted += count
      }
      // Children before parents.
      await step('journal lines', d.journalLines, (ids) => tx.journalLine.deleteMany({ where: { id: { in: ids } } }))
      await step('journal entries', k.journalEntries.ids, (ids) => tx.journalEntry.deleteMany({ where: { id: { in: ids } } }))
      await step('ledger accounts', k.ledgerAccounts.ids, (ids) => tx.ledgerAccount.deleteMany({ where: { id: { in: ids } } }))
      await step('payment run items', d.paymentRunItems, (ids) => tx.paymentRunItem.deleteMany({ where: { id: { in: ids } } }))
      await step('payment runs', k.paymentRuns.ids, (ids) => tx.paymentRun.deleteMany({ where: { id: { in: ids } } }))
      await step('visa events', d.visaEvents, (ids) => tx.visaEvent.deleteMany({ where: { id: { in: ids } } }))
      await step('visa files', d.visaDocuments, (ids) => tx.visaDocument.deleteMany({ where: { id: { in: ids } } }))
      await step('visa petitions', k.visaPetitions.ids, (ids) => tx.visaPetition.deleteMany({ where: { id: { in: ids } } }))
      await step('waived checks', k.matchOverrides.ids, (ids) => tx.invoiceMatchOverride.deleteMany({ where: { id: { in: ids } } }))
      await step('credit notes', k.creditNotes.ids, (ids) => tx.creditNote.deleteMany({ where: { id: { in: ids } } }))
      await step('verification files', k.verificationFiles.ids, (ids) => tx.verificationDoc.deleteMany({ where: { id: { in: ids } } }))
      await step('CVs', k.resumes.ids, (ids) => tx.resume.deleteMany({ where: { id: { in: ids } } }))

      await tx.automationLog.create({
        data: {
          companyId: null,
          action: 'SEED_ROWS_CLEANED',
          summary: `Deleted what earlier seeds wrote outside the demo world: ${plan.says}`,
          reason:
            'Earlier versions of the demo seed read the whole database and wrote into records that were not the ' +
            'demo’s. Somebody holding the deployment secret asked for those rows to be deleted and typed the ' +
            'phrase. Only rows carrying the seed’s own marker and belonging to a real person or firm were deleted.',
          payload: {
            by: opts.by ?? null,
            deleted,
            ids: Object.fromEntries(CLEANUP_KINDS.map((kind) => [kind, k[kind].ids])),
            dependents: d,
            held: Object.fromEntries(CLEANUP_KINDS.map((kind) => [kind, k[kind].held])),
          } as unknown as Prisma.InputJsonValue,
          // The rows are gone. Nothing here puts them back.
          reversible: false,
        },
      })
      return { deleted, says: plan.says }
    },
    { maxWait: 10_000, timeout: 30_000 }
  )
}
