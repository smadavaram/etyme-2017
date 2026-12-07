# 176. Partner profit share, and implementation kept separate — 2026-12-07

Sharath, 2026-12-07, after the simulated referral panel
(`docs/research/dream100/referral-profit-share/`): "for referrals test 30% of
profit for life", then: "Etyme minus Etyme's direct costs for that firm -
implementation costs will be separate and partners or us can do the
implementation. who ever implements get it all".

```
referred firm pays Etyme ─▶ seats + flow fees + AI credits  ─┐
                                                            ├─▶ minus Etyme's direct costs ─▶ PROFIT ─▶ partner's share
Etyme's direct costs for that firm (AI provider, payment fees, hosting share) ┘

implementation (setup, import, training) ─▶ a separate fee ─▶ 100% to whoever implements (partner OR Etyme)
```

| Rule | Meaning |
|---|---|
| Profit | What the referred firm pays Etyme (seats, flow fees, AI credits) minus Etyme's direct costs for that firm. Never on contractor spend, taxes, processing or refunds. |
| Implementation | Not part of profit and not shared. Priced and billed on its own. Whoever does it, a partner or Etyme, keeps all of it. |
| Share under test | 30% of profit for life (Sharath's test). Recommended real-partner test: 30% for 24 months, then 10% for life. Not ruled final. |
| Trust terms partners asked for | Published definition of direct costs, a monthly statement per referred firm, a yearly right to check, the term in a signed contract. |

Status: the partner code from decision 175 still pays 30% / 10% of subscription.
It changes only when Sharath rules the final share after real-partner tests.

## Amendment — Sharath, 2026-12-07

> etyme might charge partner for its share of work

| Case | Who is paid |
|---|---|
| Partner implements alone | Partner keeps the whole implementation fee |
| Partner implements, Etyme does part of the work (for example a data import or a technical setup) | Partner keeps the fee from the client; Etyme bills the partner for its part, at Etyme's service rate, as a manual service line (decision 175, §11) |
| Etyme implements | Etyme keeps the whole fee |

Etyme's charge to the partner is agreed before the work starts, never deducted from the partner's profit share.

## Ruling — Sharath, 2026-12-07: "go with your recommendation"

| Item | Ruled |
|---|---|
| Referral partner share | 30% of profit for the first 24 months, then 10% for life (as long as the referred firm pays) |
| Trust terms | Published definition of direct costs; a monthly statement per referred firm; a yearly right to check; the term in a signed partner agreement |
| Etyme's rate when it does part of a partner's implementation | $150 an hour (partner rate; $200 an hour to a client directly) |

This replaces the referral track in decision 175 (30% of subscription for 12 months, then 10%). The Client Partner track (25% of net flow fee months 1–24, then 10%) is unchanged.

## Hosting share — Sharath, 2026-12-07

The hosting share inside direct costs is **5% of what the referred firm paid
Etyme that month**, rounded half up to the cent (`HOSTING_SHARE_BP` in
`src/lib/money/partner-tracks.ts`).

## Built (branch, not deployed)

| Piece | Where |
|---|---|
| Rate 30% for paid months 1–24, then 15% (final ruling); the rate kept on the attribution at referral, a later change only for new referrals | `TRACKS.REFERRAL`, `AFFILIATE_TERMS`, `AffiliateAttribution.referralFirstBp/referralFirstMonths/referralAfterBp`, `termsOf` |
| Statement: revenue lines (seats, flow, AI credits counted; implementation, tax, refund shown and never counted), cost lines, profit, share rounded half up, a loss pays $0 | `referralStatement` in `partner-tracks.ts` |
| The published cost definition printed on every statement | `DIRECT_COST_DEFINITION` |
| The partner reads one firm's month; anyone else is refused, logged first | `GET /api/affiliate/referral-statement`, `partner-statement-db.ts` |

Worked example (example figures, chosen to give the ruled test): the firm
paid $2,500.00 (seats $570.00, flow fees $1,800.00, AI credits $130.00); AI
provider cost $167.55; payment fees $0.00; hosting 5% = $125.00; profit
$2,207.45; share $662.24 in months 1–24, $331.12 from month 25 (15%, rounded half up).

Open: payment fees are not recorded per payment yet, so that line reads
$0.00 and the statement says so. The payout ledger still accrues on
subscription receipts; switching its basis to the monthly profit statement
needs a monthly run that is not built.

## Final ruling — Sharath, 2026-12-07: "30% for 2 years, 15% for life"

| Item | Ruled |
|---|---|
| Referral share, per referred firm | 30% of profit for its first 24 paid months, then 15% of profit for as long as it pays. No activity rule. |
| Hosting share in direct costs | 5% of what the firm paid Etyme that month |
| Changing terms later | New partners: any terms. Existing partners: rates may change with 90 days' notice for NEW referrals only; firms already referred keep the rate they were signed at. |

Replaces the 30% / 10% ruling above.

## Amended: one partner program (Sharath, 2026-12-06 20:26 MT; Pax, 2026-12-07)

This replaces the 30/15 profit wording and the client-partner track above.

- 30% of Etyme's **net earnings** (seats, flow fees and AI paid, minus processing costs; a refund reverses; never gross spend, taxes or implementation fees) from every firm a partner brought, for the first 24 months of each relationship.
- Then 15% for life while **active**: new paying members in a quarter at least 30% of the same quarter last year. Below target, the 15% pauses for that quarter. With none last year any new member counts; none against none is inactive.
- Attribution is stamped once at activation; the first valid referral wins; no self-referral.
- Earnings show from day one. The first payout comes after 90 days, then monthly, $50 minimum, an owner-approved batch.

**What changed in the definition:** the old profit took out the AI provider's cost and a 5% hosting share. Net earnings take out processing costs only, so a partner's share is larger for the same firm. Example: a firm paying $2,500.00 with $72.55 processing has net $2,427.45, paying $728.24 at 30% (the old profit rule paid $662.24 on its own example).

Built: `lib/money/partner-tracks` (`PARTNER`, `quarterActive`, `quarterTarget`, `partnerRateBp`, `referralStatement`, `payoutDue`, `NET_EARNINGS_DEFINITION`). The statement reads the quarter's activity after month 24. Not built yet: the dashboard's quarter target against actual; processing costs are not recorded per payment, so they read $0.00 with a note. The `track`, `onboardsAndSupports` and `agencyOfRecordUntil` columns stay in the database, unused.
