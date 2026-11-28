# 138. Staff screens are metadata only — 2026-11-28

Pax (architect), Sat Nov 28, about 5:14 AM: "The standard for every
staff/superadmin surface is metadata only: firm name and address, plugins
on/off, switch history — never a company's data, and Lane C data (bank
digits in any form, tax IDs, SSNs) never appears cross-tenant, ever."
The bank-checks report showing suppliers across firms with the last four
bank digits is a clear violation: the digits and cross-firm naming leave
the staff view, and the data stays inside each tenant. Every other legacy
staff screen is audited and reported first; only clear violations are
fixed, and the judgment calls go back to Pax. No screen is deleted.

## The audit (read-only, 2026-11-28)

| Surface | What it shows across tenants | Verdict |
|---|---|---|
| Superadmin "Plugins by firm" list | Firm name, address, plugins on, last switch | Meets |
| Bank-checks report | Supplier names, paying firms' names, last four bank digits | Clear violation; being fixed |
| Breaches register | Every incident: summary, populations, categories, clocks, who opened it, each affected company's name and notice dates. No bank, tax or SSN field | Judgment call for Pax |
| Census import, page and review | The client's workforce sheet, contact name and work email, read by the one Etyme person the client agreed to | Judgment call for Pax: consented, but not metadata |
| Companies list, staff with no seat | Every company's name, address, kind, domain and register positions | Judgment call for Pax: more than name and address |
| "Email that did not go" panel | When, kind, company name, provider status, masked recipient | Judgment call for Pax |
| Bootstrap a company (cron secret) | Creates a company from what it is given; reads no other tenant | Meets |
| Owner identity proof | One named company and one seat, to record a provider's result; lists nothing | Meets |
| Demo world rebuild | Steps run and left; no tenant data | Meets |

A search of the breaches, census, staff, superadmin and seed-world routes
for tax ID, SSN and account number found none. The bank-checks report is
the only Lane C field that crosses tenants.

## Pax's ruling on the judgment calls, and what was applied (2026-11-28)

Pax: "apply all". Census is not exempt from this record; the access fix
applies regardless. No screen was deleted. Branch work only until Pax's
word to deploy.

- **Breaches register** (b88c94061): a staff read is logged before the list
  is sent; staff see that a firm was told and when, never the free-text
  "how and to whom"; the register says "Do not type a person's name,
  email or phone here. Describe the people affected by group." No form to
  open or close an incident exists yet; the line is shown on the register
  and returned by the route for when one is built.
- **Census** (b88c94061, f4240cffc): the list across firms shows metadata
  only (company, status, dates, assigned staff, agreement date and
  edition, file counts). A client's own data (contact, who accepted,
  gaps, files, rows, rates, the computed page) is read only by the one
  staff member assigned to that census, logged before it is sent. Import
  and page now refuse any other staff address, refusal logged first.
  The lead's reading: "not exempt" means the client's data reaches only
  the person the client agreed to, never staff at large.
- **Companies list, staff with no seat** (c425e24c5): real tenants only, a
  firm claimed or with a seat; never a row a firm typed into its own
  register.
- **"Record an identity check" form**, audited, unchanged: a write-only
  staff tool the ladder allows, reading one company and one seat. Judgment
  call: its "no company" and "holds no seat" replies and its "already
  recorded" reply are not logged, so together they work as an unlogged
  lookup of whether an email holds a seat; and its reply names the person.
  Waiting on Pax.

Open: no access action of its own for staff reads (logged as a program
read with the reason "by Etyme staff"); census import and page log as a
contract view where a census read action already exists.
