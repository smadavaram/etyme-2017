# 207. A start waits on the whole I-9, education and work experience (Sharath, 2026-12-10)

Sharath: "A worker can't start until i9 is completed and also education and 7+ years work experience."

## The rule
- **The whole I-9 stays a block.** Section 1 and the employer's Section 2 check are both on file before the start. The 3-business-day allowance the law gives is not used. The I-9 code is unchanged.
- **Education blocks a start.** The degree the job asks for must be verified (by the employer's own check, or a screening provider's verdict recorded word for word, decision 206). This replaces "a degree warns and never blocks" for the start gate only; the degree still stays on her record for good.
- **Work experience blocks a start.** Verified years of experience must meet the minimum. The minimum is a company setting, default 7 years (Sharath's number), and a job may raise it.
- Verified means a person or a provider confirmed it on the record. What she typed herself reads "Claimed, not verified" and does not open the start.
- A refusal names what is missing in one sentence, with the door: "Priya cannot start: her degree is not verified yet. Verify it, then activate."
- Asked only at the award, never before an offer (screening before an offer asks only what is lawful).

## Built
First release, in the start gate (`src/app/api/contracts/[id]/activate/gate.ts`), with one test per block.

## Amendment: the background check blocks too (Sharath, 2026-12-10: "Background check")
- A start also waits on the background check: the provider's verdict recorded word for word (provider, reference, date; decision 206), and the employer's own decision on it.
- Etyme never renders the verdict and never decides on it. A verdict the employer has not decided on reads "Result received, waiting on HR".
- Ordered only after an offer, with her consent first.

## Amendment: federal I-9 clock, nudges, background-check modes (Pax, Architect, 2026-12-10)
Owner's confirmation, verbatim: "Federal rule wins." This supersedes the I-9 part above; education, experience and the background check stand.
- **I-9:** Section 1 by the first day gates the start. Section 2 (the employer's document check) is due within 3 business days of the start date. If Section 2 lapses, a hard block and a decision-queue card.
- **Nudges:** Etyme nudges ahead of every paperwork deadline (I-9 Section 2 and paperwork generally) so it completes early. A nudge never moves the deadline; the block applies only on lapse.
- **Background check is configurable per placement**, set on the requirement by the client or mid-vendor:
  1. Not required: no background-check step; the I-9 runs alone.
  2. Parallel: background check and I-9 run side by side; neither gates the other.
  3. Sequence after background check: the I-9 form issues only after the check completes.
  In every mode the federal I-9 clock is unchanged once work starts.
- Where the background check is required, it still gates the start (the amendment above).
