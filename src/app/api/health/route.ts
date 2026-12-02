import { gatewayHealth } from '@/lib/model-gateway/health'
import { modelHealth } from '@/lib/model-health'
import { currentAllowanceLimits } from '@/lib/model-allowance'
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { senderStatus, emailSender } from '@/lib/senders'
import { signInDoors, signInLine, emailLinkDoorOn } from '@/lib/readiness'
import { teamsFacts } from '@/lib/readiness-facts'
import { walkDoorToLesson } from '@/lib/public-site/door-to-lesson'
import { courseEntryHref } from '@/lib/plugin-host'
import { appUrl } from '@/lib/app-url'

/**
 * GET /api/health — is this deployment actually working
 *
 * Written the first time a live deployment answered a visitor with a
 * blank 500 and there was no way to tell, from outside, whether the
 * database was unreachable, empty, or fine and something else was
 * broken. Three very different problems, one identical symptom.
 *
 * ── What it will not do ──────────────────────────────────────────────
 *
 * Print a single secret. It says which environment variables are set,
 * never what they contain — a health endpoint is public by definition,
 * and one that echoes a connection string is a worse problem than the
 * one it was written to solve.
 *
 * It also counts nothing sensitive. Whether the tables exist is fair;
 * how many customers are in them is not.
 */
