# 184 · The Pods module: requirements, conflicts resolved

2026-12-07 · Requirements drafted by Sharath and Pax; reviewed by Forge.

A plugin, off by default, for firms that sell a team and an outcome.
Requisition → proposal → pod assembly → contract → delivery → acceptance →
billing → revenue → close. The shelf is discovery; the requisition is the
transaction. A contract is generated from the accepted proposal. No member is
committed without her own yes. Billing runs through the Billing module.
Billed, recognized and deferred are always shown apart; change orders never
rewrite history; the close writes a margin statement. Pod money carries the
firm's own accounting codes. Stage 1: the flow with RAR-lite and cross-border
contract fields; stage 2 on demand.

## Resolved — Sharath, 2026-12-07

Sharath: "Resolve conflicts with security as the first criteria and user
benefit as the second." Each conflict below is closed by that test: the safer
answer wins; where both are safe, the answer that serves the user wins.

| # | Conflict | Resolution | Criterion |
|---|---|---|---|
| 1 | Deemed acceptance | Only where the signed contract has the clause; no platform default; it fires as a card the client sees first | Security: no approval by silence |
| 2 | Prime accepts for the client | The client alone accepts; each firm below accepts down the chain, as with weeks | Security: an outside seat never signs off |
| 3 | Pod money through Etyme | The fee is charged on money the record shows; payment runs in the client's own system, never through Etyme | Security: Etyme never moves money |
| 4 | Proposals inside Pods | Pod proposals live in Pods; the proposal engine is core; plugin 5 stays for public-sector bids | Benefit: one flow, one dashboard |
| 5 | Unmapped cost blocks the close | Warn, capture a reason, proceed | Benefit; no legal ground to block |
| 6 | Named team members | The client sees skills, roles and employer standing, never a firm below its supplier | Security: the sub-vendor rule |
| 7 | When revenue counts | Etyme records billed / recognized / deferred; timing is the firm's accountant's setting, default on acceptance | Security: no accounting opinion from Etyme |

Also ruled: the chain of firms (client accepts, then each firm down) is part of
stage 1 · cross-border rules warn until regulatory confirms · stage 1 waits for
a live pod deal after the app-completion list · §13: build staged, client-only
acceptance, RAR-lite, client sees milestones and deliverables (effort only by
contract), milestone pricing default, deemed acceptance per contract.
**Status: ruled.**
