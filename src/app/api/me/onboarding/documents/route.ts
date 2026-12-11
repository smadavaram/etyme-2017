import { NextRequest, NextResponse } from 'next/server'
import { reportingErrors } from '@/lib/alerts'
import { getSessionEmail } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import {
  consentBody, consentOf, docBadges, maySubmitSection1, section1Body,
} from '@/lib/candidate-onboarding/her-documents'

/**
 * GET  /api/me/onboarding/documents — her I-9 Section 1 and background consent, as badges
 * POST /api/me/onboarding/documents — { kind: 'I9_SECTION1', ...fields } or { kind: 'BGC_CONSENT', signature, consent }
 *
 * Decision 211 onboarding. Her own session only: no firm completes her
 * Section 1 or consents for her. Section 1 sets `section1CompletedAt` on her
 * I-9 row, which the 207/209 start gate reads. Consent is written into the
 * background-check row's `result.consent`; it is never a verdict, and the
 * row's status, provider and HR decision are left alone.
 */

async function me() {
  const email = await getSessionEmail()
  if (!email) return null
  return prisma.person.findUnique({ where: { primaryEmail: email }, select: { id: true, name: true } })
}

const unauthenticated = () =>
  NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Sign in to send your own documents.' } }, { status: 401 })
const refuse = (field: string, message: string, status = 422) =>
  NextResponse.json({ error: { code: 'VALIDATION', message, field } }, { status })

async function read(personId: string) {
  const [i9, bgc] = await Promise.all([
    prisma.verification.findFirst({
      where: { personId, type: 'I9_EVERIFY', section1CompletedAt: { not: null } },
      orderBy: { section1CompletedAt: 'desc' }, select: { section1CompletedAt: true },
    }),
    prisma.verification.findMany({ where: { personId, type: 'BACKGROUND_CHECK' }, orderBy: { createdAt: 'desc' }, select: { result: true } }),
  ])
  const consent = consentOf(bgc)
  const f = { section1CompletedAt: i9?.section1CompletedAt ?? null, consentAt: consent?.at ?? null }
  const b = docBadges(f)
  return {
    i9: { done: !!f.section1CompletedAt, on: f.section1CompletedAt?.toISOString().slice(0, 10) ?? null, badge: b.i9.label },
    consent: { done: !!f.consentAt, on: f.consentAt?.toISOString().slice(0, 10) ?? null, badge: b.consent.label },
  }
}

export const GET = reportingErrors('me/onboarding/documents GET', async (_request: NextRequest) => {
  const person = await me()
  if (!person) return unauthenticated()
  return NextResponse.json({ data: await read(person.id) })
})

export const POST = reportingErrors('me/onboarding/documents POST', async (request: NextRequest) => {
  const person = await me()
  if (!person) return unauthenticated()
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const now = new Date()

  if (body?.kind === 'I9_SECTION1') {
    const parsed = section1Body(body, now.toISOString().slice(0, 10))
    if (!parsed.ok) return refuse(parsed.field, parsed.says)
    const open = await prisma.verification.findFirst({
      where: { personId: person.id, type: 'I9_EVERIFY', status: { in: ['PENDING', 'IN_PROGRESS'] } },
      orderBy: { createdAt: 'desc' }, select: { id: true, section2CompletedAt: true, result: true },
    })
    const may = maySubmitSection1(open)
    if (!may.ok) return refuse('signature', may.says, 409)
    const result = { ...((open?.result as object | null) ?? {}), section1: { ...parsed.data, submittedAt: now.toISOString() } }
    if (open) {
      await prisma.verification.update({ where: { id: open.id }, data: { section1CompletedAt: now, result: result as any } })
    } else {
      await prisma.verification.create({
        data: { personId: person.id, type: 'I9_EVERIFY', status: 'PENDING', section1CompletedAt: now, result: result as any, uploadedById: person.id },
      })
    }
    return NextResponse.json({ data: { ...(await read(person.id)), message: 'I-9 Section 1 is submitted. Your employer completes Section 2.' } })
  }

  if (body?.kind === 'BGC_CONSENT') {
    const parsed = consentBody(body, person.name)
    if (!parsed.ok) return refuse(parsed.field, parsed.says)
    const consent = { signedName: parsed.signedName, at: now.toISOString() }
    const open = await prisma.verification.findFirst({
      where: { personId: person.id, type: 'BACKGROUND_CHECK', status: { in: ['PENDING', 'IN_PROGRESS'] } },
      orderBy: { createdAt: 'desc' }, select: { id: true, result: true },
    })
    if (open) {
      await prisma.verification.update({ where: { id: open.id }, data: { result: { ...((open.result as object | null) ?? {}), consent } as any } })
    } else {
      await prisma.verification.create({
        data: { personId: person.id, type: 'BACKGROUND_CHECK', status: 'PENDING', result: { consent }, uploadedById: person.id },
      })
    }
    return NextResponse.json({ data: { ...(await read(person.id)), message: 'Your consent to a background check is recorded.' } })
  }

  return refuse('kind', 'Say which document you are sending: I-9 Section 1 or background-check consent.')
})
