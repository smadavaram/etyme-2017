# 172. Feature map, saved checks, and the defect rule — 2026-12-06

Pax, item E of the launch-wave pack ("factory upgrades"). Branch work.

```
 page files ─┐
 menu table ─┼─▶ npm run feature-map ─▶ docs/feature-map.md (307 surfaces)
 saved checks┘                              │ which surfaces have a check
                                            ▼
 deploy ─▶ npm run verify -- <prod> --commit=<sha> ─▶ PASS / FAIL / SKIP per line
 defect ─▶ named check that would have caught it ─▶ joins the gate ─▶ defect closes
```

## The rules

| Rule | Where |
|---|---|
| One living feature map, generated from the code, never hand-written | `scripts/feature-map.ts` → `docs/feature-map.md` |
| A verify walk that worked is saved as a read-only check | `scripts/verify/*.mjs`, skill `verify-surfaces` |
| A defect closes only when a named behavior-level check that would have caught it joins the release gate | `docs/how-agents-work.md`, CLAUDE.md |
| Every direction carries a proof spec; report proof, not claims | same |

## What was built

| Check | Proves |
|---|---|
| verify/health | 200, database reachable, the deployed commit |
| verify/home | locked hero, badge and LearnAI headline; banned words absent; no sideways scroll |
| verify/pricing | decision 169's words on /pricing and home; retired 155/163 copy and "tokens" absent |
| verify/learnai | door and course page public; 3-hour split; lengths; lesson → sign-in; no "no sign-in" |
| verify/tenant-site | site answers; no Etyme palette in an agency-first skin; no sideways scroll |

## First runs (2026-12-06)

| Against | Result |
|---|---|
| Local seeded world (throwaway copy, one firm's course and site switched on) | 58 PASS, 1 SKIP (no commit given), 0 FAIL |
| Production 8b76679, read-only | health, home, learnai, tenant-site PASS; pricing 4 FAIL, as expected: decision 169 is on the branch, not deployed. This is the check that gates that deploy. tenant-site skin check SKIP: no agency-first skin is live |

## Coverage today

26 of 307 surfaces are opened by a saved check (10 browser specs + 5 read-only
checks). The map lists every surface with "**none**". Closing that gap is the
work this rule creates: each new defect brings its check.
