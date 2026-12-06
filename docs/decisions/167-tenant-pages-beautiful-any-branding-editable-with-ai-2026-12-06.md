# 167. Tenant pages: beautiful, any branding, editable with AI — 2026-12-06

> Sharath: "Just make this pages so beautiful and editable with help from ai"

Widens 164 and its amendment ("any branding and color they want").

## The flow, drawn

```
Owner writes a request ──► rules check ──► gateway (site.edit, LOW) ──► proposal ──► preview: Now | Proposed ──► Owner's yes ──► same save as the form
                           │ asks about jobs, bench,            │ no key: says so,            │ only layout, branding,
                           │ updates, footer lines:             │ the form still works        │ fonts, tagline, page words
                           ▼ refused in one sentence             ▼                             ▼ anything else dropped, named
```

## What changed

| # | Change | Rule |
|---|---|---|
| 1 | "Runs on Etyme" removed from every tenant layout and page | No Etyme brand required (164 amended) |
| 2 | Any Google Fonts family, heading and body | Stored as `gf:<heading>\|<body>` in the one font field; in the fingerprint; loaded from fonts.googleapis.com only, only while the yes covers it |
| 3 | Designed empty states (icon, title, the record's sentence, one next step) | No bare lines; a button never points at an empty section |
| 4 | "Ask Etyme to change your site" in Settings, with "Draft my site from this one sentence" for an empty site | Gateway only; nothing written before the Owner's yes; record content, consent and honesty lines never change |

## Evidence

| Check | Result |
|---|---|
| Type check | pass |
| Site tests and guards | 961 / 961 (39 files) |
| Screenshots | 6 layouts × 2 widths × 2 firms (one with placements and bench, one sparse), plus request → preview → yes |

## Open

- No model is configured locally: the editor screenshots use a checked sample answer stubbed in the browser. No evidence yet of a real model answer.
- The privacy page does not yet name Google Fonts as a service a visitor's browser reaches when a tenant picks a Google font. The guard names it under Google; the page wording is the owner's.
- Logo, cover and favicon are still https addresses; no upload button.
