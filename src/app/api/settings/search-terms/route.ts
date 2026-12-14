import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { hasPermission, askTheDesk } from '@/lib/permissions'
import { reportingErrors } from '@/lib/alerts'
import { NAICS_LIST, naicsSays, readTermsEdit, termsSavedSays } from '@/lib/naics'

/**
 * GET   /api/settings/search-terms — the words a company is found by
 * PATCH /api/settings/search-terms — change them
 *
 * Decision 212. A company keeps three things apart: the words a buyer
 * would search for, the NAICS codes for the nature of its own work, and
 * the industries it serves. A code never names a client's industry; that
 * is what industries served is for. Saving a code is a person at the
 * company confirming it, and a code off Etyme's list is refused by name.
 *
 * Reading is open to anyone seated at the company, because these are the
 * words it is found by. Changing them takes settings.manage.
 */

async function guard(request: NextRequest, write: boolean) {
  const { caller, error } = await getCallerContext(request)
  if (error) return { caller: null, error }
  if (!caller.company) {
    return {
      caller: null,
      error: NextResponse.json(
        { error: { code: 'NO_COMPANY', message: 'Search terms belong to a company, and you are not signed in at one.' } },
        { status: 403 }
      ),
    }
  }
  if (write && !hasPermission(caller.permissions, 'settings.manage')) {
    return {
      caller: null,
      error: NextResponse.json(
        { error: { code: 'FORBIDDEN', message: askTheDesk({ doing: 'Changing the words your company is found by', needs: 'settings.manage', kind: caller.company?.kind, companyName: caller.company?.name }) } },
        { status: 403 }
      ),
    }
  }
  return { caller, error: null }
}

function shape(c: { searchTerms: string[]; naicsCodes: string[]; industriesServed: string[] }) {
  return {
    searchTerms: c.searchTerms,
    naicsCodes: c.naicsCodes.map((code) => ({ code, says: naicsSays(code) ?? code })),
    industriesServed: c.industriesServed,
  }
}

const TERMS = { searchTerms: true, naicsCodes: true, industriesServed: true } as const

export const GET = reportingErrors('Company search terms', async function get(request: NextRequest) {
  const { caller, error } = await guard(request, false)
  if (error) return error
  const company = await prisma.company.findUnique({ where: { id: caller!.company!.id }, select: TERMS })
  if (!company) {
    return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Your company could not be found.' } }, { status: 404 })
  }
  return NextResponse.json({ data: { ...shape(company), naicsList: NAICS_LIST } })
})

export const PATCH = reportingErrors('Company search terms', async function patch(request: NextRequest) {
  const { caller, error } = await guard(request, true)
  if (error) return error

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: { code: 'VALIDATION', message: 'Send the search terms, NAICS codes or industries served to save.' } }, { status: 422 })
  }
  const terms = readTermsEdit(body ?? {})
  if (!terms.ok) {
    return NextResponse.json({ error: { code: 'VALIDATION', message: terms.says, field: terms.field } }, { status: 422 })
  }
  const said = termsSavedSays(terms.data)
  if (said.length === 0) {
    return NextResponse.json({ error: { code: 'VALIDATION', message: 'Nothing to save. Send search terms, NAICS codes or industries served.' } }, { status: 422 })
  }
  const company = await prisma.company.update({ where: { id: caller!.company!.id }, data: terms.data, select: TERMS })
  return NextResponse.json({ data: shape(company), said })
})
