# Billing by service period

For Accounts Receivable and Owners: which days go on which bill, and what happens to a week that crosses a month end.

## The rule

| Case | What happens | Live? |
|---|---|---|
| A bill line for a week | Carries its service period: the week's days inside the bill's dates | Yes |
| A week crosses a month end, earlier bill not sent | Each month's bill takes its own days | Yes, by your straddle setting |
| Days after the bill's end date | Wait for the next bill | Yes |
| A day already on a bill line | Never billed again | Yes |
| A sent bill | Never changes. It is corrected with a credit note | Yes |
| Earlier month's bill already sent, a late day approved | Goes on the next bill as its own line, marked with its month | Yes |
| Earlier month has no bill at all | Its days go on the next bill as their own line, marked with their month | Yes |
| Earlier month's bill still a draft | Its days wait for that draft | Yes |

**Bill this week** drafts the bill for the period the week ends in. It takes that month's days, and any earlier month's days no bill holds, as a separate line.

The three-way check adds a week's lines on one bill together and compares them to the hours approved for those days.

## An example

A week runs Sunday Nov 29 to Saturday Dec 5.

| Bill | Days it takes |
|---|---|
| November bill, not yet sent when the week is accepted | Nov 29 and Nov 30 |
| December bill | Dec 1 to Dec 5 |
| December bill, when November had no bill or was already sent | Two lines: "Nov 2026 work" for Nov 29 and Nov 30, and Dec 1 to Dec 5 |

## How to bill

1. Open **Accounting › Receivables**.
2. Raise the bill for the engagement and the dates.
3. Open it. Read each line's dates.
4. Press **Send**.

See "Bills and credit notes" for sending, withdrawing and voiding.

## Who can do this

| Act | Needs |
|---|---|
| Raise and send a bill | `invoices.issue` |
