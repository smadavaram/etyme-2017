# Dream 100 buyer research, 2026-11-29

These are simulated buyer panels, not customers. Each buyer is a model given one card (who they are, a habit, a doubt) and one pitch. Read every figure as a signal to test with real buyers, never as proof. No real company is named; product and vendor names in buyer answers and sources were replaced with plain words.

## 1. Staffing firms (the supplier side): `staffing-firms/`

The target was the owner or operations lead of a US staffing firm with $2M to $20M a year in revenue (`data/customer.json`).

- `pitch.md`: the pitch every buyer saw.
- `panel-first-20.md`, `panel-next-80.md`: tallies of the 100 buyers. 15 of 100 bought.
- `crosstab.md`: buy rate by firm size and buying habit.
- `offer-tests/p0` to `p3`: four new offers, each tested on the same 20 buyers as the original pitch (`offer-results.md` against `control-results.md`).
- `verdict.md`: partial fit. Mid-size firms that worry about compliance bought most, and services a person delivers (the import done for them, one side-by-side pay cycle) roughly doubled the buy rate.
- `data/`: every buyer's answer as JSON.

## 2. Companies that hire contractors (the client side): `client-industries/`

Twenty client-side buyers (program manager, Procurement, HR, AP clerk, hiring manager) in each of eight non-IT industries by NAICS code, plus IT services as a control, all shown one pitch drawn from the live home page.

- `pitch.md`: that pitch.
- `sources.md`: how the industries were chosen, with source links, and the research on public contract-award data ("Matchawards", which was not found).
- `verdict.md`: 0 of 180 bought in every industry. The main reason was the missing security attestation, then habit. Manufacturing (31-33), warehousing (493) and hospitals (622) are the closest to a yes.
- `data/n0` to `n8`: each industry's buyer card, tally and answers.

## Open

- These panels lean on the objections written into each card. A pre-sale to real buyers is the test that decides fit.
- Both verdicts say what may be offered now and what must be built first. Nothing marked "must be built" may be claimed on any page.

## 3. Run 3, security assumed done: `run3-security-assumed/`

An analysis assumption from Sharath (2026-11-29): the trust and security layer is treated as done. This is not a claim that any certification is held; Etyme holds no SOC 2 or penetration test today. All buyers are simulated.

- `report.md`: 1 of 180 bought (warehousing 1/20). Trust passes became habit passes. A one-site, after-peak, free warehouse pilot reached 10/20; supplier-first reached 0/20. Verdict: client-first, with suppliers as loaders inside the pilot.
- `data/`: every panel's card, pitch, tally and answers, plus the pilot and supplier panels. The pilot and supplier pitches carry a security line that is false today and must never reach a real buyer.

## 4. Competitor map: `competitor-map/`

Approved by Sharath (2026-11-29). Who mid-market warehousing and manufacturing employers use today for contingent workers, suppliers, timesheets and invoices. Analysis only: nobody was contacted, and simulated panel quotes are marked.

- `report.md`: proof first (incumbents by type, strengths and weaknesses, switching triggers), then judgement (positioning against each incumbent, what the first cycle must prove, unknowns). Every company is written as a code; the named version with source links is kept outside the repository.
- Main finding: a supplier-paid mid-market VMS already offers clients $0 and a pilot. Whether a buyer will pay Etyme's price against that is the largest open question, and only real buyers can answer it.

## 5. Supply-side pricing proposal: `pricing-proposal/`

PROPOSAL ONLY, for Sharath's yes. Record 127 is not changed and nothing is applied. Basis: Sharath, Nov 29: "Nobody will pay us $20 and 12000. On the supply side."

- `supply-side-proposal.md`: proof first (competitor map fee levels, panel results), then the math and judgement. Suppliers pay on a client's record; the record is free to the client.
- Recommendation: a share of spend starting at 0.75%. One 100-contractor warehouse client at $25 an hour is about $3,248 a month; 16 such clients reach $50,000 a month. A per-contractor fee at $10 needs 50.
- Open: every locked piece (126, 127, 140, 143, 144) needs Sharath's word; supplier-paid pricing was never put to any panel.
