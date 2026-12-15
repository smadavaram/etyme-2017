import { NextRequest, NextResponse } from 'next/server'
import { onSiteAgainstCapSays } from './cap-words'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { staffOnly } from '@/lib/seat'
import { seatedDesk } from '@/lib/resolve-client-company'
import { seatTrail } from '@/lib/program-seat'
import { endClientFilter } from '@/lib/resolve-end-client'
import { chainTop, askGoesTo } from '@/lib/chain-top'
import { firmsOnARow, mayNameSubVendors, namesForClient } from '@/lib/chain-names'
import { onePersonAt, countedAcrossSays } from '@/lib/same-person'
import { daysFor, daysOnSite, monthsOf, standingAgainstLimit, ledgerStatus, linesCounted, bookedLimitDay, contractsPastLimit, runsPastSentence } from '@/lib/tenure-days'
import { plainDate } from '@/lib/plain-date'
import { ruleSetFor } from '@/lib/twin/rule-set'
import { logAccess, recordRefusal } from '@/lib/access-log'

/**
 * GET /api/people/[id] — one person, as this client knows them
 *
 * Everything the register holds on one human, on one page: where they
 * are today, their time here across every supplier against the cap,
 * every submission and what each firm asked for them, the interviews,
 * the paperwork, and who can put them forward. Only for somebody who
 * has been put in front of this company — and the read leaves a trail.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const notStaff = staffOnly(caller, 'The register')
  if (notStaff) return notStaff

  // Whose register this is. Under a seat it is the client's, and the
  // trail below says so by name: a page that hands over one person's
  // whole history at a client — every submission, every rate asked,
  // every interview, the paperwork verdict — is exactly the read a
  // client will later want accounted for, and "Register at Aptiva
  // Workforce" accounts for nothing.
  const desk = await seatedDesk(caller)
  const companyId = desk?.companyId ?? caller.company!.id
  const registerSays = (allowed: boolean) =>
    desk?.seat
      ? seatTrail(desk.seat, allowed ? 'Read one person’s register page' : 'Asked for somebody not on the register')
      : allowed
        ? `Register at ${desk?.companyName ?? caller.company!.name}`
        : 'Not on this company’s register'
  const now = new Date()

  // Every rung of every chain this person stands on here. Read on its
  // own rather than beside the submissions, because the chain has to be
  // in hand before the name on each rung can be decided, and a name
  // decided after the row is built is a name that was already sent.
  //
  // And every record this company confirmed as this person (the Identity
  // screen, lib/same-person): their time here is one tenure, so the
  // lines of all those records are read together and the count, the
  // standing and the limit day below span every placement.
  const records = (await onePersonAt(companyId)).recordsOf(id)
  const everyRung = await prisma.sellContract.findMany({
    where: { ...endClientFilter(companyId), personId: { in: records }, state: { in: ['IN_PROGRESS', 'ENDED', 'PAUSED', 'DRAFT', 'VERIFIED', 'PENDING_VERIFICATION'] } },
    select: { id: true, personId: true, companyId: true, clientCompanyId: true, state: true, startDate: true, endDate: true, billRate: true, company: { select: { id: true, name: true } } },
    orderBy: { startDate: 'desc' },
  })

  const subs = await prisma.submission.findMany({
    where: { toCompanyId: companyId, personId: id },
    select: {
      id: true, rate: true, submittedAt: true, status: true, screenState: true, requirementId: true,
      fromCompany: { select: { id: true, name: true } },
      requirement: { select: { title: true } },
      interviews: { select: { id: true, round: true, state: true, scheduledAt: true }, orderBy: { round: 'asc' } },
    },
    orderBy: { submittedAt: 'desc' },
  })

  if (subs.length === 0 && everyRung.length === 0) {
    await recordRefusal([id], { actorPersonId: caller.person.id, actorCompanyId: caller.company!.id, action: 'PROFILE_VIEW', allowed: false, reason: registerSays(false) })
    return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'That person has not been put in front of you, so there is nothing here to read.' } }, { status: 404 })
  }
  logAccess({ subjectId: id, actorPersonId: caller.person.id, actorCompanyId: caller.company!.id, action: 'PROFILE_VIEW', reason: registerSays(true) })
  // A page counted across two records is a read of both.
  for (const other of new Set(everyRung.map((c) => c.personId))) {
    if (other !== id) logAccess({ subjectId: other, actorPersonId: caller.person.id, actorCompanyId: caller.company!.id, action: 'PROFILE_VIEW', reason: `${registerSays(true)} (counted with a record confirmed as the same person)` })
  }

  const [person, profile, favorite, block, tenureRule, breakRule, papers, listings] = await Promise.all([
    prisma.person.findUniqueOrThrow({ where: { id }, select: { id: true, name: true } }),
    prisma.consultantProfile.findUnique({ where: { personId: id }, select: { id: true, headline: true, skills: true, location: true, workAuth: true } }),
    prisma.favorite.findFirst({ where: { companyId, targetType: 'PERSON', targetId: id }, select: { id: true } }),
    prisma.blacklist.findFirst({ where: { companyId, targetType: 'PERSON', targetId: id, liftedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }, select: { reason: true, blockedAt: true } }),
    prisma.governanceRule.findFirst({ where: { policy: { companyId, isActive: true }, ruleType: 'TENURE_CAP', isActive: true }, select: { parameters: true } }),
    prisma.governanceRule.findFirst({ where: { policy: { companyId, isActive: true }, ruleType: 'BREAK_IN_SERVICE', isActive: true }, select: { parameters: true } }),
    prisma.verification.findMany({ where: { personId: id }, select: { type: true, status: true, expiresAt: true, verifiedAt: true }, orderBy: { type: 'asc' } }),
    prisma.benchListing.findMany({ where: { consultant: { personId: id }, state: 'GRANTED' }, select: { company: { select: { id: true, name: true } } } }),
  ])

  // ── Time here, across every supplier, against the cap ──────────────
  const served = everyRung.filter((c) => ['IN_PROGRESS', 'ENDED', 'PAUSED'].includes(c.state))
  const days = daysOnSite(served, now)
  const months = monthsOf(days)
  const capMonths: number | null = (tenureRule?.parameters as any)?.maxMonths ?? null
  const breakDays: number | null = (breakRule?.parameters as any)?.breakDays ?? null
  const onSite = served.some((c) => c.state === 'IN_PROGRESS')
  // The ledger's own reading, not a copy of it. This page carried its
  // own status logic and read somebody past the limit with no break rule
  // as ELIGIBLE, where the award, activation and the ledger refuse them
  // (`standingAgainstLimit`, 2026-10-06). Compared in days against the day
  // the block fires; a served break resets the count against the limit,
  // and the days on site above stay the record.
  const capDays = capMonths ? daysFor(capMonths) : null
  // "Near the time limit" is the company's own widest warning (90 days by
  // default), the one window the Tenure page and Ask Etyme read, so this
  // page says near exactly where they do.
  const warnWithinDays = Math.max(0, ...(await ruleSetFor(companyId)).tenureWarnAtDays) || null
  const standing = standingAgainstLimit(
    served.map((c) => ({ startDate: c.startDate, endDate: c.endDate, live: c.state !== 'ENDED' })),
    { capMonths, breakDays, warnWithinDays },
    now
  )
  const status = capMonths ? ledgerStatus(standing) : 'OK'
  const eligibleDate: string | null = standing.eligibleOn ? standing.eligibleOn.toISOString().slice(0, 10) : null

  // ── Whose name this page may print ─────────────────────────────────
  //
  // `chainTop` gives one row per engagement rather than one per rung,
  // and on an ordinary chain that row is the contract this client pays.
  // It is not always: where the rung above is not in hand — a leg ended,
  // cancelled, or bought by somebody else — the reduction keeps the leg
  // underneath, and this page printed the firm on it by name. The name
  // is decided by the one rule that decides names, which returns the
  // firm's own where the client pays it and says who it comes through
  // where it does not (`lib/chain-names`).
  const disclosureTerms = await prisma.masterAgreement.findMany({
    where: { clientId: companyId },
    select: { clientId: true, vendorId: true, disclosesSubVendors: true, status: true },
  })

  const seenNames = namesForClient(
    everyRung.map((c) => ({
      id: c.id, personId: c.personId, companyId: c.companyId,
      companyName: c.company.name, clientCompanyId: c.clientCompanyId,
    })),
    companyId,
    (primeCompanyId: string) => mayNameSubVendors(disclosureTerms, companyId, primeCompanyId)
  )

  // ── A live line booked past the day the limit is reached ──────────
  //
  // Lucía Fernández's Pinnacle Resourcing line runs to Sep 3, 2027 and
  // she reaches Northbend's limit on Feb 2, 2027; the time-on-site page
  // said so and her own page did not (regulatory, 2026-10-06). The same
  // arithmetic the tenure page runs — the lines the limit still counts,
  // an ended line only to the day it ended — and the same sentence, so
  // the two pages name one date. The firm is the name this client may
  // read, never a withheld sub-vendor's.
  const counted = linesCounted(served, standing)
  const reachedOn = capMonths
    ? bookedLimitDay(
        counted.map((c) => ({
          startDate: c.startDate,
          endDate: c.state === 'ENDED' ? new Date(Math.min((c.endDate ?? now).getTime(), now.getTime())) : c.endDate,
        })),
        { capMonths, breakDays },
        now
      )
    : null
  const runsPast = contractsPastLimit(
    counted.map((c) => ({
      id: c.id,
      firm: seenNames.get(c.companyId)?.name ?? c.company.name,
      endDate: c.endDate,
      live: c.state === 'IN_PROGRESS' || c.state === 'PAUSED',
    })),
    reachedOn
  )
    // A chain's rungs share one end date and, masked, one name: one line.
    .filter((r, i, all) => all.findIndex((o) => o.firm === r.firm && o.endDate?.getTime() === r.endDate?.getTime()) === i)
  const runsPastSays = reachedOn
    ? runsPast.map((r) => runsPastSentence({ firm: r.firm, personName: person.name, endDate: r.endDate, reachedOn, now }))
    : []

  // ── The contracts this client pays, one per engagement ─────────────
  //
  // The id is withheld with the name (record 119): a firm below the
  // supplier this client pays leaves no trace, and the row hangs on the
  // contract id, which is the client's own line.
  const engagements = chainTop(everyRung).map((c) => {
    const seen = seenNames.get(c.companyId)
    return {
      contractId: c.id,
      supplier: {
        id: seen?.masked ? null : c.company.id,
        name: seen?.name ?? 'A supplier on this site',
        nameWithheld: seen?.masked ?? false,
        suppliedThrough: seen?.through ?? null,
      },
      state: c.state,
      startDate: c.startDate.toISOString(), endDate: c.endDate?.toISOString() ?? null,
      rateCents: c.clientCompanyId === companyId ? c.billRate : null,
    }
  })

  // Every firm this person has been here through, on one line. The page
  // lists the engagements one per row below; this is the sentence at the
  // top of them, and it folds a withheld sub-vendor into the prime it
  // comes through rather than printing that prime twice — once by name
  // and once as "Supplied through" itself.
  const firms = firmsOnARow([...seenNames.values()])

  const rates = subs.map((s) => s.rate).filter((r): r is number => r != null)
  const submissions = subs.map((s) => ({
    id: s.id, supplier: s.fromCompany, role: s.requirement.title, requirementId: s.requirementId,
    rateCents: s.rate, at: s.submittedAt.toISOString(), status: s.status,
    cleared: s.screenState === 'READY' ? true : s.screenState === 'NEEDS_FIX' ? false : null,
    interviews: s.interviews.map((i) => ({ id: i.id, round: i.round, state: i.state, at: i.scheduledAt?.toISOString() ?? null })),
  }))

  // Who can put them forward: a firm holding their consent on its bench,
  // else whoever last submitted them here.
  //
  // Named by the same rule as everything else on this page. A firm that
  // listed them and submitted them here is this client's own
  // counterparty and is named; a firm this client knows only as the leg
  // under its own supplier is not, and the row says who it comes
  // through. The id is withheld with the name (record 119); the ask is
  // routed server-side from `askGoesTo`, never from this list.
  const represented = new Map<string, { id: string | null; name: string; phrase: string; nameWithheld: boolean; suppliedThrough: string | null; how: 'bench' | 'submitted' }>()
  const asFirm = (c: { id: string; name: string }, how: 'bench' | 'submitted') => {
    const seen = seenNames.get(c.id)
    return {
      id: seen?.masked ? null : c.id,
      name: seen?.name ?? c.name,
      phrase: seen?.phrase ?? c.name,
      nameWithheld: seen?.masked ?? false,
      suppliedThrough: seen?.through ?? null,
      how,
    }
  }
  for (const l of listings) represented.set(l.company.id, asFirm(l.company, 'bench'))
  for (const s of subs) if (!represented.has(s.fromCompany.id)) represented.set(s.fromCompany.id, asFirm(s.fromCompany, 'submitted'))

  // ── Where "Ask for them" will actually go ──────────────────────────
  //
  // Decided by the rule the ask route itself uses, so this page never
  // promises a thread that route will not open (`lib/chain-top`). The
  // ask goes to the rung this client pays; a firm below it is reached
  // by its own prime and not from here, so the sentence names the
  // supplier the client has a deal with and nobody under it.
  const askRoute = askGoesTo({
    rungs: everyRung.map((c) => ({ id: c.id, personId: c.personId, companyId: c.companyId, clientCompanyId: c.clientCompanyId })),
    benchHolderIds: listings.map((l) => l.company.id),
    submitterIds: subs.map((s) => s.fromCompany.id),
    clientCompanyId: companyId,
  })
  // Only firms this client deals with can be routed to, so only those
  // names are ever looked up here.
  const firmName = new Map<string, string>()
  for (const c of everyRung) if (c.clientCompanyId === companyId) firmName.set(c.companyId, c.company.name)
  for (const s of subs) if (!firmName.has(s.fromCompany.id)) firmName.set(s.fromCompany.id, s.fromCompany.name)
  const askFirms = askRoute.toCompanyIds.map((cid) => ({ id: cid, name: firmName.get(cid) ?? 'a supplier of yours' }))
  const firstName = person.name.split(' ')[0]
  const askSays = askFirms.length === 0
    ? `No supplier of yours holds ${firstName} yet. Ask one of your own suppliers to bring them, and the submission comes through them.`
    : askRoute.throughAPrime
      ? `The ask goes to ${askFirms.map((f) => f.name).join(' and ')}, the supplier you pay for ${firstName}; reaching their own supplier is theirs to do, and the submission lands in Submissions like any other.`
      : `The ask goes to ${askFirms.map((f) => f.name).join(' and ')}, who ${askFirms.length === 1 ? 'represents' : 'represent'} ${firstName}; they submit, and it lands in Submissions like any other.`

  // The roles they could be asked for: published, and not one they are
  // already on — that one is read in Submissions.
  const published = await prisma.requirement.findMany({
    where: { status: 'OPEN', OR: [{ companyId }, { msa: { clientId: companyId } }] },
    select: { id: true, title: true },
    orderBy: { createdAt: 'desc' },
    take: 50,
  })
  // The asks this company made for them, newest first, each a link
  // back to the thread it sits on.
  const askRows = await prisma.message.findMany({
    where: { type: 'ASK', conversation: { companyId }, metadata: { path: ['personId'], equals: id } },
    select: { id: true, createdAt: true, metadata: true, conversationId: true, authorId: true },
    orderBy: { createdAt: 'desc' },
    take: 10,
  })
  const askers = await prisma.person.findMany({ where: { id: { in: [...new Set(askRows.map((m) => m.authorId))] } }, select: { id: true, name: true } })
  const askerName = new Map(askers.map((a) => [a.id, a.name]))
  const asks = askRows.map((m) => {
    const md = (m.metadata ?? {}) as Record<string, string>
    return { id: m.id, at: m.createdAt.toISOString(), by: askerName.get(m.authorId) ?? 'somebody', supplier: md.supplierName ?? '', role: md.roleTitle ?? '', requirementId: md.requirementId ?? null, conversationId: m.conversationId }
  })

  const on = new Set(subs.map((s) => s.requirementId))
  const openRequirements = published.filter((r) => !on.has(r.id))
  const alreadyOn = published.filter((r) => on.has(r.id)).map((r) => r.title)

  const supplierWord = represented.size === 0 ? 'no supplier can put them forward yet' : `${[...represented.values()].map((r) => r.phrase).join(' and ')} can put them forward`
  const monthsWord = `${months} month${months === 1 ? '' : 's'}`
  const says = block
    ? `${person.name} is blocked here: ${block.reason}`
    : onSite
      ? capMonths
        ? onSiteAgainstCapSays(person.name, monthsWord, capMonths)
        : `${person.name} is on site now, ${monthsWord} here across every supplier. No time limit is set, so there is nothing to measure it against.`
      : status === 'IN_BREAK' && eligibleDate
        ? `${person.name} is in a break in service and can come back on ${plainDate(eligibleDate)}.`
        : status === 'BREAK_REQUIRED' && standing.state === 'PAST_NO_RETURN'
          ? `${person.name} is past the ${capMonths}-month time limit here, and this site has no break rule that would reset it, so there is no day on which they may come back.`
          : `${person.name} is not on site. ${months > 0 ? `${monthsWord} here before, across every supplier; ` : ''}${supplierWord}.`

  return NextResponse.json({
    data: {
      person: { id: person.id, name: person.name, headline: profile?.headline ?? null, skills: profile?.skills ?? [], location: profile?.location ?? null, workAuth: profile?.workAuth ?? null },
      favorite: favorite != null,
      blocked: block ? { reason: block.reason, at: block.blockedAt.toISOString() } : null,
      onSite,
      says,
      tenure: { months, capMonths, headroomMonths: capDays ? (standing.countedDays >= capDays ? 0 : monthsOf(capDays - standing.countedDays)) : null, status, eligibleDate, runsPast: runsPastSays, countedAcross: countedAcrossSays(new Set([id, ...everyRung.map((c) => c.personId)]).size) },
      engagements,
      /** Every firm they have been here through, folded to one line. */
      firms,
      submissions,
      spread: rates.length >= 2 ? { lowCents: Math.min(...rates), highCents: Math.max(...rates) } : null,
      paperwork: papers.map((p) => ({ type: p.type, status: p.status, expiresAt: p.expiresAt?.toISOString() ?? null, verifiedAt: p.verifiedAt?.toISOString() ?? null })),
      representedBy: [...represented.values()],
      askGoesTo: { firms: askFirms, throughAPrime: askRoute.throughAPrime, says: askSays },
      openRequirements,
      alreadyOn,
      asks,
    },
  })
}
