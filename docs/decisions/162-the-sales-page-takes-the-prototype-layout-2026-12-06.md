# 162 — The sales page takes the prototype's layout (Sharath, 2026-12-06)

Sharath, on the prototype at https://claude.ai/artifact/8Vy7wbKPuJNwM2DkCNdaj2:
"the ui ux for sales page is awesome".

## Ruled

The prototype's layout is the visual target for etyme.com (decision 159's
target-first rule): a violet hero with a product preview, a sticky in-page
bar, three "how it works" cards, plans in three audience tabs (clients,
staffing firms, contractors), the Ask Etyme band with the chat doors, the
Learn AI cards, the dark guarantee band, resources, numbered questions with
fine print, the closing band and a full footer.

The words are the ruled ones, not the prototype's: the locked hero; the
public pricing of record 155 (no client or supplier rate, no platform fee,
no 60-day trial; consulting at $200 an hour) until Sharath rules otherwise;
no "program office" or "desk"; no SOC 2 copy; no line saying Etyme places
nobody or runs no bench; no invented course, creator or price; demo data
labeled as demo.

## Built and deployed — 2026-12-06

| | |
|---|---|
| Branch commit | aaeaf4672 |
| Cut | fc057f99a on cut-ship (after d6c8a6a3d) |
| Production | 54305c8 → 1ca6c24 |
| Release check | type check pass · unit 21,366/21,366 · integration 5,311/5,311 · build pass |
| Gates | no Ruby · brand kit · code identical · 0 schema lines removed |
| Live retest | twice, 1440 and 390: hero, in-page bar, plan tabs, trial line, questions open, no sideways scroll |

Built: violet hero with the demo company's preview (seed figures, labeled
demo), in-page bar, roles, plans in three audience tabs inside the price
section, Ask Etyme with the chat doors, the guarantee on ink, the
compliance check, LearnAI, resources, numbered questions, closing band.

Where a locked rule won over the prototype:

| Prototype | Rule | Built |
|---|---|---|
| Plan prices ($20, $19.99, $12,000 and $1,000 fees) | 155, 163 | "Free", "Metered", "$200 an hour", "Free for 60 days" |
| "Program office", "for your desk" | Two words nobody uses | Removed |
| "Vendor-neutral: we never supply a person"; FAQ 04 | No page says Etyme places nobody | Removed |
| SOC 2 note and FAQ 05 | No SOC 2 copy (155) | Removed |
| Example courses with creators and prices | No invented course, creator or price | The one LearnAI section, unchanged |
| Learn AI link in the in-page bar, Learn AI plan card | One LearnAI section on the home page | Left out |
| Learn AI before the guarantee | Compliance check right after proof; LearnAI right after it | Kept the ruled order |
| Lavender Ask band, lime headline accent, gradient close | Brand-kit tokens only | Canvas band, canvas italic, standard close |
| Five-column footer | The standard footer | Standard footer |
| Fine print with platform-fee notes | 163 | Left out |

Tests changed only where this record rules: section order, tones,
heading count, the free-word check (whole price section), and the word
ceiling (measured 1,438, set to 1,450).

Screenshots: `docs/screens/ship-2026-12-06/home-v162-*.png` beside
`prototype-*.png`.
