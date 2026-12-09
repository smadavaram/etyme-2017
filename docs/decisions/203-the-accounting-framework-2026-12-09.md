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
