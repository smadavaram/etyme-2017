/**
 * What Ask Etyme reads, for one signed-in seat. Reads only:
 * nothing here creates, updates or deletes a row (the one exception is the
 * agent-run ledger's cost row, which the model gateway writes about the model
 * call itself, not about the record). Scope is the architect's
 * `feedWhere`, the same query the ledger route uses, so a supplier asking
 * reads only entries about records it is a party to.
 */

import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { isSent } from '@/lib/money/bill-state'
import type { CallerContext } from '@/lib/api-context'
import { feedWhere, ledgerFeed, waitingQuestions, ownerOnlyException, namedPersonOf } from '@/lib/twin/ledger'
import { podOfferTitle } from '@/lib/notify/pod-sale-notices'
import { TWIN_ACTS } from '@/lib/autonomy'
import { hasPermission, hasAnyPermission, desksHolding, type Permission } from '@/lib/permissions'
import { tenureWarnings } from '@/lib/twin/rules/tenure'
import { ruleSetFor } from '@/lib/twin/rule-set'
import { invoiceVerdict, invoiceRulesFor } from '@/lib/twin/rules/invoice'
import { OWNER_DESKS } from '@/lib/twin/readers'
import { logBulkAccess } from '@/lib/access-log'
import { modelOnFor, recordModelPrompt } from '@/lib/model-boundary'
import { askEtymeAllowanceFor } from '@/lib/model-allowance'
import { askModel } from './model-reply'
import type { MaskVocabulary } from './mask'
import { endClientFilter } from '@/lib/resolve-end-client'
import { accountFilterFor } from '@/lib/account-walls'
import { actingInSeat, seatTrail, type LiveSeat } from '@/lib/program-seat'
import { andAll } from '@/lib/walls'
import { clientLineWhere, visibleToReader } from '@/lib/money/team-lines'
import { mayNameSubVendors, namesForClient } from '@/lib/chain-names'
import { daysWaiting } from '@/lib/auto-approval'
import { firmWeeksWhere } from '@/lib/money/weeks-read'
import { weekTurns } from '@/app/api/timesheets/ladder'
import { partiesOf, directionFrom, invoiceBetween } from '@/lib/money/invoice-parties'
import { fromPrismaDecimal } from '@/lib/money'
import { NextRequest } from 'next/server'
import { ENDING_SOON_READERS } from '@/lib/releasing-soon'
import { firmBilling } from './billing'
import { firmTuesday } from '@/lib/money/firm-today'
import { benchAt } from '@/app/api/today/reads'
import { jobApart } from '@/app/api/requisitions/words'
import { placeOf } from '@/lib/job-site'
import { todayReads } from '@/lib/today-page'
import { GET as benchRoute } from '@/app/api/bench/route'
import { GET as profitabilityRoute } from '@/app/api/profitability/route'
import { GET as grantsRoute } from '@/app/api/settings/grants/route'
import { permissionScope, GRANT_RIGHT } from '@/lib/permission-grants'
import { marginReachFor } from '@/lib/money/margin-reach'
import { commissionReader } from '@/lib/money/commission-write'
import { DRAWS_NOTHING } from '@/lib/money/bill-state'
import { commissionAccruals, monthPeriod, type RowAccrual } from '@/lib/money/commission-accrual'
import { CLIENT_COMMISSION_REFUSAL, mergeMonths, type CommissionLine, type CommissionWhen } from './commission-answer'
import { scopeLine, teamsGranted, noAccessSays, ACCESS_LINK, type GrantOffer, type RoleHolders, type GrantHeld } from './access'
import { marginRefusal, type MarginRow, type MarginCutLine } from './ask'
import { GET as ourBenchRoute } from '@/app/api/bench/ours/route'
import { GET as submissionsRoute } from '@/app/api/submissions/route'
import { reachFor, jobInReach, outsideReachSays, type Reach } from '@/app/api/requisitions/grant-reach'
import { GET as complianceRoute } from '@/app/api/compliance/route'
import { labelFor } from '@/lib/document-type'
import { maySendBills } from '@/lib/money/bill-send'
import { payWaitsAt } from '@/lib/money/pay-waits'
import { billsDueToday } from './bill-due'
import { NEEDS_RATE, PUT_FORWARD_SIGNED_IN } from '@/lib/twin/supplier-performers'
import { mayChasePaper } from '@/lib/setup-gates'
import { asksChecklist, checklistOf } from '@/lib/setup-checklist-state'
import { workerPartyAt } from '@/lib/document-stages/chase-gate'

/** The route's own sentences, carried on the put-forward card so it never retypes them. */
const PUT_FORWARD_SENTENCES = { needsRate: NEEDS_RATE, signedIn: PUT_FORWARD_SIGNED_IN } as const

/**
 * Whether an act is asked only of a firm that sells people. Such a
 * question is never drawn for a client's seat, whatever row it sits on:
 * a client's greeting never carries a supplier's cards.
 */
function suppliersOnly(action: string): boolean {
  const kinds = TWIN_ACTS[action]?.kinds
  return !!kinds && kinds.length > 0 && kinds.every((k) => k === 'SUPPLIER')
}

/** How far back a refused start-papers ask is still said: the nightly run writes one a week (lib/twin/supplier-run). */
const PAPERS_GATE_DAYS = 7
import {
  hrefFor, WEEKS_SHOWN, deskRefusal, LIMIT_IS_THE_CLIENTS,
  type Readers, type SubmissionJob, type VarianceReceipt, type WaitingItem, type LedgerLine,
  matchPerson, billFromPayload, billItemTitle, BILL_SEND, RECEIPT_APPROVE, RECEIPT_PAY,
  putForwardFromPayload, putForwardItemTitle, questionTitleFrom, PUT_FORWARD, START_PAPERS, PAPERS_STEP_TEXT,
  type HeldBill, type Billing, type RollRow, type BenchRow, type UnbilledRow, type UnpaidRow, type AppliedRow, type PaperHeld, type PaperRun,
  type OtherWaiting, type LimitEntry, type SpendReceipt, type WeekRow, type ToldReceipt, type Named, type Verdict, type SetupRead,
} from './ask'

/**
 * An invoice its supplier raised and has not sent, drafted, withdrawn or
 * voided is nobody's spend: money's one list (DRAWS_NOTHING in
 * lib/money/bill-state), the one every screen reads, so Ask Etyme's spend
 * equals Payables and the Bills list.
 */
const NOT_SPEND = [...DRAWS_NOTHING]


/** Receipts read for one variance answer, at most. Each is a three-way check. */
const MAX_RECEIPTS = 200

function says(action: string): string {
  return TWIN_ACTS[action]?.says ?? action
}

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
}

/** An invoice this company is asked to pay, with the day it was billed and who billed it. */
interface Payable {
  id: string
  number: string
  currency: string
  total: { toString(): string }
  paid: { toString(): string }
  /** `issuedAt`, else `submittedAt`; null where neither is kept. */
  dated: Date | null
  supplier: string | null
}

/**
 * Invoices this company is a party to and is asked to pay — its invoice
 * receipts — never what it billed upward, because adding the two is how
 * a book shows a balance to somebody who owes money. One read for spend
 * and variance, so both count the same receipts by the same day.
 */
async function payablesOf(companyId: string): Promise<Payable[]> {
  const rows = await prisma.invoice.findMany({
    where: { AND: [invoiceBetween(companyId), { status: { notIn: NOT_SPEND } }] },
    take: 2000,
    select: {
      id: true, number: true, currency: true, total: true, paid: true, issuedAt: true, submittedAt: true,
      engagement: {
        select: {
          msa: {
            select: {
              vendorId: true, clientId: true,
              vendor: { select: { id: true, name: true } }, client: { select: { id: true, name: true } },
            },
          },
        },
      },
      workOrder: {
        select: {
          issuedById: true, issuedToId: true,
          issuedBy: { select: { id: true, name: true } }, issuedTo: { select: { id: true, name: true } },
        },
      },
      invoiceLines: {
        take: 5,
        select: {
          sellContract: {
            select: {
              companyId: true, clientCompanyId: true,
              company: { select: { id: true, name: true } }, clientCompany: { select: { id: true, name: true } },
            },
          },
        },
      },
    },
  })
  const out: Payable[] = []
  for (const r of rows) {
    const parties = partiesOf({
      agreement: r.engagement?.msa ?? null,
      order: r.workOrder ?? null,
      lines: r.invoiceLines.map((l) => l.sellContract).filter((x): x is NonNullable<typeof x> => !!x),
    })
    if (directionFrom(parties, companyId) !== 'PAYABLE') continue
    out.push({
      id: r.id, number: r.number, currency: r.currency, total: r.total, paid: r.paid,
      dated: r.issuedAt ?? r.submittedAt, supplier: parties.vendor?.name ?? null,
    })
  }
  return out
}

/** The people seated at a company who hold one permission, by name. Owners holding everything are not listed. */
async function peopleAtDesk(companyId: string, permission: string, take = 3): Promise<string[]> {
  const rows = await prisma.context.findMany({
    where: { companyId, revokedAt: null, type: { not: 'CONSULTANT' }, role: { permissions: { has: permission } } },
    select: { person: { select: { name: true } } },
    take,
  })
  return [...new Set(rows.map((r) => r.person.name))]
}

/**
 * Invoices a firm sent that are not paid in full: sent, part paid, or held
 * by the firm paying them. A bill raised and never sent (ISSUED) is owed by
 * nobody (money's one reader, `isSent` in lib/money/bill-state, 2026-11-02):
 * it is listed apart on Accounts receivable as to send, never as owed.
 */
export const OWED_TO_US: readonly string[] = ['SUBMITTED', 'PARTIALLY_PAID', 'HELD']

/** Whether a bill in this status is owed to the firm that sent it, by the one sent rule. */
export function owedToUs(status: string): boolean {
  return OWED_TO_US.includes(status.toUpperCase()) && isSent(status)
}

/** At most this many checks at once, so one question never takes the whole connection pool. */
async function inBatches<T, R>(xs: readonly T[], size: number, f: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = []
  for (let i = 0; i < xs.length; i += size) out.push(...await Promise.all(xs.slice(i, i + size).map(f)))
  return out
}

