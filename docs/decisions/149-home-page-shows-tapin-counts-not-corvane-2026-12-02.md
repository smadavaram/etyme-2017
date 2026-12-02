# 149. The home page shows Tapin's own counts, never an invented company — 2026-12-02

## The order

Sharath, 2026-12-02: the Corvane Packaging demo is removed from every public
page. The home page's Ask Etyme sample counts Tapin's real record instead.

## The rule

- The Ask Etyme sample on the home page is Tapin's own record, read from the
  database at render. It shows counts only, never a name, a rate or a client.
- It is labeled "Tapin, a staffing firm that runs on Etyme".
- Where no such tenant exists, it reads "sample not available". It never shows
  a stand-in figure.
- The seed keeps Corvane for the signed-in demo and the tests. No public page
  shows it.
- The home page alone says "supplier invoice".

## Teams on the chat doors

Pax, 2026-12-02: the Teams door is built and not connected, so it reads
"Ready, not yet in use". A door not built still reads "Not live yet".

## What it replaces

The 2026-11-13 rule "The home page's figures are one sample company at a real
buyer's scale" (Corvane Packaging, about $43 million a year), and the line
"Sample figures are the seed's, labeled 'Demo — not a customer'".

## What was built

`src/lib/public-site/home-tapin-ask.tsx`, tested by
`__integration__/home-tapin-sample.test.ts`. `src/lib/public-site/home-cfo.ts`,
the Corvane CFO view, was imported by nothing and is deleted.
