# 179 · The tenant door, rebuilt in three layers — 2026-12-07

Pax's directive: a template rebuild, not polish. Amends 164 and 167.

## The rule

| Layer | Holds | Never holds |
|---|---|---|
| Template | Which sections, in which order | A color, a font |
| Skin | Type scale, spacing, surfaces, motion | The firm's words or colors |
| Branding | Logo, colors, fonts, photos, words | Record text |

Any template × any skin × any branding renders. Every door opens on the
reader's problem (line one), then the promise and **one** filled action,
then proof (record counts above zero, and the start date), then the
company layer (lanes, about, how it works, contact) around the record
layer (public jobs, consented bench, teams, ledger feed, courses).

## Templates and skins

| Template | Opens with | Default skin |
|---|---|---|
| Established | Problem, proof, lanes, then the record | Classic |
| Launch | One centered promise and one action | Bold |
| Community | Updates and people first | Social |
| Job board | Open jobs first | Bold |

Old stored values map: STATIC → Established; ASK_FIRST, MARKETPLACE →
Launch; FEED, PROFILE_FEED, RANKED_FEED, TIMELINE_FEED → Community;
BOARD, JOB_BOARD → Job board. Nothing stored is rewritten.

## What was built

- Schema (additive, own commit): `SiteTemplate` + LAUNCH, ESTABLISHED,
  COMMUNITY; `Company.siteSkin` (null = template default).
- `lib/public-site/door.ts` (pure), `site/[slug]/door-view.tsx`,
  `door.css`. The six frames (`layouts.tsx`) are retired.
- The problem line is the Owner's own (`headings.problem`) where set,
  else drafted from the lanes. Proof never pads a zero.
- Gate 1: `scripts/verify/tenant-site.mjs` checks the problem line
  first and one primary action per section. Gate 2/3:
  `door-layers.test.ts`, `door-scenarios.test.ts`.

## Open

- The settings picker offers the four templates; a skin picker is not
  built yet (the column reads, nothing writes it).
- Tapin's lanes on the screenshots are the lanes of records 157/159;
  they show live only once stored on its record.
