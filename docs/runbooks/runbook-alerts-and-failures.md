# What to do when something fails

For Etyme operators: how a failure reaches you, how to read it, and what to do next.

## 1. Who gets the error alert, and how

1. A route that throws writes an Incident row first.
2. Then one plain-text email goes to every address in `ETYME_STAFF_EMAILS`.
3. Email leaves only when `RESEND_API_KEY` and `NOTIFY_FROM_EMAIL` are set.
4. One email per place per hour. Later failures in that hour are rows, not emails.
5. The subject reads `Etyme: <place> failed — <first 100 characters>`.
6. When a screen breaks in the browser, the page posts to `/api/incidents`. That writes a row too.
7. The daily job sends a heartbeat email every run, good day or bad.
8. Subjects read `Etyme <job>: all N jobs ran` or `Etyme <job>: X of N jobs failed`. No heartbeat means the alert channel is down.

## 2. Read health first

1. Open `https://etyme2040.vercel.app/api/health`.
2. Read `data.says`. It is the one-line answer.
3. Read `data.database.state`.

| State | Meaning | Fix |
|---|---|---|
| `READY` | Database answers and the tables exist. | None. |
| `NO_TABLES` | Database answers, schema never pushed. | Set `DB_PUSH_ON_BUILD=1` and redeploy. |
| `UNREACHABLE` | Database is not answering. | Check `DATABASE_URL` and that the database is awake. |
| `NOT_CONFIGURED` | No `DATABASE_URL`. | Add it. |

4. Read `data.deploy.says`. It names the commit being served.
5. Health returns 200 when the database is `READY` and `NEXTAUTH_SECRET` is set. Otherwise it returns 503.

## 3. Then read /ready

1. Open `/api/ready`. It always returns 200. It is a report, not a probe.
2. Read each edge's state.

| State | Meaning |
|---|---|
| `MISSING` | Nothing is set up, so it cannot happen. |
| `SET` | Set up, never used on this deployment. |
| `PROVEN` | It happened here at least once. |
| `OFF` | Switched off on purpose. |

3. Ready means every required edge is `PROVEN`.

## 4. Common refusals and their sentences

| Where | Sentence | Meaning |
|---|---|---|
| Any wrapped route (500) | "Something failed on our side and it has been recorded. Try again in a minute." | An Incident row was written. |
| A broken screen | "This page stopped working." with **Try again** and **Back to your work** | The browser reported it. |
| The whole app broken | "Etyme stopped working." then "We have been told. Try again in a moment." | The browser reported it. |
| `/api/incidents` (201) | "Recorded. Somebody will look." | Row written. |

A refused read of someone's data is logged before the refusal goes out. If that write fails, staff are alerted.

## 5. A failed webhook

`/api/cron/deliver-webhooks` queues new events, then sends what is due.

1. Each try waits ten seconds for an answer.
2. Read the delivery state.

| State | Meaning |
|---|---|
| `PENDING` | Queued, not tried yet. |
| `SENT` | The receiver answered 2xx. |
| `FAILED` | Will retry later. The note says why. Waits grow: 30 seconds, 2 minutes, 8 minutes, 30 minutes, 2 hours. |
| `ABANDONED` | Given up after 6 tries, or at once on a 4xx answer (except 408 and 429). The note says why. |

3. Five abandoned deliveries in a day switch the subscription off. The activity log gets a `WEBHOOK_DISABLED` row.
4. Ask the receiver to fix their endpoint, then switch the subscription back on. Events not yet queued are then sent in order.
5. Abandoned deliveries are not sent again on their own. Resend each one, as in the next step.
6. To resend one now, POST the `deliveryId` to the same route with the cron secret. It answers "Delivered." or "Still not getting through."
7. "No such delivery" (404) means the id is wrong.

## 6. A failed email

1. Read `data.email` on `/api/health`.
2. If alerts cannot leave, the reason is one of these:
   - "No ETYME_STAFF_EMAILS is set, so there is nobody to tell."
   - "No email sender is configured (RESEND_API_KEY and NOTIFY_FROM_EMAIL)."
   - "The email sender refused: …" followed by the provider's reason.
3. Fix the setting. The next heartbeat proves it.

### An email notice that did not leave

An email notice that fails is held and sent again. Nothing needs doing unless a card opens.

| State | Meaning |
|---|---|
| `WAITING` | Held for another try. Waits grow: 5 minutes, 30 minutes, 2 hours. |
| `SENT` | A later try left. Settled. |
| `GAVE_UP` | All three later tries failed. Etyme has stopped trying. |

1. `/api/cron/retry-mail` (cron secret) tries what is due, 25 a pass. Its answer counts what was due, tried, left and given up on.
2. The daily job calls it once a day. A notice that leaves also sets off a try of up to two that are due.
3. On `GAVE_UP` the firm's Owner gets a card that starts "An email did not arrive:". The notice is still in the person's Etyme inbox.
4. If the notice has no firm, or the firm has nobody in an Owner seat, no card can open. Etyme's staff get an incident instead: "mail retries: an email notice was given up on and no card could be opened".
5. A given-up notice is not sent again on its own. Fix the address or the sender, then tell the person another way.

## 7. When to roll back

Roll back when health returns 503, or screens return 500 right after a deploy.

1. Check `data.deploy.says`. Is it the commit you pushed?
2. Check the build log for the `db-sync` line. If the schema did not move, screens on changed tables return 500.
3. Do not deploy or roll back yourself. Send the facts to Sharath.

A written rollback procedure: Not live yet. `docs/deploying.md` covers forward deploys only.

## 8. When to stop and ask Sharath

- **Money**: a payment run, a bill, payroll, bank details.
- **Signing**: an agreement or an approval.
- **People**: a seat, a placement, anyone's record.
- **Outside sends**: any email, webhook resend or message to a customer.
- Any deploy, rollback or change to production settings.

## What stops you

| Sentence | Fix |
|---|---|
| "Unauthorized" | Send `Authorization: Bearer $CRON_SECRET`. |
| "No such delivery" | Use a delivery id from the delivery rows. |
| "A message is required." | Include `message` in the body. |
| Database `UNREACHABLE` or `NO_TABLES` on health | See the table in step 2. Ask Sharath before any redeploy. |

## Who can do this

| Task | Who |
|---|---|
| Read `/api/health`, `/api/ready` | Anyone. Both are public. |
| Report a broken screen | Any browser. `/api/incidents` is public. |
| Run or resend webhooks | Whoever holds `CRON_SECRET`. |
| Receive alerts | Addresses in `ETYME_STAFF_EMAILS` only. |
| Read Incident rows on a screen | Not live yet. |
| Deploy, roll back, money, signing, people, outside sends | Sharath. |
