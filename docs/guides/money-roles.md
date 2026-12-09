# Who can do what with money

For Owners and Admins setting up seats: which role may bill, pay, run payroll, check bank details and read margin.

## The roles and their acts

These are the default roles Etyme gives a supplier. A client's paying role is the **AP Clerk**.

| Role | Send a bill | Pay an invoice | Run payroll | Confirm bank details | Keep codes | Read margin |
|---|---|---|---|---|---|---|
| Owner | Yes | Yes | Yes | Yes, where no Finance seat | Yes | Yes |
| Admin, before a verified Owner | Yes | Yes | Yes | No | No | Margin only, not profit and loss |
| Admin, after a verified Owner | No | No | No | No | No | No |
| Finance | Yes | Yes | Yes | Yes, first choice | Yes | Profit and loss |
| AP & Payroll | No | Yes | Yes | Where no Finance seat | Where no Finance seat | No |
| Accounts Receivable | Yes | Records payments (holds `payments.record`) | No | Where no Finance seat | No | No |
| HR | No | No | No | No | No | No |
| Account manager | No | No | No | No | No | No |
| Recruiter | No | No | No | No | No | No |
| AP Clerk (client) | No | Yes | No | Where no Finance seat | Where no Finance seat | No |

- Send a bill is `invoices.issue`. Pay an invoice is `payments.record`. Read margin is `margin.read` or `pnl.read`.
- At an MSP, the AP Clerk also sends bills (`invoices.issue`).
- Pay rates show only to `consultants.cost`: AP & Payroll, Finance, the Owner, and the Admin before a verified Owner.

## Give a person a money role

1. Open **Settings › People › Users & permissions**.
2. Find the person and choose their role.
3. Pick the role from the table above that matches their job.
4. Save. The person's menu changes on their next page.

## Give margin to one team only

1. In **Users & permissions**, choose the permission, who, and the reach: person, team or company.
2. Write a reason and save. Revoke takes it back in one press.

## What waits for a verified Owner

At a company formed under the proof rule, these acts wait until an Owner is verified:

- Money acts: paying a firm, paying your people, changing bank details, approving an affiliate payout.
- Company acts: signing an agreement, changing the company type or sign-in, giving access by team or company, passing ownership, switching a plugin.

To verify an Owner, open **Setup › Prove ownership**. Prove the domain by one DNS record, or by your own directory. Then complete the identity check.

Once an Owner is verified, the Admin keeps people and settings only.

A company formed earlier waits for nothing.

## Segregation of duties

- AP & Payroll pays and does not bill. Accounts Receivable bills.
- A person who put a payment run together does not approve it. The screen says: "You put this run together, so somebody else approves it before it is released."
- A check on an invoice receipt is waived only by the firm asked to pay, never by the firm that raised it.
- Bank details are confirmed by Finance. Where no Finance seat exists, a seat that records payments confirms them.
- HR and recruiters read no money.

## What stops you

| The screen says | The fix |
|---|---|
| "Accounts receivable is the book of bills …" | Give the person Accounts Receivable or Finance. |
| "Accounts payable is the book of invoice receipts …" | Give the person AP & Payroll, Finance or AP Clerk. |
| "Recording what a supplier has invoiced belongs to whoever pays them — AP & Payroll, Finance, or an AP clerk. Ask whoever manages roles at your company to give you that role." | Give the person a paying role. |
| "A check is waived by the firm being asked to pay, never by the firm that raised it. Correct the invoice, or ask the firm you bill to record the exception." | Correct the bill, or ask your client. |
| "Nobody at your company sets these yet. Give a seat the Finance or AP Clerk role first." | Seat Finance or an AP Clerk to keep codes. |
| "[Act] waits until [company] has a verified Owner. Prove ownership under Setup → Prove ownership." | Prove ownership. |
| "Only the Owner gives access by team or for the whole company." | Ask an Owner. |
| "This is the only role anybody holds that can manage people. Removing it would lock everyone out of granting access. Give another role team.manage first." | Give a second role the right to manage people first. |

## Who can do this

- **Change roles:** a seat holding `team.manage` (the Owner and the Admin).
- **Read who holds what:** the Owner, and a seat that manages roles or reads the approval rules.
- **Give access by team or company:** the Owner, once verified, or a person the Owner gave that right to by name.
- **Keep codes:** Finance and the Owner. Where no Finance seat exists, a seat that records payments. Never the Admin.

Not live yet: a role request approved by three people (asked, assigned, approved).
