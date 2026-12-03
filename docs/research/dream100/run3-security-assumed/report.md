# Dream 100, run 3: trust and security removed as a blocker

> **Assumption for this analysis only (Sharath, 2026-11-29): the trust and security layer is treated as done through SaaS integrations. Etyme holds no SOC 2 or penetration test today. Every buyer here is simulated.**
>
> The pilot and supplier pitches in `data/` contain the line "SOC 2 report and penetration test summary available under NDA". That line follows the assumption. It is false today and must never reach a real buyer. Nothing was sent.

Same nine panels, same 20 buyer ids each, as run 2. Only the premise changed. Raw answers are in `data/n0` to `data/n8`, `data/pilot` and `data/supplier`.

## 1. Who converts now (simulated)

| Industry | Run 2 | Fix run | Run 3 | Pass reasons, run 3 |
|---|---|---|---|---|
| Warehousing (493) | 0/20 | 1-2/20 | **1/20** | habit 11, timing 4, need 2, price 2 |
| Hospitals (622) | 0/20 | 0/20 | 0/20 | habit 11, no BAA 4, need 3, trust 2 |
| Manufacturing (31-33) | 0/20 | 0/20 | 0/20 | habit 14, need 5, ERP 1 |
| Construction | 0/20 | - | 0/20 | habit 14, need 6 |
| Pharma / R&D | 0/20 | - | 0/20 | habit 10, need 7, validation 2, ERP 1 |
| Energy | 0/20 | - | 0/20 | habit 11, need 7, timing 1, trust 1 |
| Financial services | 0/20 | - | 0/20 | habit 13, need 4, other 3 |
| Government contractors | 0/20 | - | 0/20 | habit 10, need 6, federal trust 4 |
| IT services (control) | 0/20 | - | 0/20 | habit 17, price 3 |

Total: **1/180**, up from 0/180. Removing security did not convert buyers. It moved them. Trust passes fell from about 80 to 7, and nearly all became habit. Every role in every segment is 0% except one warehouse HR lead who runs temps in spreadsheets.

## 2. The #1 remaining blocker per segment

Habit (switching cost) is first in all nine. What sits under it differs.

- **Warehousing: habit, then peak timing.** "Our time and attendance system already captures temp punches" (P003).
- **Hospitals: habit, then the BAA.** 6/20 name the BAA as the pass reason. "The SOC 2 gets you past my IT team, but nothing here says you sign a BAA" (P006). Removing SOC 2 moved the gate to the BAA.
- **Manufacturing: habit, sharpest as ERP posting.** "AP just ends up re-keying a new screen" (P007). "My supervisors won't log into one more system at 2 a.m." (P005).
- **Construction: habit, then trade papers.** "they won't key data into another portal" (P001). Certified payroll and OSHA cards are the need gap.
- **Pharma: habit plus GxP validation.** "The SOC 2 report covers IT security, not my QA sign-off" (P002).
- **Energy: habit, then crew safety papers.** "Contractor spend lives in our ERP procurement module" (P004).
- **Financial services: the MSP contract.** "The security report gets it past IT, not past my MSP contract" (P002).
- **Government contractors: DCAA-trusted timekeeping, then a federal bar** (FedRAMP, CMMC) that the assumption does not cover (P004).
- **IT services: habit.** "this would be a sixth tab, not one record" (P008).

Price is never the top blocker. The $12,000 platform fee appears inside switching cost in five segments.

## 3. Where to go first

The Dream 100 list is simulated personas. It names no real firms, and the repo's rules forbid naming real ones. So these are firm types.

1. **Warehousing: multi-site 3PL or distribution operator, under about $10M in temp spend, no MSP, temps run in spreadsheets.** The only segment that bought, and the pilot reached 10/20. Pain is concrete: an expired forklift card, unsigned agency hours.
2. **Manufacturing: multi-plant manufacturer with no MSP at the target plant.** Every answer asks for a one-plant free pilot. Blocked mainly by ERP posting, which Layer 9 work addresses.
3. **Hospitals: a health system using travel-nurse agencies.** Only after a BAA can be signed. Ranked third because the BAA is a hard gate.

