# 215. Release order: the money path first, then the candidate loop (Sharath, relayed from another session, 2026-12-12)

Sets the order of work only; it is not a go-ahead to deploy.

- **Release 1, the money path.** Before it goes live, about 10,000 varied simulated cases on a test copy, never the live app (`scripts/simulate`), mixing messy Tapin-like cases: run-together names and skills, weeks across two months, late approvals, mid-month rate changes, deliverable-billed projects, candidates sent up three firms, rejected weeks filed again.
- **Release 2, the candidate loop.** Document upload in onboarding fixed. She approves each upward hop, for one named next firm and one job, with an expiry; the bench recruiter can ask, never approve for her. Her profile stays masked until her yes. Résumés leave by private links that expire, can be revoked and log every open. An NDA or non-solicit only when a condition applies (condition not defined yet), accepted by click in Etyme and recorded on the hop.
- **Later:** watermarks, AI résumé reading, the public profile link, e-sign.
- **A test site:** its own address, its own database, email off (`scripts/staging-env.sh`), for a 17-screen hire-to-pay walk in a browser, three cycles, never the live app.

Note for Pax: the public profile link and résumé reading (decision 211) are already live in production since 1ca3896; this order places them later. Whether to switch them off until then is Sharath's call.
