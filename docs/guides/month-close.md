# Month close

For Finance and Owners: close a month in your books, and what happens to work dated in a closed month.

## What closing does

| Item | What happens |
|---|---|
| Your books | Closed through the last day of the month you choose |
| A posting dated in a closed month | Books on the first day of the first open month |
| Any other money event dated in a closed month (a receipt typed in, a credit note, a payment, a bank confirmation, a reversal) | The same: books on the first day of the first open month |
| Its date worked | Stays on the posting as the document date |
| A posted entry | Never edited. A correction is a reversal |
| Reopening | Opens the last closed month only, with a reason |

## Close or reopen a month

A screen for this: **Not live yet**. The route is live today.

| Act | Request | Says when refused |
|---|---|---|
| Close | `POST /api/settings/posting-periods` with `action: CLOSE` and `month: YYYY-MM` | "[Month] has not ended yet, so it cannot be closed." · "[Month] is already closed." |
| Reopen | The same, with `action: REOPEN` and a `reason` | "Say why [month] is reopened." · "No month is closed, so there is nothing to reopen." |

Every close and reopen is kept as a posting-period event. A reopen is also on **Settings › Activity log**.

## At month end, before you close

| Check | Where |
|---|---|
| Weeks filed and not approved | **HR › Timesheets** |
| Bills raised and not sent | **Accounting › Receivables** |
| Invoice receipts not booked | **Accounting › Payables** |
| Received and not yet invoiced (GR/IR) | Read the accrual by order and person. A listing screen: Not live yet |

Etyme posts nothing extra at month end. Unapproved weeks are not estimated.

## Who can do this

| Act | Needs |
|---|---|
| Close or reopen a month | `codes.manage`: Finance or the Owner |
