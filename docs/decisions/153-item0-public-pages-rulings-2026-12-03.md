# 153 — Item 0: every public page on one grid, and Pax's rulings of 2026-12-03

## The direction (Sharath, 2026-12-02, relayed by Pax)

Rebuild everything below the locked hero, then every public page, to one
strict grid. Symmetry is the acceptance bar: "If two sections or two pages
would not line up when overlaid, they are not done." Every figure and label
true, no stale copy, no invented claims. Screenshots go to Pax for a visual
pass before deploy. The signed-in product is out of scope.

## Rulings (Pax, 2026-12-03)

1. Remove "Free for 60 days" and state supply-side pricing. Pax ruled this
   done (hero untouched). It changes wording of the locked pricing in 126
   and 127, which is the owner's money gate, so the wording change is held
   for Sharath's own word and does not ship with Item 0. Item 0 does not
   wait on it.
2. The hero is not touched, its "Free for the first five firms" included.
   Founding-firms wording is removed everywhere else.
3. The Start section sits on the shared grid.
4. Legal pages carry no marketing closing band.
5. The sign-in card's heading is left-aligned with its fields.

## What was built

- One grid: `src/lib/public-site/grid.ts` (container, section padding,
  type, the one filled action) and `<PublicSection>`.
- `scripts/public-grid-check.mjs` measures every page at 390 and 1440:
  edges 16/374 and 168/1272, padding 44/64, within 1px, including a card's
  own left line.
- Signed-out link pages draw on `TokenPageFrame`. `/proposals` stays a
  staff page on the grid, not on the frame.
- One filled action per section. Where a list had one filled button per
  row (the papers page), none is filled.

## Screenshot set

`docs/screens/item0-set/<page>/{phone,desktop}.png`: 52 pages, full page,
drawn on a throwaway copy of the demo world with storefronts and plugins
switched on in that copy only. Link pages were drawn with a made-up token,
so they show their "not valid" state; their filled-in states need real
tokens and are not in the set.
