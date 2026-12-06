# 164 — Subdomain layouts

Settled scope, Sharath, 2026-12-05, relayed by Pax, Architect.

## The ruling

- Each tenant subdomain's home page is a layout the company adopts under its own brand, on the one record (the decision-157 surface: Ask, Jobs, Bench, Feed).
- There is no work on Etyme's main page in this item. The sales page and the LearnAI home are settled and are not reopened.
- The default layout is static pages. A company may choose instead:
  - a profile feed;
  - a ranked list;
  - a timeline;
  - a Marketplace ("Join global forces");
  - a Job board.
- "Like" a well-known feed means its layout grammar only, never a clone.
- Firms control their branding from Settings: logo, primary and accent colors, display name, tagline, cover image, favicon, whether the contact block shows, and social links.
- Branding is visual identity only. It never edits record content or the honesty lines.
- The same data, record and honesty rules apply in every layout. The layout is a tenant setting, and the decision-159 UI rules apply in all of them.
- Pax accepts each layout on a screenshot pair (desktop and phone) before it is offered to any tenant.

## What was built (branch only, not deployed)

### Schema (additive)

- `SiteTemplate` gains six values: STATIC, PROFILE_FEED, RANKED_FEED, TIMELINE_FEED, MARKETPLACE and JOB_BOARD.
- ASK_FIRST, FEED and BOARD stay, so stored rows still read. Every existing tenant keeps what it stored.
- The default becomes STATIC.
- Company gains siteDisplayName, siteCoverRef, siteFaviconRef, siteShowContact and siteSocialLinks.
- The accent color is the existing siteSecondaryColor, and the tagline is the existing siteTagline.
- The machine keys are neutral words. No other product's name is used in any code.

### The branding yes

- One column list, `SITE_BRANDING_SELECT`, is read by every reader of the yes.
- The new fields join the fingerprint only once one of them is set. A yes given before this record still covers the same four values, so no live storefront changes look.

### Renderers

- Six frames live in `src/app/site/[slug]/layouts.tsx`.
- All six draw over `sectionsOf`, the one reader, with the same footer.

### Settings

- Settings has a layout picker and a branding form, in `src/components/settings/site-layout-panel.tsx`, through PATCH /api/settings/site-branding.
- The Owner saves. A changed value clears the yes.
- A color that is hard to read is warned about and kept as typed.

### Tests and screenshots

- Tests: `__tests__/invariants/subdomain-layouts.test.ts`.
- Screenshot pairs: `docs/screens/subdomain-layouts/`.

## Open

- **Uploading a file.** The logo, cover and favicon take an https address or a stored file id, as the logo rule already did. An upload button is not built.
- **Pax's acceptance.** No layout is offered to a tenant before Pax accepts its screenshot pair.

## Design (Sharath, 2026-12-06)

"Even those subdomain templates should look our template page." All six layouts are drawn in the approved sales page's design (record 162): its type scale, hero, record card, in-page bar, cards, close band and footer (`src/app/site/[slug]/layouts.css`). The tenant's colors, fonts, logo and name stand in for Etyme's; without an approved look the page is neutral ink, never Etyme's violet.

## Amendment — Sharath, 2026-12-06

> "By the way subdomain templates have no requirement for Etyme brand works
> - they can have any branding and color they want"

| Rule | Now |
|---|---|
| Etyme's brand on a tenant site | Not required. The tenant's branding only. |
| Colors | Any color the tenant chooses. Contrast still warns, never changes it. |
| The design from the prototype | Layout and craft only (spacing, type scale, sections), never Etyme's colors or logo. |

## Agency-first skins (Pax, 2026-12-06, launch direction item 2)

The first skins were rejected. The six structures stay; the look is now the firm's alone.

| Layout | Design idea |
|---|---|
| Pages | Full-bleed hero on the firm's cover (or a treatment generated from its colors), a huge headline, a glass proof band, sections in alternating rhythm |
| Profile feed | Wide rounded cover, a large mark over it, stat chips, pill tabs, posts with a colored band per kind |
| Ranked list | Banner strip, a dense numbered list (the newest rank filled in the accent), a sticky "At a glance" column |
| Timeline | A deep ground mixed from the firm's color, one narrow column, @handle, short posts |
| Marketplace | Centered launch-page hero, "Join global forces" at display size, product-style tiles with a color bar |
| Job board | Careers hero with the open-job count (or "Careers at …" when none is open), area chips, the jobs first, a sticky "Why …" column |

| Rule | How it holds |
|---|---|
| Etyme invisible | No Etyme palette value, cream, serif default, violet or house font in the skin stylesheet or an unbranded page (test) |
| Only tenant tokens | Colors, fonts, logo, cover, name and tagline come from Settings, only under the Owner's yes; unbranded is neutral graphite |
| Proof band | Open jobs, bench, placements, courses: counts read from the record; a zero is left off (test) |
| AI edits | Run only on the firm's own AI model key (BYOK, Enterprise). No credits balance exists and buying is not built, so it is the key alone. Each call is an AgentRun under the firm, on its usage page as "Site change from a request". No key: the box says "AI edits are off" and the hand form still saves (unit test + browser Save test) |
| Plumbing | Unchanged: jobs (public flag), bench (consent), feed (ledger), Ask, join, training door |


## Deploy — 2026-12-06 (Pax's word, Sunday window)

| Item | Value |
|---|---|
| Cut | cut-doors 364160b95 on 0b2c8f140 (production 8b76679) |
| Production | 8b76679 → cc86ecf |
| In | 164 layouts + screenshots, 167 tenant pages + AI editor, agency skins (BYOK-only edits), three doors (170) |
| Out | pricing (169), founder course (171), one-login (161), usage page (160), lane tagging |
| Cut around | one-login brand file (161) dropped; lane tagging left out of the skills and evals registries; the usage-page assertion dropped from the AI-edit test (160 not shipped) |
| Release check | type check pass · unit 21,439/21,439 · integration 5,327/5,327 · build pass (first run: 1 tsc + 1 unit + 3 integration fails, fixed: tests updated to 164's layouts, posture 131 of 523) |
| Gates | no Ruby · brand kit · file lists and content identical · 1 schema line changed in place (siteTemplate default ASK_FIRST → STATIC), no column removed |
| Retest, twice, 1440 + 390, signed out | tapin and the second live tenant: 200 on their stored layout (ASK_FIRST, grandfathered), no "Runs on Etyme", no sideways scroll · /site/tapin 200 · /portal/tapin 200 · Settings asks for sign-in · the AI editor route answers 401 signed out |
| Verify (production, --commit) | 53 pass; pricing check 4 fail as expected (169 not shipped); 2 skip (no live site on a new skin yet) |
| Not proven | a signed-in look at the layout picker, branding and AI editor needs a person; no worker resume page is published, so /c has nothing to show |
| Screenshots | docs/screens/ship-doors-2026-12-06/ (tapin, site-tapin, portal-tapin; the second live tenant's kept out of the repo) |
