import { prisma } from '@/lib/db'
import {
  buildPortfolio, pageIsLive, ownPage, startingPage,
  type Portfolio, type PortfolioInput, type Engagement, type Visibility,
  type WorkingLife, type PageVerdict,
} from '@/lib/consultant-portfolio'

/**
 * Loading a consultant's own page.
 *
 * The three rules from consultant-portfolio.ts, enforced here where the
 * data actually comes from:
 *
 *   Off until they turn it on. Visibility starts INTERNAL on every
 *   profile, so a page cannot appear by accident.
 *
 *   What they did, never who for. A client agreed to nothing, so their
 *   name never leaves this function — the sector does instead.
 *
 *   Theirs, not the agency's. Nothing here filters by which company
 *   currently represents them, so leaving one changes nothing.
 */

/**
 * A client's industry, without naming them.
 *
 * Guessed from the kind of company plus what the work was, because there is
 * no industry column. Where it cannot be worked out, nothing is said —
 * which is better than a wrong sector on somebody's portfolio.
 */
export function sectorOf(clientName: string | null, kind: string | null): string | null {
  if (!clientName) return null
  // A company nobody has said the kind of (2026-11-13) has no sector to
  // guess, and "Enterprise" would be a guess.
  if (kind === 'UNCLASSIFIED') return null
  // Deliberately coarse. Anything more specific starts identifying the
  // client, which is the thing this exists to avoid.
  if (kind === 'MSP') return 'Managed program'
  if (kind === 'GSI') return 'Systems integrator'
  if (kind === 'VENDOR') return 'Staffing firm'
  // A client's real industry is not recorded, and "Enterprise" read as a
  // sector label (UI 213, round 4 audit item 13): say nothing instead.
  return null
}

/**
 * Checks named as what they say, never as the document behind them.
 *
 * "Right to work" is a fact about a person. The I-9 that proves it is
 * their private paperwork and never appears on a public page.
 */
const READABLE: Record<string, string> = {
  I9_EVERIFY: 'Right to work',
  BACKGROUND_CHECK: 'Background check',
  DRUG_SCREENING: 'Drug screening',
  EDUCATION_EVALUATION: 'Credentials evaluated',
  REFERENCE_CHECK: 'References',
}

export async function portfolioOf(slug: string): Promise<Portfolio | null> {
  const now = new Date()

  const profile = await prisma.consultantProfile.findFirst({
    where: { slug },
    select: {
      slug: true, pageLiveAt: true,
      headline: true, skills: true, location: true, visibility: true,
      availableFrom: true, bioHeadline: true, bioIntro: true,
      person: {
        select: {
          id: true, name: true,
          sellContracts: {
            // Work that happened. A draft or a cancelled contract is not
            // an engagement, and counting one would put years on somebody's
            // page they never worked.
            where: { state: { in: ['IN_PROGRESS', 'PAUSED', 'ENDED'] } },
            orderBy: { startDate: 'desc' },
            take: 20,
            select: {
              startDate: true, endDate: true,
              requirement: { select: { title: true, skills: true } },
              workLocation: { select: { city: true, state: true } },
              clientCompany: { select: { name: true, kind: true } },
              endClientCompany: { select: { name: true, kind: true } },
            },
          },
          enrollments: {
            where: { completedAt: { not: null } },
            orderBy: { completedAt: 'desc' },
            take: 10,
            select: { completedAt: true, course: { select: { title: true } } },
          },
          verifications: {
            where: {
              status: { in: ['CLEAR', 'CONDITIONAL'] },
              OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
            },
            select: { type: true },
          },
        },
      },
    },
  })

  if (!profile) return null

  // Off until they turn it on. A page nobody chose is a page nobody meant
  // to publish.
  if (!pageIsLive(profile)) return null

  const engagements: Engagement[] = profile.person.sellContracts.map((c) => ({
    role: c.requirement?.title ?? profile.headline ?? 'Contract engagement',
    skills: c.requirement?.skills ?? [],
    startedAt: c.startDate,
    endedAt: c.endDate,
    // The client's name never leaves this function.
    sector: sectorOf(
      c.endClientCompany?.name ?? c.clientCompany?.name ?? null,
      c.endClientCompany?.kind ?? c.clientCompany?.kind ?? null
    ),
    location: c.workLocation
      ? [c.workLocation.city, c.workLocation.state].filter(Boolean).join(', ')
      : null,
  }))

  const built = buildPortfolio(
    {
      name: profile.person.name,
      headline: profile.bioHeadline ?? profile.headline,
      skills: profile.skills,
      location: profile.location,
      visibility: profile.visibility as Visibility,
      availableFrom: profile.availableFrom,
      engagements,
      completedTraining: profile.person.enrollments.map((e) => ({
        title: e.course.title,
        completedAt: e.completedAt!,
      })),
      // Named as checks that passed, never the documents themselves.
      verified: [...new Set(
        profile.person.verifications.map((v) => READABLE[v.type]).filter(Boolean)
      )],
    },
    now
  )

  // Their own words win over anything written for them.
  return profile.bioIntro ? { ...built, intro: profile.bioIntro } : built
}

