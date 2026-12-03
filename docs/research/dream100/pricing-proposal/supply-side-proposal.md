# Supply-side pricing: a proposal to change record 127

PROPOSAL ONLY — not applied. Record 127 and record 144 are unchanged. This comes back to Sharath for his yes before anything changes.

## The basis

Sharath, Nov 29, relayed by Pax: "Nobody will pay us $20 and 12000. On the supply side."

The model: suppliers pay, as in the industry norm the competitor map found (MODEL-1: a share of spend; the leading mid-market VMS, VMS-A, is $0 to the client). The client does not pay $20 per active contractor, and does not pay the $12,000 yearly fee.

Nothing in code, pages, tests, CLAUDE.md or `docs/decisions/` was changed for this. Every buyer number below is from simulated panels, not customers.

---

## Part 1. Proof (what the files say)

### 1.1 Fee levels in the competitor map

Source: `docs/research/dream100/competitor-map/report.md`. Codes only.

| Code | Who pays | Level |
|---|---|---|
| MODEL-1 | Supplier, off each supplier invoice | One vendor's example: 0.75% of spend. Used in over 60% of US programs, by a vendor's claim. |
| VMS-A | Suppliers; $0 to the client | Fee on spend, level not published (unknown) |
| VMS-B | Supplier participation fee | Level unknown |
| MSP-L | Mostly suppliers | About 1.5% to 3% of the bill rate, or 2% to 3.5% of spend |
| ERP-H | The agency, for its own back office | About $750 a month (estimate); one $10,000 setup fee reported |

Known risks of MODEL-1, from the map:
- The fee cuts supplier margin, and smaller suppliers drift away.
- Suppliers resist, or send fewer or cheaper people.
- The fee is passed into bill rates: "It is not free. It is priced into the submittals you receive" (a staffing firm).
- The client still chooses the system. Suppliers pay, but they do not pick it.
- The map's own open question (line 185): whether a buyer offered a free supplier-paid VMS would pay $20 plus $12,000. It called this the largest open question.

### 1.2 Panel results (all simulated)

| Panel | Result | Source |
|---|---|---|
| Growing small firms | 16/20 | Corrected figure as relayed by Pax; I did not find it in the files read |
| Small staffing firms | 9/20 | Corrected figure as relayed by Pax; I did not find it in the files read |
| Warehouse pilot (one site, after peak, free) | 10/20 | `run3-security-assumed/report.md` |
| Dream 100 full sale | 1/180 | `run3-security-assumed/report.md` |
| Learn AI at $7 | 60/100 | `docs/research/learnai/report.md` |
| Supplier-first (20 supplier owners) | 0/20, habit 19/20 | `run3-security-assumed/report.md` |

Other things the files say:
- `client-fix/verdict.md`: "Price was not the deciding reason." The $12,000 fee was still named as an objection. The median "getting expensive" answer was $20 to $32.50.
- Run 3: about 9 of 20 supplier owners say their clients' portals are the record, so Etyme is double entry for them.

### 1.3 What the panels did NOT test

