# Terms of Service: proposed update for the new pricing, 2026-12-07

**DRAFT for Sharath's review. Not on any page.** The live text is
`src/lib/legal/terms-text.ts` (published 2026-11-22, record 110). It is not
changed here. Price and legal wording are the owner's; nothing goes live
before his yes, and the clauses at the end need a lawyer first.

Sources: decisions 126, 155, 169; `docs/pricing/gap-list-2026-12-07.md`; the
model as relayed on 2026-12-07 (decision 175 is not in the repository yet,
so every number below is the relay's, to be checked against 175).

## What changes

| Section | Today | Proposed | Why | Needs |
|---|---|---|---|---|
| 1. Definitions | No seat, flow, credit or partner terms | Adds Seat, Free Seat, Flow, Owned Flow, Etyme-Originated Flow, Settled Amount, Credits | The fee sections need them | Owner: who is a "viewer"; what makes flow "Etyme-originated" (gap Q6, Q8) |
| 9. Fees and billing | "Free while being tested. No price has been set." | Seats $19 after 60 days; flow fee 3%/1% or 2%/2% on settled amounts; client fee 1%, $25 floor, $99 cap, $199 minimum | New model, decisions 169 and 175 | Owner: every number; lawyer: fee-on-settlement wording |
| 9A. Credits and AI usage (new) | Nothing | Prepaid credits, packages, never expire, drawn only on completed actions, caps, included allowance, own key at no credit cost | New model | Owner: package sizes (see note) and the allowance size |
| 9B. Payment methods and invoicing (new) | Nothing | Payment links for seats, credits and invoices up to $1,000; bank transfer or wire above; flow fees on one monthly invoice on Net terms | New model | Owner: Net days; naming the payment provider |
| 9C. Etyme's fees only (new) | Section 8 says no automated result releases a payment | Etyme bills only its own fees and never holds or moves a Client's payments to its Suppliers | "Etyme never moves money" (CLAUDE.md Money) | **OPEN: merchant of record.** Owner and lawyer |
| 9D. Taxes (new) | Nothing | Taxes are added where the law requires; no rates | No tax engine chosen (gap Q1) | Lawyer |
| 9E. Refunds (new) | Nothing | Unused credits never expire; refunded only where the law requires | New model | **Owner confirms**; lawyer |
| 9F. Partner programs (new) | Nothing (affiliates 40/20 never reached the terms) | One pointer to separate Partner Terms; the rates live there | Partner rates change more often than the Terms | Owner: Partner Terms text (outline below) |
| 9G. Changes to prices (new) | Section 15 only updates the date | 30 days' written notice; founding firms keep written terms | Pricing rule in CLAUDE.md | Owner: notice period |
| 13. Suspension and termination | Customer may leave; Worker may be forgotten | Adds: unpaid after the free 60 days, the account goes read-only, nothing deleted, agents stop; empty credits stop AI only | Decision 126 | Lawyer: notice before read-only |
| Privacy Notice and DPA | No payment provider; "no payment card data is held" | Add the payment provider to the sub-processor tables only if it receives personal data; keep "no card data held" true | Payment links are run by an outside provider | **Owner approves naming it**; lawyer |

Note on credit packages: the relay of 2026-12-07 gives $20 for 650, $99 for
3,300 and $399 for 13,300 (about $0.03 a credit). The gap list quotes a
different set (100, 600 and 3,000 credits, with actions costing 1, 4 or 16
credits). This draft uses the relay's numbers. The owner should say which is
right before anything is published.

## Proposed text

### 1. Definitions (lines added)

- **"Seat"** means access for one Business User who acts for a Customer as an administrator or user.
- **"Free Seat"** means access for a Worker, for a Client's Business User, or for a viewer. A Free Seat is never charged. [Owner: define "viewer".]
- **"Flow"** means money a Client pays a Supplier, or a Supplier pays another Supplier, for work recorded in the Services.
- **"Owned Flow"** means Flow between companies that already worked together before Etyme connected them. **"Etyme-Originated Flow"** means Flow from work that Etyme matched or introduced. [Owner: confirm the test.]
- **"Settled Amount"** means the part of an invoice that the payer has actually paid, after any credit or reversal.
- **"Credits"** means prepaid units used to pay for actions the Services' agents complete.

### 9. Fees and billing

**Free period.** Each Customer's Seats are free for 60 days from the day the Customer's account opens.

**Seats.** After the free period, each Seat costs $19 a month. Workers, Clients' Business Users and viewers are not charged.

**Flow fees.** Etyme charges a fee on Flow that runs through the Services:

| Kind of Flow | Buyer pays | Seller pays |
|---|---|---|
| Owned Flow | 3% | 1% |
| Etyme-Originated Flow | 2% | 2% |

A flow fee is charged on the Settled Amount only. It is never charged on an invoice before it is paid, or on an amount later reversed.

**Client fee.** A Client pays one monthly fee for each active contractor: 1% of what that contractor was billed in the month, at least $25 and at most $99. This fee includes the Client's Seats, the Client's share of flow fees and an included allowance of Credits. A Client pays at least $199 a month in total. [Owner: confirm "active contractor" means billed in the month.]

**Founding firms.** A firm that agreed terms with Etyme in writing before these Terms keeps those terms for as long as that writing says.

### 9A. Credits and AI usage

- Agent actions use Credits. Credits are bought ahead, in packages: $20 for 650 Credits, $99 for 3,300 Credits, or $399 for 13,300 Credits.
- Credits never expire.
- Credits are drawn only when an action is completed. A failed or stopped action draws nothing.
- Each Customer has daily and weekly limits on agent actions. The Services show them and warn before a limit is reached.
- Some plans include an allowance of Credits each month, shown on the Customer's billing page.
- A Customer may use its own model account and key. Actions run on its own key use no Credits.
- When Credits run out, agent actions stop until more are bought. The rest of the Services keep working.

### 9B. Payment methods and invoicing

- Seats, Credit packages and invoices of $1,000 or less are paid through a payment link that Etyme sends. Etyme keeps no card on file.
- An amount over $1,000 must be paid by bank transfer or wire.
- Flow fees are billed on one invoice each month, payable within [30] days. [Owner: Net days.]
- Payment links are processed by an outside payment provider, named in our Privacy Notice. [Owner approves naming it.]

### 9C. Etyme charges only its own fees

Etyme bills only its own fees. Etyme never holds, receives or sends the money a Client pays its Suppliers, or a Supplier pays another Supplier. That money moves through the Customers' own banks and systems. [**OPEN, for confirmation:** whether Etyme acts as merchant of record for its own fees. This clause must stay true either way.]

### 9D. Taxes

Prices do not include taxes. Etyme adds sales, use, value-added or similar taxes where the law requires it, and shows them on the invoice.

### 9E. Refunds

Unused Credits never expire. Fees paid, including for Credits, are not refunded, except where the law requires a refund. [**Owner confirms.**]

### 9F. Partner programs

Etyme runs partner programs for firms that refer or support Customers. Their rates and rules are in separate Partner Terms, which a partner accepts before joining. These Terms do not make anyone a partner.

Outline of the Partner Terms, for the owner (not for this page):
- Referral: 30% of the referred firm's subscription for its first 12 paid months, then 10% while it pays. [Owner: "while it pays" or "for life".]
- Client Partner: 25% of the net flow fee for months 1 to 24, then 10%.
- Paid on fees actually collected, net of refunds, processing costs and taxes; never on a Client's gross spend.

### 9G. Changes to prices

Etyme will tell a Customer in writing at least 30 days before a price change applies to it. A Customer that does not accept the change may stop using the Services before it applies. Founding firms keep their written terms.

### 13. Suspension and termination (lines added)

**Unpaid fees.** If fees are not paid after the free period ends, Etyme will tell the Customer and then make its account read-only. A read-only account can sign in and read and export its records. It cannot add or change records, and its agents stop. Nothing is deleted. Paying the amount due restores the account.

**Credits.** An empty Credit balance stops agent actions only. It does not make the account read-only.

## Clauses that need a lawyer before publishing

1. **9C, merchant of record**: whether Etyme collecting its fees as merchant of record is consistent with "Etyme never holds or moves the money"; money-transmitter exposure if a flow fee is ever deducted from Flow.
2. **9, flow fee on the Settled Amount**: how Etyme learns an invoice settled, and what happens when a payment is later reversed.
3. **9, client fee all-in**: that the cap, floor and minimum read as one price and not as separate charges.
4. **9D, taxes**: which states and countries require collection on software and on percentage fees.
5. **9E, refunds**: consumer and state rules on prepaid balances; whether non-expiring Credits are unclaimed property.
6. **9F, Partner Terms**: a separate agreement; commission disclosure rules.
7. **9G, price changes**: whether 30 days' notice and the right to leave is enough to bind existing Customers.
8. **13, read-only on non-payment**: notice before suspension; keeping access for records the law requires a Customer to keep.
9. **Privacy Notice and DPA**: adding the payment provider as a sub-processor, and keeping "no payment card data is held" true.
