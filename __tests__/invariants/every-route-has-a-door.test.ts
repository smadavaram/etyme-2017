import { describe, it, expect } from 'vitest'
import { readdirSync, statSync, readFileSync, existsSync } from 'node:fs'
import { join, relative, dirname, resolve, sep } from 'node:path'

/**
 * Sign-up walk, round five, problems 1 and 2 (2026-10-08).
 *
 * The one door for a seat lives in `getCallerContext`: it resolves the
 * seat, its company and its permissions, and refuses a seat with no desk
 * before the route reads anything. Routes that authenticated with
 * `getSessionEmail` alone never met it. The import routes took a
 * `companyId` from the body, and a Member at Northbend Athletic imported
 * a person and a live $150/hr contract into Tellisford Solutions; a
 * candidate with no company read another import's rows with rates. A
 * company's locations answered any company's sites to anybody signed in.
 *
 * So this is an invariant, not a sweep. Every handler in every
 * `route.ts` under src/app/api reaches one of the doors — the caller
 * check, the nightly jobs' secret, or the staff check — directly or
 * through a helper that does, or its route is named below with the
 * reason it needs none. A route added tomorrow without one fails on the
 * commit that adds it.
 */

const API = join(process.cwd(), 'src/app/api')
const DOOR = /\b(getCallerContext|cronAuthorized|staffOnly)\b/
const VERBS = /^(GET|POST|PUT|PATCH|DELETE)$/

/**
 * Routes that take no seat, with the reason beside each. A pattern ends
 * in `/**` for everything under it.
 */
