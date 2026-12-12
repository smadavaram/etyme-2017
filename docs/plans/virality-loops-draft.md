# Growth loops built into the product, ranked (Duet draft, 2026-12-12)

Status: **draft for Pax**. No loop goes live on this draft (decision 214).
The sales gate (Tapin and the second tenant run two weekly cycles and one
invoice cycle clean) holds Etyme's own selling. It does not hold a firm's own
business moving, such as a supplier inviting its own client (Pax,
2026-12-12). Product-side loops come back to Pax one by one. Effort is a size (S, M, L) from reading
the code, not a measured estimate.

## How a loop works here

```
a firm does its normal work ──▶ someone outside Etyme is touched by it ──▶ they open their own firm or profile ──▶ they do their normal work ...
```

A loop only counts when the outside person gets something useful **before**
being asked to sign up.

## The ranked list

| # | Loop | Already in the code | Effort | Risk | Kind | Rule it touches |
|---|---|---|---|---|---|---|
| 1 | **An invited supplier opens its own free firm in one tap.** A client approves a supplier; the supplier takes the account and later opens its own record | Claim page and `/signup?claim=` take the company the client made (`src/app/claim/[token]`) | S | Medium: two records for one firm | Product-side (the invite is the client's own act) | One firm, one tenant: found, never founded again. A firm is never tied from one side alone. A supplier's own tenant gets 60 days, then pays (decision 126) |
| 2 | **A supplier invites its client.** The supplier already keeps the work record; the client is asked to take it | The claim words for a client exist (`clientClaimLine`) | M | High: it reaches the paying buyer | Normal work: the firms' own business, not held by the sales gate (Pax) | A firm is never tied from one side alone: the client's own yes. "Saving a company never emails them" |
| 3 | **A candidate's public profile, shared by her firm.** The firm sends her profile to a client; the client sees the firm's brand, and "Runs on Etyme" only where the firm chose to show it (Pax) | `/c/[slug]` with a copy-link button; each section private until her yes (decision 170) | S | Medium: her consent | Product-side | Each section her yes. The NDA-safe field set by default: name, title, skills, experience, education, certifications (decisions 211, 214). Never rate, phone, email, work authorization or notes |
| 4 | **The partner referral link in Settings.** A partner copies one link; a firm that signs up through it is stamped to the partner | Partner earnings page with a code, not a link (`src/app/dashboard/affiliate`); terms in `lib/money/partner-tracks` | M | High: money, self-referral, payouts | Product-side, but touches money | 30% of net earnings for 24 months, then 15% while active; first valid referral wins; no self-referral; first payout after 90 days, $50 minimum, an owner-approved batch (decision 176). Money questions go to Pax, not code |
| 5 | **"Runs on Etyme" on tenant doors.** One small line on a tenant's public pages | Named as the most Etyme's brand may show (decision 79); not built | S | Low, but the tenant may not want it | Product-side | A template is a layout, never a look. Etyme's brand is not required on tenant pages (decision 164): so this must be the tenant's choice |
| 6 | **A LearnAI finisher joins a bench.** A free learner finishes, says yes, and a firm can match her | The five-stage funnel (decision 136); course door at `/learnai` | M | Medium: consent at each stage | Product-side; the mail pack is a sending loop | Consent on the record at every stage. The email pack sends nothing until Sharath approves it once (decision 151) |

## Why this order

- **1 is first** because it is mostly built and every client brings many suppliers. It grows the chain, which is the network (decision 165).
- **2 is the strongest for revenue** (it reaches the payer). It is the firms' own work, so the sales gate does not hold it; it still needs the client's own yes.
- **3 and 5 are cheap** and ride on work firms already do. 5 is ranked low only because the tenant must choose it.
- **4 pays out money**, so it needs Pax's ruling on fraud checks before any link exists.
- **6 is slow**: a learner is far from a paying client.

## Pax's rulings (2026-12-12)

1. Loop 1: same company record. A company is found once, never founded again. When the invited supplier opens its own firm, the same record takes the tenant; no duplicate company is made. Its 60 free days run from the later of the tenant contract's created date and the actual start date.
2. Loop 3: "Runs on Etyme" appears only as the firm's own choice, an opt-in line on a profile the firm shares. Decision 164 stands: Etyme's brand is never required on tenant pages, and the line is never a condition of sharing.
3. Loop 4: the stale "then 10%" comment is fixed on this branch. The ruling is 15% (decision 176: 30% of net for 2 years, then 15% while active).
4. Loop 2: normal work, not outreach. The sales gate holds Etyme's own selling; a supplier inviting its own client is the firms' own business, like a client approving a supplier.
