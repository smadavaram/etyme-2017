# Pay schedules and pay periods

For HR, payroll and Owners: set how often your company pays, and when pay is worked out and paid.

## The choices

The Payroll panel in Settings offers four pay periods. Nothing else.

| Choice on screen | What you set | Default |
|---|---|---|
| Every other week | Worked out on, Paid on, and the first Sunday | Yes. Worked out Wednesday, paid Friday, after the period's Saturday |
| Every week | Worked out on, Paid on, and the first Sunday | No |
| Twice a month | Two pay days, and how many days before each pay is worked out | Suggests the 15th and the 28th |
| Once a month | One pay day, and how many days before it pay is worked out | Suggests the 28th |

- Every week and every other week run Sunday to Saturday, in whole weeks.
- Twice a month and once a month follow the calendar.
- A pay day of 28 means the last day of the month.
- Note: "Some US states require pay at least twice a month."
- Monthly in arrears: pick **Once a month** with an early pay day, such as the 5th. November is then paid on Dec 5. A separate "days after the month ends" choice: Not live yet.

## Which days each period covers, and its pay day

| Choice | A period runs | Its pay day |
|---|---|---|
| Every week | One week, Sunday to Saturday, counted from your Sunday | The period's Saturday plus your **Paid on** day |
| Every other week | Two weeks, Sunday to Saturday, counted from your Sunday | The period's Saturday plus your **Paid on** day |
| Twice a month | Split at your two pay days. With the 15th and the 28th: the 1st to the 15th, and the 16th to the last day | The first of your pay days on or after the period ends |
| Once a month | The calendar month | The first of your pay days on or after the month ends |

- Pay is worked out on the **Worked out** day, before the pay day.
- Each day then moves off a weekend or holiday by your rule below.
- Twice a month and once a month need no Sunday. Their periods come from the calendar.

## Set your pay schedule

1. Open **Settings**, then the **Payroll** panel.
2. Under **Pay period**, press one choice.
3. For a weekly choice, pick **Worked out on** and **Paid on**.
4. Type the day in **The Sunday your pay periods are counted from**.
5. For a monthly choice, pick each **Pay day** and **Worked out**.
6. Press **Save payroll**.
7. If your company has run payroll and you change the Sunday, a second box asks. Press **Yes, count pay periods from the new Sunday**.

After Save, the panel says what changed:

- A weekly choice with the Sunday set: "Saved. The Payroll page and each worker's own page use these pay periods now."
- A monthly choice: "Saved. Placements recorded from now on take these pay dates."
- Both add: "Pay days already written on a placement's "What is due" list keep their dates."
- A weekly choice with no Sunday set says a W-2 placement cannot be recorded by hand until the Sunday is set.
- Until then, a weekly company's Payroll page lists pay by calendar month.

The panel shows a pay period and its pay day under the choices:

- Weekly or every two weeks: the first period, from the Sunday you set.
- Twice a month or once a month: the period holding today, once you have saved the schedule.

Settings and the Payroll page read this period through one reader, so they always show the same dates. A period already written keeps its pay day, even if a holiday is added later.

## Weekends and holidays

1. Open **Settings**, then **When a date lands on a weekend or a holiday**.
2. For **Hours**, the default is **The working day after**. This moves when hours are due and approved.
3. For **Pay**, the default is **The working day before**. A Saturday pay day moves back to Friday.
4. For **Bill**, the default is **The working day after**. A Saturday bill date moves forward to Monday.
5. **Leave it where it falls** keeps the date on the weekend or holiday.

## Written pay days never move

- A pay period can be written ahead, up to one year out.
- Once written, its pay day stays. A holiday added later moves only periods not yet written.
- All four choices are written ahead the same way: every week, every other week, twice a month and once a month.
- Every other week counts from your first Sunday. With Sunday Dec 27, 2026 as the first Sunday, the first period is paid Friday Jan 15, 2027.
- Writing periods ahead has a route but no button on a screen. Not live yet.

## The pay file, pay stubs and the dry run on every choice

- The pay file from **Accounting › Payroll** carries each period's own start, end and pay day, on all four choices.
- Each release of pay writes one pay stub per person paid, in that period, on all four choices.
- The dry run works a period out on any of the four choices and writes nothing.

## What stops you

| The sentence | The fix |
|---|---|
| "Pay cannot go out before it is worked out." | Set Paid on to the same day as Worked out on, or later. |
| "Twice a month needs two different pay days, such as the 15th and the 28th." | Pick two different days. |
| "Once a month needs one pay day, such as the 28th." | Pick one day. |
| "A pay day is from the 1st to the 28th of the month, because every month has a 28th. Pick 28 for the last day of the month." | Pick a day from 1 to 28. |
| "Pay is worked out from 0 to 30 days after the period ends." | Pick 0 to 30 for Worked out on. |
| "Pay day is from 0 to 30 days after the period ends." | Pick 0 to 30 for Paid on. |
| "Pay is worked out from 0 to 30 days before the pay day." | Pick 0 to 30 for Worked out. |
| "Enter the first pay period's first day as a date, such as Dec 6, 2026." | Type a real date. It must be a Sunday. |
| "Payroll is set up by a company, and you are not signed in at one." | Sign in at your company. |
| "No pay period can be written until the Owner or an Admin sets the Sunday the first pay period starts on, in Settings." | Set the first Sunday. |
| "Pay periods are written at most a year ahead, through [date], because holidays further out are not known and a written pay day never moves." | Pick an earlier day. |
| "The pay period [dates] was written under a pay rhythm the company no longer uses. ..." | Payroll decides how to move to the new rhythm. |

## Who can do this

| Act | Permission | Held by default |
|---|---|---|
| Read the pay schedule | Any seat at the company | Everyone, so a worker can see when they are paid |
| Change the pay schedule or holidays | `settings.manage` | Owner and Admin |
| Read written pay periods | `payroll.read` | Seats granted it |
| Write pay periods ahead | `payroll.run` | Seats granted it |

A refused move of the first Sunday is kept on the activity log before the refusal is sent.
