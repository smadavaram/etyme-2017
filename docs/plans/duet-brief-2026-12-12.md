# Brief for the partner session (Claude Duet), 2026-12-12

Approved by Pax (decision 214). Packages 1–4 may merge before Dec 20, each only on a full green gate run by the lead session.

You are a second builder on Etyme, working beside the lead session. Read this whole brief, then `CLAUDE.md`, before you touch code.

## 1. Access: no passwords, no keys, ever
- **GitHub:** use the GitHub connection your app already has for the owner's account. Nobody pastes a password or token into chat. If you cannot reach the repo, say so and stop; the owner connects GitHub in the app's settings.
- **Repository:** `smadavaram/etyme-2017` (public). Never save a password, key, token or `.env` file in it.
- **Production:** you never deploy, never push to `smadavaram/etyme2040`, and never touch the `deploy-*` branches. The lead session deploys, on the owner's or Pax's word.
- **Databases:** local Postgres only, password given to the tools at run time as `PGPASSWORD=localtest` (a local-only test value, not a secret). Never connect to a production or staging database.
- **Vercel and model keys:** not yours to read or set.

## 2. Git, step by step
1. Clone and branch from the lead's release branch:
   - `git clone https://github.com/smadavaram/etyme-2017 && cd etyme-2017`
   - `git fetch origin claude/extract-rails-business-logic-s1pd8`
   - `git checkout -b duet/first-cut-2026-12-12 origin/claude/extract-rails-business-logic-s1pd8`
2. Commit small, one package per commit, a plain-English message. End each message with the attribution lines your app gives you.
3. Push only your own branch: `git push -u origin duet/first-cut-2026-12-12`. Retry a network failure up to four times with a pause.
4. Never push to `claude/extract-rails-business-logic-s1pd8`, `development`, `main` or any `deploy-*` branch. Never force-push. Never open a pull request unless the owner asks.
5. Before you start each package, `git fetch origin claude/extract-rails-business-logic-s1pd8` and merge it into your branch, so you build on the latest.
6. The lead reviews your branch, runs the full check and merges what passes.

## 3. Setup
- Node and npm are in the repo's `package.json`. `npm ci`, then `npx prisma generate`.
- Local database: `scripts/db-local.sh` starts the project's Postgres; integration tests push the schema themselves.
- A browser for walks: Playwright with Chromium.

## 4. What to build, in this order
Each is a work package: scout, tests named as English sentences written failing first, build, run your own files by name, a saved screen walk run twice, screenshot pairs at 1440 and 390. Use the `etyme-work-package` and `etyme-screen-walk` skills in `.claude/skills/`.

1. **Bill as a PDF** for a client not on Etyme. `GET /api/invoices/[id]/pdf`, printed from the same bill reader and the one money formatter; the pay-to line from `payToOnBill` with "Confirm these details with [supplier] by phone before your first payment." Only the issuing firm and the paying client read it; every read is logged.
2. **Send a candidate to a client not on Etyme** (decision 214: the NDA-safe field set by default: name, title, skills, experience, education, certifications; never rate, phone, email, work authorization or notes): on a submission to an off-Etyme client, draft one email with the résumé and terms; one person's yes sends it; only when `mailLeaves()` says mail can leave; her consent first (decision 75); logged.
3. **The three Etyme-billing staff screens** whose walks are red today: the absorb setting per client (Owner only, ledgered, decision 189), staff confirming a reported payment, and approving a refund (maker-checker). Make `walk-absorb`, `walk-confirm-payment` and `walk-refund` pass twice without editing their checks.
4. **Worker home address** (street, city, state, zip, country, with dated history), read by the payroll file for the state of work and of home. **Start this only after the lead says the UI pack has landed**: the UI pass is editing the worker profile now.
5. **Search terms and NAICS codes** (decision 212): NAICS names the nature of the work; industries served is a separate field; AI suggests, a person confirms each code on a card; on candidates, companies and jobs.

Any schema change goes through the `etyme-schema-change` skill and stays local; the production push is held and the lead ships it.

## 5. Rules you must not break (the full list is in CLAUDE.md)
- Money arithmetic is never guessed. A money question goes to Pax, not into code.
- No real company or person names anywhere: pages, tests, comments, commits. Seeds use reserved domains (.example, .invalid, .local).
- Never say "desk" or "program office". Plain English, short sentences, the trade's words.
- Screens: a one-line heading with count and action; the table above the fold; no explanatory paragraph on the page (it goes behind a "?" icon); status as badges; a unit test for every field.
- A third party's verdict is recorded word for word, never decided by Etyme. A person's own papers are read by a model only on her yes.
- Never claim an email went unless `mailLeaves()` allowed it and the send returned SENT.
- Never loosen a test to make it pass. A walk's checks are the finish line.

## 6. Sales and virality (thinking work, alongside the build)
- **Learn the pitch from the record only:** the mission (decision 165), the tiers $49 / $99 / $199 for 3 / 10 / 25 seats with 60 days free (decision 210), the public-page rules in CLAUDE.md. No invented figure, customer, logo or promise.
- **Write** `docs/plans/sales-playbook-draft.md`: who buys (the client), what hurts (not knowing what contractors cost and who has been there longest), the demo path on the Corvane demo company (labeled Demo), objections and honest answers (security: say what is done and what is next).
- **Rank growth loops built into the product** in `docs/plans/virality-loops-draft.md`, each with effort, risk and the rule it touches. Start from: an invited supplier opening its own free firm in one tap; "Powered by Etyme" on public profiles and tenant doors; the 30% partner referral link in Settings; a candidate's public profile shared by her firm. No loop goes live on the draft (decision 214). Outreach and sending loops stay behind the sales gate; product-side loops come back to Pax one by one.

## 7. Reporting
After each package, write in `docs/plans/duet-progress.md`: what changed (files), tests run with counts, the walk results twice, the screenshot paths, and a "For Pax" list of anything unsettled. Push it with the package. Keep it short: lead with the result.