const NO_SEAT_NEEDED: Readonly<Record<string, string>> = {
  'account/sign-in-addresses': 'A signed-in person asking to link a second sign-in address to their own record: the person is read from the session, never the request, and no company is read.',
  'account/record-joins': 'A signed-in person answering a company’s question about a second record of their own: the person is read from the session, never the request, and a question is answered only by the record it was put to.',
  'account/sign-in-addresses/confirm': 'The one-time link mailed to the new address; the token names the one pending link and dies in an hour.',
  'auth/**': 'Signing in, signing up, confirming an email and resetting a password happen before there is a seat.',
  'answer/[token]': 'A one-time link mailed to the person asked; the token is the credential and names the one question.',
  'approve-week/[token]': 'A client approver signing one week by email without an account; the token names the week.',
  'answer/sign-in/[token]': 'Continue on the page a firm’s sign-in link opens, before the person has signed in: the signed token names only the notice the link was kept on; the door decides at use whether she signs in or chooses a password, and answers with a redirect, never a body.',
  'answer/bill/[token]': 'The person a supplier emailed a bill to, reading that one bill without an account; the signed token names the bill and the address, dies 90 days after the due date, and every open is logged.',
  'answer/outreach/[token]': 'The person who got an outreach letter, unsubscribing from it without an account; the signed token names one contact, GET changes nothing and POST is harmless to repeat; it never touches a chase or a bill.',
  'answer/updates/[token]': 'The candidate who got an update letter, stopping updates or giving her yes without an account; the signed token names one person and one purpose, so a stop link cannot give a yes; GET changes nothing and POST is harmless to repeat; it never touches a chase, a timesheet or a bill.',
  'answer/outreach-interest/[token]': 'The person who got an outreach letter, telling the firm they are interested without an account; the signed token names one letter, GET changes nothing and POST opens one lead however often it is repeated; Etyme reads no mailbox, so this link is the only way an answer comes back.',
  'packet/[token]': 'A document request link mailed to the person who owes the papers.',
  'claim/[token]': 'A firm claiming the company a client put on Etyme for it, from the link mailed to it.',
  'reply/[token]': 'A reply link mailed to a person; the token names the thread and the person.',
  'supplier-apply/[token]': 'A recommended supplier sending its own details before it has an account.',
  'bench-invite/[token]': 'A person answering a firm’s invitation to its bench, before they have a seat.',
  'hop-approval/[token]': 'A candidate approving or declining one firm sending her on to one next firm for one job, without an account (decision 215); the signed token names one ask, GET changes nothing.',
  'contractor-welcome/[token]': 'A contractor’s first visit from the welcome link, before they have a seat.',
  'shared/[token]': 'A consented share of a document; the token is the credential and expires.',
  'shared/[token]/document/[id]': 'One file on a consented share; the token is the credential and expires (decision 206).',
  'c/[slug]': 'A consultant’s public page, published by the consultant.',
  'site/[slug]': 'A company’s public site, published by the company.',
  'site/[slug]/ask': 'A client’s question from a staffing firm’s public page: lands as a notice to the firm’s own seats that put people forward, never in Etyme’s lead list; reads nothing back.',
  'site/[slug]/apply': 'Apply from a job on a staffing firm’s public board (record 157): writes one application at the firm for a job the page shows, with the applicant’s ticked yes, and asks her onto the bench by the Join the bench letter; one reply on every path, reads nothing back.',
  'site/[slug]/jobs': 'A staffing firm’s public jobs as a feed (parity B12): the same jobs its public page shows, read through the page’s own reader, with no rate, no client name and no person; a firm with no page answers 404.',
  'site/[slug]/join': 'Join the bench from a staffing firm’s public page: sends the firm’s own bench invitation to the address typed, answered only from the letter’s signed link; the reply is one sentence on every path and reads nothing back.',
  'health': 'Says the deployment is up; reads no company.',
  'billing/webhook': 'The payment provider’s signed report that a link was paid (decision 169): the signature on the raw body is the credential, checked before anything is read; a bad signature writes nothing; each event once; nothing is paid out.',
  'ready': 'The public readiness page: which edges are proven, never whose data.',
  'demo': 'The demo door: seats a visitor in the seeded demo world, never a real company.',
  'demo/sign-out': 'Ends a visitor’s demo seat by clearing its cookie; reads nothing.',
  'seed-world': 'Staff only (callerIsStaff) or the CRON_SECRET; writes only the demo world.',
  'seed-world/rebuild': 'The CRON_SECRET only; deletes and rebuilds only the demo world.',
  'census/request': 'A prospective client asking for a census before it is a company on Etyme.',
  'census/agree': 'The named person at the client accepting the census terms, from the mailed link.',
  'census/upload': 'The client sending its files with the token minted when it agreed.',
  'incidents': 'A browser reporting its own error page; writes an incident row and reads nothing.',
  'map/gate': 'Answers the middleware yes or no for the session’s own seats; returns no data.',
  'onboarding': 'The session’s own first company: creating it or joining it on its domain, before any seat exists.',
  'me/**': 'The session’s own person and nothing else: their page, their benches, their seats.',
  'market/leads': 'POST is the public contact form; GET and PATCH are staff only (mayReadTheList over ETYME_STAFF_EMAILS).',
  'market/course-door/**': 'POST is the free course door’s lead form, open to the public behind a ticked yes; the unsubscribe link carries a token signed for one address, and a second open changes nothing.',
  'market/compliance-check': 'POST is the home page’s free compliance check capture, open to the public behind a ticked yes; it writes one lead and one ledger row and sends nothing.',
  'market/events': 'POST counts a public-site click under a random visit id, nothing personal; GET is staff only (mayReadTheList over ETYME_STAFF_EMAILS).',
  'requirements/parse': 'Turns the text it is sent into fields; reads and writes nothing on the record.',
  'texts/inbound': 'The email provider posting a reply; nothing is read until its signature over the raw body checks (verifyInbound in lib/texts).',
  'email/inbound': 'The mail provider posting a message forwarded to a company’s address; nothing is read until its signature over the raw body checks (verifyDelivery in lib/email-intake), and the message is then kept only for the one company the address belongs to, from a person seated there.',
  'sso/start': 'The company directory door, before there is a session: finds the company by a verified domain and sends the browser to its directory with a sealed state, nonce and PKCE challenge; reads no company data.',
  'sso/callback': 'Where a company directory sends the browser back: the sealed state must match, the id token is verified (signature, issuer, audience, dates, nonce) and the person found by issuer and subject before a one-time ticket is set (lib/identity/directory).',
  'mock-directory/[slug]/.well-known/openid-configuration': 'The mock directory’s discovery document; serves demo companies on reserved domains only.',
  'mock-directory/[slug]/jwks': 'The mock directory’s public signing key; demo companies on reserved domains only.',
  'mock-directory/[slug]/token': 'The mock directory’s token endpoint: a sealed one-minute code, the mock client secret and the PKCE verifier; demo companies on reserved domains only.',
  'mock-directory/[slug]/authorize': 'The mock directory’s sign-in page, labelled a mock; sends a code only to Etyme’s own directory callback; demo companies on reserved domains only.',
  'scim/v2/**': 'A company’s directory provisioning by SCIM: the bearer token is the credential, stored hashed, compared in constant time, scoped to one company (lib/identity/scim).',
  'teams/messages': 'Microsoft Teams posting to the Etyme bot; the Bot Framework’s signed token is checked against our app id before anything is read (lib/teams/auth), and the account is then bound to a live seat whose permissions are the only ones used (lib/teams/binding).',
}

