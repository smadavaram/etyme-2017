# Release-day checklist (Dec 20 first release)

For Etyme staff who ship the release. Tick each line in order. The full steps for each part are in `runbook-staging-and-rollback.md` and `docs/deploying.md`.

## The day before

1. Confirm the cut branch holds only packages that passed every gate.
2. Confirm Sharath said yes to this cut. No yes, no release.
3. Note the commit of the production tip and the commit you will ship.
4. Check `DB_PUSH_ON_BUILD` is not set anywhere it should not be.

## 1. Release check, on a quiet local copy

Run each part in the foreground. Stop at the first red.

1. Type check:

   ```
   NODE_OPTIONS=--max-old-space-size=6144 npx tsc --noEmit
   ```

2. Unit tests: `npm test`.
3. Integration tests: `npm run test:integration`, against a local database only. Split it in three if the machine restarts.
4. Build: `npx next build`.
5. A walk in a browser by somebody who did not build it.

There is no single `release` command. These five lines are the check.

Do not run `npm run build` with a staging or production `DATABASE_URL`. It changes that database's schema.

## 2. Payroll, the same day

1. Run the Dec 27 dry run on a local copy. See `runbook-dec27-payroll-dry-run.md`.
2. Its last line must read `Nothing was written.`
3. The read-only verify below does not check payroll. This step is the payroll check.

## 3. Before a schema change

1. Run `scripts/schema-rollback.sh additive <commit of the last deploy>`. Write down the answer.
2. Run `scripts/schema-rollback.sh snapshot backup-<date>.dump`. Keep the file out of the repository.
3. If the change is not additive, set `DB_PUSH_ON_BUILD=1` before the push, on Sharath's word.

| `additive` answers | Rollback will be |
|---|---|
| `additive: no schema line removed …` | Redeploy the previous build |
| `not additive: …` | Restore from the snapshot |

## 4. Release

1. Replay the cut onto production as `docs/deploying.md` says. Never force-push.
2. Read the build log. With `DB_PUSH_ON_BUILD` unset it reads `db-sync: DB_PUSH_ON_BUILD is not set — applying additive changes only.`
3. If you set it, the log reads `db-sync: DB_PUSH_ON_BUILD=1 — reconciling the database to the schema.` Then unset it.

Every build with a `DATABASE_URL` applies additive schema changes, whether or not `DB_PUSH_ON_BUILD` is set.

## 5. Smoke

1. Open `/api/health`. Its commit must match the production tip you pushed.
2. If a column was added, make one read-only request that reads that table.
3. Run `npm run verify -- <production address>`.
4. It must end with `all checks passed`.

## 6. Roll back, if a smoke check fails

| Step 3 said | What you do |
|---|---|
| Additive | Redeploy the previous build. A script for this is not yet available: do it by hand from the production repository. |
| Not additive | Run `scripts/schema-rollback.sh restore backup-<date>.dump`, on Sharath's word. Production also needs `ROLLBACK_PRODUCTION=yes` for that one run. |

## 7. Close the day

1. Record the shipped commit, the check results and the smoke result in `STATE.md` or the lead's release notes.
2. Freeze until Dec 27: payroll fixes only.

## Not yet available

| Item | Today |
|---|---|
| A staging database and a staging run | Not live. The staging steps exist but have not run. |
| A dry run on staging | Not available. The dry run refuses any database but a local one. |
| A script to redeploy the previous build | Not available. |
| Feature switches held until release day | None found in the code. |
