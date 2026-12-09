# The payroll file for an outside provider, and pay stubs

For Payroll, HR and workers: how Etyme gives your payroll provider hours and gross pay, and what a pay stub shows.

Etyme gives hours and gross pay. It does not work out tax or move money. The screen says: "Your payroll provider collects each person's W-4, bank details and tax number. This file carries hours and gross pay."

## 1. Download the pay file for a period

1. Open **Accounting › Payroll**.
2. Pick a pay period in the period list.
3. Press **Download pay file**.
4. Give the file to your payroll provider.

A period not worked out shows a sentence in the button's place.

### What the file holds

One line per person with hours in the period. Figures are in whole currency.

| Column | Meaning |
|---|---|
| Name, Pay rate, Currency | The person, the rate and the currency |
| Hours, Overtime hours, Overtime premium, Gross pay | What is still to pay |
| Paid already | What earlier runs paid in this period |
| Period start, Period end, Pay day | The period and its pay day |
| Status | "Not worked out yet", "Worked out, not paid", "Part paid", "Paid" or "Nothing to pay" |
| Held off this pay | A week held for an answer |

Hours already paid are taken off, so no week is paid twice.

## 2. Answer a held long week

A W-2 week over 40 hours is held for a person nobody has said is exempt. It stays off the run and the pay file until payroll records an answer.

1. On **Accounting › Payroll**, read the held line above the table.
2. On the person's row, press **Not exempt**, or **Exempt…** and choose which exemption.
3. The week is then paid once, in its period.

## 3. Read the payroll agent's draft

On **Accounting › Payroll**, a panel shows "Draft by the payroll agent, not run". It shows what a run would hold for an ended period, and pays nobody. You still press **Calculate**, then **Process**.

## 4. Pay back pay for a past-dated raise

Back pay is put forward for approval. It is never paid silently.

1. Open **Today › Rate history**.
2. On an approved rate change, read the line "… proposed" and its reason.
3. Press **Pay off cycle**.
4. Answer "Pay it now as an off-cycle payment?" with yes.

It posts to the period worked, not the pay day.

## Pay a one-off bonus

1. Open **Payroll**. On the person's row, beside the status, press the **+** icon, **Pay [name] a bonus**.
2. Give the amount, the day under **Paid on**, and the reason in a sentence.
3. Press **Record bonus**.

- A bonus is for your own employee, paid by payroll. A 1099 or corp-to-corp line is refused. Add the amount to their invoice.
- The bonus is recorded once. The same bonus sent twice says it is already recorded.
- Recording it writes one pay stub. The period's pay file lists it under paid already.

## 5. Read the pay stubs

1. Open **Accounting › Payroll** and go to **Pay stubs**.
2. Pick a period in **Pay period**. With none picked, the latest period with stubs shows.

| Stub column | Meaning |
|---|---|
| Hours, Gross pay | What the run released |
| Status | **Issued**, with the date on hover |

A stub is written when a run releases the pay. It is fixed once issued. Totals are per currency and never added across currencies.

Workers: a stub shows hours and gross pay only. Tax and net pay come from the payroll provider.

## 6. Check when final pay is due

1. On a stub row, press **When is final pay due**.
2. If known, press **She resigned** or **She was let go**.

It shows her last day and the pay day of its period.

The state deadline is **Not live yet**. No state rule is confirmed with a source, so the screen gives no deadline. It asks you to check the date with HR before the last day. With no state on the site, it says the state is not recorded.

## What stops you

| The sentence | The fix |
|---|---|
| "A pay file comes from one of your pay periods, so no hour is paid twice. Pick a pay period above." | Pick a pay period, not a month. |
| "This list shows accepted hours whether or not they were paid. Download the pay file from the Payroll page instead." | Use **Download pay file** on the Payroll page. |
| "The payroll file is everybody's wages, so only the people who run payroll may download it — AP & Payroll, Finance, the owner and the admin." | Ask a seat that runs payroll. |
| "No pay period starting [date] is written." | Pick a period from the list. |
| "[Name] has no last day recorded on this pay line, so final pay has no date yet." | Record her last day on the contract. |
| "Say whether she resigned (VOLUNTARY) or was let go (INVOLUNTARY)." | Press **She resigned** or **She was let go**. |
| "There is no back pay proposed on a line your company pays." | Nothing is owed on that change. |
| "The back pay for [period] is [amount], not [amount]. Pay what the books say, or record a correction for the difference with its own reason." | Pay the amount shown. |
| "A change nobody has approved pays nothing, so it owes no back pay." | Approve the rate change first. |

## Who can do this

| Act | Permission the route checks |
|---|---|
| Download the pay file, read drafts, stubs and final pay | `payroll.read` |
| Run payroll, pay back pay off cycle | `payroll.run`, and a verified Owner at the company |
| See back pay on Rate history | `consultants.cost` |
