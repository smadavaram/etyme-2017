# File a timesheet and approve a timesheet

For workers, hiring managers, and a supplier's AP and payroll team: how a week of hours is filed, signed and accepted.

## How a week works

- A week runs Sunday to Saturday.
- Only the worker files hours. Nobody approves their own hours.
- The client signs first. Then each firm below accepts the week in its own turn.
- A firm bills only the hours the firm above it accepted.

## File your hours (worker)

1. Open **Your work** and choose the contract.
2. Under **File your hours**, enter the **Hours per day**. Check the **Total**.
3. Press **Save the week**. The week shows **Submitted**.
4. If the week comes back with a reason, change the hours and press **File it again**. The new hours replace the old ones on the same week.

You cannot file days in the future or days outside your placement. You cannot file a day another week already covers.

**Choose a placement.** Each option names the client and your employer. Two placements at the same client through the same employer also show the role, then the start date. No option shows a rate.

**Which line you file on.** On each placement you file on your employer's line, the bottom of that chain. A firm that buys you on one placement and employs you directly on another still shows you both.

## Approve a timesheet (client)

1. Open **HR › Timesheets**.
2. Find the week.
3. Press **Approve** to sign it. The row shows **Approved**.

A week over the contract's overtime line asks a question first. Read **Before you approve**, choose how the extra hours are paid under **How much more**, then press **Approve the week**.
4. To send it back, press **Reject**, then **Reject timesheet** and say why. The week returns to the worker.

### Approve by emailed link

- The client's approver can get a one-time link and needs no account.
- The page shows hours and days only, never a rate.
- The approver presses **Approve**, or presses **Send back**, picks a reason and presses **Send it back**.
- The link works once and runs out after seven days.
- It is refused once used, sent back, replaced by a new filing, or approved another way.

### Send the link, or attach evidence (the week's own page)

1. Open the week. The worker's **Your work** shows **Ask the client to approve by email** while it waits.
2. To send the link: name the approver, then press **Send the link**.
3. To attach evidence: under **Approved outside Etyme**, pick the approval email, a PDF, or an export from their own system.
4. Name the approver and the day, then press **Attach and record the approval**.
5. Under **Applies to**, pick the contracts. All of them, unless you pick fewer.

## Accept a week (each firm below the client)

1. Open **HR › Timesheets**. A week shows a button only when it is your turn.
2. Press **Accept** to accept every hour filed.
3. To accept less, choose **Accept fewer hours…**. Enter the hours as a number and say why. Press **Accept**.

You can accept fewer hours than were filed, never more. To add hours, send the week back so the worker files it again.

## Overtime on a W-2 week

- Hours are grouped by the Sunday each week began.
- Each day is priced at the rate in force on that day.
- Paid leave is not counted as worked hours.
- A W-2 week over 40 hours, for a person nobody marked exempt, is held off the payroll run. Payroll records it, then the week is paid once.

## Week settings (Settings)

| Setting | Default | Who changes it |
|---|---|---|
| Days off | Saturday and Sunday | The settings role |
| Hours-due day | Monday | The settings role |
| Approve-by day | Wednesday | The settings role |

Any seat of the company can read these settings. A change applies from the next week and the next contract. Dates already made keep their dates.

## What stops you

| What the screen says | What to do |
|---|---|
| "Nobody approves their own hours." | Ask another approver at your firm. |
| "That is not your part of this chain to answer." | Wait for the week to reach your rung. |
| "Timesheet is SUBMITTED, can only submit from OPEN" (any status) | The week is already filed. Wait for an answer. |
| "Timesheet is APPROVED, can only reject from SUBMITTED" (any status) | Only a submitted week can be sent back. |
| "This week was signed on [day] by [name]; nothing is left to sign." | Nothing to do. |
| "This week was approved on [day] because nobody answered in time; nothing is left to sign." | Nothing to do. |
| "Enter the hours you accept as a number, for example 38." | Type a number in the hours box. |
| "Hours cannot be below zero." | Enter zero or more. |
| "[name] filed [hours] hours for this week, so you can accept up to [hours]. Only [name] files hours: to add any, send the week back." | Send the week back to the worker. |
| "Accepting [hours] against [filed] submitted. Say why…" | Add a reason of three letters or more. |
| "A timesheet already exists for this contract and period" | Open the week that exists. |
| "That timesheet has no contract behind it." | Ask the contract manager to link the contract. |
| "A working week is set by a company, and you are not signed in at one." | Sign in at your company seat. |

## Who can do this

| Task | Permission the route checks |
|---|---|
| File and submit a week | The worker on the contract (`assignments.write`) |
| Approve, accept, reject | `timesheets.approve`, never on your own week |
| Approve by emailed link | The person holding the link; no sign-in |
| Read week settings | Any seat of the company |
| Change week settings | The settings role |

## Day boxes are named in full (2026-12-09, decision 205)

Each hours box on the worker's week is labeled with the full day name and the
date, for example "Hours on Monday Nov 30". A screen reader, and the saved walk
`scripts/verify/walk-timesheet.mjs`, find each box by its day name.
