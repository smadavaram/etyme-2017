# 203. The accounting framework: one ledger, company rules on top (lead, on Sharath's word, 2026-12-09)

Sharath: "I think you know a lot more than me - you know to design
framework and employers can have their rules accordingly."

So the lead settles the framework; each policy that differs between
employers is a company setting with a default. Builds on 196, 197, 198,
199, 200, 201, 202. The flows are drawn at the money-flows page.

| # | Question | Framework | Company setting (default) |
|---|---|---|---|
| 1 | The entries | As drawn: nothing at submit; at approval sell Dr 1150 / Cr 4000, W-2 Dr 5000 / Cr 2150, supplier Dr 5050 / Cr 2160; bill Dr 1100 / Cr 1150; invoice receipt Dr 2160 / Cr 2100; payroll result from the register; reversals, never edits | — |
| 2 | Bank clearing | 1210 Bank clearing between "released" and "bank confirms", only when Etyme sends the bank file. When the client's ERP pays, Etyme posts no cash entry and marks the item paid on the ERP's answer | Payment path per kind of payment: Etyme bank file / own ERP (Etyme bank file) |
| 3 | Late days | Revenue and cost post in the period the day was worked while that period is open; once closed, in the first open period. Billing follows 198 | — |
| 4 | Accrued vs payroll gross | The difference posts to 5000 Consultant pay as a payroll true-up line, with its reason | — |
| 5 | Employer burden | From the provider's register | Estimate at approval as a percentage, reversed by the register (off) |
| 6 | Payroll taxes | Posted from the register to 2420 and 2200 | Who remits: the payroll provider / the firm (provider). Firm-remits pays through the vendor payment wizard |
| 7 | Salary run day | The run opens N working days before the pay day of the company's schedule | N (3) |
| 8 | Firm in the middle | Posts both its sell line and its buy line for the same week | — |
| 9 | W-2 expenses | Owed to the worker in 2430 Expenses owed to workers | Paid with the next salary run outside taxable pay / as a separate payment (with the salary run) |
| 10 | Expense types | A company list, added without a release; each type holds an account, receipt-above amount, cap, rate, billable default (the agreement wins), taxable flag. Starting list as drawn | Each type's account (5200) |
| 11 | When W-2 pay waits | Decision 202 | On client approval / on employer's acceptance (client approval) |
| 12 | Unapproved weeks at month end | Not posted by default; nothing guessed | Estimate at month end and reverse on day 1 (off) |
| Fee | "Settled through Etyme" (175) | Recorded as paid in Etyme, whichever path paid it | — |

Never: Etyme moves money, forces a wage-payment rule (202), or edits a
posted entry. Money figures stay one definition on every screen.

Dec 20 (Tapin's first cycle): 1, 2, 3, 4, 6, 7, 8, 11 and the settings
they need, the payroll register import with net + withholdings = gross,
and the salary run and vendor payment wizards (T7). After Dec 20: 5, 9,
10, 12 and the expense type list (with the accountant pack, A7).

## Amendment: expenses follow the three standard ERP models (lead, 2026-12-09)

From a reference expense-posting flow Sharath shared:
1. Paid back as a payee: approval posts Dr Expense (+ recoverable tax) / Cr Worker payable (2430);
   the payment run posts Dr 2430 / Cr 1210 Bank clearing; the bank statement posts Dr 1210 / Cr Cash.
   A W-2 worker's payable may instead clear in the salary run (row 9 default).
2. Paid by an outside expense-pay service: Dr Expense / Cr Expense-pay clearing; the service's
   settlement file posts Dr clearing / Cr Cash. A company setting, after Dec 20.
3. Month end: incurred but not yet approved expenses may be accrued (Dr Expense / Cr Accrued
   expenses) and reversed on the first day of the next period (row 12, off by default).
   Approved but unpaid is never accrued again: it is already in 2430.
Every posting sends its status (posted or error) back to the expense record. A recoverable tax
line is kept apart from the expense. Company cards: after Dec 20, cleared against the card statement.

## Amendment: timesheet money follows the same three models (Sharath asked, lead, 2026-12-09)

The approved week posts the same in every case (accrued wages for W-2, GR/IR for a supplier).
What differs is who pays, chosen per company and per kind of payment (W-2 pay, supplier pay):
1. Paid from Etyme's bank file: payment run posts Dr 2410 Net pay / Dr 2100 AP, Cr 1210 Bank
   clearing; the bank statement clears 1210 to Cash. Supplier told when the bank confirms.
2. Paid outside by a payroll provider or an employer-of-record: Etyme sends hours and gross,
   posts Dr 2150 / Cr 2400 Payroll clearing; the provider's register and settlement file clear
   2400 (net, withholdings, employer taxes). No cash entry in Etyme until the file comes back.
3. Paid outside from the company's own ERP: Etyme sends the coded lines and posts no cash;
   the ERP's paid or rejected answer marks the receipt paid and clears AP.
In every model: the one gate (mayPayInvoiceReceipt) decides what may be paid; each posting
reports posted or error back to the week; a line never paid twice; unconfirmed reads unconfirmed.

## Amendment: vendor payments follow the same three models (Sharath asked, lead, 2026-12-09)

The supplier's invoice clears GR/IR into AP the same way in every case. Who pays is chosen per company:
1. Etyme's bank file: Dr 2100 AP / Cr 1210 Bank clearing; the bank statement clears 1210 to Cash.
2. An outside payables service pays on the company's behalf: Dr 2100 / Cr AP-service clearing;
   its settlement file clears to Cash. After Dec 20.
3. The company's own ERP pays: Etyme sends the approved receipt, records no cash; the ERP's
   paid or rejected answer clears AP.
In every model: one gate (mayPayInvoiceReceipt), bank details confirmed by the payer, a
remittance advice to the supplier on the paid day, partial payment leaves the rest open,
a payment hold carries its reason, a line is never paid twice.

## Default (Sharath, 2026-12-09)

"The framework is offered — most employees spend out of pocket and collect once approved."
The default for every company is model 1 for expenses: the worker pays out of pocket and is
paid back after approval (W-2 in the next salary run; others by the payment run). The other
models are offered settings, off until a company picks one.

## Setting: when a billable expense is paid back (Sharath, 2026-12-09: "Or when clients pay")

A company setting, per kind of worker (W-2, 1099, C2C, supplier):
- on approval (default), or
- when the client pays the bill that carries the expense.
"When the client pays" applies only to an expense billed to a client; one that is not billable
is paid back on approval. A partly paid bill pays back nothing until the line is paid. Under
decision 202 Etyme never blocks this choice; the worker's own page shows the reason it waits
("Waiting for Acme to pay bill 1042") and how long it has waited.

Default changed (Sharath, 2026-12-09: "Especially expenses people practically reimburse when
client pays"): for an expense billed to a client, the default is "when the client pays". An
expense not billed to anyone stays "on approval". A company may switch either.
