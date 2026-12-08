# 188 · Build and release every day; contracts are independent sell and buy, joined by a master

2026-12-07 · Sharath: "contracts 2017 was buggy and we could never go to market
with it, but in 2017 with limited resources it was the best we could ...
independent buy and sell contracts but joined together with a master for
profitability ... no weekend work, lets do this every day."

## 1. Every day, not weekends (supersedes decision 107's weekend-only window)

| Before (107) | Now |
|---|---|
| Deploys on Saturday and Sunday only; one item each weekend | Build every day and release every day a cut is green |
| A weekday finding waits as NOT RELEASED for the weekend | A finding is fixed and released in the next daily cut |

Unchanged: every gate (release check, saved walks, screen by screen 187, the
five gates 173); Pax decides each deployment (131); never load or simulation
on production; the tester's production retest is acceptance. The skills
`etyme-daily-cut` and `etyme-daily-release` run the loop.

## 2. Contracts: 2017 is history, not the model

The 2017 contract code is not ported. The model stands as decision 47 records it:

| Piece | What it is |
|---|---|
| Sell contract | Independent: what we bill the customer. The customer's PO (our sales order) belongs with it |
| Buy contract | Independent: what we pay a supplier, or payroll for our own W-2. Our PO to a supplier belongs with it; a W-2 line has no PO |
| Master | Joins a sell and its buys for profitability only (`ProjectOrder`) |
| Agreements | Listed on each contract; a worker who is not an employee may be a party (open: signing, decision 123) |

Work package 6.5 of the sprint shows the PO and agreements on each contract
(docs/plans/contracts-2017-review-2026-12-07.md).

## Clarified by Sharath, 2026-12-08

"Buy contracts will have POs. Sell contracts will have SOs (PO issued by layer
above)." The order a firm issues to its supplier is a PO on the buy contract.
The PO the layer above issues to the firm reads as an SO on the firm's sell
contract: one document, named by the end that reads it (`lib/order-naming`:
the buyer reads "Purchase order", the seller reads "Sales order").
