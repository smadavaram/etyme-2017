# Staging, release and rollback

For operators: one flow from staging to a production release, then checks, then rollback if needed.

It joins `staging.md` and `schema-rollback.md`. These are terminal steps, not screens.

## Status today

| Part | Status |
|---|---|
| Staging database | Not live yet. Sharath creates it (step 1 below). |
| A staging run | Not live yet. None has happened. |
| Rollback rehearsal | Done on a local database, 2026-12-08. Not live yet on staging. |
| Release to production | Live, by the replay in `docs/deploying.md`. |
| Read-only verify | Live: `npm run verify`. |

When the staging database exists and a rollback is rehearsed there, update the last lines of `staging.md` and `schema-rollback.md`, and this table.

## 1. Bring staging up

1. Sharath creates a second Postgres database for staging.
2. Sharath pastes its URL into Vercel, Preview scope, as `DATABASE_URL`. Never into chat or the repository.
3. In the Preview scope, Sharath sets `NEXTAUTH_SECRET` (a new one), `NEXTAUTH_URL`, `ETYME_STAFF_EMAILS` and `PRODUCTION_DATABASE_HOST` (host name only).
4. Leave the email key (`RESEND_API_KEY`) unset.
5. Run `scripts/staging-env.sh check`. It prints `set:` or `missing:` for each variable, and never a value.
6. Run `scripts/staging-env.sh up`. It runs the same checks, pushes the schema and seeds the demo world.
7. Run `npm run verify -- <staging URL>`. It is read-only.

## 2. Make the daily cut

1. Gather the packages that passed every gate into a cut branch.
2. Run one full release check alone, on a quiet copy: type check, unit, integration, build.
3. Make a preview of the cut.

The `etyme-daily-cut` skill holds the full steps.

## 3. Before a release that changes the schema

1. Run `scripts/schema-rollback.sh additive <sha of the last deploy>`.
2. Note the answer. It decides the rollback in section 6.
3. Run `scripts/schema-rollback.sh snapshot backup-<date>.dump`. Keep the file off the repository.
4. Set `DB_PUSH_ON_BUILD=1` before the push, not after.

| `additive` says | Meaning |
|---|---|
| `additive: no schema line removed` | Rollback is a redeploy of the previous build. |
| `not additive:` plus the lines | Rollback needs a restore from the snapshot. |

`additive` ignores spacing, since `prisma format` realigns columns.

## 4. Release on Sharath's word

Release only a green cut, and only on Sharath's word for that cut.

1. Fetch production: `git fetch deploy main`.
2. Make a worktree: `git worktree add -b deploy-main /tmp/deploy-wt deploy/main`.
3. Find your local base by the message of the production tip. Never copy the production sha.
4. Check `git log --oneline "$base"..<your-branch>`. It must list only what you ship.
5. Replay: `git -C /tmp/deploy-wt cherry-pick "$base"..<your-branch>`. Name the branch, never `HEAD`.
6. Prove no source difference: `git diff --stat HEAD deploy-main -- src prisma scripts ...` must be empty.
7. Prove no Rails file came along: the count must be 0.
8. Push from the repository root: `git push deploy deploy-main:main`.
9. Remove the worktree.
10. Read the build log for `db-sync: DB_PUSH_ON_BUILD=1`. Then unset the variable.

## 5. Smoke and read-only verify

1. Ask `/api/health` which commit it serves. Compare it with the production tip you pushed.
2. If a column was added, send one read-only request that reads the changed table. The health page alone does not prove it.
3. Run `npm run verify -- https://etyme2040.vercel.app`. It runs health, home, pricing, billing, LearnAI, founder course, tenant site, tenant hosts and learner flow.
4. It ends with `all checks passed`, or names how many check files failed.
5. Do not compare asset file names. They differ on every build.

## 6. Roll back

| Section 3 said | What to do |
|---|---|
| Additive | Redeploy the previous build. The new columns stay; nothing reads them. No restore. |
| Not additive | Run `scripts/schema-rollback.sh restore backup-<date>.dump`, on Sharath's word. |

A restore loses every write made after the snapshot. Say so before you run it. On production, the restore refuses unless `ROLLBACK_PRODUCTION=yes` is set for that one run.

## What stops you

| The script says | The fix |
|---|---|
| `refused: VERCEL_ENV is production. Staging runs in the Preview scope only.` | Run staging in the Preview scope. |
| `refused: DATABASE_URL points at the production database host.` | Point `DATABASE_URL` at the staging database. |
| `refused: an email key is set. Unset RESEND_API_KEY, or set STAGING_MAIL_ON=1 on purpose.` | Unset the key. Set `STAGING_MAIL_ON=1` only on purpose. |
| `refused: fill the missing variables first.` | Set each variable that `check` named as `missing:`. |
| `warning: PRODUCTION_DATABASE_HOST is not set, so the script cannot prove this is not production.` | Set the production host name in the Preview scope. |
| `refused: this is production. Set ROLLBACK_PRODUCTION=yes for this one run, on the owner's word.` | Get Sharath's word, then set it for that one run. |
| `DATABASE_URL: DATABASE_URL is not set` | Set it in your shell before any rollback command. |

## Who can do this

| Act | Who |
|---|---|
| Create the staging database and paste its secrets | Sharath |
| Run `check`, `up`, the cut and verify | An agent or operator |
| Say yes to a production release | Sharath |
| Say yes to a restore, or set `ROLLBACK_PRODUCTION=yes` | Sharath |

These are terminal scripts. No app route checks a permission for them.
