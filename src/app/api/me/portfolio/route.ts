import { NextRequest, NextResponse } from 'next/server'
import { getSessionEmail } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { checkSlug, checkBioEdit, bioModelAvailable, buildPortfolio } from '@/lib/consultant-portfolio'
import { factsFor, addressTaken, suggestFreeAddress, ownPageFor, ensureOwnPage } from '@/lib/portfolio-data'
import { readOwnSkills } from '@/lib/bench-filter'
import { NAICS_LIST, naicsSays, readTermsEdit, termsSavedSays } from '@/lib/naics'
import {
  correctEducation, educationEmptySays, educationShown, readEducationCorrection,
} from '@/lib/consultant-portfolio/education'

/**
 * GET   /api/me/portfolio — their page, and whether it is on
 * PATCH /api/me/portfolio — their address, their words, whether it is on
 *
 * Authenticated by session rather than by company context, deliberately.
 *
 * A consultant's page belongs to them, not to whichever agency currently
 * represents them. Going through getCallerContext would have made it a
 * company resource — editable by a recruiter with the right permission,
 * and lost the day the bench listing is revoked. It is the one thing here
 * that has to survive leaving.
 *
 * ── No profile row is not a refusal ──────────────────────────────────
 *
 * This route used to answer 404 to anybody without a `ConsultantProfile`,
 * telling them one is made when they get themselves listed on an agency's
 * bench — and a profile was only ever created that way. An integrator's own W2, placed
 * and billed through this system and on nobody's bench by design, read
 * that as an instruction to consent to being marketed by a firm that is
 * not his employer. Wrong answer, and wrong advice.
 *
 * So the page is read from the work (`factsFor`), the standing is a
 * sentence (`ownPage`), and the row is made by the person's own first
 * edit — private and off. See lib/consultant-portfolio, "Whose page this
 * is".
 */

async function me() {
  const email = await getSessionEmail()
  if (!email) return null
  return prisma.person.findUnique({
    where: { primaryEmail: email },
    select: { id: true, name: true, consultant: true },
  })
}

const unauthenticated = NextResponse.json(
  { error: { code: 'UNAUTHORIZED', message: 'Not signed in' } },
  { status: 401 }
)

export async function GET(_request: NextRequest) {
  const person = await me()
  if (!person) return unauthenticated

  // Their standing in a sentence, whether or not a row exists. Somebody
  // this page is not for is told what it is for, calmly, rather than
  // handed a red error where their page should be.
  const standing = await ownPageFor(person.id)

  // Every field a row would carry, with nothing in it. A person who has
  // never saved anything has an empty page, not a missing one.
  const p = person.consultant ?? {
    id: null,
    slug: null,
    previousSlugs: [] as string[],
    pageLiveAt: null as Date | null,
    bioHeadline: null as string | null,
    bioIntro: null as string | null,
    bioWrittenBy: null as string | null,
    availableFrom: null as Date | null,
    education: null as unknown,
    searchTerms: [] as string[],
    naicsCodes: [] as string[],
    industriesServed: [] as string[],
  }

  // What a stranger would see. Shown whether the page is on or off,
  // because somebody deciding whether to turn it on has to be able to read
  // it first — publishing to find out what you published is backwards.
  const facts = await factsFor(person.id)
  const preview = facts ? buildPortfolio(facts, new Date()) : null

  return NextResponse.json({
    data: {
      // Whether this page is theirs at all, and why, in words the screen
      // shows as it stands rather than translating.
      yours: standing.ok,
      because: standing.because,
      standing: standing.says,
      address: p.slug,
      url: p.slug ? `/c/${p.slug}` : null,
      // Held forever so an old link never lands on somebody else.
      previousAddresses: p.previousSlugs,
      suggestion: p.slug ? null : await suggestFreeAddress(person.name, p.id ?? undefined),
      on: p.pageLiveAt !== null,
      liveSince: p.pageLiveAt?.toISOString().slice(0, 10) ?? null,
      headline: p.bioHeadline,
      intro: p.bioIntro,
      writtenBy: p.bioIntro === null ? 'NOT_YET' : p.bioWrittenBy ?? 'PERSON',
      availableFrom: p.availableFrom?.toISOString().slice(0, 10) ?? null,
      // What their résumé says about their education, each line with the
      // line it was read from, and theirs to correct. Never a verdict.
      education: educationShown(p.education, 'PERSON'),
      educationNote: educationEmptySays(educationShown(p.education, 'PERSON'), 'PERSON'),
      // Decision 212: her own search terms, codes (with their titles) and industries.
      searchTerms: p.searchTerms,
      naicsCodes: p.naicsCodes.map((code) => ({ code, says: naicsSays(code) ?? code })),
      industriesServed: p.industriesServed,
      naicsList: NAICS_LIST,
      // Their own words win over anything written for them, here exactly
      // as they do on the page itself.
      preview: preview && {
        ...preview,
        headline: p.bioHeadline ?? preview.headline,
        intro: p.bioIntro ?? preview.intro,
      },
      modelAvailable: bioModelAvailable(),
      note: !standing.ok
        ? standing.says
        : p.pageLiveAt === null
        ? 'Your page is off. Nothing is public until you turn it on.'
        : 'Your page is on. The numbers on it are read live from your work — only the words are stored.',
    },
  })
}

/**
 * PATCH — their address, their words, their skills, whether the page is on at all.
 *
 * Everything is optional, so a change of one thing is not a rewrite of
 * everything.
 */
