# 183 · The Websites module: requirements, conflicts resolved

2026-12-07 · Requirements drafted by Sharath and Pax; reviewed by Forge.

A plugin, off by default. The site is a view of the firm's record, never a copy;
the firm's subdomain and its own domain are two doors to one record. Three
layers: template, skin, branding. Every visitor action lands on the record
(application, enquiry, enrollment, interest). Nothing is public until the firm
switches the surface on. Acceptance is a desktop and phone screenshot pair.
Stages: 1 basic site + job board parity + custom domain + capture; 2 micro feed
with knowledge loops, social feed; 3 marketplace at platform scale.
Lessons from the large procurement networks (no names): portals on one record,
self-service onboarding, documents as the record, status visibility, tiered
routing by the client's rules.

## Resolved — Sharath, 2026-12-07

Sharath: "Resolve conflicts with security as the first criteria and user
benefit as the second." Each conflict below is closed by that test: the safer
answer wins; where both are safe, the answer that serves the user wins.

| # | Conflict | Resolution | Criterion |
|---|---|---|---|
| 1 | Layout set | One list on 179's four templates; static and marketplace map onto them, the two feeds join as stage-2 templates | Benefit: one picker, no third set |
| 2 | Vendor portal as a new door | Extend the built `/portal` (170) | Security: one door to guard |
| 3 | Self-serve suppliers "live without a sales call" | Self-signup builds the profile and loads the bench; requisitions arrive only after the client's four-role approval | Security: no supplier inside a program unapproved |
| 4 | Tiers with Etyme's sales programs | Tiers are the client's own rules; Etyme's partner and sales programs never touch routing | Security of neutrality (69) |
| 5 | Pod interest writes a client requisition | A visitor's interest is a lead card for the supplier; only the client's own signed-in person raises a requisition | Security: no door writes on a firm that did not take part |
| 6 | Doors live at creation | The basic door is live at creation (174); feeds and the marketplace need the three checks (121/123) | Security for public posting; benefit for the basic door |
| 7 | Feeds in stage 2 | After the app-completion list, with a regulatory review of public posting first | Security: posting is a legal surface |
| 8 | Per-site analytics | Allowed with a cookie notice, data kept to the firm, no cross-firm counts | Benefit with privacy held |
| 9 | Hosting included in seats | Recorded on the pricing record before any page says it | Security of the price rule |

Also ruled: real names stripped from the record; reputation and knowledge
capture need the person's yes per item. **Status: ruled; stage 1 follows the
template rebuild.**

## Amendment — hosting is inside the seat (Sharath, 2026-12-07 06:49)

Hosting for the Websites door (subdomain, custom domain, certificate) is
**included in the per-seat price, never a separate line.** Common services ride
inside the per-user charge; only flow and metered AI charge separately. This
closes conflict 9 above: it is now on the pricing record (CLAUDE.md, Pricing).