/**
 * Routes that read or write the record on a session or a sender alone,
 * each with its owner. This list may only shrink.
 */
const STILL_OPEN: Readonly<Record<string, { owner: string; why: string }>> = {
  // texts/inbound closed 2026-10-08 (etyme-conversation): the provider's
  // signature is checked before the reply is read, and with no secret
  // configured every delivery is refused.
}

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
}

function routeFiles(dir = API, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) routeFiles(full, out)
    else if (name === 'route.ts') out.push(full)
  }
  return out
}

/** Names a route file imports from a sibling module whose own code reaches a door. */
function helpersThatOpen(file: string, src: string): Set<string> {
  const names = new Set<string>()
  for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*'(\.[^']*)'/g)) {
    const base = resolve(dirname(file), m[2])
    const found = [base + '.ts', join(base, 'index.ts')].find((f) => existsSync(f))
    if (found && DOOR.test(stripComments(readFileSync(found, 'utf8')))) {
      for (const n of m[1].split(',')) {
        const name = n.trim().split(/\s+as\s+/).pop()
        if (name) names.add(name)
      }
    }
  }
  return names
}

/**
 * An exported handler: `export async function GET`, or the same handler
 * wrapped so its errors are reported, `export const GET = reportingErrors(`
 * (lib/alerts). A wrapped handler is still a handler and still needs a door.
 */
