import { supplierDirectionRefused } from '@/lib/counterparty/chain'
import { firmClassOf } from '@/app/api/companies/positions'
import { clientLineWhere } from '@/lib/money/team-lines'
import { NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'node:crypto'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { staffOnly } from '@/lib/seat'
import { seatedDesk } from '@/lib/resolve-client-company'
import { defaultPostureFor } from '@/lib/walls'
import { hasPermission } from '@/lib/permissions'
import {
  type SupplierRow, pastedName, supplierDomain, NEEDS_A_NAME_SAYS, READ_IT_FIRST_SAYS,
  CANNOT_SEE_SUPPLIERS, CANNOT_ADD_SUPPLIER, onEtymeAskToLinkSays,
  PASTED_CONTACT_KIND, lastEngagementOf, namesTold, pasteLogSays,
  pasteAnswerSays, supplierStandingSays,
} from '@/lib/supplier-list'
import { mailLeaves } from '@/lib/notify/mail-leaves'
import { workTogether } from '@/lib/company-create'
import { positionsFor } from '@/app/api/companies/positions'
import { suppliersOwing } from '@/lib/supplier-desks'
import { inviteLetter } from '@/lib/reaching-out'
import { attemptDelivery, routeFor } from '@/lib/notification-delivery'
import { configuredSenders } from '@/lib/senders'
import { claimUrl as claimLinkFor } from '@/lib/supplier-link'
import { actingDesk } from '@/lib/program-seat'
import { recordRefusal } from '@/lib/access-log'
import { mayInviteRecorded, namesakeSays } from '@/lib/counterparty'
import { twinFor, keepNote, ownDomainsFor } from '@/app/api/companies/twins'

/**
 * GET  /api/suppliers        — who this client buys from, and where each stands
 * POST /api/suppliers/read   — read a paste, write nothing
 * POST /api/suppliers        — list them, and invite the ones who are new
 *
 * The growth loop, and the reason the demand side is worth building
 * first. A client arrives with twelve suppliers and an MSA with each.
 * They paste that list, and every firm in it becomes a supplier they can
 * send a role to today — whether or not that firm has ever heard of us.
 *
 * The supplier finds out because a role arrived, which is the only
 * message a staffing firm has ever opened on the first try.
 *
 * ── Two rules that keep this from being spam ─────────────────────────
 *
 * A shell can be sent a role and can be scored. It cannot sign in, is
 * invisible to the network, and is never counted as a company that chose
 * to be here. And where the firm is already on the platform under its own
 * name, the client is attached to the real one rather than a second copy
 * — the second client to list Tecwyn must reach the same Tecwyn.
 */

export async function GET(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  const notStaff = staffOnly(caller, 'Suppliers')
  if (notStaff) return notStaff

  // Which desks read the register, and why each: `lib/supplier-list`.
  // No AccessLog here, on purpose: the register reads firms, and the
  // only people on it are the contacts a client typed onto an
  // invitation — an address, never a Person record with a trail of its
  // own. A read of a person is logged where a person is read.
  //
  // Spelled rather than named, so the sidebar test reads the three keys
  // straight off this line; `supplier-gate.test.ts` holds them equal to
  // SUPPLIERS_OPEN_TO, the list with the reasons.
  //
  // Under a seat the desk is the client's role, never the office's own
  // (lib/resolve-client-company) — the same desk that decides whose list
  // this is below. A revoked seat is the office's own desk again.
  const desk = await seatedDesk(caller)
  const p = desk?.acting.permissions ?? caller.permissions
  if (!hasPermission(p, 'vendors.read') && !hasPermission(p, 'requirements.read') && !hasPermission(p, 'payments.record')) {
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: CANNOT_SEE_SUPPLIERS } }, { status: 403 })
  }

  // Whose supplier list this is. A program office in a seat is reading
  // the client's suppliers — that is most of what running a program is —
  // and read as its own it opened an empty page.
  //
  // **Reading only.** The four qualification desks below are the
  // client's own people and stay that way: `lib/supplier-desks` routes
  // each item to the desk that answers for it, and a program office
  // holds one of those desks only where the client's role it sits at
  // holds it. Nothing here widens that; the seat decides whose list is
  // shown, and `lib/supplier-onboarding` decides who may say yes to it.
  const companyId = desk?.companyId ?? caller.company!.id

  const now = new Date()
  const [invites, agreements, standings, engagements, stars, blocks, places] = await Promise.all([
    prisma.supplierInvite.findMany({
      where: { byId: companyId, state: { not: 'REVOKED' } },
      include: {
        company: {
          select: { id: true, name: true, domain: true, claimedAt: true, listedById: true, kind: true },
        },
      },
      orderBy: { sentAt: 'desc' },
    }),
    prisma.masterAgreement.findMany({
      where: { clientId: companyId },
      select: { vendorId: true, signedAt: true, vendor: { select: { id: true, name: true, claimedAt: true } } },
    }),
    prisma.counterparty.findMany({
      where: { companyId, relationship: 'SUPPLIER' },
      select: { otherCompanyId: true, tier: true, otherCompany: { select: { id: true, name: true, claimedAt: true } } },
    }),
    // Who has people here now, and when we last dealt with each: the
    // contracts this client pays, by supplier.
    prisma.sellContract.findMany({
      // Not the member lines of outcome work: those are not people here (record 120).
      where: clientLineWhere({ clientCompanyId: companyId }),
      select: {
        companyId: true, state: true, startDate: true, endDate: true,
        company: { select: { id: true, name: true, claimedAt: true } },
      },
    }),
    prisma.favorite.findMany({ where: { companyId, targetType: 'COMPANY' }, select: { targetId: true } }),
    prisma.blacklist.findMany({
      where: { companyId, targetType: 'COMPANY', liftedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      select: { targetId: true, reason: true },
    }),
    prisma.companyLocation.findMany({
      where: { isPrimary: true },
      select: { companyId: true, city: true, state: true, country: true },
    }),
  ])
  const tierOf = new Map(standings.map((s) => [s.otherCompanyId, s.tier]))
  const starred = new Set(stars.map((f) => f.targetId))
  const blockedBy = new Map(blocks.map((b) => [b.targetId, b.reason]))
  const placeOf = new Map(places.map((l) => [l.companyId, [l.city, l.state ?? l.country].filter(Boolean).join(', ') || null]))
  const onSiteCount = new Map<string, number>()
  const lastDealt = new Map<string, Date>()
  for (const c of engagements) {
    if (c.state === 'IN_PROGRESS') onSiteCount.set(c.companyId, (onSiteCount.get(c.companyId) ?? 0) + 1)
    for (const d of [c.startDate, c.endDate]) {
      if (d && d <= now && (!lastDealt.has(c.companyId) || lastDealt.get(c.companyId)! < d)) lastDealt.set(c.companyId, d)
    }
  }

  // One row per firm, however many contacts were listed there.
  const byCompany = new Map<string, any>()

  // ── A firm with somebody on site is a supplier ──────────────────────
  //
  // This list was built from agreements and invitations only, so a firm
  // that arrived some other way — imported with the contracts, listed by
  // a hiring manager, papered offline — was missing from the register
  // while its contractor stood on the site every day. On Cavanaugh
  // Glassworks that was Wrenfield Technical: four suppliers named on the
  // dashboard, three on the page the register is supposed to be, and
  // nothing on either screen to say which was right.
  //
  // The dashboard was right, and this is the same question asked once:
  // whoever the client holds a contract with is a supplier of the
  // client's, whether or not there is an agreement on file. A firm with
  // no agreement is shown with none — that is a real gap somebody should
  // close — rather than shown nowhere.
  for (const c of engagements) {
    if (byCompany.has(c.companyId)) continue
    byCompany.set(c.companyId, {
      companyId: c.companyId,
      tier: tierOf.get(c.companyId) ?? null,
      name: c.company.name,
      joined: c.company.claimedAt != null,
      agreement: false,
      signedAt: null,
      contacts: [],
      invitedAt: null,
      where: '',
    })
  }

  for (const a of agreements) {
    const had = byCompany.get(a.vendorId)
    byCompany.set(a.vendorId, {
      ...(had ?? {}),
      companyId: a.vendorId,
      tier: tierOf.get(a.vendorId) ?? null,
      name: a.vendor.name,
      joined: a.vendor.claimedAt != null,
      agreement: true,
      signedAt: a.signedAt?.toISOString() ?? null,
      contacts: had?.contacts ?? [],
      invitedAt: had?.invitedAt ?? null,
      where: a.vendor.claimedAt ? 'Working with you here.' : 'Listed by you. Not signed in yet.',
    })
  }

  // An invitation is not a position. The same invite table carries the
  // clients a firm invited (`/api/clients`), so a company this firm holds
  // only as a Customer is never read as a pending supplier: a company is
  // on this list by its Supplier position, an agreement, a contract or a
  // supplier request that makes it one, never by an invitation alone (the
  // mirror of the Clients list's rule, review 2026-11-13).
  const invitedHeld = await positionsFor(
    companyId,
    [...new Map(invites.filter((i) => !byCompany.has(i.companyId)).map((i) => [i.company.id, i.company])).values()],
  )
  const customerOnly = (id: string) => {
    const p = invitedHeld.get(id)?.positions ?? []
    return p.includes('CUSTOMER') && !p.includes('SUPPLIER') && !p.includes('PRIME')
  }

  for (const i of invites) {
    if (!byCompany.has(i.companyId) && customerOnly(i.companyId)) continue
    const row = byCompany.get(i.companyId) ?? {
      companyId: i.companyId,
      tier: tierOf.get(i.companyId) ?? null,
      name: i.company.name,
      joined: i.company.claimedAt != null,
      agreement: false,
      signedAt: null,
      contacts: [],
      invitedAt: null,
      where: '',
    }
    row.contacts.push({ email: i.email, name: i.contactName, state: i.state })
    row.invitedAt = row.invitedAt ?? i.sentAt.toISOString()
    row.joined = row.joined || i.state === 'ACCEPTED'
    byCompany.set(i.companyId, row)
  }

  // ── A firm on the register as a supplier is a supplier ─────────────
  //
  // A company recorded by name and then extended to Supplier (founder,
  // 2026-11-12, "Classify later = extend") has its register row and
  // nothing else yet: no agreement, no invitation, no contract. It is a
  // supplier from that row on, so it is on this list and in the job
  // picker that reads it. A company not classified yet has no row, so it
  // is never here.
  for (const s of standings) {
    if (byCompany.has(s.otherCompanyId) || s.otherCompanyId === companyId) continue
    byCompany.set(s.otherCompanyId, {
      companyId: s.otherCompanyId,
      tier: s.tier ?? null,
      name: s.otherCompany.name,
      joined: s.otherCompany.claimedAt != null,
      agreement: false,
      signedAt: null,
      contacts: [],
      invitedAt: null,
      where: '',
    })
  }

  // ── What each firm owes on this client's own orders ────────────────
  //
  // Read through `lib/document-requirements` — the one door — rather than
  // from a list here. A client that writes "certificate of good standing"
  // on every purchase order sees which of its suppliers cannot be shown
  // to hold one, on the register, before somebody starts. `owes` names
  // only what this system could actually answer; `owesUnknown` carries
  // the count of items nothing here can evidence, so the gap is visible
  // rather than reported as compliance.
  const owing = await suppliersOwing(
    companyId,
    [...byCompany.values()].map((r) => ({ companyId: r.companyId, agreementSigned: r.signedAt != null })),
    now
  )

  // ── What else the list reads of each firm (walk, 2026-11-15) ───────
  //
  // The firm's own contacts at each supplier, where Contacts reads them,
  // so the two pages give one answer. The work done with each (a
  // submission, an order), so a firm only pasted reads as none yet. And
  // the domain each is known by, so two suppliers of one name are told
  // apart the way Companies tells them apart.
  const ids = [...byCompany.keys()]
  const [ownContacts, submitted, ordered, records] = await Promise.all([
    prisma.companyContact.findMany({
      where: { companyId, atCompanyId: { in: ids } },
      select: { atCompanyId: true, name: true, email: true },
      orderBy: { name: 'asc' },
    }),
    prisma.submission.groupBy({ by: ['fromCompanyId'], where: { toCompanyId: companyId, fromCompanyId: { in: ids } }, _max: { submittedAt: true } }),
    prisma.workOrder.groupBy({
      by: ['issuedToId'],
      where: { issuedById: companyId, issuedToId: { in: ids }, status: { notIn: ['DRAFT', 'CANCELLED'] }, startDate: { lte: now } },
      _max: { startDate: true },
    }),
    prisma.company.findMany({ where: { id: { in: ids } }, select: { id: true, domain: true, website: true, claimedAt: true, listedById: true } }),
  ])
  for (const c of ownContacts) {
    const row = byCompany.get(c.atCompanyId)
    if (!row) continue
    const email = c.email?.toLowerCase() ?? null
    // The invitation and the contact are one person: the card names her
    // by the contact's name where the invitation carried none (walk,
    // 2026-11-15: a contact shown by her address alone).
    const same = email ? row.contacts.find((x: any) => x.email?.toLowerCase() === email) : null
    if (same) {
      if (!same.name && c.name) same.name = c.name
      continue
    }
    row.contacts.push({ email, name: c.name, state: 'CONTACT' })
  }
  const lastSubmitted = new Map(submitted.map((s) => [s.fromCompanyId, s._max.submittedAt]))
  const lastOrdered = new Map(ordered.map((o) => [o.issuedToId, o._max.startDate]))
  const noted = await ownDomainsFor(companyId, records)
  const domainOf = new Map(records.map((c) => [c.id, c.domain ?? noted.get(c.id)?.domain ?? null]))
  const told = namesTold([...byCompany.values()].map((r) => ({ companyId: r.companyId, name: r.name, domain: domainOf.get(r.companyId) ?? null })))

  const rows = [...byCompany.values()].map((r) => ({
    ...r,
    domain: domainOf.get(r.companyId) ?? null,
    // The name with its domain beside it where another supplier shares it.
    shownAs: told.get(r.companyId) ?? r.name,
    owes: (owing.get(r.companyId)?.owed ?? []).map((o) => o.label),
    owesUnknown: (owing.get(r.companyId)?.unanswerable ?? []).length,
    onSiteCount: onSiteCount.get(r.companyId) ?? 0,
    onSite: (onSiteCount.get(r.companyId) ?? 0) > 0,
    // A firm with people on site is engaged today, whatever day they
    // started. An invitation is not an engagement: a firm with no
    // submission, order or placement reads null, none yet.
    lastEngagement: lastEngagementOf(
      onSiteCount.get(r.companyId) ?? 0,
      [lastDealt.get(r.companyId), lastSubmitted.get(r.companyId), lastOrdered.get(r.companyId)],
      now,
    ),
    favorite: starred.has(r.companyId),
    blocked: blockedBy.has(r.companyId),
    blockedReason: blockedBy.get(r.companyId) ?? null,
    location: placeOf.get(r.companyId) ?? null,
    // Never "Invited" as a letter that went where no email can leave
    // (`mailLeaves`; walk, 2026-11-15).
    where: supplierStandingSays({ joined: r.joined, invited: !!r.invitedAt, mailCanLeave: mailLeaves() }),
  }))

  const joined = rows.filter((r) => r.joined).length

  return NextResponse.json({
    data: {
      suppliers: rows,
      summary:
        rows.length === 0
          ? 'No suppliers yet. Paste the list you already email.'
          : `${rows.length} ${rows.length === 1 ? 'supplier' : 'suppliers'}, ${joined} signed in.`,
    },
  })
}

