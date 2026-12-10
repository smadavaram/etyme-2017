# 208. Open items and clearing for AP and AR; dunning (Pax, Architect, 2026-12-10)

Direction: solve the open money gaps the way an enterprise ERP does for payables and receivables; invent no new pattern.

## Payables
- The three-way match (the order's terms, the receipt of the service, the supplier's invoice) creates a supplier open item with its ledger entry at receipt or invoice.
- The payment run is an automatic payment program: it selects due open items by due date and payment terms, proposes, pays, and clears them against bank clearing.

## Receivables
- A bill creates a customer open item at billing. An incoming payment clears it.
- Overdue bills run through a dunning procedure on the owner's cadence: day 3 soft nudge, day 7 soft nudge, day 14 hard lock. Overdue bills and payments only; it never touches the I-9.

## Throughout
Every money event is an open item until its payment or receipt clears it. Nothing is marked paid by editing the original document.

## Also directed (Pax, 2026-12-10)
- No deploy before Dec 20 and no demo cut; the release is Dec 20 on the owner's word.
- The cross-month bill flag is held for release day; Pax confirms it then.
- The review step is never dropped: the builder never grades its own work.
- Questions go to Pax, batched; only true escalations reach the owner, through Pax.
