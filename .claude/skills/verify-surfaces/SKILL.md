---
name: verify-surfaces
description: Run Etyme's saved, read-only surface checks against a base URL (local or production) after a deploy or before calling a public change done, and regenerate the feature map. Use after every deploy, when asked to "verify production", "retest live", "smoke the site", or when a defect needs its named check.
metadata:
  author: etyme
  version: "1.0"
  decision: "172"
---

# Verify surfaces

Decision 172: a verify walk that worked once is saved, and every deploy runs
the saved checks. They are read-only: no sign-in, no form posts, no seats,
no writes. Safe against production.

## Run after a deploy

```bash
NODE_PATH=$PWD/node_modules npm run verify -- https://www.etyme.com --commit=<first 7 of the deployed sha>
```

| Check | File | What it proves |
|---|---|---|
| health | `scripts/verify/health.mjs` | `/api/health` 200, database reachable, serves `--commit` |
| home | `scripts/verify/home.mjs` | The locked hero, badge and LearnAI headline; no banned words; no sideways scroll at 1440 and 390 |
| pricing | `scripts/verify/pricing.mjs` | `/pricing` and the home page say decision 169's flow; the retired copy (155, 163) and "tokens" are gone |
| learnai | `scripts/verify/learnai.mjs` | `/learnai` and a course page are public; the 3-hour split and lesson lengths show; a lesson goes to `/login?next=`; no "no sign-in" text |
| tenant-site | `scripts/verify/tenant-site.mjs` | `/site/<slug>` answers; an agency-first skin has no Etyme palette; no sideways scroll |

Options: `--slug=<tenant site>` (default `tapin`), `--tenant=<learn tenant>`
(default `tapin`), `--track`, `--lesson`. One check alone:
`node scripts/verify/learnai.mjs <base>`.

Each line prints PASS, FAIL or SKIP. Exit code 1 means a FAIL: the deploy is
not verified. A SKIP says why (for example, no agency-first skin deployed yet).

## Run locally

On a throwaway copy of a seeded-world template, never the shared one: turn on
`TRAIN_TO_BENCH` and `WEBSITE` in that firm's `pluginsOn`, set `siteLiveAt`, start
`next dev -p 3100`, then pass `--slug` and `--tenant` for that firm. Drop the
copy afterward.

## When a check is missing

A surface with "**none**" under Checks in `docs/feature-map.md` has no saved
check. When a defect is found there, add the check first (a script here, or a
spec in `__tests__/browser/`), export its `ROUTES`, and regenerate the map:

```bash
npm run feature-map
```
