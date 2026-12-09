# The payment program: proposal, block, approval, bank file

For Finance, AP clerks and Owners: how invoice receipts become a payment, the way an enterprise system runs its payment program.

## The steps

| Step | Who | What happens | Live? |
|---|---|---|---|
| 1. Book the receipt | AP clerk | The three-way check runs. A difference past the tolerance sets a payment block, with its reason. | Yes |
| 2. Release a block | Somebody who pays invoices, never the person who posted the receipt | Says why the difference is accepted. The block's reason stays. | Route only. A screen button: Not live yet |
| 3. Propose a run | AP clerk | Pick **Paying on**. Etyme lists what would go and what is left out. | Yes |
| 4. Next run date | AP clerk | Everything due before the next run is paid now. | Route only. On screen: Not live yet |
| 5. Edit the proposal | AP clerk | Pay only some receipts. | Route only, by naming receipts. Leaving one out with a typed reason: Not live yet |
| 6. Approve | A second person | Fresh second check, then **Approve it**. | Yes |
| 7. Bank file | Either | **Download for your payment system**. | Yes |
| 8. Bank confirms | Either | Bring back the confirmation file, or type one reference. | Yes |

Etyme never moves money. The run is a list. It leaves as a file for your own system.

## What a proposal leaves out

Each receipt left out shows its sentence under **Looked at and left out**.

| Reason | Example of what you read |
|---|---|
| Payment block | The block's own reason |
| Week not accepted | Which week, and who has not accepted it |
| In dispute | "[number] is in dispute. ..." |
| Fails the three-way check | The check's own sentence |
| Already in a run | "[number] is already in another run. ..." |
| Not due yet | "[number] falls due [date], after this run pays on [date]. ..." |
| With a next run date | "[number] falls due [date], on or after the next run on [date], which pays it." |
| Nothing left owing | "[number] has nothing left owing on it." |

A bill a supplier sent through Etyme shows in the proposal. A draft run holds only typed-in receipts today. Pay a bill sent through Etyme from its own page.

## The books

| Moment | Paid by Etyme's bank file | Paid by your own system |
|---|---|---|
| Receipt booked | Dr 2160 GR/IR · Cr 2100 Accounts payable | The same |
| Run line paid | Dr 2100 · Cr 1210 Bank clearing | No cash entry |
| Bank confirms | Dr 1210 · Cr 1200 Bank | Your system's answer marks it paid |

- The way each company pays is a setting: Etyme's bank file (the default) or its own system.
- It is set separately for supplier pay and for salaries.
- A screen to change it: Not live yet. Every company reads the default today.

## Who can do this

| Act | Needs |
|---|---|
| Propose, download, record paid | `payments.record` |
| Approve | `payments.record`, not the person who built the run, a fresh second check, a verified Owner at the company |
| Release a payment block | A role that pays invoices |

See also "Payment runs" and "Invoice receipts and the check".
