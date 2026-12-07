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
