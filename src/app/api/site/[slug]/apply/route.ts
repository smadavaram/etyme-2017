import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { reportError } from '@/lib/alerts'
import { notify } from '@/lib/notify'
import { writePageAsk } from '@/lib/page-asks'
import { publicSite } from '@/lib/public-site'
import { looksScripted, normalEmail, tidy } from '@/lib/public-site/leads'
import { joinLetterLead, joinProblems, tooManyAsks, TOO_MANY_SAYS } from '@/lib/public-site/join-bench'
import { applyReply, BOARD_COPY } from '@/lib/public-site/board'
import { mailLeaves } from '@/lib/notify/mail-leaves'
import { askOntoBench } from '@/lib/consultant-portfolio/bench-ask'
import { readApply } from '@/lib/public-site/apply-body'

/**
 * POST /api/site/:slug/apply
 *   { requirementId, name, email, consent: true,
 *     availableFrom?, expectedRate?, rateCurrency?, yearsTotal?, yearsRelevant?, workType? }
 *
 * Apply, from a job on a staffing firm's public board (record 157).
 *
 * Two things are written, and nothing more:
 * 1. The application, one `PageAsk` at the firm with the job and the
 *    moment she ticked her own yes to the firm keeping her name and email
 *    for it. The firm finds it under Questions, beside the Ask box's.
 * 2. The bench's own ask (`askOntoBench`, the Join the bench door): her
 *    yes to being put forward anywhere is given only from the letter's
 *    link, because anybody can type any address into a box. Until then
 *    her listing is INVITED, and nothing can be submitted (record 151).
 *
 * What she may add (legacy parity B8): the day she can start, the hourly
 * rate she expects, her years of experience and her work type. Each is
 * optional, read by `readApply`, and kept on the application as her own
 * statement for the firm's seats that put candidates forward. A wrong one
 * is refused in a sentence and nothing is written.
 *
 * One reply for every path, so a stranger learns nothing about an address.
 * Only a job the page shows today can be applied to.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const str = (k: string) => (typeof body[k] === 'string' ? (body[k] as string) : '')

  const script = looksScripted({
    honeypot: str('company_website') || null,
    filledInMs: typeof body.filledInMs === 'number' ? body.filledInMs : null,
  })
  if (script.scripted) {
    return NextResponse.json({ error: { code: 'SCRIPTED', message: script.says } }, { status: 422 })
  }

  const wrong = joinProblems({ name: str('name'), email: str('email') }, mailLeaves())
  if (wrong.length > 0) {
    return NextResponse.json({ error: { code: 'VALIDATION', message: wrong[0].says, field: wrong[0].field } }, { status: 422 })
  }
  if (body.consent !== true) {
    return NextResponse.json({ error: { code: 'VALIDATION', message: BOARD_COPY.consentMissing, field: 'consent' } }, { status: 422 })
  }

  // The answers the form sends beside them: availableFrom, expectedRate, rateCurrency, yearsTotal, yearsRelevant, workType.
  const more = readApply({
    availableFrom: body.availableFrom, expectedRate: body.expectedRate, rateCurrency: body.rateCurrency,
    yearsTotal: body.yearsTotal, yearsRelevant: body.yearsRelevant, workType: body.workType,
  })
  if (!more.ok) {
    return NextResponse.json({ error: { code: 'VALIDATION', message: more.says, field: more.field } }, { status: 422 })
  }

  const site = await publicSite(slug)
  const job = site?.board.find((j) => j.id === str('requirementId'))
  if (!site || !site.joinBench || !job) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'That job is not on this page now. Ask the firm instead.' } },
      { status: 404 }
    )
  }
  const firm = await prisma.company.findFirst({ where: { slug: site.slug }, select: { id: true, name: true } })
  if (!firm) {
    return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'That job is not on this page now.' } }, { status: 404 })
  }

  const name = tidy(str('name'))!
  const email = normalEmail(str('email'))!
  const reply = () => NextResponse.json({ data: { says: applyReply(firm.name, mailLeaves()) } })

  try {
    const lastHour = await prisma.pageAsk.count({
      where: { companyId: firm.id, requirementId: { not: null }, createdAt: { gte: new Date(Date.now() - 3_600_000) } },
    })
    if (tooManyAsks(lastHour)) {
      return NextResponse.json({ error: { code: 'TOO_MANY', message: TOO_MANY_SAYS } }, { status: 429 })
    }

    // The application is kept first; where it cannot be, nothing else is done.
    const kept = await writePageAsk({
      companyId: firm.id,
      asked: `Applied for ${job.title}`,
      replyTo: email,
      name,
      requirementId: job.id,
      consentAt: new Date(),
      ...more.detail,
    })

    // The seats that put candidates forward are told, as the Ask box tells them.
    const seats = await prisma.context.findMany({
      where: { companyId: firm.id, revokedAt: null, suspendedAt: null, role: { permissions: { hasSome: ['submissions.create', '*'] } } },
      select: { personId: true },
      orderBy: { grantedAt: 'asc' },
      take: 5,
    })
    await Promise.all(
      [...new Set(seats.map((s) => s.personId))].map((personId) =>
        notify({
          personId,
          companyId: firm.id,
          type: 'SYSTEM',
          title: `${name} applied for ${job.title}`,
          body: `From your public page. Reply to ${email}.`,
          data: { pageAskId: kept.id, fromPublicPage: true, href: '/dashboard/page-asks' },
        })
      )
    )

    await askOntoBench({ firm, name, email, by: null, letterLead: joinLetterLead(firm.name) }).catch((err: any) => {
      if (err?.code !== 'P2002') throw err
    })
    return reply()
  } catch (err) {
    reportError('An application from a firm’s public page failed:', err)
    return NextResponse.json({ error: { code: 'INTERNAL', message: 'That did not send. Try again in a minute.' } }, { status: 500 })
  }
}
