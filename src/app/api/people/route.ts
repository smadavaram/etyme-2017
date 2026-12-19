import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { staffOnly } from '@/lib/seat'
import { NOT_AT_A_COMPANY } from './not-at-a-company'
import { seatedDesk } from '@/lib/resolve-client-company'
import { seatTrail } from '@/lib/program-seat'
import { logBulkAccess } from '@/lib/access-log'
import { endClientFilter } from '@/lib/resolve-end-client'
import { onePersonAt } from '@/lib/same-person'
import { firmsOnARow, mayNameSubVendors, namesForClient } from '@/lib/chain-names'
import { merge, order, summarize, type Person, type Offer } from '@/lib/one-person'
import { placementStatus } from '@/lib/award/placement-status'
import { termsOnRecordFor } from '@/lib/award/terms-on-record'
import { bestMatchPerPerson, type Candidate } from '@/lib/identity-resolution'
import { says as inviteSays, stepsOf as inviteSteps, STATE_WORD, type Answer, type InviteState } from '@/lib/contractor-invite'
import { mailLeaves } from '@/lib/notify/mail-leaves'

/**
 * GET /api/people — everyone who has been put in front of you, merged
 *
 * One record per person, however many suppliers are selling them. The
 * client's own register, and the only place it can be assembled: every
 * fact in it sits in a different supplier's system and none of them can
 * see the others.
 *
 * Scoped to submissions addressed to this company. A person a supplier
 * has on their bench and has never put forward here is none of this
 * client's business.
 *
 * ── And the people this client asked for itself ──────────────────────
 *
 * Built from submissions, the register cannot hold the one person a
 * hiring manager is surest about: somebody they already know, who no
 * supplier has put forward. Those are the Pending rows — an open
 * `ContractorInvitation` each — and they carry the step rather than a
 * rate, because until a supplier represents them there is no rate to
 * carry. They leave Pending by becoming an ordinary row, the moment a
 * supplier submits them.
 */

const DAY = 86_400_000

