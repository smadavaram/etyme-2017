# Run the first payroll cycle (from Dec 27)

For the person who runs payroll: it takes the first pay period (Dec 27, 2026 to Jan 9, 2027; paid Jan 15 by default) from a dry run to released pay.

## Steps

### 1. Do a dry run first

1. The dry run runs on a local copy, where the data is. It never runs on staging or production. Staging is the pre-deploy test site.
2. On a local copy, run `npx vite-node --config vitest.config.ts scripts/simulate/stages/money/dec27-dry-run.ts`.
3. It works out the period with the real payroll run, in a mode that writes nothing.
4. Read the table it prints: Person, Hours, Overtime, Gross, Held.
5. The last line must read "Nothing was written." Anything else is a fault: stop and report it.

### 2. Check every week is filed and accepted

1. Open **Dashboard › Accounting › Payroll**.
2. Under **Pay period**, pick the period that starts Dec 27.
3. Read each row. Only hours the employer accepted are paid.
4. A week still waiting is not in the pay. Get it approved under **HR › Timesheets**, then come back.

### 3. Clear held long weeks

A W-2 week over 40 hours is held when nobody has said whether the person is exempt from overtime.

1. Find the rows under **Weeks held off this pay**. Each row says why, in a sentence.
2. On the row, pick **Which exemption**, then **Pick one**.
3. Fill in **Why, in a sentence**.
4. Press **Record as exempt**, or record the person as not exempt.
5. The week is then paid once, with any overtime owed.

### 4. Work out and release the pay

1. Press **Calculate (n)**. The number is the pay lines still pending.
2. Check the rows now read **Calculated**.
3. Press **Process (n)**. This releases the pay and issues the pay stubs.
4. A row with a held week reads **Processed, week held**.

### 5. Produce the file for the outside provider

1. Stay on the same pay period.
2. Press **Download pay file**.
3. The file takes off any day already paid, so no hour is paid twice.
4. Send the file to the outside payroll provider in your usual way. Etyme never moves money.

### 6. Check the stubs

1. Open the **Pay stubs** section on the Payroll page.
2. Pick the period. Check hours and gross pay for each person.
3. A stub is fixed once issued. "No stubs" means the pay was not released yet.

### 7. Confirm paid

A separate "confirm paid" step for payroll: **Not live yet.** Pressing **Process** is what marks the pay released.

### 8. Record the result on the ledger

Every Calculate and Process run writes one activity log row by itself. It names the action, the number of pay lines, the gross total and who ran it. Read it in **Settings › Activity log**.

## Pay line statuses

| Status | What it means | What you do |
|---|---|---|
| Pending | Not worked out yet | Press Calculate |
| Calculated | Figures worked out, nothing paid | Check, then press Process |
| Processed | Pay released, stub issued | Download pay file |
| Processed, week held | Released, one week held back | Clear the held week (step 3) |

## What stops you

| The sentence you see | The fix |
|---|---|
| "The dry run needs DATABASE_URL pointing at a local database. Nothing was run." | Set DATABASE_URL to a local database. |
| "The dry run could not read DATABASE_URL, so it ran nothing. Point it at a local database." | Fix DATABASE_URL so it names a local database. |
| "The dry run runs on a local database only, and DATABASE_URL points at [host]. Nothing was run." | Point it at a local copy. Never at staging or production. |
| A sentence that begins with what you were doing, such as Running payroll, and names who to ask | Your seat lacks the payroll permission. Ask your Owner. |
| A sentence that says the company needs a verified Owner | Process waits for a verified Owner. The Owner finishes that step first. |
| "Say which pay period this run is for, as a month like 2026-07 or as a start and an end date." | Pick a pay period first. |
| "A pay file comes from one of your pay periods, so no hour is paid twice. Pick a pay period above." | Download from a pay period, not a month. |
| "This list shows accepted hours whether or not they were paid. Download the pay file from the Payroll page instead." | Use **Download pay file** on the Payroll page. |
| "The payroll file is everybody’s wages, so only the people who run payroll may download it — AP & Payroll, Finance, the owner and the admin." | Ask one of those roles. |
| "No pay period starting [day] is written." | Pick a period that exists. |
| "Payroll run failed" | Stop. Do not run it again. Tell Etyme support. |

## Who can do this

| Act | Permission the route checks | Who usually holds it |
|---|---|---|
| Read Payroll, stubs, pay periods, final pay | payroll.read | AP & Payroll, Finance, Owner, Admin |
| Download the pay file | payroll.read | The same |
| Calculate | payroll.run | AP & Payroll, Owner |
| Process (release pay) | payroll.run, and a verified Owner at the company | AP & Payroll, Owner |
