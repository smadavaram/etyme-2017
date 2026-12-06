# The purchased candidate database: the money process (Forge's design)

2026-12-06 · Design only: nothing built, sent or merged.
Written without reading Pax's design, so the two can be compared.
Names: the database seller, the buying firm (the second live tenant) and
any company named in a sheet title are not written here (no real names).

## 1. The flow, drawn first

```
 ┌──────────────┐   ┌───────────┐   ┌─────────────┐   ┌──────────────┐
 │ 0 RIGHTS     │──▶│ 1 CLEAN   │──▶│ 2 MEASURE   │──▶│ 3 SPLIT      │
 │ who owns it, │   │ dedupe by │   │ sample 1,000│   │ people │firms│
 │ who may use  │   │ email     │   │ per lane    │   └───┬────┴──┬──┘
 └──────────────┘   └───────────┘   └─────────────┘       │       │
                                                          ▼       ▼
                                   ┌──────────────────┐  ┌──────────────────┐
                                   │ 4P ONE CONSENT   │  │ 4F FIRM LIST     │
                                   │ letter, email    │  │ held: no send    │
                                   │ only, opt-in     │  │ until 116 ruled  │
                                   └────────┬─────────┘  └────────┬─────────┘
                                            ▼                     ▼
                                   ┌──────────────────┐  ┌──────────────────┐
                                   │ 5 YES → record   │  │ 5F Etyme sales   │
                                   │ bench / Learn AI │  │ gate, by person  │
                                   └────────┬─────────┘  └──────────────────┘
                                            ▼
                                   ┌──────────────────┐
                                   │ 6 MATCH → her yes│
                                   │ → placement $    │
                                   └──────────────────┘
   NO reply / bounce / unsubscribe → suppressed for good, never mailed again
```

## 2. What the file holds (counted Dec 5, from the input pack)

| Slice | Rows | Key | Use |
|---|---:|---|---|
| Candidates (3 sheets) | 2,339,087 | email | People: consent pass |
| Unique valid emails | 669,249 | email | The real audience: 29% of rows |
| Rows with phone | 2,035,740 | phone | **Not used to contact** (§5) |
| H-1B candidates | 20,938 | email | People, with rates |
| Canadian candidates | 951 | email | People, Canada rules |
| Staffing-firm contacts | 3,949 | email | Firms |
| Vendor/recruiter emails | 146,822 | email | Firms, no name or company |
| Client calling list | 14,279 | email | Firms |
| Client↔vendor map | 5,977 | domain | Intelligence only |
| One company's PM contacts | 177 | email | Firms |

