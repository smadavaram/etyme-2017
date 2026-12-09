# 194. Show the front end; walks are real transactions (Sharath via Pax, 2026-12-08)

**Show the front end.** Acceptance is on rendered pages, never a builder's report.
- Every workflow report carries screenshot pairs (desktop 1440, phone 390) of
  every new or changed screen, rendered from the real build.
- Walks capture a screenshot at each step; the screenshots are the evidence.
- A preview deploy of the release branch (preview only, never production) is
  reported as a URL Pax can click.
- No screen is done without its rendered pair. Pax's visual pass is acceptance.

**Walks are real transactions** (Gate 1 standard). A walk is a full hire-to-pay
cycle on real-shaped data: job → submission → award → contract with PO/SO →
timesheet → approval → invoice drawn from the SO's rates and bill plan →
payment recorded → fee settles → statement produced. Every step writes a real
record. The proof is the records, with numbers traced: invoice rate from the SO
(never the vendor PO), fee lines from the settlement, the three-way tie
(contract ↔ acceptance ↔ invoice) holding. The cycle ties out end to end and
replicates: same steps, same result, twice. Page skims do not count.
