# 216. Round 5 close-out: three owner rulings and the next priorities (Pax relaying Sharath, 2026-12-13)

## Owner rulings (Sharath, 2026-12-12)
1. **Demo-data seed fix approved:** keep paid and status consistent with the final total on bill IN_BRIM01_001; check IN_NORTHBEND01_001 for the same pattern; add a seed test that no bill is ever paid above its total. Demo data only; no money-logic change.
2. **Payment wording decided:** "A payment link for every charge" everywhere; Plan & billing loses "Pay by bank transfer", so it and /pricing say one thing.
3. **Credits refund term confirmed as written:** the "(Owner to confirm)" mark goes; the term stands.

## Priorities (Pax)
- No new open-ended UI round; the one-defect-per-agent plan waits until Pax sequences it.
- **Debugging first:** the workspace switcher and the Superadmin surface (decision 161) never render in production 1ca3896; find the root cause, fix it, report it plainly with desktop and phone pairs. It blocks the platform-keys step and the demo chain.
- **Then build focus:** the partials to landed first, then the not-started items in the Jan 8 plan's order; nothing outside those lists. Parked items stay parked (Pods: live-deal rule; WP 7.1–7.10: Dec 20 freeze).
- **Demos out of the build list:** demo tenant seeding, the demo runbook and scenarios, and the video re-cut wait until the app is complete. The seed fix above stays (data integrity, not demo work). The demo tenant is seeded last, after the round-5 gate, the switcher, the keys and the money core are proven.
- **Tapin and the second tenant are test beds only:** used freely for walks, live checks and real-shaped data; no operations work for those firms in the build list.
- **Standing test:** every build re-proves the hire-to-pay cycle on the test-bed tenants and makes it work better; a build that does not move it, or breaks it, does not count.
- **Completion list:** the lead reports every partial and not-started item, what remains, time and token estimates, run order and blockers; Pax builds the schedule from it.
