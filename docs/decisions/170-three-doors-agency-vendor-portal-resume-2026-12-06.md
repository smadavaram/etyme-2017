# 170. Three doors: agency, vendor portal, resume portal — 2026-12-06

Pax, 2026-12-06 (launch-wave pack, item B): one template set per party, all
under the same rules, on the one record.

```
            ┌──────────────── one tenant · one record · one sign-in ────────────────┐
 SELLS  ─▶  AGENCY  /site/<slug>     six layouts · jobs · bench · TEAMS · training
 BUYS   ─▶  VENDOR PORTAL /portal/<slug>  ① free compliance check ② suppliers
                                          ③ submissions as counts ④ open jobs
 WORKS  ─▶  RESUME  /c/<slug>        skills · courses completed · work — each on/off,
                                     private by default; Share; "Is this your page?"
            └── a firm that sells and buys holds both doors (the prime on the seeded world) ──┘
```

## The rules, per door

| Door | Who reads what | Never |
|---|---|---|
| Agency | Anyone: the firm's public jobs, consented bench, feed, listed teams (name, skills, open seats) | A member's name, a rate |
| Vendor portal, public | What the client publishes: jobs open to any supplier; "Become a supplier" | The client's book |
| Vendor portal, own team | Approved suppliers (its register + agreements, by name) with insurance standing; submissions by stage; its open jobs | Another firm's book; a firm below its supplier; any rate |
| Resume | The sections she turned on; courses only where every project was confirmed by a person (168) | A client's name; a rate; a section she did not turn on |

## What was built

| Piece | Where |
|---|---|
| Schema, additive (10 lines) | `ConsultantProfile.showSkillsAt / showCompletionsAt / showPlacementsAt`, `Pod.publicListedAt` |
| Pure rules | `src/lib/public-site/three-doors.ts` |
| Readers | `src/lib/public-site/three-doors-db.ts` (`listedPods`, `portalBook`, `resumeOf`, `doorsHeld`) |
| Shared party-first frame | `src/app/site/door-kit.tsx` (the agency skins' stylesheet) |
| Vendor portal | `src/app/portal/[slug]/`, `GET /api/portal/[slug]/book` (own team only, refusals logged first) |
| Resume | `src/app/c/[slug]/` redrawn; `GET/PATCH /api/me/page-sections`; the switches on her own page settings |
| Teams on the agency page | "List on our page" on the Project teams site; `PATCH /api/pods/[id] { listed }` |

## Rulings made here (the lead's, under 108)

- **Section consent starts private.** A page turned on before today keeps every
  section until she changes one (`SECTION_CONSENT_FROM`), so nothing she
  published disappears without her doing it.
- **Claiming a profile** is her own sign-in and first change: the page is made
  on her own person record (`ensureOwnPage`, unique per person), never a
  second record.
- **The compliance check on a portal** is the client's own check over its
  suppliers' insurance on the record, for its signed-in team. It is not the
  Etyme lead form, which stays on Etyme's own page (156: never an audit).
- **The AI editor** is unchanged from 167/169: the party's own key or its
  purchased credits; no credits and no key, manual branding still saves.

## Open

- Tapin is not in the seeded world; the two-doors proof is the prime there.
- The "Become a supplier" box reuses the firm's Ask form, whose placeholder
  reads as a hiring request. A supplier-shaped form is a follow-up.
- A worker's page has no colors of her own yet: it draws in neutral graphite
  with her own photo.
- Branding in the screenshots is local sample branding.
