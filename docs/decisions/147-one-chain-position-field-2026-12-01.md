# 147 — One chain-position field, End client only, and a party's objective — 2026-12-01

## The ruling

Sharath's Dec 1 taxonomy ruling, relayed by Pax on 2026-12-01 (D-006; the
answers are in `docs/queued/2026-12-01-d004-d007.md`). It supersedes record
110 ("Customer and client are the same, and Kind is one fact") and the
2026-11-12 rule that Kind and position are two facts.

1. The Companies page and the company record show **one chain-position
   field**. Above the tenant: End Client, MSP, Prime Vendor, SI (project
   integrator). Below: Supplier only. The word "Vendor" leaves every screen
   as a separate axis, and the Kind column is removed from screens.
2. A company may hold several positions (for example SI and Supplier). The
   Companies page counts companies and positions apart and says what each
   count counts. Before this, Total 33 sat beside Customers 17 + Suppliers
   17 = 34, which double counted.
3. Migration, nothing deleted: Supplier stays Supplier. Customer becomes
   "Customer, type not set" until a person picks; End Client is never
   inferred. A company whose old Kind is MSP reads MSP, GSI reads SI. A
   register row of PRIME reads Prime Vendor, MSP reads MSP.
4. CONSULTANT_CORP and UNCLASSIFIED stay in the database, and every gate
   that reads them is unchanged. Only screens change.
5. **Firm class**: a value on the tenant's own record of the other party,
   set and edited by the tenant's Owner only: "End client only". Where set,
   the Supplier direction is never offered for that party and is refused in
   a sentence, logged first.
6. **Objective**: free text on the tenant's record of the party, with a
   free-text gap list under it typed by the tenant's people, shown on the
   party's page. A gap marked complete raises a card in the decision queue.
7. Made-up firms only in code and tests.

## What was built

- `Counterparty.customerType` (nullable, additive) on the CLIENT row:
  END_CLIENT, MSP, PRIME or SI. Every gate reading CLIENT/SUPPLIER is
  unchanged. The carry-over from the old Kind is read at the time of
  reading (`chainPositionsOf` in `lib/counterparty/chain`), so nothing is
  rewritten and nothing needs a hand-run backfill.
- `PartyRecord` (one per pair: firm class, objective) and `PartyGap`.
- `PATCH /api/companies/:id/party` (customer type, firm class, objective),
  `POST .../party/gaps`, `PATCH .../party/gaps/:gapId`.
- The End client only refusal on Extend to Supplier, on a supplier row
  written through `/api/counterparties`, and on Add a company for a firm
  already on Etyme.
- A gap marked done writes one question on the one approval route (twin act
  `party.gap.closed`, `lib/twin/party-gap-card`), read as a card by whoever
  holds `vendors.manage`. Its yes notes it on the ledger and changes
  nothing else.

## Not built, and why

- Supplier rows written by other domains' routes (approving a supplier, an
  agreement, a trade link) do not yet ask the firm class. Each owner is told.
- Add a company no longer offers "own company, one person" as a choice,
  because the Kind left the screen. Such a firm is recorded by its
  position; its Kind is no longer set from the screen.