/**
 * Where an old address now points.
 *
 * An address they used before is never given to anybody else and never
 * simply stops working — a portfolio link on a CV from two years ago has
 * to land somewhere. It lands on them.
 */
export async function movedTo(slug: string): Promise<string | null> {
  const profile = await prisma.consultantProfile.findFirst({
    where: { previousSlugs: { has: slug } },
    select: { slug: true, pageLiveAt: true },
  })
  if (!profile?.slug) return null
  // A page that has since been turned off should not be findable through
  // an old address either.
  if (!pageIsLive(profile)) return null
  return profile.slug
}

/**
 * Whether an address is spoken for.
 *
 * Counts addresses in use and addresses that were once in use, because
 * neither is ever handed to somebody else.
 */
export async function addressTaken(value: string, exceptProfileId?: string): Promise<boolean> {
  const found = await prisma.consultantProfile.findFirst({
    where: {
      OR: [{ slug: value }, { previousSlugs: { has: value } }],
      ...(exceptProfileId ? { NOT: { id: exceptProfileId } } : {}),
    },
    select: { id: true },
  })
  return found !== null
}

/** A first suggestion, from their name. Theirs to change. */
export function suggestAddress(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '')
}

/**
 * The address offered to somebody who has none yet: her name, or her name
 * with the first free number after it. Found by the learner-flow walk
 * (2026-12-07): a second person with the same name was offered an address
 * that Claim then refused as spoken for.
 */
export async function suggestFreeAddress(name: string, exceptProfileId?: string): Promise<string> {
  const base = suggestAddress(name) || 'me'
  if (!(await addressTaken(base, exceptProfileId))) return base
  for (let n = 2; n < 100; n++) {
    const next = `${base.slice(0, 36)}-${n}`
    if (!(await addressTaken(next, exceptProfileId))) return next
  }
  return base
}

/**
 * Everything their words could honestly be written from.
 *
 * Loaded by person rather than by address, because this runs before they
 * have an address — the words come first, the page comes after.
 *
 * **Read off the person, not off the profile.** It used to start from
 * `consultantProfile.findFirst` and return null when there was none, so
 * somebody a firm employs rather than markets — who has placements,
 * signed weeks and finished courses on the record — had nothing to build
 * a page from. The profile row now supplies only what a person typed
 * into it; every fact comes from the work, which is where the facts
 * were all along.
 *
 * Note what is not in here: no client names, no rates, no documents. What
 * gets sent to a model to be written up is the same thing a stranger would
 * be allowed to read.
 */
