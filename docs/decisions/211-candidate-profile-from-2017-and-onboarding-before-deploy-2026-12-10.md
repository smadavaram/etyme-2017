# 211. The candidate profile is restored from the 2017 code, with onboarding, before the deploy (Sharath via Pax, 2026-12-10)

Sharath, ~19:04 MT: "This is very important for demo — please fix this tonight before deploy." And: "I am not sure how he can submit documents if you haven't correctly onboarded him."

- **Sequence:** when the Dec 10 pack (210) is green, the deploy waits. This fix is built and validated, then the pack and this fix deploy together in one pass.
- **The 2017 Rails candidate profile is inspiration for completeness (see the correction below)**: its field set shows what a full profile carries; the page fits the current product.
- **Defects to fix:**
  1. The add-consultant form strips spaces from names and skills ("Anudeep KumarPanchireddy", "JavaDeveloper"). Spaces are kept; the name is editable on the record.
  2. Every candidate record carries title, work authorization (a real field) and notes; one record showed "Your note" and others did not. The surface is identical on every record.
  3. Phone and résumé upload on the candidate record.
  4. The job request form gains description, work-authorization requirement and source partner; the board keeps its display.
- **Onboarding works end to end:** a candidate is onboarded, completes the 2017 field set, and submits documents (I-9 Section 1, background-check consent, papers), which land on her record.
- **Proof:** the restored page walked twice; one candidate walked from onboarding through document submission twice, screenshots at each step; a desktop 1440 and phone 390 pair of the profile page for the owner's visual pass.

## Correction (Sharath via Pax, 2026-12-10): "2017 code is inspiration — make sure it fits in our work and preview it."
The 2017 profile is inspiration for completeness (what a full profile carries), not a literal port. The page is built on the current record model, the brand kit and the UI rules: one-line headings, status as badges, no internal-state copy. The desktop and phone preview pair is how the owner judges the fit, and it is part of the report before the deploy counts as done.
