# 174. A tenant's address is always its own door — 2026-12-07

Pax's gate-5 finding (Dec 6): the second live tenant's address served Etyme's
main site, while tapin.etyme.com served Tapin's door. Sharath's amendment: fix
the platform, not the tenant.

## The cause

```
visitor ─▶ <slug>.etyme.com/ ─▶ edge asks /api/site/<slug>, waits 1.5 s
                                   ├─ answered in time ─▶ the firm's door
                                   └─ slow (cold start) ─▶ ETYME HOME PAGE   ← the defect
```

`src/middleware.ts` (the removed `firmHasPage`, `SITE_ASK_MS = 1500`): a slow
answer read as "no page", and the edge served the home page. Production,
read-only, Dec 7:

| Request | Time |
|---|---|
| /api/site/tapin | 0.5 s – 7.3 s |
| /api/site/<second live tenant> | 0.3 s – 1.3 s |
| verify-nobody-1.etyme.com/ | 200, Etyme's home page |

So whichever tenant hit a cold function got the home page. Neither tenant's
data was wrong. An unknown subdomain got the home page every time.

## The rule

| Address | Serves |
|---|---|
| A firm's subdomain or verified domain | Its own door route, always. The edge decides nothing. |
| Firm with a public site | Its page |
| Firm whose site is not public yet, dark, or unknown | "This site is not set up yet." with a 404. Neutral: no Etyme brand, no home page, no other firm's door. Same words for all three, so the address never says whether a firm exists (record 123). |
| www, the bare address, a name that is ours | Etyme's own pages |

Provisioning:
- A firm somebody runs gets its site on its record when it is created
  (`createCompany`: `siteLiveAt`, template Pages by default). That already held.
- Every build fills an empty `siteLiveAt` for any firm claimed or with a seated
  role (`prisma/sql/provision-sites.sql`, run by `scripts/db-sync.mjs`,
  idempotent, fills nulls only). A firm another firm wrote down is left alone.
- Going public still waits for the Website switch and its three checks
  (records 121, 123). No agent switches a plugin (record 120).

## Open for Pax

A brand-new tenant's address now opens its own door route, never the home
page. Until its Website switch is on, that door reads "This site is not set
up yet." Showing the firm's page before the three checks would break 121/123.
That is the owner's rule to change, not a build choice.

## Proof (decision 173)

| Gate | Result |
|---|---|
| 1 String test | `scripts/verify/tenant-hosts.mjs`, in run-all. Before deploy on production: Tapin and the second live tenant pass; an unknown address FAILS (serves the home page): the defect, seen |
| 2 Unit | `__tests__/invariants/tenant-door.test.ts` |
| 3 Scenarios | `__integration__/tenant-hosts.test.ts`, 5: brand-new tenant, existing tenant, written-down firm, unknown address, www/apex |
| 4 Integration | On the next cut |
| 5 Live validation | Pax, after the deploy word |

## Amendment: live at creation (Pax, 2026-12-07)

> Brand-new tenant page: it goes live at creation. Creating a tenant
> auto-provisions its site/door on its record (default template + skin,
> branding from Settings). Never "not set up" waiting on the Owner, and never
> a silent fallback to the main site.

| Case | Door |
|---|---|
| A firm founded by its own people (`createCompany`, `seatAsOwner`) | Live at once: `siteLiveAt` now, Website switched on, Pages template, branding from Settings |
| A counterparty another firm wrote down | No site: "This site is not set up yet." (404) |
| An unknown address | "This site is not set up yet." (404) |
| Grandfathered tenants | Unchanged |

The Owner may still switch the Website off. This amends records 121 and 123
("a site goes public only after the Owner's branding yes, the firm's own
domain and any compliance pass") for a tenant's own door. Those were owner
rules; the amendment is Pax's ruling under the tester-decides-architecture
rule (123), flagged to the owner.
