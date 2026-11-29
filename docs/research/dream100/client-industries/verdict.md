# Industry verdict: who buys the pitch

Simulated buyer panels, not customers. 20 buyers per industry, 180 in all, every one shown the same pitch.

## The short answer

Nobody bought. All nine panels scored 0 of 20, the IT control included. So the industry is not what decides the result. The pitch is. Buyers passed for the same three reasons everywhere:

1. **Trust (about 45%).** "No security report, no vendor review." Etyme holds no SOC 2. A penetration test comes first, and there is no date.
2. **Habit (about 40%).** "Our MSP and our current systems already do this. This is one more login."
3. **Need (about 15%).** "You talk about invoices. My pain is licenses, certifications and safety cards that expire."

Ranking by buy rate tells us nothing, because every rate is 0%. The ranking below uses the next best signal: how many no's were about need or habit (which a pitch or a service can answer) rather than trust (which only an attestation answers).

## 1. Industries ranked

| Rank | Industry | NAICS | Buy rate (n) | Main reason to pass | Price "getting expensive" (median) |
|---|---|---|---|---|---|
| 1 | Warehousing and storage | 493 / 4931 | 0% (20) | Habit 8, trust 5, peak-season timing 4 | $18 |
| 2 | Manufacturing | 31-33 (e.g. 311, 336) | 0% (20) | Trust 10, habit 7, need 3 | $25 |
| 3 | Hospitals | 622 / 6221 | 0% (20) | Habit 11, trust 7 | $30 |
| 4 | Construction | 236, 237 / 2371 | 0% (20) | Habit 12, need 4, trust 4 | $22.50 |
| 5 | Energy and utilities | 2211 / 211 | 0% (20) | Trust 10, need 6 | $30 |
| 6 | Life sciences | 3254 / 5417 | 0% (20) | Trust 10, need 5 (needs a validated system) | $35 |
| 7 | Finance and insurance | 522 / 524 | 0% (20) | Trust 11, habit 9 | $35 |
| 8 | Government contractors | 5413 / 336411 / 5416 | 0% (20) | Trust 14 (needs federal security authorization) | $35 |
| Control | IT services | 5415 | 0% (20) | Habit 11, trust 5, price 3 | $20 |

Price: in every panel, the median buyer called $20 a contractor a month "getting expensive" or close to it. Warehousing put it below its "getting expensive" point. Many buyers objected to the $12,000 yearly fee more than the per-person price.

## 2. Which role says yes first, and what they need

No role said yes. The roles closest to a yes, judging by what would flip them:

| Industry | Closest role | What they need first |
|---|---|---|
| Warehousing | Site general manager / operations supervisor (9 of 20) | Billed hours checked against badge or time-clock punches; forklift certifications that block an expired operator; a pilot after peak season |
| Manufacturing | Plant HR manager (8 of 20) | A security packet IT accepts; per-line certification expiry; supervisors approving from an email link |
| Hospitals | Contract labor program manager (8 of 20) | A security report and a signed BAA (health data agreement); nurse license and credential tracking; managers approving by email link |

The common first need is the same everywhere: **a security answer an IT team accepts.** The second is **papers specific to the trade**, tracked with expiry dates.

## 3. Top NAICS codes for a Dream 100 list

| Pick | NAICS | Why |
|---|---|---|
| 1 | 31-33 Manufacturing (start with 311 food, 336 transportation equipment) | Commerce estimates temps at roughly 8 to 10% of manufacturing production workers. BLS (2018) found nearly 2 in 5 temp workers are in production jobs. Plants run several agencies per site. |
| 2 | 493 Warehousing and storage | Commerce counts warehousing and shipping tasks within temp work. Sites run several agencies at once. The panel's no's were mostly habit and timing, not a hard security gate. |
| 3 | 622 Hospitals | Contract labor is a top cost line, often through several agencies and an MSP. BLS reports growing temp use in healthcare jobs. Expect a heavier security review (health data). |

Caution: these figures are indirect. BLS counts temps under 561320 (temporary help services), not by the client's industry. Check industry figures against trade association reports and public filings before outreach.

Skip for now: government contractors, life sciences and finance. Each needs an attestation or a validation package Etyme does not have.

## 4. What would widen fit

What Etyme does today: one record per contractor across every supplier; the order, the signed week and the supplier invoice must agree before payment; an invoice that disagrees is held with the reason; papers asked for and checked before day one, with a missing I-9, right to work or lapsed insurance blocking the start; tenure counted across every supplier at the client; a hiring manager may approve a week by an emailed link; a generic payment file for the client's own system. Etyme never moves money.

**Services that can start now (no build):**

| Service | Answers |
|---|---|
| A one-site pilot, free for the 60 days, timed after peak season | Habit, timing |
| A filled-in security questionnaire, said honestly: what is done, what is not, what comes next (penetration test, then SOC 2 Type I, then Type II, no date) | Part of trust; it will not clear a buyer who requires SOC 2 |
| Set up the trade's papers as document types (forklift, OSHA 10, food safety, nursing license). A company can add document types without a release | Need |
| Load the client's agencies and current contractors from a spreadsheet | Habit ("no new data entry") |
| Hiring managers approve weeks by email link, no new login | Habit |
| A hand-run check of last quarter's agency invoices against signed weeks | Proof it catches unsigned hours |

**Must be built, never claimed today:**

- SOC 2 (not held), a BAA program, federal security authorization, a validated system for regulated labs.
- Reading badge, time-clock or scheduling data and matching it to invoices.
- Syncing with an MSP's system or a supplier's or client's own portal.
- A direct connection to any named accounting, ERP or payroll product (today it is a generic file).
- Prevailing-wage and certified-payroll checks.

## 5. The awards question

"Matchawards" was not found. Ask the founder for the link or spelling. Assuming he means "match public contract awards to firms that must now staff them":

- **No business in selling award leads.** It is a crowded category, award data is a commodity, it sells to suppliers while Etyme's customer is the client, and plugin 5's agent never finds bids.
- **A smaller business does exist: award data as Etyme's own sales list.** A firm that just won a labor-heavy award must staff it. That winner buys contract labor, so it is the client Etyme is built for.
- **First small test (about two weeks, by hand, nothing built):** pull last month's USAspending awards in 561320, 541330, 621399, 561210 and 541611; keep awards over $1M starting within 90 days; a person contacts 20 winners with "run this contract's contractors on Etyme, free for 60 days". Success is three discovery calls and one firm that loads a real job request.
- **Data cautions:** USAspending has a free API, but its written terms and rate limits were not found; read them before building. SAM.gov needs a key and limits use of entity contact data. GAO found gaps in the data's timeliness and accuracy.
- **Contact rule:** award winners are cold contacts. Under record 116 an agent writes only to contacts the firm recorded at firms it traded with. So agents may draft the list and letters; a person sends each one, by hand.

## 6. Caveats

- 20 buyers per panel is small. Each role group is 4 to 9 buyers, so role splits are thin.
- Simulated buyers lean on their persona cards. A card that says "security review required" produces a trust no. Treat this as a map of objections, not a forecast.
- 0 of 180 is a signal about the pitch, not about one industry. Fix the trust and habit answers first, then retest.
- Horizontal, never vertical. An industry is a sales list, never a product fork. Trade papers go in as document types a company adds, never as an industry edition.
- The live home page still says "Free for the first five firms." The pitch used the locked 60-day Enterprise terms. Settle which one is said before any outreach.
