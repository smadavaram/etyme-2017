# 152. Corvane is back as the demo company; the Learn AI header tab and tile links — 2026-12-02

Sharath's homepage rulings of 2026-12-02, relayed by Pax, items 1 to 3.
Supersedes the Tapin-sample parts of 149 and 150. The LearnAI section,
its citations (150) and the door labels stand.

## 1. Corvane is back as the demo company

Sharath: "Using tapin page is not a good idea - we need a demo company."
"Bring back Corvane."

- The home page's Ask Etyme sample and its CFO view are Corvane
  Packaging again, the seed's demo company, labeled "Demo — not a
  customer" on the panel tag, in the panel's opening line ("Corvane
  Packaging, a demo company, not a customer: …") and in the CFO view's
  note ("Demo figures — not a customer.").
- One record set, read once from the seed (`lib/seed-corvane`) through
  one reader (`homeSample()` in `lib/public-site/home-sample`, the CFO
  view through `homeCfo()` beside it): 359 contractors through 25
  suppliers, $3,615,443.20 this month at sample rates. No surface types
  a figure; `home-demo.test.ts` holds every Corvane figure on the page
  to that one source.
- Never presented as a customer and never counted in a real figure: the
  sample reads the seed, never the database.
- Tapin's real counts leave every public page: the Tapin reader
  (`home-tapin-ask`, `readTapinCounts`) and its integration test are
  retired. Tapin's tenant, its records and the signed-in product are
  unchanged.
- The CFO view is restored: it was Corvane-backed and every figure is
  still the seed's (re-derived in `story-panel-map.test.ts`).
- Kept: the merged Ask section shape, the door labels (Teams "Ready, not
  yet in use"; Google Chat and WhatsApp "Not live yet"), and the one
  LearnAI section after Ask Etyme.

## 2. A Learn AI tab in the public header

The public header carries one tab, Learn AI, linking to /learnai, on
every public page, at every width including phones, signed out and
signed in, drawn with the same treatment as the home page's in-page
tabs. Sign in stays the header's only button. This supersedes, in
part, the founder's 2026-10-19 rule that the header is "the logo and
Sign in, nothing else"; no menu returns.

## 3. Every Learn AI tile leads into the real course

Each of the ten tiles (home page and /learnai) links to
`/learnai?topic=<tile>#what-are-you`. After "What are you?" picks the
track, the door opens that track's first lesson whose `introduces`
holds the tile's term (`lib/public-site/tile-lessons`), on a live track
only. The course door's check (`/api/market/course-door/check`) walks
every tile link to a lesson that answers and shows its title; the
health page's shorter walk leaves the tiles out.

No lesson teaches "cloud" by name. The Cloud tile leads to the lesson on
the AI gateway, the one door every model call leaves through to a
provider. If a cloud lesson is written, the tile's term moves to it.