**Supplier-paid pricing was never put to any panel.** Every panel priced the client (or the staffing firm's own tenant) at $20 or $19.99. No simulated supplier was asked to pay a fee on a client's record. The only supplier panel (supplier-first, 0/20) tested a route to market, not this price.

---

## Part 2. The math

Every input that is not from the files is labelled **assumption**. Swap your own numbers into the formula.

Common formula:
- Monthly spend = contractors × bill rate × hours a month.
- Hours a month = 40 × 4.33 = 173.2 (**assumption**: full-time weeks).
- Variant (a) revenue = monthly spend × fee %.
- Variant (b) revenue = contractors × fee per contractor.
- Clients to reach $50,000 a month (record 144's goal) = 50,000 ÷ revenue per client, rounded up.

### 2.1 Tapin scale

Tapin's real contractor count and bill rates are **unknown** here.
Assumptions: 5 or 25 contractors; bill rate $75 an hour (data engineering).

Spend: 5 × 75 × 173.2 = **$64,950** a month. 25 × 75 × 173.2 = **$324,750** a month.

| Variant | 5 contractors | 25 contractors |
|---|---|---|
| (a) 0.75% | $487 | $2,436 |
| (a) 1.5% | $974 | $4,871 |
| (a) 3.5% | $2,273 | $11,366 |
| (b) $5 each (assumption) | $25 | $125 |
| (b) $10 each (assumption) | $50 | $250 |
| (b) $19.99 each (today's Starter unit) | $100 | $500 |

Caution: a supply-side fee applies only where Tapin works inside a client's record. Whether Tapin's clients are on Etyme is **unknown**. If they are not, this fee earns $0 from Tapin.

### 2.2 One mid-size warehouse client

Assumptions: 100 contractors across 3 to 4 agencies; bill rate $25 an hour; 173.2 hours a month.

Spend: 100 × 25 × 173.2 = **$433,000** a month. The split among agencies does not change the total.

| Variant | Revenue a month, one client | Clients to reach $50,000 a month |
|---|---|---|
| (a) 0.75% | $3,248 | 50,000 ÷ 3,248 = 15.4 → **16** |
| (a) 1.5% | $6,495 | 7.7 → **8** |
| (a) 2.5% | $10,825 | 4.6 → **5** |
| (a) 3.5% | $15,155 | 3.3 → **4** |
| (b) $5 each | $500 | **100** |
| (b) $10 each | $1,000 | **50** |
| (b) $19.99 each | $1,999 | 25.01 → **26** |

For comparison, today's locked client price for the same client: 100 × $20 = $2,000 a month, plus $1,000 a month from the $12,000 fee = $3,000. But per record 144 the $12,000 fee applies only after the one-site pilot; for a single-site client the locked price is $2,000 a month. So variant (a) at 0.75% ($3,248) brings in more than the locked price for a single-site client, and is close to it after the pilot.

Variant (b) at $10 equals 10 ÷ (25 × 173.2) = **0.23%** of spend here. A per-contractor fee is cheaper for high bill rates and dearer for low ones, as a share of spend.

### 2.3 How it is collected

Etyme never moves money (CLAUDE.md, "Money"). So the fee is **not** taken off payments, unlike MODEL-1's "off each supplier invoice".
Judgement: Proposal: Etyme sends each supplier its own invoice each month. It is computed from the supplier's bills on that client's record (a) or its active lines there (b).

### 2.4 When a supplier refuses to pay

What happens is **unknown**. It is not decided anywhere. Options for Sharath:
1. The supplier's seat on that record goes read-only. It can still file and see weeks already in progress, so workers are paid (like day 61).
2. The client is told, and chooses: pay for that supplier, or the supplier leaves the record.
3. Nothing is blocked; it is a debt Etyme chases.

Judgement: Recommendation: option 2. Option 1 blocks the client's own work, and the client is the customer.

---

## Part 3. Judgement (separate from the proof)

### 3.1 Who pays

Recommendation: **variant (a), a share of spend, starting at 0.75%**, the lowest level in the map. Reasons:
- It is what suppliers already know (MODEL-1).
- At 100 warehouse contractors it earns about what the locked client price earned.
- It sits well under the MSP range (1.5% to 3.5%), so Etyme can say it costs suppliers less than an MSP.

Variant (b) is simpler to explain, but it needs 50 or more mid-size clients to reach $50,000 at $10. Choose it only if a supplier panel prefers it clearly.

### 3.2 What the client pays

Proposal: **nothing for the record**. That is the map's implication, and I agree with it. VMS-A is $0 to the client; any client price is now a comparison Etyme loses.

What a client may still pay for, each already in the rules:
- Consulting at $200 an hour.
- Agent usage, where the client's own seats run agents (see 3.3).

I do not propose a paid client tier now. No client-only feature has been shown to carry a price.

One real tension: the map's suggested line against VMS-A was "You pay for it, so no supplier pays for your system." Supply-side pricing gives that line up. Etyme then competes on the record (papers, tenure across suppliers, the three-way check), not on who pays.

### 3.3 The locked pieces, one by one

| Locked piece | What changes | Needs Sharath's word |
|---|---|---|
| Suppliers free as users inside a client's record (126) | **Inverted.** The supplier is now the one who pays inside the client's record. The architect's "never meter or gate a supplier's access as a user" no longer holds. The recursive rule ("every company is a free user in another's record") breaks for suppliers. | Yes |
| A supplier's own tenant (Starter, $19.99, $1,000, $199 floor) | Proposal: keep Starter for a supplier's own books, its own payroll and bills to clients not on Etyme. The supply-side fee covers only work on a client's record. A supplier must never pay twice for the same line: proposal, a line on a client's record is not counted in Starter. | Yes |
| 60 free days, read-only on day 61 (126) | The client no longer pays, so the clock no longer applies to a client. Proposal: the 60 days apply to each supplier on a client's record (from its first bill there) and to Starter. Day 61 for an unpaid supplier follows 2.4. | Yes |
| Agent usage metering (127) | Unchanged in rate. Who pays: the tenant whose seat runs the agent. A client's own agents are billed to the client; a supplier's to the supplier. | Yes (it creates the client's only bill) |
| Lifetime deals (143) | Unchanged: platform only, no agent allowance. A lifetime deal is a Starter tenant; it does not cover supply-side fees on a client's record. | Yes |
| Affiliate 40/20 (140) | Commission is on subscription revenue today. Proposal: the base becomes the supplier fees Etyme collects from the referred client's record, plus the referred tenant's own subscription. The 12 paid months count months a fee was paid. **Flag:** an agency that refers a client and is paid on that client's spend is what the map flags in VMS-A ("whether the agency commission affects how evenly suppliers are treated is unknown"). That clashes with "The product is even-handed with every supplier". | Yes, before any build |

### 3.4 The four Message-16 items (now in record 144)

1. **Enterprise $12,000 fee timing.** Moot if the fee dies. Record 144's "charged after the one-site pilot" falls away. Needs Sharath's yes that the fee dies.
2. **Starter $1,000 year-one waiver for founding firms.** Survives if Starter survives (3.3 proposes it does). The waiver is unchanged. Open: should founding firms also get a waiver on supply-side fees? Needs his word.
3. **Learn AI: free until 500 finishers, then $7 against $15.** Independent of supply-side pricing. Unchanged. No new word needed.
4. **Lifetime-deal timing.** Record 144 lists only after the first paying client. Under this model a paying client may never exist, since clients pay nothing. Proposal: read it as "after the first paying supplier on a client's record". Needs his word.

### 3.5 Does Tapin pay its own fee?

**Yes.** Tapin is a supplier like any other, and gets no access another supplier lacks. A free Tapin would be a price another supplier lacks. It would also make Tapin cheaper to a client than its rivals, which is not even-handed. Tapin's fee is invoiced and recorded like any supplier's, even though it is money inside the same owner.

### 3.6 The risks, said plainly

- **Supplier pushback.** The only supplier panel went 0/20, habit 19/20. Suppliers already say client portals are their record. A new fee adds a reason to say no.
- **The fee goes into bill rates.** The client then pays it in the end. Etyme cannot say "free" without that caveat.
- **The client still chooses.** Suppliers pay, but they come only because the client is there. The sale is still the client sale (1/180 full sale; 10/20 for the free warehouse pilot).
- **Collection.** Etyme never moves money, so it cannot take the fee off payments the way MODEL-1 does. Collection by invoice may fail more often; the rate is unknown.
- **Revenue depends on spend data on the record.** Spend Etyme does not see earns nothing.

### 3.7 The smallest test (not run)

A simulated panel of 20 supplier owners, from the existing supplier panel. Offer: "Your client's record is free to your client. You pay 0.75% of what you bill through it, invoiced monthly, first 60 days free." Arms: (a) 0.75% against (b) $10 per active contractor. Record buy, pass and reason, as before. Then a second arm with "your two biggest clients already on it". Simulated only; real suppliers must confirm.

---

## Unknowns

- Tapin's real contractor count, bill rates, and whether its clients are on Etyme.
- VMS-A's and VMS-B's real fee levels.
- How suppliers react to a supplier-paid offer from Etyme (never tested).
- How often invoiced fees are paid.
- The corrected panel figures 16/20 and 9/20: their source file was not found in the files read.