/**
 * POST — list them, and invite the ones who are new.
 *
 * Idempotent on the address. A client who pastes the same list twice has
 * twelve suppliers, not twenty-four, and nobody is emailed again.
 */
export async function POST(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  // The desk this write is made from (`actingDesk`): under a seat, the
  // client's book and the seat's role, never the office's own; else the
  // caller's own. Book and permissions from one answer, never apart.
  const desk = await actingDesk(caller)
  const deskPermissions = desk?.permissions ?? caller.permissions

  const notStaff = staffOnly(caller, 'Suppliers')
  if (notStaff) return notStaff

  // Adding firms to the panel is the panel desk's (ADDS_SUPPLIERS in
  // lib/supplier-list); everybody else recommends one through the
  // supplier workflow. No AccessLog: this writes firms, not people.
  if (!hasPermission(deskPermissions, 'vendors.manage')) {
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: CANNOT_ADD_SUPPLIER } }, { status: 403 })
  }

  const companyId = desk!.companyId
  const body = await request.json().catch(() => ({}))

  // The rows after somebody has read them on screen and corrected them
  // (`POST /api/suppliers/read` makes the preview). A raw paste is never
  // saved from here: a name read out of a domain is a guess, and a guess is
  // saved only after the person has seen it (2026-11-15).
  if (!Array.isArray(body?.rows)) {
    return NextResponse.json({ error: { code: 'READ_IT_FIRST', message: READ_IT_FIRST_SAYS } }, { status: 422 })
  }
  const rows: SupplierRow[] = body.rows

  const usable = rows.filter((r) => r && typeof r.email === 'string' && r.email.includes('@'))
  if (usable.length === 0) {
    return NextResponse.json(
      {
        error: {
          code: 'NOTHING_TO_ADD',
          message:
            'Nothing in that had both an address and a company. Say which firm each personal address belongs to.',
        },
      },
      { status: 422 }
    )
  }

  const made: any[] = []
  // For the one Activity log row this paste writes.
  let contactsAdded = 0
  let invitationsMade = 0
  let emailed = 0
  // A refused row. `companyId` only where the company is the caller's own
  // record; a firm on Etyme that does not work with the caller is said by
  // what the caller typed (`askToLink`), never by its id or stored name.
  const refused: {
    companyId?: string
    name: string
    email: string
    says: string
    code: 'NOT_CLASSIFIED' | 'ALREADY_ON_ETYME' | 'OWN_COMPANY' | 'NEEDS_A_NAME' | 'END_CLIENT_ONLY'
    /** A company on the paster's own Companies list, which the page opens by id. */
    onYourList?: boolean
    askToLink?: { name: string; domain: string | null }
  }[] = []

  for (const row of usable) {
    // The name the person saw on the preview, never one made here.
    const name = pastedName(row)
    if (!name) {
      refused.push({ name: '', email: row.email, says: NEEDS_A_NAME_SAYS(row.email), code: 'NEEDS_A_NAME' })
      continue
    }
    // The domain this supplier is known by on the caller's own list.
    const knownBy = supplierDomain(row.domain, row.email)

    // ── Which company this is, in three steps ───────────────────────
    //
    // 1. The real firm, already here under its own name and having
    //    proved the domain. Attach to it — a second copy of Tecwyn is
    //    worse than no Tecwyn: two scorecards, two histories, and a
    //    consultant who is a duplicate of themselves.
    //
    // 2. A shell this same client already listed for that domain. Two
    //    contacts at one firm is one supplier, not two.
    //
    // 3. Otherwise a new shell — and it gets no `domain` at all. That
    //    column is globally unique and a pasted address proves nothing:
    //    a client typing "tecwyn.example" must not be able to take the
    //    domain from the real Tecwyn, be handed it, or collide with a
    //    stranger's sandbox. The domain is recorded on the invitation
    //    and moves onto the company when somebody signs in and claims it.
    //    The caller's own note of it (`website`, by `keepNote`) is kept
    //    too, so its row on Companies shows the domain; a note is never
    //    a claim.
    const claimed = row.domain
      ? await prisma.company.findFirst({
          where: {
            domain: row.domain,
            claimedAt: { not: null },
            isDemo: caller.company!.isDemo,
          },
          select: { id: true, name: true, claimedAt: true, kind: true },
        })
      : null

    const listedBefore =
      claimed || !row.domain
        ? null
        : await prisma.supplierInvite.findFirst({
            where: { byId: companyId, domain: row.domain },
            select: { company: { select: { id: true, name: true, claimedAt: true, kind: true } } },
          })

    // 2b. A company this client already recorded on its Companies list,
    //     nobody having claimed it, read by the rule every door onto that
    //     list reads (`twinFor`, 2026-11-15): the same domain is the same
    //     company whatever the name; two domains are two companies even
    //     under one name; with no domain on either side the name decides.
    //     Only the caller's own records are read, never a firm on Etyme.
    const onOwnList =
      claimed || listedBefore?.company ? null : await twinFor(companyId, { name, domain: knownBy })
    const recordedByName = onOwnList?.twin ?? null
    // Another record of the same name on another domain, or with none: a
    // new record is made, and the reply says the two share a name.
    const namesake = onOwnList && !onOwnList.twin && onOwnList.namesake ? namesakeSays(onOwnList.namesake) : null

    const existing = claimed ?? listedBefore?.company ?? recordedByName ?? null

    // A firm on Etyme is never tied to the caller from the caller's side
    // alone (review, 2026-11-13). Where the domain or an earlier invite
    // finds a firm that holds its own account and the two do not already
    // work together, nothing is written for this row: no agreement, no
    // register row, no contact, no invitation and no email. The refusal
    // echoes only what was typed, is logged before the reply, and the
    // page offers the ask to link with those same typed facts.
    if (existing && existing.claimedAt != null) {
      if (existing.id === companyId) {
        const says = 'That domain is your own company, so it is not one of your suppliers.'
        await recordRefusal([{ companyId }], {
          actorPersonId: caller.person.id,
          actorCompanyId: companyId,
          action: 'CONTRACT_VIEW',
          reason: `Refused to list the caller's own company as its supplier: ${says}`,
        })
        refused.push({ name, email: row.email, says, code: 'OWN_COMPANY' })
        continue
      }
      if (!(await workTogether(companyId, existing.id))) {
        const says = onEtymeAskToLinkSays('supplier')
        await recordRefusal([{ companyId: existing.id }], {
          actorPersonId: caller.person.id,
          actorCompanyId: companyId,
          action: 'CONTRACT_VIEW',
          reason: `Refused to list ${existing.name} as a supplier from a pasted row, a firm on Etyme that does not work with the caller: ${says}`,
        })
        refused.push({ name, email: row.email, says, code: 'ALREADY_ON_ETYME', askToLink: { name, domain: row.domain ?? null } })
        continue
      }
    }

    // A company nobody has said the kind of is never invited: the claim
    // link would seat somebody at a company with no roles. Nothing is
    // written for this row; the refusal is logged before it is said.
    if (existing) {
      const may = mayInviteRecorded(existing)
      if (!may.ok) {
        await recordRefusal([{ companyId: existing.id }], {
          actorPersonId: caller.person.id,
          actorCompanyId: companyId,
          action: 'CONTRACT_VIEW',
          reason: `Refused to list and invite ${existing.name} as a supplier: ${may.says}`,
        })
        // On the paster's own list (an earlier invitation or its own
        // record): the page links to that one company on Companies.
        refused.push({
          companyId: existing.id, name: existing.name, email: row.email, says: may.says, code: 'NOT_CLASSIFIED',
          onYourList: existing.id !== claimed?.id,
        })
        continue
      }
    }
    // A company this firm marked End client only is never listed as a
    // supplier (D-006, record 147); refused in a sentence, logged first.
    if (existing) {
      const endClientOnly = supplierDirectionRefused(await firmClassOf(companyId, existing.id), existing.name)
      if (endClientOnly) {
        await recordRefusal([{ companyId: existing.id }], {
          actorPersonId: caller.person.id,
          actorCompanyId: companyId,
          action: 'CONTRACT_VIEW',
          reason: `Refused to list ${existing.name} as a supplier: ${endClientOnly}`,
        })
        refused.push({
          companyId: existing.id, name: existing.name, email: row.email, says: endClientOnly, code: 'END_CLIENT_ONLY',
          onYourList: existing.id !== claimed?.id,
        })
        continue
      }
    }

    const supplier =
      existing ??
      (await prisma.company.create({
        data: {
          name,
          slug: await freeSlug(name),
          // Deliberately null. See above.
          domain: null,
          domainVerified: false,
          kind: 'VENDOR',
          currency: 'USD',
          outsideAccess: defaultPostureFor('VENDOR'),
          listedById: companyId,
          isDemo: caller.company!.isDemo,
        },
      }))

    // The domain it was pasted with is kept as this firm's own note on the
    // record it just made (`keepNote`: never the claim column, only an
    // empty box, only an unclaimed record of the caller's own), so its row
    // on Companies shows it.
    if (!existing && knownBy) await keepNote(prisma, { me: companyId, companyId: supplier.id, domain: knownBy })

    // An agreement stub, so the screen does not hold their first
    // submission back for having no relationship on file. Unsigned,
    // which is the honest state of most of this industry between a
    // handshake and a start date, and already a state this model has.
    const already = await prisma.masterAgreement.findFirst({
      where: { vendorId: supplier.id, clientId: companyId },
      select: { id: true },
    })
    if (!already) {
      await prisma.masterAgreement.create({
        data: { vendorId: supplier.id, clientId: companyId, paymentTerms: 30 },
      })
    }

    // The register row, alongside the agreement stub. Partnership died of
    // exactly this omission — a relationship model no flow ever wrote —
    // so the flow that creates the relationship writes the register.
    await prisma.counterparty.upsert({
      where: {
        companyId_otherCompanyId_relationship: {
          companyId,
          otherCompanyId: supplier.id,
          relationship: 'SUPPLIER',
        },
      },
      update: {},
      create: {
        companyId,
        otherCompanyId: supplier.id,
        relationship: 'SUPPLIER',
        status: 'ACTIVE',
        createdById: caller.person.id,
      },
    })

    // And a contact, where the pasted row named one. The rolodex fills
    // from the flows that already know the people, not from data entry.
    if (row.contactName || row.email) {
      const existing = await prisma.companyContact.findFirst({
        where: { companyId, atCompanyId: supplier.id, email: row.email.toLowerCase() },
        select: { id: true },
      })
      if (!existing) {
        await prisma.companyContact.create({
          data: {
            companyId,
            atCompanyId: supplier.id,
            name: row.contactName ?? row.email.split('@')[0],
            email: row.email.toLowerCase(),
            // A paste says nobody's role, so the neutral one, never a guess.
            kind: PASTED_CONTACT_KIND,
            createdById: caller.person.id,
          },
        })
        contactsAdded++
      }
    }

    const invite = await prisma.supplierInvite.upsert({
      where: { byId_email: { byId: companyId, email: row.email } },
      create: {
        companyId: supplier.id,
        byId: companyId,
        email: row.email,
        contactName: row.contactName ?? null,
        domain: row.domain ?? null,
        line: row.line ?? null,
        token: randomBytes(24).toString('base64url'),
      },
      // Nobody is emailed twice for pasting the same list twice.
      update: {},
    })

    // ── Actually send it ────────────────────────────────────────────
    //
    // The claim link used to be returned in this JSON and go nowhere, so
    // "bring your network" was a feature nobody outside the building
    // ever experienced. The supplier finds out because a role arrived —
    // which only works if something leaves.
    //
    // Sent once, on creation. Re-pasting the same list does not email
    // anybody again, because upsert leaves an existing invite alone and
    // this only fires on a new one.
    const claimUrl = claimLinkFor(invite.token)

    let delivery = { state: 'PENDING' as string, note: 'Not attempted' }

    if (invite.sentAt.getTime() > Date.now() - 5000) {
      invitationsMade++
      const waiting = await prisma.requirementInvitation.findMany({
        where: { toCompanyId: supplier.id, status: { in: ['SENT', 'ACCEPTED'] } },
        select: { requirement: { select: { title: true } } },
        take: 5,
      })

      const letter = inviteLetter({
        supplierName: supplier.name,
        contactName: row.contactName ?? null,
        clientName: desk!.companyName,
        rolesWaiting: waiting.length,
        firstRole: waiting[0]?.requirement.title ?? null,
        claimUrl,
      })

      const out = await attemptDelivery(
        // Email, not Teams. A firm that has never heard of us has no
        // webhook here, and would not want one before they have decided
        // whether to answer at all.
        routeFor({ isConsultant: false, email: row.email, teamsWebhookUrl: null }),
        row.email,
        letter.subject,
        letter.body,
        configuredSenders(),
        new Date(),
        null,
        { companyId, mail: { template: 'supplier-invitation', recordType: 'Company', recordId: supplier.id, actorPersonId: caller.person.id } },
      )
      delivery = { state: out.state, note: out.note }
      if (out.state === 'SENT') emailed++
    }

    made.push({
      companyId: supplier.id,
      name: supplier.name,
      email: row.email,
      alreadyHere: existing != null && existing.claimedAt != null,
      ...(namesake ? { says: namesake } : {}),
      // The link that takes the supplier's account is in the letter to the
      // supplier and nowhere else. It was also handed back here, to the
      // firm that pasted them, which no screen read (found 2026-11-15): a
      // link or token that seats somebody is never returned in a reply.
      state: invite.state,
      // Said out loud. NOT_CONFIGURED is a true answer and it points at
      // the fix; pretending it was sent is the failure worth avoiding.
      delivery,
    })
  }

  const firms = new Set(made.map((m) => m.companyId)).size

  // One Activity log row per paste, in words, as Add contact and Add a
  // company write theirs. A person's own act; the invitations it sent
  // cannot be called back, so it is not reversible.
  if (made.length > 0) {
    const log = pasteLogSays({
      by: caller.person.name ?? 'Somebody', suppliers: firms, contacts: contactsAdded,
      invitations: invitationsMade, emailed, mailCanLeave: mailLeaves(),
    })
    await prisma.automationLog.create({
      data: {
        companyId,
        action: 'IMPORT_COMMITTED',
        summary: log.summary,
        reason: log.reason,
        payload: {
          from: 'SUPPLIER_PASTE', byName: caller.person.name, personId: caller.person.id,
          suppliers: firms, contacts: contactsAdded, invitations: invitationsMade, emailed,
          companyIds: [...new Set(made.map((m) => m.companyId))],
        },
        reversible: false,
      },
    })
  }

  if (made.length === 0 && refused.length > 0) {
    return NextResponse.json(
      { error: { code: refused[0].code, message: [...new Set(refused.map((r) => r.says))].join(' '), refused } },
      { status: 409 }
    )
  }

  return NextResponse.json({
    data: {
      added: made,
      refused,
      summary:
        // What happened, never a letter that cannot leave (walk, 2026-11-15).
        pasteAnswerSays({ suppliers: firms, invitations: invitationsMade, emailed, mailCanLeave: mailLeaves() }) +
        [...new Set(made.map((m) => m.says).filter(Boolean))].map((l) => ` ${l}`).join('') +
        (refused.length > 0 ? ` ${[...new Set(refused.map((r) => r.says))].join(' ')}` : ''),
    },
  })
}

/**
 * A slug nobody is using.
 *
 * Numbered on collision, the same as 2017's create_slug. Two firms called
 * Apex Staffing is an ordinary Tuesday.
 */
async function freeSlug(name: string): Promise<string> {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'supplier'

  for (let n = 0; n < 50; n++) {
    const slug = n === 0 ? base : `${base}-${n + 1}`
    const taken = await prisma.company.findUnique({ where: { slug }, select: { id: true } })
    if (!taken) return slug
  }
  return `${base}-${randomBytes(3).toString('hex')}`
}