const isoDay = (d: Date) => d.toISOString().slice(0, 10)

/**
 * The readers for one seat. `request` is the seat's own request, for the
 * two answers read through another route in-process (the bench), so the
 * chat and the page cannot disagree about who is on it.
 */
export function readersFor(
  caller: CallerContext,
  companyId: string,
  request?: NextRequest,
  /** The seat the caller's firm holds in a client's program, where it holds one (lib/program-seat). */
  opts: { seat?: LiveSeat | null } = {},
): Readers {
  const ownCompany = caller.company?.id === companyId
  const seat = opts.seat ?? null
  const logPeople = (ids: string[], reason: string) =>
    logBulkAccess([...new Set(ids)], {
      actorPersonId: caller.person.id,
      actorCompanyId: caller.company?.id,
      action: 'TENURE_VIEW',
      reason,
    })

  /** The people the Owner gave the right to give access, by name: who the reader may ask beside the Owner. */
  const giversHere = async (): Promise<string[]> => {
    if (!caller.company) return []
    const rows = await prisma.permissionGrant.findMany({
      where: { companyId: caller.company.id, permission: GRANT_RIGHT, revokedAt: null, contextId: { not: null } },
      select: { context: { select: { revokedAt: true, person: { select: { name: true } } } } },
      take: 20,
    }).catch(() => [])
    return rows.filter((r) => r.context && !r.context.revokedAt).map((r) => r.context!.person.name)
  }

  /**
   * A margin read refused because the seat holds none of it: the roles
   * that read it here, the reader's own left out, and who may give access,
   * in one sentence (2026-11-08).
   */
  const refusedMargin = async (kind: string | null | undefined): Promise<string> => {
    const self = caller.context.roleId
      ? await prisma.role.findFirst({ where: { id: caller.context.roleId }, select: { name: true } }).then((r) => r?.name ?? null).catch(() => null)
      : null
    const all = desksHolding('margin.read', kind)
    const desks = self ? all.filter((d) => d.trim().toLowerCase() !== self.trim().toLowerCase()) : all
    return noAccessSays({ reads: 'what your placements earn', desks, holdsDesk: all.length > 0, givers: await giversHere() })
  }

  /** GET /api/settings/grants, in-process under this seat: its gate and its lists, read by both doors. */
  const grantsRead = async (): Promise<{ ok: true; data: any } | { ok: false; says: string }> => {
    if (!ownCompany || seat || !caller.company || !request) return { ok: false, says: 'Who holds what is read at your own company; switch to it first.' }
    const url = new URL(request.url)
    url.pathname = '/api/settings/grants'
    url.search = ''
    const res = await grantsRoute(new NextRequest(url, { headers: request.headers }))
    const body = await res.json().catch(() => null)
    if (!res.ok || !body?.data) {
      return { ok: false, says: typeof body?.error?.message === 'string' ? body.error.message : 'Who holds what could not be read just now. Open Users & permissions to see it.' }
    }
    return { ok: true, data: body.data }
  }

  /**
   * How far this seat reads jobs or submissions, exactly as the routes
   * narrow them (demand, 37c14618b): a seat whose own role holds the desk
   * reads the firm's, and so does a seat in another company's program; a
   * seat that reads them only by an Owner's grant reads that team and the
   * teams under it, or its own work. Null where the reach is the firm's.
   */
  const jobsReach = async (what: 'submissions' | 'jobs'): Promise<(Reach & { teamNames: string[] }) | null> => {
    if (seat || !caller.company) return null
    const ownRole = (caller as { rolePermissions?: readonly string[] }).rolePermissions ?? caller.permissions
    const desk = what === 'submissions' ? ['*', 'submissions.read', 'submissions.create'] : ['*', 'requirements.read']
    if (desk.some((p) => ownRole.includes(p))) return null
    const r = await reachFor(caller, what === 'submissions' ? 'submissions.read' : 'requirements.read')
    return r.has && (r.scope === 'UNIT' || r.scope === 'PERSON') ? r : null
  }

  return {
    /**
     * Over what this seat reads a permission (lib/permission-grants), said
     * only where it reads less than the firm's: a team, or its own work.
     */
    async scopeLine(permission: string): Promise<string | null> {
      if (!ownCompany || seat || !caller.company) return null
      // Jobs and submissions are said as the routes narrow them, never wider or narrower.
      if (permission === 'submissions.read' || permission === 'requirements.read') {
        const r = await jobsReach(permission === 'submissions.read' ? 'submissions' : 'jobs')
        return r ? scopeLine(permission, r.scope, r.teamNames, await giversHere()) : null
      }
      // What placements make opens on margin.read or pnl.read, and its reach
      // is the wider of the two: the one money's Profitability reads at the
      // query (lib/money/margin-reach), so the line and the figures agree.
      const s = permission === 'margin.read' ? await marginReachFor(caller) : await permissionScope(caller, permission)
      if (!s.has || (s.scope !== 'UNIT' && s.scope !== 'PERSON')) return null
      const units = s.scope === 'UNIT' && s.unitIds.length
        ? await prisma.orgUnit.findMany({ where: { companyId: caller.company.id, id: { in: s.unitIds } }, select: { id: true, name: true, parentId: true } }).catch(() => [])
        : []
      return scopeLine(permission, s.scope, teamsGranted(s.unitIds, units), await giversHere())
    },

    async grantOffer() {
      const got = await grantsRead()
      if (!got.ok) return { ok: false as const, says: got.says, links: [ACCESS_LINK] }
      const d = got.data
      const offer: GrantOffer = {
        canGive: d.canGive === true,
        isOwner: d.isOwner === true,
        permissions: Array.isArray(d.permissions) ? d.permissions : [],
        roles: Array.isArray(d.roles) ? d.roles : [],
        people: Array.isArray(d.people) ? d.people : [],
        units: Array.isArray(d.units) ? d.units : [],
      }
      return { ok: true as const, offer }
    },

    async holdersOf(permission: string) {
      const got = await grantsRead()
      if (!got.ok) return { ok: false as const, says: got.says, links: [ACCESS_LINK] }
      const roleRows = await prisma.role.findMany({
        where: { companyId: caller.company!.id },
        select: { name: true, permissions: true, contexts: { where: { revokedAt: null }, select: { person: { select: { name: true } } }, take: 50 } },
        orderBy: { name: 'asc' },
      })
      const roles: RoleHolders[] = roleRows
        .filter((r) => r.permissions.includes('*') || r.permissions.includes(permission))
        .map((r) => ({ role: r.name, people: r.contexts.map((c) => c.person.name).sort((a, b) => a.localeCompare(b)), everything: r.permissions.includes('*') }))
        // The Owner first, then the rest by name.
        .sort((a, b) => (a.role === 'Owner' ? -1 : b.role === 'Owner' ? 1 : a.role.localeCompare(b.role)))
      const grants: GrantHeld[] = (Array.isArray(got.data.grants) ? got.data.grants : [])
        .filter((g: any) => g?.permission === permission && !g.revokedAt && typeof g.says === 'string')
        .map((g: any) => ({ says: g.says, grantedBy: String(g.grantedBy ?? ''), reason: typeof g.reason === 'string' ? g.reason : null }))
      return { ok: true as const, roles, grants }
    },

    /**
     * Where this company stands on the setup checklist, read the way the
     * setup page and the greeting's line read it (lib/setup-checklist-state).
     * Only the Owner or an Admin of the reader's own company runs setup; a
     * seat in another company's program never runs that company's.
     */
    async setup(): Promise<SetupRead> {
      if (!ownCompany || seat) return { kind: 'NOT_YOURS' }
      if (!hasPermission(caller.permissions, 'settings.manage')) return { kind: 'NOT_YOURS' }
      if (!(await asksChecklist(companyId))) return { kind: 'NOT_ASKED' }
      const { checklist } = await checklistOf(companyId)
      const items = checklist.rows.map((r) => r.key)
      if (checklist.owed.length === 0) return { kind: 'DONE', items }
      // Never answered before skipped: the next item is one nobody has looked at yet.
      const skipped = checklist.rows.filter((r) => r.state === 'SKIPPED').map((r) => r.key)
      const todo = checklist.rows.filter((r) => r.state !== 'DONE' && r.state !== 'SKIPPED').map((r) => r.key)
      return { kind: 'OPEN', owed: [...todo, ...skipped], skipped, items }
    },

    async waiting(): Promise<WaitingItem[]> {
      // The twin asks people at its own company only.
      if (!ownCompany) return []
      const rows = await prisma.twinApproval.findMany({
        where: { companyId, decision: 'PENDING' },
        orderBy: { requestedAt: 'asc' },
        take: 100,
        select: {
          id: true, needsPermission: true, selfApprovalReason: true,
          twinAction: {
            select: {
              id: true, action: true, entityType: true, entityId: true, ruleCited: true, rationale: true,
              authorityPersonId: true, payload: true,
            },
          },
        },
      })
      // The owner-only exception (founder, 2026-10-19, decision 2): a bill
      // put to the owner Ask Etyme acts for, because nobody else at the
      // firm sends bills. Whether it still stands is the ledger's answer
      // (`waitingQuestions`, read the way the approval route reads it),
      // never decided again here; asked only where such a question exists.
      const putToMe = rows.some((r) =>
        !!r.selfApprovalReason && !!ownerOnlyException(r.twinAction.action) && r.twinAction.authorityPersonId === caller.person.id)
      const askedYou = new Map<string, string>()
      if (putToMe) {
        for (const q of await waitingQuestions(caller, { take: 200 })) {
          if (q.mayDecide && q.askedYouBecause) askedYou.set(q.id, q.askedYouBecause)
        }
      }
      // Only what this seat may answer: the desk the act needs, and never
      // something asked on its own authority or that it asked for itself,
      // except the one bill the ledger says is the owner's to send.
      // The approval route checks all of it again; this keeps the list to
      // things the reader can act on.
      // One card per receipt: where the twin asked to pay a receipt, an
      // `approve` question still open on it is not drawn beside it.
      const toPay = new Set(rows.filter((r) => r.twinAction.action === RECEIPT_PAY).map((r) => r.twinAction.entityId))
      const client = caller.company?.kind === 'CLIENT'
      const mine = rows.filter((r) => {
        const p = asRecord(r.twinAction.payload)
        if (r.twinAction.action === RECEIPT_APPROVE && toPay.has(r.twinAction.entityId)) return false
        if (client && suppliersOnly(r.twinAction.action)) return false
        // A question that names one person (record 120, pods) is hers alone:
        // a colleague holding every permission does not read it, and she
        // reads it whatever her desk holds.
        const named = namedPersonOf(r.twinAction.action, r.twinAction.payload)
        if (named !== null) return named === caller.person.id
        if (!hasPermission(caller.permissions, r.needsPermission as Permission)) return false
        if (askedYou.has(r.id)) return true
        return r.twinAction.authorityPersonId !== caller.person.id &&
          p.requestedByPersonId !== caller.person.id
      })
      const personIds = mine.filter((r) => r.twinAction.entityType === 'Person').map((r) => r.twinAction.entityId)
      const names = personIds.length
        ? new Map((await prisma.person.findMany({ where: { id: { in: personIds } }, select: { id: true, name: true } })).map((p) => [p.id, p.name]))
        : new Map<string, string>()
      if (personIds.length) logPeople(personIds, 'Read in the twin’s conversation: what needs me')

      // A drafted bill's due line is today's, from money, never the day it was drafted.
      // One read for every bill card; a bill already sent closes its card.
      const liveBills = await billsDueToday(mine.flatMap((r) => {
        if (r.twinAction.action !== BILL_SEND || r.twinAction.entityType !== 'Invoice') return []
        const stored = billFromPayload(asRecord(r.twinAction.payload))
        return stored ? [{ key: r.id, bill: stored, invoiceId: r.twinAction.entityId }] : []
      }))
      return mine.filter((r) => liveBills.get(r.id) !== null).map((r, i) => {
        const a = r.twinAction
        const p = asRecord(a.payload)
        // A drafted bill to send is this firm's own bill, never an invoice
        // receipt: the card reads it from the question's own payload.
        const bill = a.action === BILL_SEND ? liveBills.get(r.id) ?? billFromPayload(p) : null
        const putForward = a.action === PUT_FORWARD ? putForwardFromPayload(p, PUT_FORWARD_SENTENCES) : null
        const title = bill ? billItemTitle(bill)
          : a.action === 'pod.sale.accept' ? podOfferTitle(p)
          : putForward ? putForwardItemTitle(putForward)
          : a.entityType === 'Invoice'
          ? `${typeof p.number === 'string' ? p.number : 'Invoice receipt'}${typeof p.supplierName === 'string' ? ` from ${p.supplierName}` : ''}`
          : typeof p.title === 'string' ? p.title : names.get(a.entityId) ?? a.entityType
        return {
          n: i + 1,
          approvalId: r.id,
          entryId: a.id,
          says: says(a.action),
          title,
          ruleCited: a.ruleCited,
          rationale: a.rationale,
          href: hrefFor(a.entityType, a.entityId, a.id),
          action: a.action,
          entity: { type: a.entityType, id: a.entityId },
          ...(bill ? { bill } : {}),
          ...(putForward ? { putForward } : {}),
          ...(a.action === RECEIPT_PAY && a.entityType === 'Invoice'
            ? { pay: { supplier: typeof p.supplierName === 'string' ? p.supplierName : null, number: typeof p.number === 'string' ? p.number : null } }
            : {}),
          ...(askedYou.has(r.id) ? { askedYouBecause: askedYou.get(r.id)! } : {}),
        }
      })
    },

    async heldBills(): Promise<HeldBill[]> {
      // The people who send bills answer a hold on one; nobody else at the
      // firm is handed a card for it.
      const company = caller.company
      if (!ownCompany || !company || !hasPermission(caller.permissions, 'invoices.issue')) return []
      const rows = await prisma.invoice.findMany({
        where: { AND: [invoiceBetween(company.id), { status: 'HELD' }] },
        orderBy: { dueAt: 'asc' },
        take: 20,
        select: {
          id: true, number: true,
          engagement: { select: { msa: { select: { vendorId: true, clientId: true, vendor: { select: { id: true, name: true } }, client: { select: { id: true, name: true } } } } } },
          workOrder: { select: { issuedById: true, issuedToId: true, issuedBy: { select: { id: true, name: true } }, issuedTo: { select: { id: true, name: true } } } },
          invoiceLines: {
            take: 5,
            select: { sellContract: { select: { companyId: true, clientCompanyId: true, company: { select: { id: true, name: true } }, clientCompany: { select: { id: true, name: true } } } } },
          },
        },
      })
      const ours = rows
        .map((r) => ({
          r,
          parties: partiesOf({
            agreement: r.engagement?.msa ?? null,
            order: r.workOrder ?? null,
            lines: r.invoiceLines.map((l) => l.sellContract).filter((x): x is NonNullable<typeof x> => !!x),
          }),
        }))
        // Only what this firm billed: a receipt it holds itself is its own decision, not a card.
        .filter((x) => directionFrom(x.parties, company.id) === 'RECEIVABLE' && !!x.parties.client)
      if (ours.length === 0) return []
      // The hold itself: the payer's own trail row, written by the hold
      // route with the reason the supplier was told. Read, never written.
      const holds = await prisma.automationLog.findMany({
        where: { action: 'INVOICE_HELD', OR: ours.map((x) => ({ payload: { path: ['invoiceId'], equals: x.r.id } })) },
        orderBy: { at: 'desc' },
        take: 100,
        select: { at: true, payload: true },
      })
      const latest = new Map<string, { at: Date; reason: string | null }>()
      for (const h of holds) {
        const p = asRecord(h.payload)
        const id = typeof p.invoiceId === 'string' ? p.invoiceId : null
        if (!id || latest.has(id)) continue
        latest.set(id, { at: h.at, reason: typeof p.reason === 'string' && p.reason.trim() ? p.reason.trim() : null })
      }
      return ours.map(({ r, parties }) => {
        const hold = latest.get(r.id)
        return {
          invoiceId: r.id,
          number: r.number,
          payerName: parties.client?.name ?? 'The customer',
          reason: hold?.reason ?? null,
          heldOn: hold ? hold.at.toISOString().slice(0, 10) : null,
          href: hrefFor('Invoice', r.id),
        }
      })
    },

    async othersWaiting(): Promise<OtherWaiting[]> {
      if (!ownCompany || !caller.company) return []
      const questions = (await waitingQuestions(caller)).filter((q) => !q.mayDecide)
      const perms = [...new Set(questions.map((q) => q.needsPermission))]
      const holders = new Map(await Promise.all(perms.map(async (p) => [p, await peopleAtDesk(caller.company!.id, p)] as const)))
      // A drafted bill the reader may send itself through the Bills page's
      // own Send: money's one rule (`maySendBills`, lib/money/bill-send),
      // the one the Today page's button and the send route read, so the
      // chat never says "not yours" on a bill Today lets this seat send,
      // and where the rule refuses, its sentence is said word for word
      // (walk three, 2026-10-26).
      const bills = questions.filter((q) => q.action === BILL_SEND && q.entityType === 'Invoice')
      const sendable = bills.length
        ? await maySendBills({ personId: caller.person.id, companyId: caller.company.id, permissions: caller.permissions }, bills.map((q) => q.entityId))
        : new Map()
      // Each question by what it is about, by name: the person and the job,
      // the number, the person (release walk three, 2026-11-03). Never the
      // act kind's description, which is the role contract's words.
      const unnamed = questions.filter((q) => !q.label)
      const payloads = unnamed.length
        ? new Map((await prisma.twinApproval.findMany({ where: { id: { in: unnamed.map((q) => q.id) } }, select: { id: true, twinAction: { select: { payload: true } } } }))
          .map((r) => [r.id, r.twinAction.payload] as const))
        : new Map<string, unknown>()
      const personIds = unnamed.filter((q) => q.entityType === 'Person').map((q) => q.entityId)
      const personNames = personIds.length
        ? new Map((await prisma.person.findMany({ where: { id: { in: personIds } }, select: { id: true, name: true } })).map((p) => [p.id, p.name]))
        : new Map<string, string>()
      if (personIds.length) logPeople(personIds, 'Read in Ask Etyme: what waits on somebody else')
      return questions
        .map((q) => {
          const verdict = q.action === BILL_SEND && q.entityType === 'Invoice' ? sendable.get(q.entityId) : undefined
          // The ledger's own fact, so a question taken back from the owner
          // (somebody else sends bills now) still reads as not theirs.
          const own = q.own
          return {
            // A bill this firm drafted to send upward is a bill; only what a
            // supplier sent in is an invoice receipt.
            title: q.label ?? questionTitleFrom(q.action, payloads.get(q.id), personNames.get(q.entityId)) ??
              (q.action === BILL_SEND ? 'A drafted bill' : q.entityType === 'Invoice' ? 'An invoice receipt' : ''),
            noun: q.action === BILL_SEND ? 'bill' : q.entityType === 'Invoice' ? 'invoice receipt' : 'question',
            desks: desksHolding(q.needsPermission as Permission, caller.company!.kind),
            own,
            href: hrefFor(q.entityType, q.entityId),
            people: (holders.get(q.needsPermission) ?? []).filter((n) => n !== caller.person.name),
            ...(verdict?.ok ? { send: { invoiceId: q.entityId, because: verdict.ownerException } } : verdict && !verdict.ok && hasPermission(caller.permissions, 'invoices.issue') ? { sendRefused: verdict.says } : {}),
          }
        })
    },

    async limits() {
      // A firm seated in a client's program reads that program's time
      // limit under the seat's own role, as the program page does (walk
      // three, 2026-10-26: Kestrel and Aptiva were offered the chip and
      // refused, while their program page showed Anders Lund past the cap).
      const seated = !!caller.company && caller.company.kind !== 'CLIENT' && !!seat && ownCompany
      if (caller.company && caller.company.kind !== 'CLIENT' && !seated) return { ok: false as const, says: LIMIT_IS_THE_CLIENTS }
      const program = seated ? seat!.clientCompany.id : companyId
      let scopeWhere: Prisma.TwinActionWhereInput
      if (seated) {
        if (!hasAnyPermission(actingInSeat(caller, seat!).permissions, OWNER_DESKS)) {
          return { ok: false as const, says: deskRefusal('reads who is near the time limit', OWNER_DESKS, 'CLIENT', { book: seat!.clientCompany.name }) }
        }
        scopeWhere = { companyId: program }
      } else {
        const scope = feedWhere(companyId, caller)
        // What the rules found is the program owner's reading; another desk
        // reads the program without it (feedWhere's PROGRAM view).
        if (!scope || scope.view !== 'OWNER') {
          return { ok: false as const, says: deskRefusal('reads who is near the time limit', OWNER_DESKS, caller.company?.kind) }
        }
        scopeWhere = scope.where
      }
      // The rule run now, not last night's entries: the same reading the
      // nightly run records, at the moment of the question.
      const rules = await ruleSetFor(program)
      const live = await tenureWarnings(program, { warnAtDays: rules.tenureWarnAtDays }, {
        actor: { personId: caller.person.id, companyId: caller.company?.id },
      })
      const now = new Date().toISOString()
      const entries: LimitEntry[] = live.map((w) => ({
        personId: w.personId,
        personName: w.personName,
        limitOn: w.limitOn.toISOString(),
        capMonths: w.capMonths,
        suppliers: w.suppliers,
        recordedAt: now,
      }))
      // Who last night's reading listed that the live check no longer does.
      const recorded = await prisma.twinAction.findMany({
        where: { AND: [scopeWhere, { action: 'tenure.warning.record', outcome: 'PERFORMED', entityType: 'Person', ts: { gte: new Date(Date.now() - 36 * 3600_000) } }] },
        distinct: ['entityId'],
        select: { entityId: true },
        take: 200,
      })
      const liveIds = new Set(live.map((w) => w.personId))
      const goneIds = recorded.map((r) => r.entityId).filter((id) => !liveIds.has(id))
      const stale = goneIds.length
        ? (await prisma.person.findMany({ where: { id: { in: goneIds } }, select: { name: true } })).map((p) => p.name)
        : []
      if (goneIds.length) logPeople(goneIds, seated ? seatTrail(seat!, 'Read in Ask Etyme: who is near the time limit') : 'Read in Ask Etyme: who is near the time limit')
      return { ok: true as const, entries, stale }
    },

    async unsignedWeeks() {
      const company = caller.company
      if (!ownCompany || !company) {
        return { ok: false as const, says: 'Timesheets are read at your own company; switch to it first.' }
      }
      // A firm seated in a client's program reads that program's weeks,
      // under the seat's permissions and never its own firm's (the
      // founder's walk, 2026-10-22: the chip said "Your client approves
      // those timesheets" above a card asking the seat to approve one).
      const client = company.kind === 'CLIENT' ? { id: company.id, name: company.name } : seat ? seat.clientCompany : null
      const acting = company.kind !== 'CLIENT' && seat ? actingInSeat(caller, seat) : caller
      if (!client) {
        // A firm below the client reads its own filed weeks, as its
        // Timesheets page does (`firmWeeksWhere`, `weekTurns`): which wait
        // for the client's approval and which for its own acceptance
        // (decision 213, round-4 audit item 5: the data first, never a pointer).
        if (!hasAnyPermission(caller.permissions, ['timesheets.read', 'timesheets.approve'])) {
          return { ok: false as const, says: deskRefusal('reads the timesheets waiting for approval', 'timesheets.read', company.kind) }
        }
        const filed = await prisma.timesheet.findMany({
          where: { status: 'SUBMITTED', ...(await firmWeeksWhere(company.id)) },
          orderBy: [{ submittedAt: 'asc' }, { periodEnd: 'asc' }],
          take: 200,
          select: {
            id: true, sellContractId: true, clientApprovedAt: true, employerAcceptedAt: true,
            periodStart: true, periodEnd: true, totalHours: true, submittedAt: true,
            sellContract: { select: { companyId: true, clientCompanyId: true, endClientCompanyId: true, person: { select: { id: true, name: true } } } },
          },
        })
        const turns = await weekTurns(filed, company.id)
        const forClient = new Set<string>()
        const forYou = new Set<string>()
        for (const w of filed) {
          const missing = turns.get(w.id)?.unsigned ?? []
          if (missing.some((u) => u.role === 'CLIENT_APPROVAL')) forClient.add(w.id)
          else if (missing.some((u) => u.companyId === company.id)) forYou.add(w.id)
        }
        const now = new Date()
        const waiting = filed.filter((w) => forClient.has(w.id) || forYou.has(w.id))
        const rows: WeekRow[] = waiting.slice(0, WEEKS_SHOWN).map((w) => ({
          timesheetId: w.id,
          personId: w.sellContract.person.id,
          person: w.sellContract.person.name,
          periodStart: w.periodStart.toISOString().slice(0, 10),
          periodEnd: w.periodEnd.toISOString().slice(0, 10),
          hours: Number(w.totalHours),
          waitingDays: daysWaiting({ submittedAt: w.submittedAt, periodEnd: w.periodEnd }, now),
          href: `/dashboard/weeks/${w.id}`,
        }))
        const people = [...new Set(rows.map((r) => r.personId))]
        if (people.length) {
          logBulkAccess(people, {
            actorPersonId: caller.person.id,
            actorCompanyId: company.id,
            action: 'TIMESHEET_VIEW',
            reason: 'Read in Ask Etyme: which weeks are waiting',
          })
        }
        return {
          ok: true as const, rows, total: waiting.length, company: company.name,
          maySign: hasPermission(caller.permissions, 'timesheets.approve'),
          supplier: { forClient: forClient.size, forYou: forYou.size },
        }
      }
      if (!hasAnyPermission(acting.permissions, ['timesheets.read', 'timesheets.approve'])) {
        return { ok: false as const, says: deskRefusal('reads the timesheets waiting for approval', 'timesheets.approve', 'CLIENT') }
      }
      // The same weeks the program dashboard lists to sign: filed, not yet
      // signed by the client, on a line at this client's sites, inside the
      // accounts this reader belongs to. No supplier is named, because in a
      // chain the week sits on a rung the client may not know by name.
      const wall = await accountFilterFor(acting)
      const where = {
        // A member of a team sold as outcome work is never the client's to sign (record 120).
        sellContract: clientLineWhere(andAll(endClientFilter(client.id), wall.where)),
        status: 'SUBMITTED',
        clientApprovedAt: null,
      }
      const [total, weeks] = await Promise.all([
        prisma.timesheet.count({ where }),
        prisma.timesheet.findMany({
          where,
          orderBy: [{ submittedAt: 'asc' }, { periodEnd: 'asc' }],
          take: WEEKS_SHOWN,
          select: {
            id: true, periodStart: true, periodEnd: true, totalHours: true, submittedAt: true,
            sellContract: { select: { person: { select: { id: true, name: true } } } },
          },
        }),
      ])
      const now = new Date()
      const rows: WeekRow[] = weeks.map((w) => ({
        timesheetId: w.id,
        personId: w.sellContract.person.id,
        person: w.sellContract.person.name,
        periodStart: w.periodStart.toISOString().slice(0, 10),
        periodEnd: w.periodEnd.toISOString().slice(0, 10),
        hours: Number(w.totalHours),
        waitingDays: daysWaiting({ submittedAt: w.submittedAt, periodEnd: w.periodEnd }, now),
        href: `/dashboard/weeks/${w.id}`,
      }))
      const people = [...new Set(rows.map((r) => r.personId))]
      if (people.length) {
        logBulkAccess(people, {
          actorPersonId: caller.person.id,
          actorCompanyId: company.id,
          action: 'TIMESHEET_VIEW',
          reason: seat && company.kind !== 'CLIENT' ? seatTrail(seat, 'Read in Ask Etyme: which weeks are unsigned') : 'Read in Ask Etyme: which weeks are unsigned',
        })
      }
      return { ok: true as const, rows, total, company: client.name, maySign: hasPermission(acting.permissions, 'timesheets.approve') }
    },

    async spendIn(from, to) {
      const company = caller.company
      if (!ownCompany || !company) {
        return { ok: false as const, says: 'Spend is read at your own company; switch to it first.' }
      }
      // A firm seated in a client's program reads what that program's
      // suppliers billed it, under the seat's role, and says whom; never
      // its own firm's book as "you" (walk three, 2026-10-26).
      const inSeat = company.kind !== 'CLIENT' && seat ? seat : null
      const perms = inSeat ? actingInSeat(caller, inSeat).permissions : caller.permissions
      if (!hasPermission(perms, 'invoices.read')) {
        return {
          ok: false as const,
          says: inSeat
            ? deskRefusal('reads what suppliers billed it', 'invoices.read', 'CLIENT', { book: inSeat.clientCompany.name })
            : deskRefusal('reads what suppliers billed you', 'invoices.read', company.kind),
        }
      }
      const receipts: SpendReceipt[] = []
      let undated = 0
      for (const r of await payablesOf(inSeat ? inSeat.clientCompany.id : company.id)) {
        if (!r.dated) { undated++; continue }
        if (r.dated < from || r.dated >= to) continue
        receipts.push({
          invoiceId: r.id,
          number: r.number,
          supplier: r.supplier,
          currency: r.currency,
          totalMinor: fromPrismaDecimal(r.total, r.currency).minor,
          paidMinor: fromPrismaDecimal(r.paid, r.currency).minor,
        })
      }
      return { ok: true as const, receipts, undated, ...(inSeat ? { whom: inSeat.clientCompany.name } : {}) }
    },

    async entry(ref) {
      const scope = feedWhere(companyId, caller)
      if (!scope) return null
      const row = await prisma.twinAction.findFirst({
        where: {
          AND: [
            scope.where,
            {
              OR: [
                { id: ref }, { approvalId: ref }, { entityId: ref },
                { entityType: 'Invoice', payload: { path: ['number'], equals: ref } },
              ],
            },
          ],
        },
        orderBy: { ts: 'desc' },
        select: { id: true, action: true, entityType: true, entityId: true, ruleCited: true, rationale: true },
      })
      if (!row) return null
      if (row.entityType === 'Person') logPeople([row.entityId], 'Read in the twin’s conversation: why')
      return { id: row.id, says: says(row.action), ruleCited: row.ruleCited, rationale: row.rationale, entityType: row.entityType, entityId: row.entityId }
    },

    async receiptsIn(from, to) {
      const company = caller.company
      if (!ownCompany || !company) {
        return { ok: false as const, says: 'Invoice mismatches are read at the company that pays; switch to it first.' }
      }
      if (!hasPermission(caller.permissions, 'invoices.read')) {
        return { ok: false as const, says: deskRefusal('reads invoice mismatches by supplier', 'invoices.read', company.kind) }
      }
      // Every invoice receipt billed in the period, read and checked now —
      // not only the ones the nightly run happened to record — counted by
      // the day each was billed, the same day spend counts by.
      const billed = (await payablesOf(company.id))
        .filter((r) => r.dated && r.dated >= from && r.dated < to)
        .slice(0, MAX_RECEIPTS)
      if (billed.length === 0) return { ok: true as const, receipts: [] }
      // What the nightly run recorded for each, so a verdict the live check
      // overturned can be said.
      const recorded = await prisma.twinAction.findMany({
        where: { companyId, action: 'invoice_receipt.record', outcome: 'PERFORMED', entityType: 'Invoice', entityId: { in: billed.map((b) => b.id) } },
        orderBy: { ts: 'desc' },
        distinct: ['entityId'],
        select: { entityId: true, payload: true },
      })
      const nightly = new Map(recorded.map((r) => {
        const v = asRecord(r.payload).verdict
        return [r.entityId, v === 'CLEAN' || v === 'MISMATCH' || v === 'BLOCKED' ? (v as Verdict) : null] as const
      }))
      const rules = await invoiceRulesFor(companyId)
      const out: VarianceReceipt[] = []
      const verdicts = await inBatches(billed, 10, (r) => invoiceVerdict(r.id, rules))
      for (const [i, r] of billed.entries()) {
        const v = verdicts[i]
        if (!v) continue
        out.push({
          invoiceId: v.invoiceId,
          number: v.number ?? r.number,
          supplierName: v.supplierName ?? r.supplier,
          verdict: v.verdict,
          nightly: nightly.get(r.id) ?? null,
          lines: v.lines.map((l) => ({ hoursBilled: l.hoursBilled, hoursAccepted: l.hoursAccepted, isHours: l.on !== 'NONE' })),
        })
      }
      return { ok: true as const, receipts: out }
    },

    async payWaits() {
      // The gate the payment route reads first, for this seat's own company only.
      if (!ownCompany) return null
      return payWaitsAt(companyId)
    },

    async papersGate(): Promise<string | null> {
      // The people who look after the firm's own people, or who run its
      // setup: those are who can confirm the set. Nobody else is told.
      if (!ownCompany || !caller.company || caller.company.kind === 'CLIENT') return null
      if (!hasAnyPermission(caller.permissions, ['consultants.write', 'settings.manage'] as Permission[])) return null
      const refused = await prisma.twinAction.findFirst({
        where: {
          companyId, action: START_PAPERS, outcome: 'REFUSED',
          ts: { gte: new Date(Date.now() - PAPERS_GATE_DAYS * 86_400_000) },
        },
        orderBy: { ts: 'desc' },
        select: { entityId: true, payload: true },
      })
      const said = asRecord(refused?.payload).said
      // Only the gate's refusal, which names the step; a start already
      // made or a line that ended is not something setup fixes.
      if (!refused || typeof said !== 'string' || !said.includes(PAPERS_STEP_TEXT)) return null
      // Asked of the gate again now, so a firm that confirmed its set
      // since the night it was refused is not told to do it again.
      const line = await prisma.sellContract.findUnique({ where: { id: refused.entityId }, select: { personId: true } })
      if (!line) return null
      const gate = await mayChasePaper(companyId, await workerPartyAt(line.personId, companyId))
      return gate.ok ? null : gate.says
    },

    async told(): Promise<{ told: ToldReceipt[]; stale: string[] }> {
      // The twin tells the desk that pays (TWIN_ACTS: approverNeeds
      // payments.record); only that desk, at the twin's own company, is told.
      if (!ownCompany || !hasPermission(caller.permissions, 'payments.record')) return { told: [], stale: [] }
      const flagged = await prisma.twinAction.findMany({
        where: { companyId, action: 'invoice_receipt.flag_mismatch', outcome: 'PERFORMED', entityType: 'Invoice' },
        orderBy: { ts: 'desc' },
        distinct: ['entityId'],
        take: 20,
        select: { entityId: true, ts: true, payload: true },
      })
      if (flagged.length === 0) return { told: [], stale: [] }
      const rules = await invoiceRulesFor(companyId)
      const out: ToldReceipt[] = []
      const stale: string[] = []
      // A flag from last night that the live check no longer agrees with is
      // said once, the morning after; an older one is not repeated.
      const lastNight = Date.now() - 36 * 3600_000
      // Read again now, all at once: each verdict is its own three-way
      // check, and checked one after another they were the AP clerk's first
      // screen sitting on "Reading the record…" (founder's walk, 2026-10-19).
      const verdicts = await Promise.all(flagged.map((f) => invoiceVerdict(f.entityId, rules)))
      for (const [i, f] of flagged.entries()) {
        // A receipt corrected, waived or paid since is not told twice.
        const v = verdicts[i]
        if (!v) continue
        if (v.verdict === 'CLEAN' || v.payable) {
          // "Matches now" only where it did not match; a bank hold always did (walk 7).
          const was = f.payload as { flag?: string; verdict?: string } | null
          if ((was?.flag ? was.flag === 'MISMATCH' : was?.verdict !== 'CLEAN') && new Date(f.ts).getTime() >= lastNight && v.number) stale.push(v.number)
          continue
        }
        const hours = v.lines.filter((l) => l.on !== 'NONE' && l.hoursAccepted != null)
        out.push({
          invoiceId: v.invoiceId,
          number: v.number ?? 'An invoice receipt',
          supplier: v.supplierName,
          hoursBilled: hours.length ? hours.reduce((s, l) => s + l.hoursBilled, 0) : null,
          hoursAccepted: hours.length ? hours.reduce((s, l) => s + (l.hoursAccepted ?? 0), 0) : null,
        })
      }
      return { told: out, stale }
    },

    async named(text: string): Promise<Named> {
      const company = caller.company
      if (!ownCompany || !company) return {}
      const out: Named = {}
      // A receipt by its number, among the invoices this company is a party to.
      const numbers = [...new Set(text.match(/\b[A-Z]{2,}[A-Z0-9]*(?:-[A-Z0-9]+)+\b/gi) ?? [])].slice(0, 5)
      if (numbers.length) {
        const inv = await prisma.invoice.findFirst({
          where: { AND: [invoiceBetween(company.id), { number: { in: numbers.map((n) => n.toUpperCase()) } }] },
          select: { id: true, number: true },
        })
        if (inv) out.receipt = { number: inv.number, invoiceId: inv.id }
      }
      // A person by name, among the placements at this company's sites or
      // supplied by it, inside the reader's account walls.
      const wall = await accountFilterFor(caller)
      const lines = await prisma.sellContract.findMany({
        // A firm reads the member lines it sells; the client never reads those of outcome work.
        where: visibleToReader(andAll(
          { OR: [endClientFilter(company.id), { companyId: company.id }] },
          wall.where,
          { state: { in: ['IN_PROGRESS', 'DRAFT', 'PENDING_VERIFICATION', 'VERIFIED'] } },
        ), company.id),
        orderBy: { startDate: 'desc' },
        take: 500,
        select: { id: true, person: { select: { id: true, name: true } } },
      })
      const found = matchPerson(text, lines.map((l) => ({ personId: l.person.id, name: l.person.name, contractId: l.id })))
      if (found.person) out.person = found.person
      if (found.ambiguous) out.ambiguous = found.ambiguous
      // The names read back are people on this company's placements: logged as read.
      const seen = lines
        .filter((l) => found.person?.contractId === l.id || found.ambiguous?.includes(l.person.name))
        .map((l) => l.person.id)
      if (seen.length) {
        logBulkAccess([...new Set(seen)], {
          actorPersonId: caller.person.id,
          actorCompanyId: company.id,
          action: 'CONTRACT_VIEW',
          reason: 'Read in Ask Etyme: a placement named in a question',
        })
      }
      return out
    },

    async ledgerLines(): Promise<LedgerLine[]> {
      const feed = await ledgerFeed(companyId, caller, { take: 60 })
      return (feed?.rows ?? []).map((r) => ({
        id: r.id, ts: new Date(r.ts).toISOString(), says: r.says, outcome: r.outcome,
        entityType: r.entityType, entityId: r.entityId, ruleCited: r.ruleCited, rationale: r.rationale,
      }))
    },

    async modelOn() {
      return caller.company ? modelOnFor(caller.company.id) : false
    },

    // The deployment's allowance for this person at the company they ask
    // from, the same company the prompt log records (logPrompt below), so
    // what is counted and what is checked are one company. A read that
    // fails throws, and nothing leaves.
    async allowance() {
      if (!caller.company) return null
      const v = await askEtymeAllowanceFor(caller.company.id, caller.person.id)
      return v.may ? null : { says: v.says, links: v.links }
    },

    async vocabulary(): Promise<MaskVocabulary> {
      // Every name this reader may read and that a ledger line or a
      // question could carry: the people on its company's placements (both
      // sides, inside its account walls), its own colleagues, the firms it
      // trades with and its own name. Read when something is about to
      // leave, or when the rules must tell whether a question with no word
      // of the trade names somebody on the record (./transaction); never
      // sent anywhere itself.
      const company = caller.company
      if (!company) return { people: [], firms: [] }
      const wall = await accountFilterFor(caller)
      const named = { person: { select: { name: true } }, company: { select: { name: true } }, clientCompany: { select: { name: true } } }
      const [own, atSites, seats, payables, terms] = await Promise.all([
        // The lines this company is a party to: it sells them or buys them,
        // so every firm on them is one it trades with by name.
        prisma.sellContract.findMany({
          where: visibleToReader(andAll({ OR: [{ companyId: company.id }, { clientCompanyId: company.id }] }, wall.where), company.id),
          take: 1000,
          select: { ...named, endClientCompany: { select: { name: true } } },
        }),
        // Every rung at this client's sites, for a client: the people on them,
        // and the firms named as the client may read them (lib/chain-names).
        company.kind === 'CLIENT'
          ? prisma.sellContract.findMany({
            where: visibleToReader(andAll(endClientFilter(company.id), wall.where), company.id),
            take: 1000,
            select: { id: true, personId: true, companyId: true, clientCompanyId: true, ...named },
          })
          : Promise.resolve([]),
        prisma.context.findMany({ where: { companyId: company.id, revokedAt: null }, take: 1000, select: { person: { select: { name: true } } } }),
        hasPermission(caller.permissions, 'invoices.read') ? payablesOf(company.id) : Promise.resolve([] as Payable[]),
        company.kind === 'CLIENT'
          ? prisma.masterAgreement.findMany({ where: { clientId: company.id }, select: { clientId: true, vendorId: true, disclosesSubVendors: true, status: true } })
          : Promise.resolve([]),
      ])
      const people = new Set<string>()
      const firms = new Set<string>([company.name])
      for (const l of own) {
        people.add(l.person.name)
        for (const f of [l.company, l.clientCompany, l.endClientCompany]) if (f?.name) firms.add(f.name)
      }
      // A firm below the rung the client pays is masked like any other on
      // the way out, and comes back only as the client may read it.
      const withheld: { name: string; shownAs: string }[] = []
      const seen = namesForClient(
        atSites.map((r) => ({ id: r.id, personId: r.personId, companyId: r.companyId, companyName: r.company.name, clientCompanyId: r.clientCompanyId })),
        company.id,
        (prime: string) => mayNameSubVendors(terms, company.id, prime),
      )
      for (const r of atSites) {
        people.add(r.person.name)
        const s = seen.get(r.companyId)
        if (s && !s.masked) firms.add(s.name)
        else withheld.push({ name: r.company.name, shownAs: s?.name ?? 'a supplier you do not see by name' })
      }
      for (const c of seats) people.add(c.person.name)
      for (const p of payables) if (p.supplier) firms.add(p.supplier)
      return { people: [...people], firms: [...firms].filter((f) => !withheld.some((w) => w.name === f)), withheld }
    },

    // Through the one model gateway (lib/model-gateway): masked text only, as ask.ts hands it over.
    // A model that was asked and failed, or is not set up, comes back as a sentence, never as silence.
    async model(system, question, context) {
      return askModel({ companyId: caller.company?.id ?? companyId, personId: caller.person.id, system, question, context })
    },

    async billing(): Promise<Billing | null> {
      // A firm's own lines only, read in ./billing, apart from every read
      // here that is scoped by a site.
      return ownCompany ? firmBilling(caller) : null
    },

    /**
     * The job each candidate to review was put forward to, told apart from
     * the same company's other live jobs of that title by demand's own rule
     * (`jobApart`: the place, then the day it starts, then the day it was
     * posted; never the job's id). Only candidates put forward to this
     * company are read, so no other firm's submission is named here.
     */
    async submissionJobs(submissionIds: readonly string[]) {
      const out = new Map<string, SubmissionJob>()
      if (submissionIds.length === 0) return out
      const subs = await prisma.submission.findMany({
        where: { id: { in: [...submissionIds] }, toCompanyId: companyId },
        select: {
          id: true,
          submittedAt: true,
          requirement: { select: { id: true, companyId: true, title: true, location: true, startDate: true, createdAt: true, site: { select: { name: true } } } },
        },
      })
      if (subs.length === 0) return out
      const titles = [...new Set(subs.map((s) => s.requirement.title))]
      const owners = [...new Set(subs.map((s) => s.requirement.companyId))]
      const alike = await prisma.requirement.findMany({
        where: { companyId: { in: owners }, title: { in: titles }, status: { in: ['OPEN', 'DRAFT'] }, archivedAt: null, mirroredFromId: null },
        select: { id: true, companyId: true, title: true, location: true, startDate: true, createdAt: true, site: { select: { name: true } } },
      })
      const facts = (r: { id: string; location: string | null; startDate: Date | null; createdAt: Date; site: { name: string } | null }) =>
        ({ id: r.id, location: placeOf(r), startDate: r.startDate, postedAt: r.createdAt })
      for (const s of subs) {
        const job = s.requirement
        const others = alike.filter((r) => r.companyId === job.companyId && r.title === job.title && r.id !== job.id)
        out.set(s.id, { requirementId: job.id, apart: jobApart(facts(job), others.map(facts)), putForwardOn: s.submittedAt.toISOString().slice(0, 10) })
      }
      return out
    },

    async rollingOff(days: number) {
      const company = caller.company
      if (!ownCompany || !company) return { ok: false as const, says: 'Roll-offs are read at your own company; switch to it first.' }
      if (company.kind === 'CLIENT') {
        return {
          ok: false as const,
          says: 'Your dashboard lists who leaves your sites, under Ending soon.',
          links: [{ label: 'Open the dashboard', href: '/dashboard/program' }],
        }
      }
      if (!hasAnyPermission(caller.permissions, [...ENDING_SOON_READERS])) {
        return { ok: false as const, says: deskRefusal('reads who rolls off', [...ENDING_SOON_READERS], company.kind) }
      }
      const now = new Date()
      const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
      const until = new Date(today.getTime() + days * 86_400_000)
      const wall = await accountFilterFor(caller)
      const lines = await prisma.sellContract.findMany({
        where: andAll({ companyId: company.id, state: 'IN_PROGRESS', endDate: { gte: today, lte: until } }, wall.where),
        orderBy: { endDate: 'asc' },
        take: 50,
        select: {
          id: true, endDate: true,
          person: { select: { id: true, name: true } },
          clientCompany: { select: { name: true } }, endClientCompany: { select: { name: true } },
        },
      })
      // One row per person: the line that ends last is the day they come off.
      const byPerson = new Map<string, RollRow>()
      for (const l of lines) {
        const endsOn = isoDay(l.endDate!)
        const row: RollRow = {
          personId: l.person.id, person: l.person.name,
          site: l.endClientCompany?.name ?? l.clientCompany?.name ?? null,
          endsOn, daysLeft: Math.round((l.endDate!.getTime() - today.getTime()) / 86_400_000),
          href: `/dashboard/placements/${l.id}`,
        }
        const had = byPerson.get(l.person.id)
        if (!had || had.endsOn < endsOn) byPerson.set(l.person.id, row)
      }
      const rows = [...byPerson.values()].sort((a, b) => a.endsOn.localeCompare(b.endsOn) || a.person.localeCompare(b.person))
      if (rows.length) logPeople(rows.map((r) => r.personId), 'Read in Ask Etyme: who rolls off in the next 30 days')
      return { ok: true as const, rows }
    },

    async bench() {
      const company = caller.company
      if (!ownCompany || !company || !request) return { ok: false as const, says: 'The bench is read at your own company; switch to it first.' }
      if (company.kind === 'CLIENT') {
        return { ok: false as const, says: 'A supplier’s bench reaches you through matching on a job request, never as a list.' }
      }
      // Who is on the bench is the Today page's own answer (`benchAt`,
      // app/api/today/reads): somebody whose bench spell is running today,
      // never somebody on a placement. The chat counted every granted
      // listing, placed or not (the walk of 2026-10-22). The bench page's
      // own read, in-process under this seat, only fills in each person's
      // skills and free date: an integrator's is its own people between
      // projects (Our bench), any other firm's the people who agreed.
      const now = new Date()
      // Opened where the Today page opens it (consultants.read, never an
      // MSP's), or where an integrator's Our bench opens to this seat — a
      // delivery manager reads his firm's people between projects.
      let pageOpen = false
      const [on, detail] = await Promise.all([
        benchAt(company.id, now),
        (async (): Promise<Map<string, { free: string; skills: string[] }>> => {
          const out = new Map<string, { free: string; skills: string[] }>()
          if (company.kind === 'GSI') {
            const res = await ourBenchRoute(request)
            const body = await res.json().catch(() => null)
            if (!res.ok) return out
            pageOpen = true
            for (const r of body?.data?.rows ?? []) {
              if (r?.personId) out.set(r.personId, { free: r.freeOnSays ?? '—', skills: Array.isArray(r.skills) ? r.skills : [] })
            }
            return out
          }
          const url = new URL(request.url)
          url.search = '?scope=company'
          const res = await benchRoute(new NextRequest(url, { headers: request.headers }))
          const body = await res.json().catch(() => null)
          if (!res.ok) return out
          const tiers = body?.data?.tiers ?? {}
          for (const l of [...(tiers.MARKETING ?? []), ...(tiers.RETAINED ?? [])]) {
            const id = l?.consultant?.personId
            if (id && !out.has(id)) out.set(id, { free: l.free?.says ?? '—', skills: Array.isArray(l.consultant?.skills) ? l.consultant.skills : [] })
          }
          return out
        })(),
      ])
      if (!todayReads(caller.permissions, company.kind).bench && !pageOpen) {
        return { ok: false as const, says: deskRefusal('reads who is on the bench', 'consultants.read', company.kind) }
      }
      const rows: BenchRow[] = on.map((b) => ({
        personId: b.personId, person: b.name,
        free: detail.get(b.personId)?.free ?? 'Free now',
        skills: detail.get(b.personId)?.skills ?? [],
      }))
      if (rows.length) {
        logBulkAccess(rows.map((r) => r.personId), {
          actorPersonId: caller.person.id, actorCompanyId: company.id, action: 'PROFILE_VIEW',
          reason: 'Read in Ask Etyme: who is on the bench',
        })
      }
      return { ok: true as const, rows }
    },

    async margins() {
      const company = caller.company
      if (!ownCompany || !company || !request) return { ok: false as const, says: 'A firm’s margin is read at your own company; switch to it first.' }
      if (company.kind === 'CLIENT') return { ok: false as const, ...marginRefusal('CLIENT') }
      // The Profitability page's own gate, named before the read: the seat
      // that does not hold it is told who does (release walk three, 2026-11-03).
      if (!hasAnyPermission(caller.permissions, ['margin.read', 'pnl.read'])) {
        return { ok: false as const, says: await refusedMargin(company.kind) }
      }
      // The page's own read, in-process under this seat: one list, read by
      // both doors, and no margin computed a second way here.
      const url = new URL(request.url)
      url.pathname = '/api/profitability'
      url.search = '?by=contract&scope=all'
      const res = await profitabilityRoute(new NextRequest(url, { headers: request.headers }))
      const body = await res.json().catch(() => null)
      if (!res.ok) {
        return {
          ok: false as const,
          says: typeof body?.error?.message === 'string' ? body.error.message : 'Profitability could not be read just now, so no margin is said. Try again in a minute.',
          links: [{ label: 'Open Profitability', href: '/dashboard/profitability' }],
        }
      }
      const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
      const rows: MarginRow[] = (Array.isArray(body?.data?.rows) ? body.data.rows : [])
        .filter((r: any) => typeof r?.person?.name === 'string' && typeof r?.contractId === 'string')
        .map((r: any): MarginRow => {
          const agreed = r.agreed ?? {}
          const profit = r.profit ?? null
          return {
            personId: String(r.person.id ?? ''),
            person: r.person.name,
            client: typeof r.client?.name === 'string' ? r.client.name : null,
            live: r.live === true,
            spreadMinor: num(agreed.spreadRateCents),
            spreadPct: num(agreed.pct),
            spreadMissing: typeof agreed.refusedBecause === 'string' ? agreed.refusedBecause : null,
            earnedMinor: profit && !profit.costUnknown ? num(profit.marginCents) : null,
            earnedRevenueMinor: profit ? num(profit.revenueCents) : null,
            earnedPct: profit && !profit.costUnknown ? num(profit.marginPct) : null,
            currency: typeof agreed.currency === 'string' && agreed.currency ? agreed.currency : typeof r.billing?.currency === 'string' ? r.billing.currency : 'USD',
            href: `/dashboard/placements/${r.contractId}`,
          }
        })
      const ids = [...new Set(rows.map((r) => r.personId).filter(Boolean))]
      if (ids.length) logPeople(ids, 'Read in Ask Etyme: what our placements earn')
      return { ok: true as const, rows }
    },

    /**
     * Money's commission rows on this firm's lines for this month
     * (lib/money/commission-accrual), at the reach money's rule gives this
     * seat (`commissionReader`): the firm's for the Owner, a Contract
     * Manager and whoever reads payroll; the seat's own for anybody else,
     * read with only its own rows asked for, so nobody else's figure is
     * ever loaded. Every other person whose commission is read is logged.
     */
    /**
     * Whether a name is a company on Etyme's record, by its exact name,
     * ignoring case: what tells "What does Pinnacle Resourcing pay its
     * people?" (another firm's book) from "What did Ruth Ellis earn?" (a
     * person), never the capitals. Reads one id; logs nothing about anybody.
     */
    async firmOnRecord(name: string) {
      const n = name.trim()
      if (n.length < 2) return false
      const hit = await prisma.company.findFirst({ where: { name: { equals: n, mode: 'insensitive' } }, select: { id: true } }).catch(() => null)
      return hit != null
    },

    async commissions(when?: Extract<CommissionWhen, { kind: 'MONTHS' }>) {
      const company = caller.company
      if (!ownCompany || seat || !company) return { ok: false as const, says: 'Commissions are read at your own company; switch to it first.' }
      if (company.kind === 'CLIENT') return { ok: false as const, says: CLIENT_COMMISSION_REFUSAL }
      const roleName = caller.context.roleId
        ? await prisma.role.findFirst({ where: { id: caller.context.roleId }, select: { name: true } }).then((r) => r?.name ?? null).catch(() => null)
        : null
      const reach = commissionReader({
        callerCompanyId: company.id, lineCompanyId: company.id, roleName,
        readsPayroll: hasPermission(caller.permissions, 'payroll.read'),
      })
      if (reach === 'NONE') return { ok: false as const, says: CLIENT_COMMISSION_REFUSAL }
      // Each month is money's own pay period (`monthPeriod`), read on its own
      // so a month's cap is applied per month, then added up per row.
      const today = new Date()
      const months = when?.months.length ? when.months : [{ y: today.getUTCFullYear(), m: today.getUTCMonth() }]
      const periods = months.map((k) => monthPeriod(new Date(Date.UTC(k.y, k.m, 15))))
      let perMonth: RowAccrual[][]
      try {
        perMonth = await Promise.all(periods.map((p) => commissionAccruals(company.id, p, reach === 'OWN' ? { earnedById: caller.person.id } : {})))
      } catch {
        // No link: which commission page this seat may open is its menu's to say (./ask).
        return { ok: false as const, says: 'Commissions could not be read just now, so no figure is said. Try again in a minute.' }
      }
      const accruals = perMonth.flat()
      const others = [...new Set(accruals.map((a) => a.earnedBy.id).filter((id) => id !== caller.person.id))]
      if (others.length) {
        logBulkAccess(others, { actorPersonId: caller.person.id, actorCompanyId: company.id, action: 'PAYROLL_VIEW', reason: 'Read in Ask Etyme: commissions earned this month' })
      }
      const self = roleName?.trim().toLowerCase() ?? null
      const readers = [...new Set(['Owner', 'Contract Manager', ...desksHolding('payroll.read', company.kind)])]
        .filter((r) => r.trim().toLowerCase() !== self)
      return {
        ok: true as const,
        reach: reach as 'FIRM' | 'OWN',
        from: periods[0].from.toISOString().slice(0, 10),
        to: periods[periods.length - 1].to.toISOString().slice(0, 10),
        periodWords: when?.words ?? null,
        selfId: caller.person.id,
        readers,
        rows: mergeMonths(perMonth.map((month) => month.map((a): CommissionLine => ({
          rowId: a.id,
          earnedById: a.earnedBy.id,
          earnedBy: a.earnedBy.name,
          kind: a.kind,
          person: a.person?.name ?? null,
          client: a.client?.name ?? null,
          amountMinor: a.postedCents ?? a.accrual.amountCents,
          currency: a.accrual.currency,
          blankedBecause: a.accrual.blankedBecause,
        })))),
      }
    },

    /**
     * Profitability's cut by consultant, office or client for this month or
     * this quarter (founder, 2026-11-08), read through the page's own route
     * in-process under this seat: one figure, read by both doors, nothing
     * added up a second time here.
     */
    async marginCut(cut: 'consultant' | 'office' | 'client', period: 'month' | 'quarter') {
      const company = caller.company
      if (!ownCompany || !company || !request) return { ok: false as const, says: 'A firm’s margin is read at your own company; switch to it first.' }
      if (company.kind === 'CLIENT') return { ok: false as const, ...marginRefusal('CLIENT') }
      if (!hasAnyPermission(caller.permissions, ['margin.read', 'pnl.read'])) {
        return { ok: false as const, says: await refusedMargin(company.kind) }
      }
      const url = new URL(request.url)
      url.pathname = '/api/profitability'
      url.search = `?by=cut&cut=${cut}&period=${period}`
      const res = await profitabilityRoute(new NextRequest(url, { headers: request.headers }))
      const body = await res.json().catch(() => null)
      if (!res.ok || !body?.data) {
        return {
          ok: false as const,
          says: typeof body?.error?.message === 'string' ? body.error.message : 'Profitability could not be read just now, so no margin is said. Try again in a minute.',
          links: [{ label: 'Open Profitability', href: '/dashboard/profitability' }],
        }
      }
      const d = body.data
      if (typeof d.cannotBecause === 'string' && d.cannotBecause) return { ok: false as const, says: d.cannotBecause }
      // A cut by consultant names people: every one read is logged, as the margins read is.
      if (cut === 'consultant' && Array.isArray(d.lines)) {
        const ids = d.lines.map((l: { key?: unknown }) => l?.key).filter((k: unknown): k is string => typeof k === 'string' && !!k)
        if (ids.length) logPeople(ids, 'Read in Ask Etyme: what each consultant made')
      }
      return {
        ok: true as const,
        periodSays: typeof d.periodSays === 'string' ? d.periodSays : '',
        lines: (Array.isArray(d.lines) ? d.lines : []).map(cutLineIn).filter((l: MarginCutLine | null): l is MarginCutLine => l != null),
        total: cutLineIn(d.total),
        says: typeof d.says === 'string' ? d.says : '',
      }
    },

    async unbilledWeeks() {
      const company = caller.company
      if (!ownCompany || !company) return { ok: false as const, says: 'Bills are read at your own company; switch to it first.' }
      if (company.kind === 'CLIENT') {
        return { ok: false as const, says: 'Your suppliers bill you; what they sent is under Invoice receipts.', links: [{ label: 'Open Invoice receipts', href: '/dashboard/invoices' }] }
      }
      if (!hasAnyPermission(caller.permissions, ['invoices.issue', 'invoices.read'])) {
        return { ok: false as const, says: deskRefusal('reads which signed weeks are not billed', 'invoices.issue', company.kind) }
      }
      // Today's own list (lib/money/firm-today), read whole, so the chat and
      // the Today figure "Signed and not yet billed" can never disagree: a
      // week already on an invoice the payer recorded from this firm is
      // left off by money's rule (lib/money/billed-elsewhere), and a week a
      // draft holds is still counted and named as on that draft. Found by
      // the walk of 2026-10-22: the chat told Tecwyn to bill Helena
      // Marsh's Sep 20–26 week that Computer Systems already held as
      // INV-NTB82Y.
      const tuesday = await firmTuesday(company.id)
      let weeks = tuesday?.signedNotBilled.weeks ?? []
      // An account wall narrows what one seat reads; it never adds a week.
      const wall = await accountFilterFor(caller)
      if (Object.keys(wall.where).length > 0 && weeks.length > 0) {
        const mine = await prisma.sellContract.findMany({
          where: andAll({ id: { in: [...new Set(weeks.map((w) => w.sellContractId))] } }, wall.where),
          select: { id: true },
        })
        const ids = new Set(mine.map((m) => m.id))
        weeks = weeks.filter((w) => ids.has(w.sellContractId))
      }
      const signed = weeks.length
        ? await prisma.timesheet.findMany({ where: { id: { in: weeks.map((w) => w.timesheetId) } }, select: { id: true, clientApprovedAt: true } })
        : []
      const signedOn = new Map(signed.map((t) => [t.id, t.clientApprovedAt]))
      const rows: UnbilledRow[] = weeks.map((w) => {
        const at = signedOn.get(w.timesheetId)
        return {
          timesheetId: w.timesheetId, person: w.personName, customer: w.billedToName,
          periodStart: w.week.start, periodEnd: w.week.end, hours: w.signedHours,
          signedOn: at ? isoDay(at) : null,
          href: `/dashboard/weeks/${w.timesheetId}`,
          amountMinor: w.amountMinor, currency: w.currency, draft: w.draft?.number ?? null,
          personId: w.personId,
        }
      })
      rows.sort((a, b) => a.periodStart.localeCompare(b.periodStart) || a.person.localeCompare(b.person))
      const people = [...new Set(rows.map((r) => r.personId!))]
      if (people.length) {
        logBulkAccess(people, {
          actorPersonId: caller.person.id, actorCompanyId: company.id, action: 'TIMESHEET_VIEW',
          reason: 'Read in Ask Etyme: which signed weeks are not billed',
        })
      }
      return { ok: true as const, rows }
    },

    async unpaidBills() {
      const company = caller.company
      if (!ownCompany || !company) return { ok: false as const, says: 'Bills are read at your own company; switch to it first.' }
      if (company.kind === 'CLIENT') {
        return { ok: false as const, says: 'Your suppliers bill you; what you owe them is under Invoice receipts.', links: [{ label: 'Open Invoice receipts', href: '/dashboard/invoices' }] }
      }
      if (!hasPermission(caller.permissions, 'invoices.read')) {
        return { ok: false as const, says: deskRefusal('reads which bills are unpaid', 'invoices.read', company.kind) }
      }
      const found = await prisma.invoice.findMany({
        where: { AND: [invoiceBetween(company.id), { status: { in: [...OWED_TO_US] } }] },
        orderBy: { dueAt: 'asc' },
        take: 200,
        select: {
          id: true, number: true, currency: true, total: true, paid: true, dueAt: true, status: true,
          engagement: { select: { msa: { select: { vendorId: true, clientId: true, vendor: { select: { id: true, name: true } }, client: { select: { id: true, name: true } } } } } },
          workOrder: { select: { issuedById: true, issuedToId: true, issuedBy: { select: { id: true, name: true } }, issuedTo: { select: { id: true, name: true } } } },
          invoiceLines: {
            take: 5,
            select: { sellContract: { select: { companyId: true, clientCompanyId: true, company: { select: { id: true, name: true } }, clientCompany: { select: { id: true, name: true } } } } },
          },
        },
      })
      const rows: UnpaidRow[] = []
      for (const r of found) {
        const parties = partiesOf({
          agreement: r.engagement?.msa ?? null,
          order: r.workOrder ?? null,
          lines: r.invoiceLines.map((l) => l.sellContract).filter((x): x is NonNullable<typeof x> => !!x),
        })
        // Only what this firm billed; what it was billed is an invoice receipt.
        if (directionFrom(parties, company.id) !== 'RECEIVABLE') continue
        if (!owedToUs(r.status)) continue
        const due = fromPrismaDecimal(r.total, r.currency).minor - fromPrismaDecimal(r.paid, r.currency).minor
        if (due <= 0) continue
        rows.push({
          invoiceId: r.id, number: r.number, customer: parties.client?.name ?? null,
          dueMinor: due, currency: r.currency.toUpperCase(), dueOn: r.dueAt ? isoDay(r.dueAt) : null,
          held: r.status === 'HELD', href: hrefFor('Invoice', r.id),
        })
      }
      return { ok: true as const, rows }
    },

    async applied(job: string | null) {
      // Who applied, read through the Candidates page's own route, in
      // process and under this seat: the firm that owns a job reads what
      // it received, a supplier what it put forward. The job is found by
      // its title among the jobs this company owns, sent to, or was sent.
      const company = caller.company
      if (!ownCompany || !company || !request) return { ok: false as const, says: 'Candidates are read at your own company; switch to it first.' }
      const desk = seat && company.kind !== 'CLIENT' ? seat.clientCompany.id : company.id
      let found: { id: string; title: string; companyId: string } | null = null
      if (job) {
        const wanted = job.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
        const jobs = await prisma.requirement.findMany({
          where: {
            OR: [
              { companyId: desk },
              { endClientCompanyId: desk },
              { submissions: { some: { OR: [{ fromCompanyId: desk }, { toCompanyId: desk }] } } },
              { invitations: { some: { toCompanyId: desk } } },
            ],
          },
          orderBy: { createdAt: 'desc' },
          take: 500,
          select: { id: true, title: true, companyId: true, status: true, orgUnitId: true, raisedById: true, ownerId: true },
        })
        const flat = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
        const hits = jobs.filter((r) => { const t = flat(r.title); return t.length > 2 && (t === wanted || wanted.includes(t) || t.includes(wanted)) })
        // An open job before a closed one of the same name, then the newest.
        const reach = await jobsReach('submissions')
        // A seat that reads submissions for one team (or its own work) finds
        // its own job first; another team's job of that name is refused
        // naming the reach, as the submissions route refuses it.
        const inReach = reach ? hits.filter((r) => jobInReach(reach, r, caller.person.id)) : hits
        const pick = (xs: typeof hits) => xs.find((r) => r.status === 'OPEN') ?? xs[0] ?? null
        found = pick(inReach)
        if (!found && reach && hits.length) {
          return { ok: false as const, says: outsideReachSays('submissions', reach, reach.teamNames, company.name), links: [{ label: 'Open Submissions', href: '/dashboard/submissions' }] }
        }
        if (!found) {
          return { ok: false as const, says: `No job called “${job}” is on your jobs. Open Jobs to find it.`, links: [{ label: 'Open Jobs', href: '/dashboard/requisitions' }] }
        }
      }
      const url = new URL(request.url)
      const direction = found ? (found.companyId === desk ? 'received' : 'sent') : (company.kind === 'CLIENT' || seat ? 'received' : 'sent')
      url.pathname = '/api/submissions'
      // The page names its own company, as `/api/me` told it; under a seat the route uses the seat's.
      url.search = `?direction=${direction}&companyId=${encodeURIComponent(company.id)}&limit=50${found ? `&requirementId=${encodeURIComponent(found.id)}` : ''}`
      const res = await submissionsRoute(new NextRequest(url, { headers: request.headers }))
      const body = await res.json().catch(() => null)
      if (!res.ok) return { ok: false as const, says: body?.error?.message ?? 'Candidates could not be read just now.' }
      const rows: AppliedRow[] = (body?.data?.submissions ?? []).map((x: any) => ({
        person: x.person?.name ?? 'A candidate',
        job: x.requirement?.title ?? (found?.title ?? 'a job'),
        from: x.fromCompany?.name ?? null,
        status: String(x.status ?? ''),
        sentOn: typeof x.submittedAt === 'string' ? x.submittedAt.slice(0, 10) : null,
        href: x.requirement?.id ? `/dashboard/requisitions/${x.requirement.id}` : '/dashboard/submissions',
      }))
      const total = Number(body?.data?.pagination?.total ?? rows.length)
      return { ok: true as const, job: found ? found.title : null, rows, total }
    },

    async compliance() {
      // The compliance page's own read, in process and under this seat:
      // who cannot start for want of a paper, and every check on file with
      // the day it runs out. Its refusal is the chat's refusal.
      if (!caller.company || !request) return { ok: false as const, says: 'Paperwork is read at your own company; switch to it first.' }
      const url = new URL(request.url)
      url.pathname = '/api/compliance'
      url.search = ''
      const res = await complianceRoute(new NextRequest(url, { headers: request.headers }))
      const body = await res.json().catch(() => null)
      if (!res.ok) return { ok: false as const, says: body?.error?.message ?? 'Paperwork could not be read just now.' }
      const d = body?.data ?? {}
      const held: PaperHeld[] = (d.startsHeld ?? []).map((x: any) => ({
        personId: String(x.personId), name: String(x.name), startsOn: typeof x.startDate === 'string' ? x.startDate.slice(0, 10) : null,
        missing: [...(x.blocking ?? []), ...(x.chasing ?? [])].map(String), href: `/dashboard/placements/${x.contractId}`,
      }))
      const runs: PaperRun[] = []
      for (const p of d.verifications?.persons ?? []) {
        for (const c of p.checks ?? []) {
          if (typeof c.expiresAt === 'string') runs.push({ whose: String(p.name), paper: c.named ?? labelFor(String(c.type)), runsOutOn: c.expiresAt.slice(0, 10), href: `/dashboard/people/${p.personId}` })
        }
      }
      for (const f of d.verifications?.companies ?? []) {
        for (const c of f.checks ?? []) {
          if (typeof c.expiresAt === 'string') runs.push({ whose: String(f.name), paper: c.label ?? labelFor(String(c.type)), runsOutOn: c.expiresAt.slice(0, 10), href: '/dashboard/compliance' })
        }
      }
      return { ok: true as const, client: String(d.client?.name ?? caller.company.name), held, runs }
    },

    async logPrompt(entry) {
      if (!caller.company) return
      await recordModelPrompt({
        companyId: caller.company.id,
        personId: caller.person.id,
        provider: entry.provider ?? 'model',
        model: entry.model,
        maskedPrompt: entry.maskedPrompt,
        maskedAnswer: entry.maskedAnswer,
        tokensIn: entry.tokensIn,
        tokensOut: entry.tokensOut,
        // A replaced answer is kept, marked, so the company's log shows what
        // the model wrote and that the person was not shown it.
        purpose: entry.replaced ? 'ASK_ETYME_REPLACED' : 'ASK_ETYME',
        realValues: entry.realValues,
      })
    },
  }
}

/** One line of Profitability's cut as its route returns it; null where it is not one. */
function cutLineIn(x: unknown): MarginCutLine | null {
  const r = x as Record<string, unknown> | null
  if (!r || typeof r !== 'object' || typeof r.label !== 'string') return null
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
  return {
    label: r.label,
    placements: n(r.placements) ?? 0,
    currency: typeof r.currency === 'string' && r.currency ? r.currency : null,
    billedCents: n(r.billedCents),
    marginCents: n(r.marginCents),
    marginPct: n(r.marginPct),
    blankedBecause: typeof r.blankedBecause === 'string' ? r.blankedBecause : null,
  }
}
