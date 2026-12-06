# 169. Pricing: the complete flow — 2026-12-06

Closed by Sharath, Dec 6; relayed by Pax (spec: pricing-complete-flow-2026-12-06.md
in Pax's workspace). **Supersedes decision 155's published copy and decision 163.**

## The flow, drawn

```
 any door ──▶ agency · vendor portal · resume portal        workers: never charged
     │
     ▼
 ┌──────────────┐   ┌───────────────────┐   ┌──────────────────────────────┐
 │ SEATS        │   │ FLOW CHARGE       │   │ USAGE (agents acting)        │
 │ 60 days free │   │ 2% buyer          │   │ credit packs (prepaid, $20+) │
 │ then $10 per │   │ 2% seller         │   │  or a package (bundled)      │
 │ seat / month │   │ on money through  │   │  or BYOK (own key, no draw)  │
 │ admins+users │   │ the platform      │   │ empty balance → stop + link  │
 └──────┬───────┘   └─────────┬─────────┘   └──────────────┬───────────────┘
        └──────────────┬──────┴────────────────────────────┘
                       ▼
          every charge → a payment link (no card on file)
          link on the firm's ledger + inbox → paid → ledgered receipt
                       ▼
          affiliates: 40% of subscription, paid months 1–12; 20% after
```

## Pax's words, exactly

> Enter any door (agency / vendor portal / resume portal); workers never charged.
> 60 days free on the seat model. Seats $10/seat/month for admins + users (team
> members only; consultants/workers are never seats). Flow charge: 2% to the
> buyer + 2% to the seller on money through the platform. Usage layer: token
> packs (prepaid, pay by link, $20 minimum purchase/top-up, upgrade anytime,
> balance draws down as agents act, empty balance stops usage and offers a
> top-up link — no post-usage invoicing) OR our package pricing (bundled
> usage); BYOK is the third route. Serving models under our tokens/packages:
> Claude AND DeepSeek both allowed (the later word governs); gateway 141 routing
> stands (DeepSeek-class for free/cheap, Claude for paid/consequential, serving
> model recorded on every ledgered action). Pay by link: every charge issues a
> Stripe payment link (seat invoices, token packs, 2% settlements); no
> card-on-file; link on the firm's ledger + inbox; payment → ledgered receipt.
> Affiliates ACTIVE: 40% of subscription revenue for the first 12 paid months of
> a referred firm, then 20% forever; $50 payout minimum; one registry
> ([marketplace partner] + direct); one attribution per tenant stamped once at
> activation, first valid referral wins, no self-referral; affiliates see
> referred firms' names; payouts via Stripe Connect. [...] Money movement itself
> stays human-approved per charge type until Sharath rules otherwise — build
> links + ledgering, flag the first live charge to Pax. This supersedes
> decision-155's published copy and decision 163.

The marketplace partner is not named in the repository (no real company names).

## The rules as numbers

| Rule | Value |
|---|---|
| Seat | $10.00 a month, per admin or user seat |
| Not a seat | Consultants, workers, candidates (never charged) |
| Free period | 60 days from the firm's start, seat model only |
| Flow charge | 2% (200 basis points) to the buyer + 2% to the seller |
| Credit pack | Minimum $20.00 per purchase or top-up |
| Empty balance | The agent action stops; the screen offers a top-up link |
| BYOK | Runs on the firm's own key; draws no credits |
| Affiliate | 40% for paid months 1–12, then 20%; payout at $50.00 or more |

## On a page

- "Credits", never "tokens".
- Short lines, icons, no paragraph blocks (159, 166).
- No rate card for credits per action is published yet (155: rates are
  published before billing). Until Sharath publishes one, a credit draw equals
  the recorded cost of the call (at cost), and the usage page says so.

## Who approves money

| Charge type | Live switch | Default |
|---|---|---|
| Seat invoice | Etyme staff, per type | Off |
| Credit pack | Etyme staff, per type | Off |
| Flow settlement (2% + 2%) | Etyme staff, per type | Off |
| Affiliate payout | Existing payout queue (second check) | Never automatic |

A charge type that is off issues no payable link: the charge is recorded and
waits. The first live charge is flagged to Pax before it is sent.

## Record — built on the branch, 2026-12-06 (not deployed)

| Piece | Where |
|---|---|
| The rules, pure | `src/lib/money/pricing-flow.ts` |
| Links and the signed report | `src/lib/money/pay-link.ts`, `POST /api/billing/webhook` |
| The ledger | `src/lib/money/billing-db.ts`; tables `BillingCharge`, `CreditLedgerEntry`, `ChargeTypeSwitch`, `PaymentWebhookEvent` |
| Buying credits | `POST /api/settings/billing/credits` (Owner, verified) |
| The live switches | `GET/POST /api/superadmin/billing` (staff, with a reason) |
| AI edits on credits | `src/lib/site-settings-ai.ts`: own key draws nothing; Etyme's AI draws the recorded cost, with the serving model |
| The Owner's view | Settings → Usage: credits, draws by model, seats today, charges and links |
| Affiliates | `/dashboard/affiliate` over the existing ledger (140): 40%/20%, $50, first referral wins, no self-referral |
| Pages | Home Price section and /pricing, from the money module's figures |

Waits on a person: the payment key (owner pastes it in Vercel), each charge
type's live switch (Etyme staff), the first live charge (Pax), Stripe Connect
payouts (an affiliate's payout stays the existing human-approved file queue),
and the provider's name in the privacy notice (the owner's wording).
