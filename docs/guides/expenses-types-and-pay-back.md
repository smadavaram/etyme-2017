# Expenses: types, posting and pay-back

For Owners, Finance, HR and AP clerks. Decisions 202, 203 and 205 item 6.

## The expense type list

Each company keeps its own list. It can add a type without a release.

| Type | Account | Billed to the client by default |
|---|---|---|
| Airfare, Lodging, Meals, Car rental, Fuel, Parking and tolls, Taxi and rideshare, Other | 5200 Reimbursed expenses | Yes |
| Per diem (a day rate), Mileage (a mile rate) | 5200 | Yes |
| Equipment, Software, Training, Relocation | 5200 | No |
| Immigration and legal | 5400 Immigration and legal | No |

Each type also holds: a receipt-above amount, a cap, a rate, and a taxable flag.
The agreement with the client wins over the "billed by default" answer.

Old categories map onto the list: Travel → Airfare, Meals → Meals, Equipment →
Equipment, Training → Training, Relocation → Relocation, anything else → Other.

## The rules warn, never block

These claims show a sentence: over the cap, no receipt above the amount, or off the rate.
So do a billed claim on a non-billable type, and a claim on a taxable type. The person adds a reason
and goes ahead. A rate type (miles, days) needs no receipt.

## What approval posts

| Expense | Debit | Credit |
|---|---|---|
| Every approved expense | The type's account (5200) | 2430 Expenses owed to workers |
| Also, when billed to a client | 1150 Unbilled revenue | 4100 Expenses rebilled |

The salary run or the payment run clears 2430.

## When the worker is paid back

| Expense | Default | Run |
|---|---|---|
| Billed to a client | When the client pays that bill line | W-2: salary run (outside taxable pay). Others: payment run |
| Billed to nobody | On approval | Same |

The company may switch the billable default to "on approval". An expense billed to
nobody is always paid on approval. The worker's page shows what it waits on, for
example "Waiting for Corvane Packaging to pay bill 1042", and the days waited.

Code: `src/lib/money/expense-types.ts`. Tests: `__tests__/unit/expense-types-and-payback.test.ts`.