export async function GET(request?: Request) {
  const started = Date.now()

  // Named, never valued. Somebody reading this should be able to tell
  // that DATABASE_URL is missing without learning anybody's password.
  const configured = {
    DATABASE_URL: Boolean(process.env.DATABASE_URL),
    NEXTAUTH_SECRET: Boolean(process.env.NEXTAUTH_SECRET),
    CRON_SECRET: Boolean(process.env.CRON_SECRET),
    ETYME_MODEL_REGISTER: gatewayHealth(process.env).configured,
  }

  let database: {
    ok: boolean
    state: 'READY' | 'NO_TABLES' | 'UNREACHABLE' | 'NOT_CONFIGURED'
    says: string
    ms: number | null
  }

  if (!process.env.DATABASE_URL) {
    database = {
      ok: false,
      state: 'NOT_CONFIGURED',
      says: 'No DATABASE_URL on this deployment. Nothing can work until there is one.',
      ms: null,
    }
  } else {
    try {
      // A real query against a real table. `SELECT 1` proves the socket
      // opened and nothing else, and "the socket opened" was exactly the
      // thing that was already true when the demo was failing.
      await prisma.company.count()
      database = {
        ok: true,
        state: 'READY',
        says: 'Database reachable and the schema is there.',
        ms: Date.now() - started,
      }
    } catch (err: any) {
      const why = String(err?.message ?? err)
      const noTables =
        /P2021|P2022|does not exist in the current database|relation .* does not exist/i.test(why)

      database = {
        ok: false,
        state: noTables ? 'NO_TABLES' : 'UNREACHABLE',
        says: noTables
          ? 'Database reachable, but the schema has never been pushed. Set DB_PUSH_ON_BUILD=1 and redeploy.'
          : 'Database is not answering. Check DATABASE_URL and that the database is awake.',
        ms: Date.now() - started,
      }
    }
  }

  // How somebody signs in, which on a fresh deployment is usually
  // "they cannot, and that is expected".
  // The same doors /ready lists, the password door among them: it needs
  // no key of its own, only a sender to confirm an email with.
  const providers = signInDoors({
    microsoft: Boolean(process.env.AZURE_AD_CLIENT_ID),
    google: Boolean(process.env.GOOGLE_CLIENT_ID),
    emailLink: emailLinkDoorOn(),
    password: emailSender() !== null,
  })

  // Whether an invitation or a notification actually goes anywhere. This
  // was missing from here entirely — RESEND_API_KEY and NOTIFY_FROM_EMAIL
  // could be unset on a deployment that reported itself healthy, and the
  // first anyone would learn of it is a consultant saying "I never got
  // the invite". senderStatus() already answers this; this endpoint just
  // was not calling it.
  //
  // Teams is answered from the same facts /ready reads: configured only
  // where a company has a Workflows link, never on faith. Where the
  // database cannot be read there are no facts, and the note says Teams
  // posts only where a link is saved rather than guessing.
  const senders = senderStatus(database.ok ? await teamsFacts().catch(() => undefined) : undefined)

  const ok = database.ok && configured.NEXTAUTH_SECRET

  // The free course's signed-out walk: /learnai, a track, its first lesson
  // (etyme-market, lib/public-site/door-to-lesson). GET only, no cookie, no
  // write, no personal data. Reported, never part of `ok`: a closed course
  // does not make the deployment unhealthy, and it must still be seen.
  // One deadline for the whole walk (4s), shared by every page it reads, and
  // a race beside it, so a slow or hung course can never make health hang.
  const learnDeadline = AbortSignal.timeout(4000)
  const learnDoor = await Promise.race([
    walkDoorToLesson(async (url) => {
      const r = await fetch(url, { cache: 'no-store', signal: learnDeadline })
      return { status: r.status, text: await r.text() }
    }, new URL(request?.url ?? appUrl()).origin, courseEntryHref(appUrl(), process.env.NEXT_PUBLIC_PLATFORM_HOST ?? 'etyme.com')),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('it took longer than 4 seconds')), 4500)),
  ]).catch((e) => ({ ok: false, steps: [], says: `The door-to-lesson check could not run: ${String(e?.message ?? e)}.` }))

  return NextResponse.json(
    {
      data: {
        ok,
        database,
        configured,
        // Which commit is actually serving this, and when it was built.
        //
        // Added 2026-09-26 after a deploy nobody could confirm. The
        // procedure in docs/deploying.md says to prove a deploy landed by
        // asking for a route that exists only in the new code — and a
        // deploy whose changes are all inside existing routes has no such
        // route. That one had none, so confirming it meant taking the demo
        // door, reading a list and checking for a field the new build
        // sends, which works and is not a thing anybody should have to
        // invent twice. Comparing asset hashes is worse than useless: a
        // Vercel build does not reproduce a local one byte for byte, so a
        // 404 on a chunk means nothing and reads like a failed deploy.
        //
        // Vercel sets these; locally they are absent, and absent is an
        // honest answer rather than a guess.
        deploy: {
          commit: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
          branch: process.env.VERCEL_GIT_COMMIT_REF ?? null,
          builtFor: process.env.VERCEL_ENV ?? null,
          says: process.env.VERCEL_GIT_COMMIT_SHA
            ? `Serving ${process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 8)}${process.env.VERCEL_GIT_COMMIT_REF ? ` from ${process.env.VERCEL_GIT_COMMIT_REF}` : ''}.`
            : 'Not a Vercel build, so there is no commit to name — this is a local or self-hosted run.',
        },
        signIn: signInLine(providers),
        notifications: senders,
        // The one line worth reading first if invitations seem to vanish.
        email: senders.find((s) => s.channel === 'EMAIL')!.note,
        // The one model call in the product. Off is a valid state and
        // says so rather than failing quietly.
        // Whether the key is present and every model id this build sends is
        // one it supports (lib/model-ids). Read without calling the provider.
        // The allowance in force: the Superadmin screen first, the environment
        // second; with no database, the environment alone.
        learnDoor,
        model: modelHealth(process.env, database.ok ? await currentAllowanceLimits() : undefined),
        // "Working" was the whole answer on a site nobody outside could
        // sign in to. The machine being up is one fact; whether a real
        // company could use it is /ready's, and this points there.
        says: !ok
          ? database.says
          : providers.length === 0
            ? 'Working for the demo. Nobody outside can sign in yet — /ready says what is missing.'
            : 'This deployment is working. /ready says whether it is ready for a real company.',
      },
    },
    { status: ok ? 200 : 503 }
  )
}