const HANDLER = /^export\s+(?:(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE)\b|const\s+(GET|POST|PUT|PATCH|DELETE)\s*=\s*reportingErrors\()/
const verbOf = (c: string) => { const m = c.match(HANDLER); return m ? m[1] ?? m[2] : undefined }

/** Each exported handler in the file that reaches no door. */
function handlersWithoutADoor(file: string, raw: string = readFileSync(file, 'utf8')): string[] {
  const src = stripComments(raw)
  const opens = helpersThatOpen(file, src)
  const calls = (chunk: string) => DOOR.test(chunk) || [...opens].some((h) => new RegExp(`\\b${h}\\(`).test(chunk))

  // Functions in the same file that reach a door, followed through calls.
  const chunks = src.split(/(?=^(?:export\s+)?(?:async\s+)?function\s+\w+|^(?:export\s+)?const\s+\w+\s*=\s*async|^export\s+const\s+(?:GET|POST|PUT|PATCH|DELETE)\s*=\s*reportingErrors\()/m)
  const nameOf = (c: string) => verbOf(c) ?? (c.match(/function\s+(\w+)/) ?? c.match(/const\s+(\w+)\s*=/))?.[1]
  let grew = true
  while (grew) {
    grew = false
    for (const c of chunks) {
      const n = nameOf(c)
      if (!n || VERBS.test(n) || opens.has(n)) continue
      if (calls(c)) { opens.add(n); grew = true }
    }
  }
  return chunks
    .filter((c) => HANDLER.test(c))
    .filter((c) => !calls(c))
    .map((c) => verbOf(c)!)
}

const keyOf = (file: string) => relative(API, dirname(file)).split(sep).join('/')
const named = (key: string, patterns: readonly string[]) =>
  patterns.some((p) => (p.endsWith('/**') ? key === p.slice(0, -3) || key.startsWith(p.slice(0, -2)) : key === p))

const doorless = routeFiles()
  .map((f) => ({ key: keyOf(f), verbs: handlersWithoutADoor(f) }))
  .filter((r) => r.verbs.length > 0)

describe('every route that touches company data goes through the one door', () => {
  it('every handler reaches the caller check, the nightly secret or the staff check, or its route is named with the reason it needs none', () => {
    const unaccounted = doorless
      .filter((r) => !named(r.key, Object.keys(NO_SEAT_NEEDED)) && !named(r.key, Object.keys(STILL_OPEN)))
      .map((r) => `${r.key} (${r.verbs.join(', ')})`)
    expect(
      unaccounted,
      'These routes never resolve a seat. Call getCallerContext and act only on caller.company, ' +
        'or name the route in NO_SEAT_NEEDED with the reason it needs no seat:\n  ' + unaccounted.join('\n  ')
    ).toEqual([])
  })

  it('a handler wrapped in reportingErrors is still read as a handler, so wrapping one never takes it out of this check', () => {
    const at = join(API, 'payroll/periods/route.ts')
    const open = "import { reportingErrors } from '@/lib/alerts'\nexport const GET = reportingErrors('x GET', async () => {\n  return Response.json({ data: 1 })\n})\n\nexport const POST = reportingErrors('x POST', async (request: Request) => {\n  const { caller, error } = await getCallerContext(request)\n  return error ?? Response.json({ data: caller.person.id })\n})\n"
    expect(handlersWithoutADoor(at, open)).toEqual(['GET'])
    // And every handler wrapped in the app today is one this check reads.
    const wrapped = routeFiles().flatMap((f) =>
      [...stripComments(readFileSync(f, 'utf8')).matchAll(/^export\s+const\s+(GET|POST|PUT|PATCH|DELETE)\s*=\s*(\w+)/gm)]
        .filter((m) => !VERBS.test(m[2]))
        .map((m) => `${keyOf(f)} ${m[1]} = ${m[2]}(`))
    expect(wrapped.filter((w) => !w.endsWith('= reportingErrors(')), 'a handler exported through a wrapper this check does not read').toEqual([])
    expect(wrapped.length).toBeGreaterThan(0)
  })

  it('the import routes and a company’s locations go through the door and never read a company from the request', () => {
    for (const r of ['imports', 'imports/[id]/commit', 'imports/[id]/mapping', 'imports/[id]/rows', 'imports/[id]/rows/[rowId]', 'companies/[id]/locations', 'companies/[id]/template-pack']) {
      expect(doorless.find((d) => d.key === r), r).toBeUndefined()
      const src = stripComments(readFileSync(join(API, r, 'route.ts'), 'utf8'))
      expect(src, r).not.toContain('getSessionEmail')
      expect(src, r).not.toMatch(/body\.companyId|formData\.get\('companyId'\)/)
    }
    const door = readFileSync(join(API, 'imports/door.ts'), 'utf8')
    expect(door).toContain('found.companyId !== mine')
    expect(stripComments(readFileSync(join(API, 'imports/route.ts'), 'utf8'))).toContain('const companyId = caller.company!.id')
  })

  it('every name on either list is a route that exists and still has no door, so a fixed route is struck off', () => {
    const keys = routeFiles().map(keyOf)
    for (const p of [...Object.keys(NO_SEAT_NEEDED), ...Object.keys(STILL_OPEN)]) {
      expect(keys.some((k) => named(k, [p])), `${p} names no route`).toBe(true)
    }
    for (const p of Object.keys(STILL_OPEN)) {
      expect(doorless.some((d) => named(d.key, [p])), `${p} has a door now; strike it off STILL_OPEN`).toBe(true)
    }
  })

  it('the routes still open may only shrink, and each names its owner and what is wrong', () => {
    expect(Object.keys(STILL_OPEN).length).toBeLessThanOrEqual(0)
    for (const [k, v] of Object.entries(STILL_OPEN)) {
      expect(v.owner, k).toMatch(/^etyme-/)
      expect(v.why.split(' ').length, k).toBeGreaterThan(10)
    }
  })

  it('every route that needs no seat says why in a sentence', () => {
    for (const [k, why] of Object.entries(NO_SEAT_NEEDED)) {
      expect(why.split(' ').length, k).toBeGreaterThanOrEqual(6)
    }
  })
})
