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

## Addition 2 (Sharath via Pax, 2026-12-10): the profile is the hub of the supply side
1. A supplier firm can request a candidate's onboarding; the request starts her onboarding flow.
2. AI reads her résumé into the profile and keeps it current as documents, education and reviews arrive. Standing rules hold: the model reads her own paper only on her yes, the company's model switch is on, Lane C reaches no model, and what the model read is confirmed on a card before it is written.
3. Every submission links to the one candidate profile; the business opens it from the submission.
The deploy report says which of the three are live and which follow.

## Live records (Sharath via Pax, 2026-12-10)
Fix the live Tapin records from the load's source data, never from an inferred split. Confirmed from source: "Anudeep Kumar Panchireddy", "Sowjanya Kuppili", skill "Java Developer". The same rule holds for skills. A record whose correct form is not in the source data is flagged back to Pax, never guessed. The correction is a logged act on the record at deploy.

## Addition 3 (Sharath via Pax, 2026-12-10: "Give me the public link")
A candidate profile has a public, shareable link: an NDA-safe page with the interview-facing profile only (name, title, skills, experience, education, certifications). Never on it: rates, phone, email, work-authorization detail or notes. Inside the firm by default; public only when switched on from the record. Lead's reading with decision 170 (resume `/c`, each section her yes, private by default): the switch on the record publishes only with her own yes on the record, and she can turn it off.

## Pax's rulings on the six open items (2026-12-11)
1. One yes publishes title, skills, experience, education and certifications together; rates, phone, email, work authorization and notes never.
2. A certification reads "verified" on the public page only after a person examined the paper; before that it reads "self-reported".
3. Once email can leave, one email per public-profile request beside the in-app notice; no reminders.
4. Source partner on a job is picked from Companies; no free text.
5. A firm reads a phone it typed itself on its own record before her yes; a phone she supplied only after her yes.
6. The live-name correction script runs at deploy.
