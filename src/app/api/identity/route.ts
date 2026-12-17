import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { staffOnly } from '@/lib/seat'
import { endClientFilter } from '@/lib/resolve-end-client'
import { mayNameSubVendors, namesForClient } from '@/lib/chain-names'
import {
  compare, monthsTogether, worthAsking, summarize, ifConfirmed, type Candidate,
} from '@/lib/identity-resolution'
import { fuseRecords, splitRecords, liveFusionFor, askThePeople, withdrawAsks, waitingFor } from '@/lib/person-fuse'
import { notify } from '@/lib/notify'
import { formatDay } from '@/lib/format-date'

/**
 * GET  /api/identity — who might be the same person
 * POST /api/identity — somebody decides
 *
 * The tenure ledger is the one number this product sells on, and when a
 * client and a bench vendor are both here with the prime between them
 * offline, it counts one human twice and reports a confidently wrong
 * answer. A wrong number is worse than no number.
 *
 * This used to say "nothing merges": the rows stayed separate and a
 * confirmed link was read by whatever aggregates, because merging two
 * different contractors blocks one on a cap they never earned and pays
 * the other at somebody else's rate.
 *
 * The owner ruled otherwise on 2026-12-15: "Fuse with undo". A confirmed
 * pair is joined into one record and a copy of both is kept, so a wrong
 * match is split again from the same page (lib/person-fuse). The one
 * pair still left as two rows is one where somebody signs in to either
 * record: that join waits for the person's own yes, and until then the
 * link is read for tenure as before (lib/same-person).
 *
 * The owner ruled on that too (2026-12-16, "Build it"): confirming such
 * a pair puts the question to the person, on their own account page
 * (/api/account/record-joins). Every record somebody signs in to must
 * say yes; one no keeps the two apart, and this page says who it waits
 * on and who said no.
 */


/**
 * The contract states that are time on site: running, paused or ended,
 * the same three the Tenure page counts. A draft or a cancelled contract
 * is paper, not months served.
 */
const TIME_ON_SITE = ['IN_PROGRESS', 'PAUSED', 'ENDED'] as const