export async function PATCH(request: NextRequest) {
  const person = await me()
  if (!person) return unauthenticated

  // The first save is what brings the page into being, and it comes into
  // being private and off. Nothing a firm does creates one.
  const made = await ensureOwnPage(person.id)
  if ('refused' in made) {
    return NextResponse.json(
      { error: { code: 'NOT_YOUR_PAGE', message: made.refused.says } },
      { status: 403 }
    )
  }

  const p = person.consultant ?? (await prisma.consultantProfile.findUniqueOrThrow({
    where: { id: made.id },
  }))
  const body = await request.json().catch(() => ({}))
  const data: Record<string, unknown> = {}
  const said: string[] = []

  // ── The address ────────────────────────────────────────────────────
  if (typeof body.address === 'string' && body.address.trim()) {
    const verdict = checkSlug(body.address, new Set())
    if (!verdict.ok || !verdict.value) {
      return NextResponse.json(
        { error: { code: 'VALIDATION', message: verdict.reason, field: 'address' } },
        { status: 422 }
      )
    }
    if (verdict.value !== p.slug) {
      if (await addressTaken(verdict.value, p.id)) {
        return NextResponse.json(
          {
            error: {
              code: 'TAKEN',
              message: `${verdict.value} is spoken for. An address is never handed on, so one somebody used before stays theirs.`,
              field: 'address',
            },
          },
          { status: 409 }
        )
      }
      data.slug = verdict.value
      // The old one is kept rather than freed, so a link that has been
      // sitting on a CV for two years still finds them.
      if (p.slug) data.previousSlugs = [...new Set([...p.previousSlugs, p.slug])]
      said.push(`Your page is at /c/${verdict.value}.`)
      if (p.slug) said.push(`/c/${p.slug} still works and always will.`)
    }
  }

  // ── The words ──────────────────────────────────────────────────────
  for (const field of ['headline', 'intro'] as const) {
    if (typeof body[field] !== 'string') continue
    const verdict = checkBioEdit(field, body[field])
    if (!verdict.ok) {
      return NextResponse.json(
        { error: { code: 'VALIDATION', message: verdict.reason, field } },
        { status: 422 }
      )
    }
    data[field === 'headline' ? 'bioHeadline' : 'bioIntro'] = body[field].trim()
    // Marked as theirs, so writing it again asks before replacing it.
    data.bioWrittenBy = 'PERSON'
  }

  // ── Whether it is on ───────────────────────────────────────────────
  if (typeof body.on === 'boolean') {
    if (body.on && !p.slug && !data.slug) {
      return NextResponse.json(
        {
          error: {
            code: 'NO_ADDRESS',
            message: 'Pick an address first — there is nowhere for the page to be yet.',
          },
        },
        { status: 422 }
      )
    }
    // Its own switch, not the profile's visibility. That field is the
    // agency's — it decides whether they may show somebody to clients
    // inside the platform — and being on a bench is not agreeing to be
    // named on the open internet.
    data.pageLiveAt = body.on ? new Date() : null
    said.push(body.on ? 'Your page is live.' : 'Your page is off. It answers to nobody now.')
  }

  // ── Their skills ───────────────────────────────────────────────────
  // Said by the person, the way they say their headline (`readOwnSkills`).
  // This is how an integrator's own employee between projects reaches
  // matching: nobody lists an employee, so nobody else types them.
  const skills = readOwnSkills(body.skills)
  if (skills && !skills.ok) {
    return NextResponse.json({ error: { code: 'VALIDATION', message: skills.says, field: 'skills' } }, { status: 422 })
  }
  if (skills?.ok) {
    data.skills = skills.skills
    said.push(skills.skills.length ? `Your skills read: ${skills.skills.join(', ')}.` : 'Your skills are cleared.')
  }

  // ── Their search terms, NAICS codes and industries served ──────────
  // Decision 212: her own words, kept apart from any firm's. Saving a
  // code here is her confirming it; a code off the list is refused.
  const terms = readTermsEdit(body)
  if (!terms.ok) {
    return NextResponse.json({ error: { code: 'VALIDATION', message: terms.says, field: terms.field } }, { status: 422 })
  }
  Object.assign(data, terms.data)
  said.push(...termsSavedSays(terms.data))

  // ── Their education ────────────────────────────────────────────────
  // The person corrects a line the résumé got wrong, or adds one it
  // missed, in a sentence kept as the quote (source PERSON). Only here,
  // on their own session: a firm's route has no door to these lines.
  if (body.education !== undefined) {
    const read = readEducationCorrection(body.education)
    if (!read.ok) {
      return NextResponse.json({ error: { code: 'VALIDATION', message: read.says, field: read.field } }, { status: 422 })
    }
    const done = correctEducation(p.education, read.correction, new Date())
    if (!done.ok) {
      return NextResponse.json({ error: { code: 'VALIDATION', message: done.says, field: done.field } }, { status: 422 })
    }
    data.education = done.education
    said.push(done.says)
  }

  if (typeof body.availableFrom === 'string') {
    const d = new Date(body.availableFrom)
    if (Number.isNaN(d.getTime())) {
      return NextResponse.json(
        { error: { code: 'VALIDATION', message: 'That is not a date.', field: 'availableFrom' } },
        { status: 422 }
      )
    }
    data.availableFrom = d
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'Nothing to change' } },
      { status: 422 }
    )
  }

  const updated = await prisma.consultantProfile.update({
    where: { id: made.id },
    data,
    select: { slug: true, pageLiveAt: true, bioHeadline: true, bioIntro: true, previousSlugs: true },
  })

  return NextResponse.json({
    data: {
      address: updated.slug,
      url: updated.slug ? `/c/${updated.slug}` : null,
      previousAddresses: updated.previousSlugs,
      on: updated.pageLiveAt !== null,
      headline: updated.bioHeadline,
      intro: updated.bioIntro,
      message: said.join(' ') || 'Saved.',
    },
  })
}
