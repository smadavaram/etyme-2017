# Dec 27 payroll dry run

For Etyme staff: prove the first pay period on a local copy before Tapin's real run. Etyme never holds or moves payroll money. Its payroll partner pays.

## The period

| Item | Date |
|---|---|
| Pay period | Sun Dec 27, 2026 to Sat Jan 9, 2027 |
| Pay day the dry run expects | Fri Jan 15, 2027 |
| Holidays in the dry run | Dec 25 and Jan 1 |

## What the dry run is

- It runs on a local database only. Staging and production are refused.
- It rebuilds an invented firm, **tapin-shaped-dry-run**, with four W-2 people. It never reads Tapin's real settings.
- It writes that invented firm to the local database. Only the payroll step itself must write nothing.
- The dry run belongs on the local copy, where the data is. Staging is the pre-deploy test site, once it is up.

## Before you start

1. Use a local copy of the branch you are releasing.
2. Start the local database: `scripts/db-local.sh`.
3. Export a local `DATABASE_URL` in the same shell. Localhost, 127.0.0.1 or a socket path only.
4. Never point it at staging or production.

## Run it

1. From the repository root, run:

   ```
   npx vite-node --config vitest.config.ts scripts/simulate/stages/money/dec27-dry-run.ts
   ```

2. Read the first line: `Dry run, pay period 2026-12-27 to 2027-01-09, pay day …`.
3. Read the table: Person, Hours, Overtime, Gross, Held.
4. Read the total line: hours and gross.
5. Read the last line.

## Pass or stop

| Last line | What it means | What you do |
|---|---|---|
| `Nothing was written.` | Pass | Record the result (below). |
| `Written, and it should not have been: …` | The payroll step wrote rows | Stop. Report it to the lead session. |
| `The dry run failed: …` | It crashed | Stop. Report the line. |

The expected result, from the dry run's own test:

| Person | Hours | Gross | Why |
|---|---|---|---|
| Asha Menon | 80 | $3,600.00 | Two full accepted weeks |
| Ben Carver | 72 | $3,600.00 | Took New Year's Day off |
| Chen Li | 40 | $1,600.00 | A 46-hour week is held: nobody said whether Chen is exempt |
| Dana Ortiz | 40 | $1,680.00 | One week filed, not accepted, so left out |
| **Total** | **232** | **$10,480.00** | Pay day 2027-01-15 |

Any other figure: stop and report it. Do not change a number to match.

## What stops it

| The sentence | The fix |
|---|---|
| "The dry run needs DATABASE_URL pointing at a local database. Nothing was run." | Export a local `DATABASE_URL`. |
| "The dry run could not read DATABASE_URL, so it ran nothing. Point it at a local database." | Fix the address. |
| "The dry run runs on a local database only, and DATABASE_URL points at …. Nothing was run." | Point it at a local copy. |

## Record the result

1. Write the date, the commit and the last line in `docs/plans/duet-progress.md` or the lead's release notes.
2. Paste the table it printed.

## After the real period ends (Jan 9)

The real run is a separate runbook: `runbook-first-payroll-cycle.md`. In short:

1. Open **Accounting › Payroll** and pick the period that starts Dec 27.
2. Clear each held W-2 week over 40 hours: press **Not exempt**, or **Exempt…**, then **Which exemption**, **Why, in a sentence** and **Record as exempt**.
3. Press **Calculate (n)**.
4. Press **Download pay file**. It is ready once rows are calculated.
5. Send the file to the payroll partner. The partner holds the money and pays people.
6. **Process (n)** issues the pay stubs. It waits for a verified Owner.

A payroll partner connection by API is not yet available. The file is the hand-off.

The screen says "paid" after **Process**. It means the pay stubs were issued, not that Etyme moved money.