export async function factsFor(personId: string): Promise<PortfolioInput | null> {
  const now = new Date()

  const person = await prisma.person.findUnique({
    where: { id: personId },
    select: {
      name: true,
      consultant: {
        select: {
          headline: true, skills: true, location: true,
          visibility: true, availableFrom: true,
        },
      },
      sellContracts: {
        where: { state: { in: ['IN_PROGRESS', 'PAUSED', 'ENDED'] } },
        orderBy: { startDate: 'desc' },
        take: 20,
        select: {
          startDate: true, endDate: true,
          requirement: { select: { title: true, skills: true } },
          workLocation: { select: { city: true, state: true } },
          clientCompany: { select: { name: true, kind: true } },
          endClientCompany: { select: { name: true, kind: true } },
        },
      },
      enrollments: {
        where: { completedAt: { not: null } },
        orderBy: { completedAt: 'desc' },
        take: 10,
        select: { completedAt: true, course: { select: { title: true } } },
      },
      verifications: {
        where: {
          status: { in: ['CLEAR', 'CONDITIONAL'] },
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        select: { type: true },
      },
    },
  })
  if (!person) return null

  const profile = person.consultant

  return {
    name: person.name,
    headline: profile?.headline ?? null,
    skills: profile?.skills ?? [],
    location: profile?.location ?? null,
    // The private setting, for anybody who has not got a row yet. Nothing
    // about somebody becomes visible by the act of reading their facts.
    visibility: (profile?.visibility as Visibility | undefined) ?? 'INTERNAL',
    availableFrom: profile?.availableFrom ?? null,
    engagements: person.sellContracts.map((c) => ({
      role: c.requirement?.title ?? profile?.headline ?? 'Contract engagement',
      skills: c.requirement?.skills ?? [],
      startedAt: c.startDate,
      endedAt: c.endDate,
      sector: sectorOf(
        c.endClientCompany?.name ?? c.clientCompany?.name ?? null,
        c.endClientCompany?.kind ?? c.clientCompany?.kind ?? null
      ),
      location: c.workLocation
        ? [c.workLocation.city, c.workLocation.state].filter(Boolean).join(', ')
        : null,
    })),
    completedTraining: person.enrollments.map((e) => ({
      title: e.course.title,
      completedAt: e.completedAt!,
    })),
    verified: [...new Set(
      person.verifications.map((v) => READABLE[v.type]).filter(Boolean)
    )],
  }
}

// ── Whose page this is, against the database ──────────────────────────

/**
 * What the system knows about somebody as a person who does the work.
 *
 * Every count here comes from a flow that already happened — a listing
 * granted, a seat held, a placement, a submission, a contract that pays
 * them. None of it is typed in, and none of it is a company saying so
 * about somebody.
 */
export async function workingLifeOf(personId: string): Promise<WorkingLife> {
  const person = await prisma.person.findUnique({
    where: { id: personId },
    select: {
      consultant: {
        select: {
          id: true,
          listings: {
            // Asking is not granting: only a yes is somebody marketing them.
            where: { revokedAt: null, state: 'GRANTED' },
            select: { company: { select: { name: true } } },
          },
        },
      },
      // Live seats only. A revoked context is a firm somebody used to
      // work for, and it should not go on speaking for them.
      contexts: {
        where: { revokedAt: null, type: 'EMPLOYEE' },
        select: { company: { select: { name: true } } },
      },
      _count: {
        select: {
          sellContracts: true,
          submissions: true,
          buyCandidacies: true,
        },
      },
    },
  })

  if (!person) {
    return { benches: [], employers: [], placements: 0, submissions: 0, paidEngagements: 0, hasProfile: false }
  }

  return {
    benches: [...new Set(person.consultant?.listings.map((l) => l.company.name) ?? [])],
    // A context can hang off no company at all — a person invited before
    // their firm exists — and a nameless employer is no answer to "who
    // has you", so it is dropped rather than shown as a blank.
    employers: [...new Set(person.contexts.flatMap((c) => (c.company ? [c.company.name] : [])))],
    placements: person._count.sellContracts,
    submissions: person._count.submissions,
    paidEngagements: person._count.buyCandidacies,
    hasProfile: person.consultant !== null,
  }
}

/** Their standing, and whether this page is theirs at all. */
export async function ownPageFor(personId: string): Promise<PageVerdict> {
  return ownPage(await workingLifeOf(personId))
}

/**
 * The profile row, made on their own first edit if it is not there yet.
 *
 * **Created by the person and by nobody else.** A row could have been
 * written at placement, which would have been simpler and wrong: Etyme
 * markets nobody, and a record that exists because a firm hired somebody
 * is a record that firm caused. So the first save a person makes on
 * their own page is what brings it into being, and it comes into being
 * private and off (`startingPage`).
 *
 * Returns null where the page is not theirs to have, with the sentence
 * saying why, so the caller refuses in words rather than in a code.
 */
export async function ensureOwnPage(
  personId: string
): Promise<{ id: string } | { refused: PageVerdict }> {
  const existing = await prisma.consultantProfile.findUnique({
    where: { personId },
    select: { id: true },
  })
  if (existing) return existing

  const verdict = await ownPageFor(personId)
  if (!verdict.ok) return { refused: verdict }

  const made = await prisma.consultantProfile.create({
    data: { personId, ...startingPage() },
    select: { id: true },
  })
  return made
}