| Lane (Tapin's lanes first) | Rows | Notes |
|---|---:|---|
| Data / ETL | 71K | Tapin lane: Data Engineering |
| Python | 29K | Feeds Data Engineering, AI readiness |
| Cloud / DevOps | 59K | Adjacent |
| Java | 505K | Largest; not a Tapin lane |
| .NET | 149K | Not a Tapin lane |
| Oracle | 107K | Not a Tapin lane |
| QA | 92K | Not a Tapin lane |
| Salesforce | 11K | Not a Tapin lane |
| SAP | 5.8K | **Not Tapin's** (Sharath, 157) |

## 3. Evidence we do not have yet

| Question | Evidence today | How it gets measured |
|---|---|---|
| How many emails still deliver? | **None** | Stage 2: verify a 1,000-row sample per lane, without sending (a mailbox check) |
| Decay per lane and per sheet | **None** | Same sample, split by sheet and lane |
| Field completeness (skills, location) | Header names only | Count blanks over the whole file |
| Salary / rate fill | "Mostly empty" (sample) | Count over the whole file |
| Duplicates across the 3 sheets | **None** | Dedupe in stage 1 |
| Consent yes-rate | **None** | Stage 4 pilot: 1 lane, 5,000 letters |
| Placement value per person | **None in this file** | From Tapin's own placements on the record |

**I need the raw files** (Sharath's Drive) to run stages 1–2. No number
below is a forecast until they run.

## 4. The money, as a table of formulas

| Path | Who earns | Formula | Today's numbers |
|---|---|---|---|
| A. Bench placements | Tapin (and the second tenant) | consenting people × matched × placed × margin per placement | Only 669,249 is known |
| B. Learn AI funnel | Etyme | consenting people × enroll × finish → paid after the first 100 at $7.99 | Price ruled (155); rates unknown |
| C. Trainee-to-bench | Tapin | Learn AI finishers × join bench × placed | Unknown |
| D. Firms as Etyme customers | Etyme | firm contacts that pass the sales gate × meetings × paying | Held (§5) |
| E. Client↔vendor map | All three | Tells which clients use which suppliers: targets for D | Not contacted from it |

Order of value: **A in Tapin's lanes first** (Data/ETL + Python ≈ 100K
rows before dedupe), then B as the gentle ask for everyone else, then C.

## 5. Rules that shape it (locked, and three I flag)

| Rule | Effect on the design |
|---|---|
| No placement without her own yes | Nobody is benched, submitted or shown from this file |
| Candidates are opt-in only | **One** consent letter per person, then silence unless she says yes |
| Dedupe by email; consent pass before bench | Stages 1 and 4 |
| Unsubscribe, sender, postal address in every letter (116) | In the consent letter |
| Lane C data never reaches a model | Rates and H-1B status are kept out of any model call |
| **Flag 1: who owns it** | Bought by the second tenant. Etyme and Tapin using it is a transfer between companies; "nothing read from one company fills another's". Needs a written yes from the owner firm, and the purchase terms checked |
| **Flag 2: phones** | Texts or robo-calls to mobile phones without prior consent carry legal risk. **No phone contact** until a person consents and gives it |
| **Flag 3: firm lists** | Rule 116 sends only to firms *traded with*. The vendor, RPO and client lists are not that. **Held** until Sharath rules; Etyme outreach also stays behind the sales gate |
| H-1B sheet | Immigration status is sensitive: never shown, used only by HR after her yes |
| Canadian sheet | Canada's anti-spam law needs consent before any commercial email: **exclude** until regulatory rules |

## 6. The consent letter (one, plain, per person)

| Part | Words |
|---|---|
| Who | The firm's name and postal address, from Settings |
| Why you | "Your profile was in a 2022 recruiting database we hold." |
| Ask | "Do you want to hear about roles in [lane]? Yes / No" |
| Gift | "Either way: AI from Zero in 3 Hours. Free." (Learn AI link) |
| Out | One-click unsubscribe; a no or silence ends contact |

Sent by Sharath's yes per batch (112: one yes per task), from the
outreach engine, never from a person's mailbox.

## 7. Pilot first, then decide

| Step | Size | Pass mark (set before, not after) |
|---|---|---|
| 1. Dedupe + mailbox check, Data/ETL lane | ~71K rows | Delivery rate measured, not assumed |
| 2. Consent letters, best-delivering slice | 5,000 | Bounce under the mail service's limit; complaints near zero |
| 3. Yes → record → Learn AI or bench | whoever says yes | Every yes on the ledger with its date |
| 4. Report in this format | — | Then the next lane, or stop |

## 8. Decisions needed

| # | Question | Who |
|---|---|---|
| 1 | Written permission from the owner firm for Tapin/Etyme use | Sharath |
| 2 | Firm lists: may they be mailed at all? | Sharath |
| 3 | Canada and phones: excluded until regulatory rules (recommended) | Sharath / regulatory |
| 4 | Raw files shared so stages 1–2 can run | Sharath |

## Rulings — Pax, 2026-12-06 (under Sharath's escalations-only rule)

| # | Ruling | Effect on this design |
|---|---|---|
| 1 | Lane ownership governs: each firm's lanes run under that firm; Etyme is the platform, never the sender | Flag 1 closed. Covers load and prep only; every send stays behind the sales gate |
| 2 | Firm lists approved to LOAD: 153,874 firm contacts become company + contact records, tagged by firm size and source list (vendor, client, RPO owners). No sends | Flag 3 closed for loading; sending stays held |
| 3 | Canada parked (950 rows). Phones are lookup and verification data only, never a send channel | Matches §5 |
| 4 | Raw files are not handed over. Build from the verified profile, aggregates and the input pack. The data load is an ops step against the record, run outside the code session | No raw personal data in the repo or a session. Stages 1–2 (dedupe, mailbox check) run in that ops step |
