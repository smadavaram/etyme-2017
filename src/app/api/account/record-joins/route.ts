import { NextRequest, NextResponse } from 'next/server'
import { getToken } from 'next-auth/jwt'
import { prisma } from '@/lib/db'
import { answerAsk, openAsksFor } from '@/lib/person-fuse'
import { notify } from '@/lib/notify'
import { formatDay } from '@/lib/format-date'
import { reportingErrors } from '@/lib/alerts'

/**
 * GET  /api/account/record-joins: the questions waiting for me
 * POST /api/account/record-joins { askId, yes }: my answer
 *
 * A company said a second record is also this person, and somebody signs
 * in to one of the two. A record somebody signs in to is joined only on
 * that person's own yes (owner, 2026-12-16), so the question is put here,
 * to the signed-in person, and nowhere else.
 *
 * The person is read from the session, never from the request, and a
 * question is answered only by the record it was put to: somebody else's
 * question reads exactly as no question. Before the yes the person is
 * shown the company that asked and the other record's name, and nothing
 * else of it.
 */

async function me(request: NextRequest) {
  const token = await getToken({ req: request })
  return typeof token?.email === 'string'
    ? prisma.person.findUnique({ where: { primaryEmail: token.email }, select: { id: true } })
    : null
}

const signInAgain = () =>
  NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Sign in again to answer this.' } }, { status: 401 })

export const GET = reportingErrors('Record joins', async (request: NextRequest) => {
  const person = await me(request)
  if (!person) return signInAgain()
  const asks = await openAsksFor(prisma, person.id)
  return NextResponse.json({
    data: {
      asks: asks.map((a) => ({ id: a.id, company: a.company, otherName: a.otherName, askedOn: formatDay(a.askedAt) })),
    },
  })
})

export const POST = reportingErrors('Record joins', async (request: NextRequest) => {
  const person = await me(request)
  if (!person) return signInAgain()

  const body = await request.json().catch(() => ({}))
  const askId = typeof body?.askId === 'string' ? body.askId : ''
  // A yes is the word yes, sent as true. Anything else is not a yes.
  if (!askId || typeof body?.yes !== 'boolean') {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'Say yes or no to one question.' } },
      { status: 422 }
    )
  }

  // One transaction: the answer and the join it allows land together, or
  // neither does.
  const answer = await prisma.$transaction(
    (tx) => answerAsk(tx, { askId, personId: person.id, yes: body.yes }),
    { timeout: 120_000, maxWait: 10_000 }
  )
  if (!answer.answered) {
    const status = answer.why === 'NOT_FOUND' ? 404 : 409
    return NextResponse.json({ error: { code: answer.why, message: answer.says } }, { status })
  }

  // Whoever asked hears the answer, in the app, on the page they asked from.
  const { tell } = answer
  void notify({
    personId: tell.askedById,
    companyId: tell.companyId,
    type: 'SYSTEM',
    title: body.yes ? `${tell.personName} said yes to the join` : `${tell.personName} said no to the join`,
    body: answer.joined
      ? 'The two records are now one. It can be split again on the Duplicate check.'
      : body.yes
        ? 'The other record is signed in to as well, so the join waits for its yes too.'
        : 'The two records stay apart. Tenure still counts them as one person until you record them as two.',
    data: { href: '/dashboard/identity' },
  })
  // The other record began to be signed in to after the company asked.
  if (tell.newlyAsked.length) {
    const company = await prisma.company.findUnique({ where: { id: tell.companyId }, select: { name: true } })
    for (const personId of tell.newlyAsked) {
      void notify({
        personId,
        type: 'SYSTEM',
        title: 'Is a second record also you?',
        body: `${company?.name ?? 'A company'} says it holds a second record that is also you. Say yes or no on your account page.`,
        data: { href: '/dashboard/settings/password' },
      })
    }
  }

  return NextResponse.json({ data: { joined: answer.joined, signInAgain: answer.signInAgain, says: answer.says } })
})
