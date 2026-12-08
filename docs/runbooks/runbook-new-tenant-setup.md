# Set up a new tenant

For Etyme operators: how a new company is made, seated and set up, and how to check each gate.

## Steps

1. **Create the company.** The usual door is sign-up and "Your company". Where the deployment sends no email, staff call `POST /api/staff/bootstrap-company`. Send the name, work domain, kind, address and seats (email, name, role).
   - Each seat gets a one-time link that sets a password. It expires in seven days.
   - Hand each person only their own link.
2. **Open the checklist.** The Owner or Admin opens **Settings › Setup**. Each item has **Save and continue** and **Skip for now**.
3. **Seat the Owner and prove ownership.** Open **Setup › Prove ownership**. Two proofs are needed:
   - the domain: one DNS record under **Setup › Your domain**, or the company's own directory under Sign-in;
   - the person: an identity check by a provider. Ask support@etyme.com for one.
   Then the person becomes the Owner. A one-person firm proves the person only: it has no domain to prove.
4. **Choose the sign-in mode.** Under **Settings › Sign-in**, the Owner picks directory only, invitation only or hybrid, with a reason. Directory only must be chosen from a session the company's directory signed in.
5. **Invite seats with roles.** Under **Settings › Users & permissions**, give each person the role for what they do.
6. **Set the week and pay schedule.** Open **Setup › How you work**. The week runs Sunday to Saturday. Change days off, the hours-due day and the pay period. A change applies from the next week and the next contract.
7. **Add the billing address.** Open **Setup › Addresses**. Add the legal and billing address.
8. **Confirm papers.** Open **Setup › Papers you require**. Confirm the set for each party. Work authorization cannot be waived.
9. **Choose who pays a client's fee (suppliers).** The Owner sets it per client, with a reason. It applies only to a client billed on a contract.
10. **First contracts.** A contract is written at the award, header and first line together. Papers to start are in `docs/guides/papers-to-start.md`.
11. **Check the gates.** Go back to **Settings › Setup**. Every item should show the green check (Done). A skipped item shows a dashed mark and what skipping stops.

## Checklist items and what skipping stops

| Item | If skipped |
|---|---|
| Your company | Bills use the name from sign-up. |
| Addresses | No bill is sent until there is a billing address. |
| Sites | A job with no site goes to the primary site. |
| The people in charge | Nothing stops. |
| How you work | The usual US week and payroll apply. |
| Papers you require | Shipped sets apply; no chase for an unconfirmed party. |
| Bank details (not for a client) | Nobody pays this company until its bank details are checked. |
| Your companies, Your team, Integrations, Automatic forwarding | Nothing stops. |
| Your domain | Colleagues join by invitation only. |
| Prove ownership (only for a company formed under the proof rule) | Paying, bank details, signing, company type, sign-in mode and access by team wait. |


## What stops you

| Refusal | Fix |
|---|---|
| "Add a billing address under Setup → Addresses, then send the bill." | Add the billing address. |
| "[Act] waits until [company] has a verified Owner. Prove ownership under Setup → Prove ownership." | Finish both proofs. |
| "Both proofs first: … is still to come." | Finish the missing proof. |
| "[Company] already has its Owners. Ask one of them to pass ownership to you from Settings → Owners." | Ask an Owner. |
| "An integration cannot change how people sign in. An Owner has to decide this." | Sign in as a person. |
| "Say why, in a sentence. It is kept beside the change." | Add a reason for the sign-in change. |
| "Give a reason for the change. It is kept on the record." | Add a reason for who pays the fee. |
| "Who pays a client's fee is set by the firm's Owner." | Use the Owner's seat. |
| "You can pay the fee only for a client you bill on a contract." | Write the contract first. |
| "[domain] is a personal mail provider, not a company's domain. Use the company's own work domain." | Use the work domain. |
| "[email] is not at [domain]. Every seat here is on the company's own domain." | Fix the seat's email. |

## Who can do this

| Act | Who |
|---|---|
| Create a company by the staff route | Etyme staff, with the cron secret |
| Read and save Setup | Seats with `settings.manage` (Owner, Admin) |
| Prove ownership | Owner or Admin, as a person |
| Change sign-in mode | Owner, after a verified Owner exists |
| Week and payroll settings | Seats with `settings.manage` |
| Who pays a client's fee | The firm's Owner only |

## What the operator never does

- Never enters or confirms bank details. The supplier enters them; each paying client checks them.
- Never claims the company's domain. The company proves it with its own DNS record or directory.
- Never sets the company type or the sign-in mode for the tenant.

## Not live yet

- "Read from our website" on Setup: not drawn.
- A role asked for, assigned and approved by three people: Not live yet.