export async function GET(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  // A candidate signed in with no company holds no bench seat at
  // anybody's; "you are on their bench" told her something false (round
  // five, problem 17). She is told whose list this is and where hers is.
  if (!caller.company) {
    return NextResponse.json(
      { error: { code: 'NO_COMPANY', message: NOT_AT_A_COMPANY } },
      { status: 403 }
    )
  }

  const notStaff = staffOnly(caller, 'The register')
  if (notStaff) return notStaff

  // Whose register this is. A program office in a seat reads the
  // client's — its own holds nobody, because an office that places
  // nobody is never submitted to.
  const desk = await seatedDesk(caller)
  const companyId = desk?.companyId ?? caller.company!.id
  const now = new Date()

  const subs = await prisma.submission.findMany({
    where: { toCompanyId: companyId },
    select: {
      personId: true, rate: true, submittedAt: true, requirementId: true,
      status: true, screenState: true,
      person: { select: { id: true, name: true } },
      fromCompany: { select: { id: true, name: true } },
      requirement: { select: { title: true } },
    },
    orderBy: { submittedAt: 'desc' },
    take: 2000,
  })

  // Everybody placed here, put forward or not. A contract loaded straight
  // onto the program (an import, a direct award) has no submission, and a
  // register built from submissions alone left that person off: Northbend's
  // program page counted eight on site and this register seven (UI defect
  // R5, "on-site counts disagree", Pax 2026-12-13). The program page, the
  // region page and the tenure ledger read contracts; so does this now.
  const placed = await prisma.sellContract.findMany({
    where: { ...endClientFilter(companyId), state: { not: 'CANCELLED' } },
    select: { personId: true, person: { select: { name: true } } },
    distinct: ['personId'],
    take: 5000,
  })
  const placedName = new Map(placed.map((c) => [c.personId, c.person.name]))

  const personIds = [...new Set([...subs.map((s) => s.personId), ...placed.map((c) => c.personId)])]

  // Every read of another person's data leaves a row, and this list is
  // nothing but other people's data: everybody any supplier has ever put
  // in front of this company, with the rate each was offered at. It
  // wrote no row at all until now — the single-person page beside it
  // always has — and under a seat the row names the seat, because "who
  // looked at my workforce, and on whose authority" is the question a
  // standing grant exists to be able to answer.
  logBulkAccess(personIds, {
    actorPersonId: caller.person.id,
    actorCompanyId: caller.company?.id,
    action: 'PROFILE_VIEW',
    reason: desk?.seat
      ? seatTrail(desk.seat, 'Read the register of everybody put in front of this company')
      : `Read the register at ${desk?.companyName ?? caller.company!.name}`,
  })

  // Time served here, through anybody. Counted against the person,
  // which is the entire reason this register is worth having.
  //
  // Read on its own rather than beside the five below, because the
  // chain has to be in hand before the name on each rung can be
  // decided, and a name decided after the row is built is a name that
  // was already sent.
  //
  // Read for every record this company confirmed as one of these people
  // too (the Identity screen, lib/same-person): time here is counted
  // against the person, so a row's stints are those of every record
  // that is that person. A row's own placement stays its own record's.
  const sameHere = await onePersonAt(companyId)
  const contracts = await prisma.sellContract.findMany({
    where: { ...endClientFilter(companyId), personId: { in: sameHere.widen(personIds) } },
    select: {
      id: true, personId: true, companyId: true, clientCompanyId: true,
      startDate: true, endDate: true, state: true,
      company: { select: { name: true } },
    },
  })

  // ── Whose name this register may print ──────────────────────────────
  //
  // Every rung of a chain names this company as the site, so "time
  // served here, through anybody" returns the leg a prime arranged with
  // its own sub-vendor — and the register printed that firm on the row
  // and in the time-here column. A client reads the rung it pays and
  // "Supplied through …" underneath, unless its own agreement with the
  // prime carries the disclosure term (`lib/chain-names`).
  const disclosureTerms = await prisma.masterAgreement.findMany({
    where: { clientId: companyId },
    select: { clientId: true, vendorId: true, disclosesSubVendors: true, status: true },
  })

  const seenNames = namesForClient(
    contracts.map((c) => ({
      id: c.id, personId: c.personId, companyId: c.companyId,
      companyName: c.company.name, clientCompanyId: c.clientCompanyId,
    })),
    companyId,
    (primeCompanyId: string) => mayNameSubVendors(disclosureTerms, companyId, primeCompanyId)
  )

  /** What this register may call the firm on a rung. A cell, not a sentence. */
  const supplierOn = (vendorCompanyId: string): string =>
    seenNames.get(vendorCompanyId)?.name ?? 'A supplier on this site'

  const [barred, cap, interviews, profiles, stars] = await Promise.all([
    prisma.blacklist.findMany({
      where: {
        companyId,
        targetType: 'PERSON',
        targetId: { in: personIds },
        liftedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      select: { targetId: true, reason: true, blockedAt: true },
    }),
    prisma.governanceRule.findFirst({
      where: {
        ruleType: 'TENURE_CAP',
        isActive: true,
        policy: { companyId, isActive: true },
      },
      select: { parameters: true },
    }),
    // Somebody mid-process is further along than the submission row
    // knows: status lags, and an interview booked yesterday is the
    // truest thing on the record.
    prisma.interview.findMany({
      where: { companyId, state: { in: ['PROPOSED', 'CONFIRMED'] } },
      select: { submission: { select: { personId: true } } },
    }),
    // For the other kind of duplicate — see the possibleDuplicate note
    // on Merged below. This is the only thing on this route that reads
    // outside this company's own submissions/contracts, and it stays
    // inside them: only the mobile, location and skills of people
    // already on this register, never a lookup of anybody else's.
    prisma.consultantProfile.findMany({
      where: { personId: { in: personIds } },
      select: { personId: true, mobile: true, location: true, skills: true },
    }),
    // The ones this client would take again. Its own list, nobody else's.
    prisma.favorite.findMany({
      where: { companyId, targetType: 'PERSON', targetId: { in: personIds } },
      select: { targetId: true },
    }),
  ])
  const starred = new Set(stars.map((f) => f.targetId))

  const capMonths = (cap?.parameters as any)?.maxMonths ?? null
  const barredBy = new Map(barred.map((b) => [b.targetId, b]))
  const interviewing = new Set(interviews.map((i) => i.submission.personId))

  // Contracts indexed once, not scanned per person.
  //
  // Three places below used to run `contracts.filter(c => c.personId
  // === ...)` inside a loop over people, which is a linear scan per row
  // and quadratic across the page. Invisible at ten rows and the second
  // half of why this route's p95 climbed 26ms to 134ms across a fifty
  // day simulation. The matcher was the first half.
  const contractsByPerson = new Map<string, typeof contracts>()
  for (const c of contracts) {
    const list = contractsByPerson.get(c.personId)
    if (list) list.push(c)
    else contractsByPerson.set(c.personId, [c])
  }
  const contractsFor = (personId: string) => contractsByPerson.get(personId) ?? []

  /**
   * The contracts that count as time on site.
   *
   * The same three states the tenure ledger counts (`/api/tenure`, and
   * the person's own page). A draft is a contract nobody has started —
   * counting one said somebody who starts next week had been here a
   * year — and a cancelled one never happened.
   */
  const SERVED = ['IN_PROGRESS', 'ENDED', 'PAUSED']
  const servedBy = (personId: string) =>
    sameHere.recordsOf(personId).flatMap((record) => contractsFor(record)).filter((c) => SERVED.includes(c.state))

  /**
   * The day somebody arrives, where they have not arrived.
   *
   * A contract awarded and not yet started is not tenure and is not on
   * site. It is still what the row should say about that person, and
   * saying nothing let the sentence fall through to "On site here".
   */
  const AWAITED = ['DRAFT', 'VERIFIED', 'PENDING_VERIFICATION']
  const startingOn = (personId: string): Date | null => {
    const mine = contractsFor(personId)
    if (mine.some((c) => c.state === 'IN_PROGRESS')) return null
    const ahead = mine
      .filter((c) => AWAITED.includes(c.state) && c.startDate > now)
      .map((c) => c.startDate.getTime())
    return ahead.length > 0 ? new Date(Math.min(...ahead)) : null
  }

  // ── The one word for each placement ─────────────────────────────────
  //
  // The line this client pays, latest first, read through the same
  // function the program page and the placement page read — so this
  // register can never say "on site" about somebody the program page
  // says cannot start (audit, 2026-10-05).
  const placementLine = (personId: string) => {
    const mine = contractsFor(personId).filter((c) => c.state !== 'CANCELLED')
    const paid = mine.filter((c) => c.clientCompanyId === companyId)
    const pool = paid.length > 0 ? paid : mine
    return pool.sort((a, b) => b.startDate.getTime() - a.startDate.getTime())[0] ?? null
  }
  const lines = personIds.map(placementLine).filter((c): c is NonNullable<typeof c> => c != null)
  const terms = await termsOnRecordFor(lines.filter((c) => !['IN_PROGRESS', 'PAUSED', 'ENDED'].includes(c.state)).map((c) => c.id))
  const placementOf = (personId: string) => {
    const c = placementLine(personId)
    if (!c) return null
    return placementStatus(
      { state: c.state, startDate: c.startDate, endDate: c.endDate, termsOnRecord: terms.get(c.id)?.onRecord ?? true },
      now
    )
  }

  const byPerson = new Map<string, Person>()

  for (const s of subs) {
    const row: Person =
      byPerson.get(s.personId) ??
      ({
        personId: s.personId,
        name: s.person.name,
        offers: [] as Offer[],
        // The dates, never a length. merge() counts the days actually
        // served and counts a person bought through two legs of one
        // chain once — an open-ended contract included, which the
        // `endDate` filter here used to drop entirely.
        stints: servedBy(s.personId).map((c) => ({
          startedAt: c.startDate,
          endedAt: c.endDate,
          vendorName: supplierOn(c.companyId),
        })),
        startingOn: startingOn(s.personId),
        placement: placementOf(s.personId),
        barred: barredBy.has(s.personId)
          ? {
              at: barredBy.get(s.personId)!.blockedAt,
              reason: barredBy.get(s.personId)!.reason,
            }
          : null,
        capMonths,
      } satisfies Person)

    const offer: Offer = {
      vendorName: s.fromCompany.name,
      vendorId: s.fromCompany.id,
      rateCents: s.rate,
      submittedAt: s.submittedAt,
      requirementId: s.requirementId,
      roleTitle: s.requirement.title,
      cleared:
        s.screenState === 'READY' ? true : s.screenState === 'NEEDS_FIX' ? false : null,
      state: stateOf(s.status, interviewing.has(s.personId)),
    }

    row.offers.push(offer)
    byPerson.set(s.personId, row)
  }

  // The people placed here whom no supplier put forward: a row each, with
  // no offer on it, so they count wherever on site is counted.
  for (const [personId, name] of placedName) {
    if (byPerson.has(personId)) continue
    byPerson.set(personId, {
      personId,
      name,
      offers: [],
      stints: servedBy(personId).map((c) => ({
        startedAt: c.startDate,
        endedAt: c.endDate,
        vendorName: supplierOn(c.companyId),
      })),
      startingOn: startingOn(personId),
      placement: placementOf(personId),
      barred: barredBy.has(personId)
        ? { at: barredBy.get(personId)!.blockedAt, reason: barredBy.get(personId)!.reason }
        : null,
      capMonths,
    } satisfies Person)
  }

  const rows = order([...byPerson.values()].map((p) => merge(p, now)))

  // ── The other kind of duplicate ──────────────────────────────────────
  //
  // merge() already collapses the same personId showing up in two
  // submissions — that was never the bug. The one still open: two
  // *different* personIds, from two suppliers who have never met, that
  // are offline the same human. Nothing above catches that, because
  // nothing above compares one row against another — each Person object
  // is built and merged in isolation.
  //
  // Run the same comparison /dashboard/identity uses, but against only
  // the people already on this register, and pin the best match onto
  // each row so it is visible on the screen a client is already reading
  // rather than a second page they have to know exists. Still never
  // merges — CLAUDE.md: "probabilistic matches surfaced for human
  // confirmation, never silently merged."
  const profileByPerson = new Map(profiles.map((p) => [p.personId, p]))
  const candidates: Candidate[] = [...byPerson.values()].map((p) => {
    const profile = profileByPerson.get(p.personId)
    return {
      personId: p.personId,
      name: p.name,
      mobile: profile?.mobile ?? null,
      // Not fetched here — compare() never actually reads it (only
      // mobile is a decisive signal), and adding a Person query just to
      // populate an unused field isn't worth the extra round trip.
      email: null,
      location: profile?.location ?? null,
      skills: profile?.skills ?? [],
      stints: servedBy(p.personId).map((c) => ({
        start: c.startDate,
        end: c.endDate,
        // Inside a sentence here — the duplicate verdict reads
        // "…through X" — so the phrase rather than the cell.
        vendorName: seenNames.get(c.companyId)?.phrase ?? 'a supplier on this site',
      })),
    }
  })

  const bestMatch = bestMatchPerPerson(candidates, now)
  const candidateByPerson = new Map(candidates.map((c) => [c.personId, c]))

  for (const row of rows) {
    const m = bestMatch.get(row.personId)
    if (!m) continue
    const otherId = m.aId === row.personId ? m.bId : m.aId
    const other = candidateByPerson.get(otherId)
    if (!other) continue
    row.possibleDuplicate = {
      personId: otherId,
      name: other.name,
      confidence: m.confidence,
      says: m.says,
    }
  }

  // The Network filters: here now, here lately, would take again,
  // barred, and where. Read off what the register already holds.
  const lastSubmission = new Map<string, Date>()
  for (const sub of subs) if (!lastSubmission.has(sub.personId)) lastSubmission.set(sub.personId, sub.submittedAt)
  const people = rows.map((row) => {
    const mine = contractsFor(row.personId)
    const dates = [
      lastSubmission.get(row.personId) ?? null,
      ...mine.map((c) => c.startDate),
      ...mine.map((c) => c.endDate),
    ].filter((d): d is Date => d != null && d <= now)
    const last = dates.length ? new Date(Math.max(...dates.map((d) => d.getTime()))) : null
    const onSite = mine.some((c) => c.state === 'IN_PROGRESS')
    return {
      ...row,
      onSite,
      // ── The firms this person has been here through ───────────────
      //
      // Every rung of a chain names this client as the site, so a person
      // bought through a prime and its sub-vendor had two rungs and the
      // register listed both: "Computer Systems Inc" and "Supplied
      // through Computer Systems Inc", which reads as one firm entered
      // twice. It is not — it is the prime the client pays and a firm
      // below it whose name is the prime's to keep. `firmsOnARow` folds
      // the second into the first: the firm the client pays is named
      // once, the count below it is said out loud, and no name below the
      // rung is disclosed that was not disclosed before.
      firms: firmsOnARow(
        mine.map((c) => seenNames.get(c.companyId)).filter((v): v is NonNullable<typeof v> => v != null)
      ),
      // Somebody on site is engaged today, whatever day the contract began.
      lastEngagement: onSite ? now.toISOString() : last?.toISOString() ?? null,
      favorite: starred.has(row.personId),
      blocked: row.barred,
      location: profileByPerson.get(row.personId)?.location ?? null,
    }
  })

  // ── Pending: asked by this client, not yet put forward by anybody ──
  //
  // A separate query rather than a join: these people are on the
  // register for a different reason and carry different facts, and
  // folding them into the submission scan would mean inventing an
  // empty submission for each.
  const invites = await prisma.contractorInvitation.findMany({
    where: { companyId, state: { in: ['ASKED', 'NEEDS_SUPPLIER', 'REPRESENTED'] } },
    orderBy: { createdAt: 'desc' },
  })
  const inviteSupplierIds = invites.map((i) => i.supplierCompanyId).filter((x): x is string => !!x)
  const inviteSuppliers = inviteSupplierIds.length
    ? await prisma.company.findMany({ where: { id: { in: inviteSupplierIds } }, select: { id: true, name: true } })
    : []
  const inviteSupplierName = new Map(inviteSuppliers.map((c) => [c.id, c.name]))

  // Whether an email can leave at all, asked once for every row and the form.
  const mail = mailLeaves()
  const pending = invites.map((i) => {
    const state = i.state as InviteState
    const answer = i.answer as unknown as Answer | null
    const supplierName = i.supplierCompanyId ? inviteSupplierName.get(i.supplierCompanyId) ?? null : null
    const line = inviteSays({ state, name: i.name, answer, supplierName }, { mail })
    return {
      inviteId: i.id,
      personId: i.personId,
      name: i.name,
      skills: i.skills,
      state,
      stateWord: STATE_WORD[state],
      steps: inviteSteps(state),
      says: line.now,
      next: line.next,
      supplierName,
      firmNamed: answer?.firmName ?? null,
      askedAt: i.createdAt.toISOString(),
      // The five questions every Network list answers, so one filter
      // bar reads both kinds of row.
      onSite: false,
      lastEngagement: i.createdAt.toISOString(),
      favorite: false,
      blocked: false,
      location: null,
      pending: true,
    }
  })

  return NextResponse.json({
    // Summarized from the rows as the page draws them — with the firms
    // cell on each — so the sentence over the register counts the firms
    // this client pays, exactly the way the rows do.
    data: { people, pending, summary: summarize(people), capMonths, mail },
  })
}

/**
 * Where a submission has got to.
 *
 * An interview in the diary outranks the pipeline field, which lags
 * behind whatever somebody last remembered to update.
 */
function stateOf(status: string, hasInterview: boolean): Offer['state'] {
  if (status === 'PLACED') return 'PLACED'
  if (status === 'OFFERED') return 'OFFERED'
  if (hasInterview) return 'INTERVIEWING'
  if (status === 'REJECTED' || status === 'WITHDRAWN') return 'REJECTED'
  return 'SUBMITTED'
}
