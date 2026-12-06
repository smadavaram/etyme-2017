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
