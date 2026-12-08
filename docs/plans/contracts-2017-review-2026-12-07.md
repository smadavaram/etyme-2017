# 2017 and today's contract model, checked against Sharath's statement of 2026-12-07

I read the code myself to check the key citations: schema.prisma:4593-4599, 4937-4948, 3229-3235 and 5226-5238. Both earlier reports are accurate. Nothing in the repo was changed.

## 1. Point by point

| Sharath's point | 2017 | Today | Gap |
|---|---|---|---|
| A PO we receive (our sales order) belongs to the sell contract | No PO field anywhere. The only stand-in is the SC_ contract number. | `SellContract.workOrderId` points at the WorkOrder (schema:4593-4595). The same row reads as our sales order (order-naming.ts:61-82). | It is a link, not ownership. One order holds many sell lines. On screen the PO is a separate page, not part of the contract. |
| A PO we send belongs to the vendor buy contract | No PO field. The only stand-in is the BC_ number. | `BuyContract.workOrderId` is "the PO this company issued to the sub-vendor" (schema:4939-4947). The award route writes it (award route:866-925). | Same: a link, not ownership. It exists only when a vendor is set (correct). |
| Each contract involves agreements | Each side keeps its own papers: send documents and request documents, plus signatures (sell_contract.rb:82-86; buy_contract.rb:129-134). | `SellContract.msaId` (schema:4553). The buy order takes its agreement from the buy-side MSA (award route:744-746, 892). Papers are DocumentRequirement rows on each line (schema:8535-8560). | A buy line has no agreement field of its own; it reaches one only through its order. There is no "agreements on this contract" list. |
| A candidate may be a party even when she is not an employee | `Contract.candidate` and `BuyContract.candidate` are on every type (contract.rb:76; buy_contract.rb:123). `buy_emp_req_docs` asks her for papers even when a vendor is paid (:133). | She is on the line: `SellContract.personId` and `BuyContractCandidate` (schema:4547, 5063-5078). Her papers are `owedBy WORKER`. | No agreement can name her. MasterAgreement knows only a vendor company and a client company (schema:3229-3235), and AgreementSignature only VENDOR or CLIENT. A 1099 worker cannot sign as a party. |

## 2. What 2017 did that today drops

- **Signature columns on the contract itself** (`received_by_signature` and `sent_by_signature`, contract.rb:28-31). **Drop.** Signing belongs to the agreement and to the customer's own e-signature app (decision 80).
- **Papers asked of the employee, on the buy side, whoever is paid** (`buy_emp_req_docs`, buy_contract.rb:133). **Keep.** Today already does this with DocumentRequirement rows `owedBy WORKER`. Nothing to add.
- **Parent and child contract chain** (contract.rb:73, 79). **Drop.** Today `supplierSellContractId` and ContractLink (schema:5226) do this job, and the client never reaches below its supplier (decision 119).
- **Encrypted SSN on the buy contract** (buy_contract.rb:11, 202-207). **Drop.** It belongs on the person's own record, masked (decision 99).
- **Customer contacts on the sell side and vendor contacts on the buy side** (sell_contract.rb:80; buy_contract.rb:126). **Keep as an idea.** Check whether today's lines carry named contacts before building anything. I did not verify this.
- **`contract_type` on the header with nine values** (contract.rb:59). **Drop.** Today's `ContractType` on the line is cleaner, and the "crop" typo does not come back.

## 3. Smallest changes to make today match his statement

1. **Show the PO inside the contract.** Screen only, no schema change.
   - The sell contract page shows "Customer PO {number}: ceiling, used, left" from `workOrderId`.
   - The buy contract page shows "Our PO to {supplier}" the same way.
   - The PO page stays as the list of all orders.
2. **Let the PO be added from the contract.** Screen plus route.
   - Add "+ Add PO received" on a sell line with no order, and "+ Add PO sent" on a vendor buy line with no order.
   - Both reuse `POST /api/purchase-orders` and then set `workOrderId`. The existing record-order.tsx flow covers this.
3. **Show the agreement on each contract.** Schema change, queued through etyme-architect.
   - Add `BuyContract.msaId`, matching `SellContract.msaId`, so the buy line names its agreement directly even when it has no order.
   - Both contract pages list "Agreements on this contract".
4. **Let an agreement name a person.** Schema change, queued through etyme-architect.
   - Give `AgreementSignature` an optional `personId` and add a WORKER party value, or create a small independent-contractor agreement that names the person.
   - Without this, a 1099 worker cannot sign as a party.
   - A corp-to-corp worker keeps signing through her own company. A third-party worker signs nothing with us; she signs with her own employer.
5. **Tests in plain English.** Add sentences such as:
   - "a sell contract shows the customer PO it bills against";
   - "a 1099 contract names the worker as a party to its agreement";
   - "a W2 buy contract has no PO".

## 4. Conflicts with rulings of record

- **Decision 47 (one document: a header and its lines).**
  - "Part of the contract" must not mean one PO per contract. One order covers many lines ("five contractors ... is five contracts and one order", schema:4593-4594).
  - Treat his statement as what the screen shows (changes 1 and 2), not as copying the order into each line. Otherwise the ceiling splits and the money no longer adds up.
  - The CLAUDE.md rule "Never offer New sell contract or New buy contract as a document of its own" still holds.
- **The W2 rule** (CLAUDE.md Money; schema:4942-4943): no PO is ever sent to our own employee. "PO sent is part of the buy contract" applies only to a vendor buy line.
- **Decision 119 and the sub-vendor rule.** The PO we send down must never appear on the client's view of the sell contract. The award route already hides it (:866-900), and the new screens must keep that.
- **Decision 49.** If a worker becomes a party to an agreement, Etyme still renders no third-party verdict. Signing still goes through the client's own e-signature app (decision 80).
- **Not a conflict but a choice:** whether a 1099 worker signs her agreement through Etyme is a signing question. That is the owner's to decide, not an agent's (decision 123). Changes 1 and 2 can go ahead without it.

Files: /home/user/etyme-2017/prisma/schema.prisma, /home/user/etyme-2017/src/lib/order-naming.ts, /home/user/etyme-2017/src/app/api/submissions/[id]/award/route.ts, /home/user/etyme-2017/docs/decisions/47-agreement-order-contract-one-document-a-header-and-its-lines.md, /home/user/etyme-2017/LEGACY_RULES.md