Last: government contractors, financial services and pharma. Each needs something outside this assumption (FedRAMP, an MSP renegotiation, GxP validation).

## 4. The pilot for warehousing

**Scope.** One distribution center, after peak, free for 60 days (about 8 weekly cycles), then the locked price only if kept. Two or three of the site's agencies as suppliers, each loading its own temps, papers and hours. An MSP, where present, is seated and keeps running.

**First-cycle proof.** On the buyer's first signed week: dollars held on agency invoice receipts beyond signed hours (the one payment gate); temps refused at start for a missing forklift card, named; a headcount and tenure view across every agency, which the time clock does not show.

**Week 1.**
- Day 1: Owner signs up, names the site, invites the agencies; the temp spreadsheet is imported. Every temp shows by agency with months on site.
- Day 2: Agencies accept and confirm people and papers. Forklift certification is added as a document type.
- Day 3: Papers read "received" until HR verifies. Missing or expired ones block the start, by name.
- Day 4: The decision queue shows cards such as "Jose: forklift card expired. Chase the agency?"
- Days 5-6: Workers file the week, Sunday to Saturday.
- Day 7: The supervisor signs by emailed link, no login. Excess hours are held, dollars shown.

**True today:** sign-up, supplier invitations, census import, document requirements and start blocks, emailed approval, the payment gate, cross-supplier tenure, MSP seating, the decision queue.
**Needs build:** reading badge or time-clock punches (the strongest ask), day-one SSO proven on `/ready`, expiry chases before the date, an ERP feed. Assumed only: SOC 2 and a penetration test.

**Test result (simulated, seed 9303):** 10/20 bought, against 1/20 for the same buyers on the general pitch. Nine moved no to yes, none yes to no. All timing and price passes cleared. All 10 remaining passes are habit: the time clock already holds temps (5), an MSP (3), too busy to chase agencies (2). Part of the jump is the offer itself (free, one site, after peak), not the assumption.

## 5. Supplier-first against client-first

**The case against.** On the same 20 simulated supplier owners, supplier-first fell from 3/20 (run 1) to 0/20, all flips yes to no, habit 19/20. Leading with a clean week-1 cycle brought cutover risk forward: "one bad invoice during the switch costs me 60 days of cash" (P005). About 9/20 say their clients' portals are the record, so Etyme is double entry. A supplier cannot bill upward without the client signing the week, so the route needs the client step it claims to skip. A supplier's cycle shows the client nothing of its own book: no held dollars, no cross-supplier tenure. The rules say suppliers come because the client is there, and Tapin gets no access another supplier lacks, so it cannot be the lever on a client. Suppliers are also the party the pricing makes free.

**The case for.** Client-first went 1/180 on the general pitch too; both routes hit the same habit wall. The only client win depended on suppliers: "the agencies load their own data". The leading remaining pilot objection is whether agencies will load it, and the next flip lever is "the client's two biggest agencies already on it". Tapin is a real tenant; every client number here is simulated. Tapin's first payroll cycle comes first anyway.

**Verdict: client-first wins; supplier-first does not beat it.** The deciding reason: only the client signs the week and pays, and the client pilot reached 10/20 while supplier-first reached 0/20. Suppliers belong inside the client pilot as loaders. Tapin's clean cycle runs as real product proof and readiness, never as the sales lead.

## 6. Simulated versus real

**Simulated, here:** every buy rate, reason and quote. Panels lean on objections written into each card. Every group is n=20 or smaller.

**Only real buyers can answer:** whether a warehouse operator signs a pilot; whether agencies load their own data; whether a held-dollar figure on week 1 is enough to keep it; what the price really is.

**Next real-world test:** Tapin's own first timesheet-to-invoice and payroll cycle, clean, on production. That is real proof, needs no outreach, and stays inside the shut sales gate. Any client pilot waits for the founder to open the gate, and for the security sentence to become true.
