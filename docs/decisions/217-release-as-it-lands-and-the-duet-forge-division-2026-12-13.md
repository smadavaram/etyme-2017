# 217. Release as changes land, deploy package 3, and the Duet / Forge division (Sharath via Pax, 2026-12-12)

1. **Release rule:** keep finishing the build and release every big change as it lands, on a green gate plus Pax's live verification, instead of holding everything for Dec 20. The round-5 cut (c4d228bdc) is a release candidate.
2. **Deploy package 3** (the three Etyme-billing staff screens) ahead of other new build work: take Duet's refund-approval patch, run the full gate with screen tests and screenshot pairs, merge, deploy, and report the commit and the gate.
3. **Division of work:** the lead session (Forge) keeps review, the full gate, merge, a weekly deployment, thorough pre-deployment testing, production debugging and schema application. Duet carries most of the build on its own branch. Big changes release under rule 1, batched into the weekly deployment, fully gated first. The switcher debugging finishes with the lead. No new item starts off the completion list until Pax re-cuts it (each item Duet-buildable or Forge-only), except package 3.

## Deployed (2026-12-13)
- Production commit 6e39a2b on etyme2040 main, the replay of branch commit d781d6d48: package 3, the decision 216 rulings, the sidebar switcher and the 213 UI rounds. Schema change additive only; no database flag.
- Gate: type check clean; unit 23,643/23,643; integration 5,954/5,954; build green. Walks on two fresh worlds: absorb, confirm payment, refund, hire-to-pay, profile, onboarding all green. Switcher proof 8/8 locally (docs/screens/switcher-216/).
- Production read-only verify against www.etyme.com: 9 of 9 check files green. Smoke: /, /pricing, /site/tapin, /refunds, /for/clients 200; inbound email door 404.
- Not in this deploy: Duet's refund-approval patch (never pushed); refund approval stays refused until the books rule.
- Below the 10/10 bar when shipped (round-5 audit: UI 8.5, UX 8, conversion 8, cues 8.5, contrast 9.5, trust 8), shipped as Pax's release candidate under rule 1.
- **Package 3 completed (2026-12-13):** production 4279c92, the replay of 9adef5810 (Duet's refund fix e263c8f, credit notes under the invoice lock). Gate: unit 23,644/23,644; integration 5,963/5,963; type check and build green; refund walk green on two fresh worlds (a second person approves, a credit note is issued). Production verify 9 of 9 green; smoke as before.
