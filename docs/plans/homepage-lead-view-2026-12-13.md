# Home page: the lead's own view (2026-12-13)

Read only. Sources: `src/app/page.tsx`, `src/lib/public-site/home-page-words.ts`,
`docs/screens/ui-213/` (r4 to r6 full-page shots), the round-5 audit and prove
journal, CLAUDE.md public-page rules, decisions 103, 152, 165, 210, 213.
Decision 219 and any owner or Pax view were not read.

## What I measured

| Measure | Value | Source |
|---|---|---|
| Page height, 1440 | 7,730 px, about 8.6 screens | `audit-r6-pub-home-1440.png` |
| Page height, 390 | 11,484 px, about 13.6 screens | `audit-r6-pub-home-390.png` |
| Sections after the hero | 10, plus an "On this page" row | `page.tsx` |
| Words in the home word file | about 1,350 | `home-page-words.ts` string count |
| "Start free" asks on the page | 13 (prove run); 10 references in `page.tsx` | journal, prove step |
| Other asks | compliance check form, "Prefer to talk first", "See who it is for", 4 resource links, 7 FAQ items | `page.tsx` |
| Demo figures shown | 3 times: hero table, Ask Etyme answer, proof band | shot. Rule 210 says once. |
| Start free in price tabs | goes to `/signup` with no kind | round-5 audit |
| Conversion path | GREEN 6/6, twice, at both widths | prove step |

## The page's job

Turn a client's finance or program lead who does not know what contractors
cost into a signed-up client, in one visit. Decision 165 says it plainly:
nobody agrees on what is true, so Etyme is the one shared record. The page
proves that the record exists and holds up, then asks once.

## Sections, in order

1. **Hero.** Promise: "Every contractor. Every supplier. One record." The free
   line, one Start free button.
   *Proves:* what it is and what it costs to try, in the first screen. Keep the
   product panel, but show the question only, with no figures.
2. **Your door (who it is for).** Three role cards.
   *Proves:* the reader is in the right place. The cards link to the role pages,
   and there is no second Start free here.
3. **The pain.** Spreadsheets, a portal per agency, email.
   *Proves:* we name the reader's real day. Fold the one-line fix into it.
4. **Proof: Ask Etyme on Corvane.** One question and its rows, labeled
   "Demo — not a customer". This is the only place demo figures appear.
   *Proves:* the record answers a plain question.
5. **The guarantee (cash flow and papers).** Matched / Held / Blocked.
   *Proves:* the trust layers, which public pages lead with. Remove its figure
   row, because those figures move into section 4.
6. **Honesty.** What Etyme does not do yet, in three lines.
   *Proves:* we can be trusted on what we do claim.
7. **Price.** The three tiers in the audience tabs, with no paragraph above.
   *Proves:* the cost is real and visible. Every tab's button goes to
   `/signup?type=client`.
8. **Start.** "Start with your own contractors." One filled Start free, and
   "Prefer to talk first" as a link.

## What comes off

- **The "On this page" row.** The header already links to the sections.
- **The section-level Start free links** in roles, Ask, proof and price cards.
  That cuts 13 asks to 3: the hero, the price section and the close.
- **The proof band's figures and the hero table figures.** Demo figures appear
  once (210).
- **The compliance check form.** It is a second conversion goal, and its form is
  where the audit found faults. Move it to its own page and link it from the
  close.
- **Resources and FAQ.** Shrink them to one row of links above the footer (the
  demo, security, the docs, the LearnAI tile under its locked line, the FAQ on
  `/pricing`).

**Target:** at most 5 screens at 1440 and 8 at 390, and under 700 words.

## The single ask

**Start free**, opening `/signup?type=client`. It appears in the hero, the
price section and the close, and nowhere else. CLAUDE.md allows "Free" only in
those three places, so they match.

## How it should look

- **Composition.** Keep the ink hero: headline on the left, the product panel
  on the right. Every section below the hero is a short heading followed by
  cards or a table, with no lead paragraph. Sections alternate canvas and
  surface. The one ink section below the hero is the guarantee, so the money
  promise stands out.
- **Color.** Use the brand tokens only. The violet `#5228FF` fill is for Start
  free alone, as 213 ruled. Status badges use verified `#4F6F52`, attention
  `#C0622E` and danger `#B83A3A`. Logo green appears nowhere else. Light only.
- **Type.** Headlines in the serif stack (`var(--serif)`). Body and controls in
  Inter at 16 to 17 px. Figures in IBM Plex Mono, tabular.
- **Phone.** Use a 16 px gutter, full-width buttons in the hero, and tables that
  wrap names rather than cut them (213 item 4).

## Each choice, and what supports it

| Choice | Evidence |
|---|---|
| Fewer sections and words | 8.6 and 13.6 screens. CLAUDE.md: "every public page fits one screen" for doors. The home page has no cap, but this length buries the price. |
| One ask, three placements | 13 Start free counted. The rule allows "Free" only in the hero, price and Start buttons. |
| Demo figures once | 3 appearances measured against 210's "demo figures once, in the proof". |
| Price-tab link fix | Round-5 audit finding: no kind on those links. |
| Compliance form moved off | A second goal on the page, plus the audit's lead-form refusals. |
| Keep the ink hero and violet button | Rulings 213 item 1 and 210. The conversion path passed 6/6 twice. |
