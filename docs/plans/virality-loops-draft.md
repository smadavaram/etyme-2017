# Growth loops built into the product, ranked (Duet draft, 2026-12-12)

Status: **draft for Pax**. No loop goes live on this draft (decision 214).
Loops that send mail or messages stay behind the sales gate: Tapin and the
second tenant run two weekly cycles and one invoice cycle clean. Product-side
loops come back to Pax one by one. Effort is a size (S, M, L) from reading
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
| 2 | **A supplier invites its client.** The supplier already keeps the work record; the client is asked to take it | The claim words for a client exist (`clientClaimLine`) | M | High: it reaches the paying buyer cold | **Sending loop: behind the sales gate** | A firm is never tied from one side alone: the client's own yes. "Saving a company never emails them" |
| 3 | **A candidate's public profile, shared by her firm.** The firm sends her profile to a client; the client sees the firm's brand and a quiet "Runs on Etyme" | `/c/[slug]` with a copy-link button; each section private until her yes (decision 170) | S | Medium: her consent | Product-side | Each section her yes. The NDA-safe field set by default: name, title, skills, experience, education, certifications (decisions 211, 214). Never rate, phone, email, work authorization or notes |
| 4 | **The partner referral link in Settings.** A partner copies one link; a firm that signs up through it is stamped to the partner | Partner earnings page with a code, not a link (`src/app/dashboard/affiliate`); terms in `lib/money/partner-tracks` | M | High: money, self-referral, payouts | Product-side, but touches money | 30% of net earnings for 24 months, then 15% while active; first valid referral wins; no self-referral; first payout after 90 days, $50 minimum, an owner-approved batch (decision 176). Money questions go to Pax, not code |
| 5 | **"Runs on Etyme" on tenant doors.** One small line on a tenant's public pages | Named as the most Etyme's brand may show (decision 79); not built | S | Low, but the tenant may not want it | Product-side | A template is a layout, never a look. Etyme's brand is not required on tenant pages (decision 164): so this must be the tenant's choice |
| 6 | **A LearnAI finisher joins a bench.** A free learner finishes, says yes, and a firm can match her | The five-stage funnel (decision 136); course door at `/learnai` | M | Medium: consent at each stage | Product-side; the mail pack is a sending loop | Consent on the record at every stage. The email pack sends nothing until Sharath approves it once (decision 151) |

## Why this order

- **1 is first** because it is mostly built and every client brings many suppliers. It grows the chain, which is the network (decision 165).
- **2 is the strongest for revenue** (it reaches the payer) but it is a cold send, so it waits for the gate.
- **3 and 5 are cheap** and ride on work firms already do. 5 is ranked low only because the tenant must choose it.
- **4 pays out money**, so it needs Pax's ruling on fraud checks before any link exists.
- **6 is slow**: a learner is far from a paying client.

## For Pax

1. Loop 1: when the invited supplier later opens its own firm, is it a new tenant with its own 60 days, or the same company record taking a tenant? The record says "found, never founded again"; I read that as the same record.
2. Loop 3: may the "Runs on Etyme" line appear on a candidate's profile that her firm shares, given decision 164 says Etyme's brand is not required on tenant pages?
3. Loop 4: the partner page still says "then 10%" in its code comment while decision 176's final ruling is 15%. The figure on screen reads the terms constant; only the comment is stale. Fix with the loop, or now?
4. Loop 2: does a supplier inviting its own client count as "outreach" under the gate, or as normal work, like a client approving a supplier?