export async function GET(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  const notStaff = staffOnly(caller, 'Identity')
  if (notStaff) return notStaff

  const companyId = caller.company!.id

  // Only people this company has already been shown. Identity resolution
  // that reached outside would be a directory of every contractor on the
  // platform, assembled one confirmation at a time.
  const [submitted, contracted] = await Promise.all([
    prisma.submission.findMany({
      where: { toCompanyId: companyId },
      select: { personId: true },
      distinct: ['personId'],
      take: 3000,
    }),
    prisma.sellContract.findMany({
      where: endClientFilter(companyId),
      select: { personId: true },
      distinct: ['personId'],
      take: 3000,
    }),
  ])

  const ids = [...new Set([...submitted, ...contracted].map((x) => x.personId))]

  const people = await prisma.person.findMany({
    where: { id: { in: ids } },
    select: {
      id: true, name: true,
      consultant: { select: { mobile: true, location: true, skills: true } },
      sellContracts: {
        // Time on site only, the same contracts the decision below
        // counts, so the months offered here and the months recorded on
        // confirming are one figure.
        where: { ...endClientFilter(companyId), state: { in: [...TIME_ON_SITE] } },
        select: {
          id: true, companyId: true, clientCompanyId: true,
          startDate: true, endDate: true,
          company: { select: { name: true } },
        },
      },
    },
  })

  // ── Whose name goes in the verdict ──────────────────────────────────
  //
  // Every rung of a chain names this company as the site the work
  // happens at, so a person's stints here include the leg a prime
  // arranged with its own sub-vendor. The sentence this screen prints —
  // "this is one person through X and Y" — was naming that sub, on the
  // screen where a client merges two records. The rule is the client
  // reads the rung it pays and nothing under it, unless its own
  // agreement with the prime says otherwise (`lib/chain-names`).
  //
  // Read on the caller's own site: `endClientFilter(companyId)` above
  // means the chains here are the ones standing at this company's
  // buildings, so the term to read is this company's own.
  const disclosureTerms = await prisma.masterAgreement.findMany({
    where: { clientId: companyId },
    select: { clientId: true, vendorId: true, disclosesSubVendors: true, status: true },
  })

  const seenNames = namesForClient(
    people.flatMap((p) =>
      p.sellContracts.map((c) => ({
        id: c.id, personId: p.id, companyId: c.companyId,
        companyName: c.company.name, clientCompanyId: c.clientCompanyId,
      }))
    ),
    companyId,
    (primeCompanyId: string) => mayNameSubVendors(disclosureTerms, companyId, primeCompanyId)
  )

  const cap = await prisma.governanceRule.findFirst({
    where: { ruleType: 'TENURE_CAP', isActive: true, policy: { companyId, isActive: true } },
    select: { parameters: true },
  })
  const capMonths = (cap?.parameters as any)?.maxMonths ?? null

  const candidates: Candidate[] = people.map((p) => ({
    personId: p.id,
    name: p.name,
    mobile: p.consultant?.mobile ?? null,
    email: null,
    location: p.consultant?.location ?? null,
    skills: p.consultant?.skills ?? [],
    stints: p.sellContracts.map((c) => ({
      start: c.startDate,
      end: c.endDate,
      // The phrase, because this one only ever lands inside a sentence
      // somebody else writes: "…through Computer Systems", or "…through
      // the firm supplied through Computer Systems".
      vendorName: seenNames.get(c.companyId)?.phrase ?? 'a supplier on this site',
      // Dates only. The months are worked out from them, across both
      // records at once, so an overlap is one stretch and a stint still
      // running counts to today (`monthsTogether`).
    })),
  }))

  // Compared within a normalized name bucket rather than every pair
  // against every other. A thousand people is half a million comparisons
  // otherwise, and a differently named pair is never a match anyway.
  const byName = new Map<string, Candidate[]>()
  for (const c of candidates) {
    const key = c.name.toLowerCase().replace(/[^a-z ]/g, '').trim()
    byName.set(key, [...(byName.get(key) ?? []), c])
  }

  const now = new Date()
  const matches = []
  for (const group of byName.values()) {
    for (let i = 0; i < group.length - 1; i++) {
      for (let j = i + 1; j < group.length; j++) {
        matches.push(compare(group[i], group[j], now))
      }
    }
  }

  const asking = worthAsking(matches, capMonths)

  // What somebody has already said about these pairs, so a dismissed
  // one does not come back tomorrow looking new.
  const decided = await prisma.identityMatch.findMany({
    where: { companyId, state: { not: 'SUGGESTED' } },
    select: { personAId: true, personBId: true, state: true, note: true },
  })
  const decidedOn = new Map(
    decided.map((d) => [[d.personAId, d.personBId].sort().join(':'), d])
  )

  const open = asking.filter((m) => !decidedOn.has([m.aId, m.bId].sort().join(':')))

  // What this company joined and can still split. Named by the two
  // names it was shown when it decided: the copy keeps the second one.
  const fusions = await prisma.personFusion.findMany({
    where: { companyId, splitAt: null },
    select: { id: true, survivorId: true, absorbedId: true, fusedAt: true },
    orderBy: { fusedAt: 'desc' },
    take: 200,
  })
  const joinedNames = new Map(
    (fusions.length
      ? await prisma.person.findMany({
          where: { id: { in: fusions.flatMap((f) => [f.survivorId, f.absorbedId]) } },
          select: { id: true, name: true },
        })
      : []
    ).map((p) => [p.id, p.name])
  )
  const joined = fusions.map((f) => ({
    aId: f.survivorId,
    bId: f.absorbedId,
    name: joinedNames.get(f.survivorId) ?? '',
    otherName: joinedNames.get(f.absorbedId) ?? '',
    says: `Joined into one record on ${formatDay(f.fusedAt)}.`,
  }))

  const waiting = await waitingFor(prisma, companyId)

  return NextResponse.json({
    data: {
      matches: open.map((m) => ({
        ...m,
        ifConfirmed: ifConfirmed(m, capMonths),
      })),
      settled: decided.length,
      capMonths,
      summary: summarize(open, capMonths),
      joined,
      waiting,
      note:
        'Confirming joins the two records into one and keeps a copy of both, so a wrong match can be split again here. ' +
        'Where somebody signs in to either record, that person is asked on their own account page, and the two stay apart until they say yes.',
    },
  })
}

/**
 * POST — somebody decides.
 *
 * Both answers are recorded. A dismissal is the more useful of the two:
 * without it the same pair is offered again every day, and a queue that
 * repeats itself is one people stop opening.
 */
export async function POST(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  const notStaff = staffOnly(caller, 'Identity')
  if (notStaff) return notStaff

  const companyId = caller.company!.id
  const body = await request.json().catch(() => ({}))

  const [aId, bId] = [String(body?.aId ?? ''), String(body?.bId ?? '')].sort()
  const same = body?.same === true

  if (!aId || !bId || aId === bId) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'Two different people are needed.' } },
      { status: 422 }
    )
  }

  // A pair this company itself joined is always its own to split: after
  // a join every row is on one record, so the "shown both" count below
  // is not the test for it.
  const before = await prisma.identityMatch.findUnique({
    where: { companyId_personAId_personBId: { companyId, personAId: aId, personBId: bId } },
    select: { id: true },
  })
  const live = before ? await liveFusionFor(prisma, companyId, before.id) : null

  // Both must be people this company has already been shown, or a caller
  // could confirm a link between two strangers and read the result.
  const mine = await prisma.submission.count({
    where: { toCompanyId: companyId, personId: { in: [aId, bId] } },
  })
  const mineToo = await prisma.sellContract.count({
    where: { ...endClientFilter(companyId), personId: { in: [aId, bId] } },
  })
  if (!live && mine + mineToo < 2) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'Those are not both people you have records for.' } },
      { status: 404 }
    )
  }

  const note = typeof body?.note === 'string' ? body.note.trim() : ''

  // A dismissal without a reason comes back as a mystery when somebody
  // asks in six months why two obvious duplicates were left apart.
  if (!same && note.length < 3) {
    return NextResponse.json(
      {
        error: {
          code: 'NEEDS_REASON',
          message: 'Say why they are not the same person. In six months nobody will remember.',
          field: 'note',
        },
      },
      { status: 422 }
    )
  }

  // Tenure is computed, never typed. The months these two would have here
  // as one person are worked out now, from the dates on their contracts
  // at this company's sites. The request used to carry the figure and
  // this saved whatever it said, then read it back as their tenure, so
  // the number on the record was the browser's and anybody could send
  // another. A `monthsIfSame` in the body is not read.
  const theirContracts = await prisma.sellContract.findMany({
    where: {
      ...endClientFilter(companyId),
      personId: { in: [aId, bId] },
      state: { in: [...TIME_ON_SITE] },
    },
    select: { personId: true, startDate: true, endDate: true },
  })
  const stintsOf = (personId: string) =>
    theirContracts
      .filter((c) => c.personId === personId)
      .map((c) => ({ start: c.startDate, end: c.endDate, vendorName: '' }))
  const asOne = (personId: string): Candidate => ({
    personId, name: '', mobile: null, email: null, location: null, skills: [],
    stints: stintsOf(personId),
  })
  const decidedAt = new Date()
  const monthsIfSame = monthsTogether(asOne(aId), asOne(bId), decidedAt)

  // "Not the same person" about a pair this company joined is the undo:
  // the join is split first, every row back on the record it came from,
  // and only then is the pair recorded as two people. If the split is
  // refused, nothing is recorded and the reason is said.
  let splitSays: string | null = null
  if (!same) {
    if (live) {
      const answer = await prisma.$transaction(
        (tx) => splitRecords(tx, { fusionId: live.id, actorPersonId: caller.person.id, note, now: decidedAt }),
        { timeout: 120_000, maxWait: 10_000 }
      )
      if (!answer.split) {
        return NextResponse.json({ error: { code: 'CONFLICT', message: answer.says } }, { status: 409 })
      }
      splitSays = answer.says
    }
  }

  const saved = await prisma.identityMatch.upsert({
    where: { companyId_personAId_personBId: { companyId, personAId: aId, personBId: bId } },
    create: {
      companyId,
      personAId: aId,
      personBId: bId,
      confidence: String(body?.confidence ?? 'POSSIBLE'),
      score: Number(body?.score ?? 0),
      signals: body?.signals ?? [],
      monthsIfSame,
      state: same ? 'CONFIRMED' : 'DISMISSED',
      decidedById: caller.person.id,
      decidedAt,
      note: note || null,
    },
    update: {
      // Worked out again, so a pair decided a second time carries the
      // months as of that decision and not the first one's.
      monthsIfSame,
      state: same ? 'CONFIRMED' : 'DISMISSED',
      decidedById: caller.person.id,
      decidedAt,
      note: note || null,
    },
  })

  // The company no longer says they are one person, so nobody is asked
  // any more. A no somebody already gave is kept.
  if (!same) await withdrawAsks(prisma, saved.id)

  // The join itself. One transaction: every row moves or none does.
  // A pair somebody signs in to is not joined on a company's word (see
  // lib/person-fuse); it stays recorded as one person, the person is
  // asked, and the answer here says who it waits on.
  let joined = false
  let joinSays = ''
  if (same) {
    const already = await liveFusionFor(prisma, companyId, saved.id)
    if (already) {
      joined = true
      joinSays = 'These two are already joined into one record.'
    } else {
      const answer = await prisma.$transaction(
        (tx) => fuseRecords(tx, { companyId, identityMatchId: saved.id, aId, bId, actorPersonId: caller.person.id, now: decidedAt }),
        { timeout: 120_000, maxWait: 10_000 }
      )
      joined = answer.fused
      joinSays = answer.says
      if (!answer.fused && answer.why === 'SIGNS_IN') {
        const asks = await prisma.$transaction((tx) =>
          askThePeople(tx, { companyId, identityMatchId: saved.id, aId, bId, actorPersonId: caller.person.id, now: decidedAt })
        )
        if (asks.says) joinSays = `${answer.says} ${asks.says}`
        // In the app only. The notice names the company and nothing of
        // the other record; the question itself is on the account page.
        for (const personId of asks.newlyAsked) {
          void notify({
            personId,
            type: 'SYSTEM',
            title: 'Is a second record also you?',
            body: `${caller.company!.name} says it holds a second record that is also you. Say yes or no on your account page.`,
            data: { href: '/dashboard/settings/password' },
          })
        }
      }
    }
  }

  return NextResponse.json({
    data: {
      state: saved.state,
      joined,
      says: same
        ? `Recorded as one person. Counted together from their contract dates, that is ${saved.monthsIfSame} months here across every supplier. ${joinSays}`
        : `${splitSays ? `${splitSays} ` : ''}Recorded as two people. This pair will not be offered again.`,
    },
  })
}
