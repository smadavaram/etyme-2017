# Layer 9: top 20 accounting and ERP systems to connect

Research date: 2026-12-07. No code changed.

The job: send coded bill lines (GL account, cost center, PO) into the client's system.
Read back paid or rejected. Every message has a status. Nothing lost. No duplicates.

## How to read this

- **Checked** = read on the vendor's own docs page in this pass (see Sources).
- **Known, not re-checked** = from the vendor's public developer docs as generally published.
  Confirm before building.
- Market share: no public, sourced share figures were found for this list.
  The order below is a working guess by segment, not a measured ranking.
  Every share cell reads "no source found".

## Table 1: the 20 systems

| # | System (setting label) | Segment | API for AP bills and payment status | Auth | Sandbox | "Bill paid" webhook | Share signal |
|---|---|---|---|---|---|---|---|
| 1 | QuickBooks Online | Small business | REST (Bill, BillPayment) | OAuth 2.0 | Free developer sandbox | Yes, entity change events (known, not re-checked) | no source found |
| 2 | Xero | Small business | REST (Invoices type ACCPAY, Payments) | OAuth 2.0 | Free developer account + demo company | Partial: invoice and contact events; payment event not confirmed | no source found |
| 3 | NetSuite | Mid-market ERP | REST record vendorBill (checked); SOAP SuiteTalk also | OAuth 2.0 preferred (checked) | Needs a partner program or a customer's sandbox | No native outbound webhook; scripts or polling | no source found |
| 4 | Sage Intacct | Mid-market | XML gateway; newer REST API | Sender ID + user creds; OAuth on REST | Needs partner (sender ID) agreement | No; polling (known, not re-checked) | no source found |
| 5 | Microsoft Dynamics 365 Business Central | Mid-market | REST / OData (purchaseInvoices, vendorPayments) | OAuth 2.0 via Entra ID | Free trial tenant | Yes, API subscriptions (change notifications) | no source found |
| 6 | Microsoft Dynamics 365 Finance & Operations | Enterprise | OData + data management file import | OAuth 2.0 via Entra ID | Needs customer or partner environment | Business events (known, not re-checked) | no source found |
| 7 | SAP S/4HANA Cloud | Enterprise | OData (supplier invoice) and SOAP | OAuth 2.0 / certificates | Needs customer system or paid trial | Events via SAP event mesh | no source found |
| 8 | SAP S/4HANA / ECC on-premise | Enterprise | IDoc (INVOIC), BAPI, file | Basic / certificate via customer gateway | Customer system only | No; outbound IDoc or file | no source found |
| 9 | SAP Business One | Small/mid | Service Layer (REST/OData) | Session login | Partner program | No; polling | no source found |
| 10 | Oracle Fusion Cloud ERP | Enterprise | REST (payables invoices) + FBDI file import | OAuth / basic | Customer environment only | Business events (known, not re-checked) | no source found |
| 11 | Oracle E-Business Suite | Enterprise, on-premise | Open interface tables, file, SOAP/REST gateway | Customer-set | Customer system only | No | no source found |
| 12 | Workday Financials | Enterprise | SOAP web services (supplier invoice); REST partial | OAuth / WS-Security | Needs partner agreement | No public webhook; reports via polling | no source found |
| 13 | Infor CloudSuite | Enterprise | ION API (REST), BOD messages | OAuth 2.0 | Customer or partner only | ION events (known, not re-checked) | no source found |
| 14 | Acumatica | Mid-market | REST contract-based API (Bill, Check) | OAuth 2.0 | Free developer license (known, not re-checked) | Push notifications | no source found |
| 15 | Sage 300 / Sage 100 | Small/mid, on-premise | Web API (Sage 300); file import | Basic / local | Customer system | No | no source found |
| 16 | Epicor Kinetic | Mid-market manufacturing | REST (OData) | API key + basic/OAuth | Customer or partner | No public webhook found | no source found |
| 17 | QuickBooks Desktop / Enterprise | Small/mid, on-premise | Web Connector (qbXML) | Local app auth | Free SDK | No; polling by connector | no source found |
| 18 | Zoho Books | Small business | REST (bills, vendor payments) | OAuth 2.0 | Free account | Workflow webhooks | no source found |
| 19 | FreshBooks | Small business | REST (bills, bill payments) | OAuth 2.0 | Free developer account | Webhooks (known, not re-checked) | no source found |
| 20 | Unit4 / Deltek (pick per customer) | Services firms | REST and file import | OAuth / customer-set | Customer or partner | No public webhook found | no source found |

Plain summary:
- Small-business systems: free sandbox, REST, OAuth. Easy.
- Enterprise ERPs: a customer system or partner deal is needed. Many have no "bill paid" push; we poll.
- So Etyme must poll for payment status anyway. Webhooks are a speed-up, not the design.

## Table 2: unified accounting APIs

| Provider | Covers (of the 20) | Write bills | Read payments | Pricing |
|---|---|---|---|---|
| Codat | QBO, Xero, NetSuite, Sage Intacct, Business Central, QB Desktop, Zoho Books, FreshBooks; F&O and Workday for spend data only (checked list) | Yes (bills, bill payments) | Yes | Not public; sales quote |
| Merge (Accounting) | QBO, Xero, NetSuite, Sage Intacct, Business Central, others | Yes: Invoice type ACCOUNTS_PAYABLE "represents a Bill" (checked) | Yes, payments array (checked) | Per linked account; tiers on site, not re-checked |
| Apideck | QBO, Xero, NetSuite, Sage Intacct, Business Central, others (list not shown on reference page) | Yes: POST /accounting/bills and batch (checked) | Yes: bill-payments (checked) | Published tiers, not re-checked |
| Rutter | QBO, Xero, NetSuite, QB Desktop (Web Connector, checked), others | Not confirmed in this pass | Not confirmed | Not public |
| Others to consider: Railz, Unified.to | Small-business systems mainly | Varies | Varies | Varies |

What unified APIs do not cover: SAP (on-premise and cloud), Oracle Fusion and EBS, Workday supplier invoices, Infor.
Those large clients need a direct build or a file.

## Recommendation

**Use a unified API for the small and mid-market systems. Build direct only where none reaches. Keep a file export for everything.**

Why:
- One integration reaches about 8 to 10 of the 20 through one bill model.
- The record rules still hold: Etyme keeps its own message row and status for every send.
  The unified API is a pipe, never the record.
- Idempotency: send our own external ID on every bill; refuse a second post of the same ID.
- Payment status: poll every system on a schedule; use webhooks only to poll sooner.

Fallback for every client today: the generic payment-run file with a column picker (already decided).

Build order for the first 5 direct connectors (only if the unified API is refused or a client asks):
1. QuickBooks Online: free sandbox, REST, events.
2. NetSuite: most common mid-market ERP for contractor-heavy clients; REST vendorBill.
3. Business Central: free trial tenant, OData, change notifications.
4. Sage Intacct: needs partner sender ID; common in services firms.
5. SAP S/4HANA Cloud: first enterprise target; needs a client's system.

Xero can wait: its US footprint is smaller, and every unified API covers it.

## What each needs from the owner

| Step | What | Cost / agreement |
|---|---|---|
| Unified API | Pick one (Codat, Merge or Apideck); sign up; key pasted by the owner | Paid contract; ask for a startup tier; a data processing agreement |
| QuickBooks Online | Intuit developer account; app review before production | Free; production needs Intuit's app review |
| NetSuite | NetSuite partner program (for a test account) or a client's sandbox + integration record | Partner fee, or the client grants access |
| Business Central | Microsoft Entra app registration; trial tenant | Free |
| Sage Intacct | Sage Intacct partner program for a Web Services sender ID | Partner agreement |
| SAP / Oracle / Workday | A client's test system and its IT contact | Client grants it; partner programs are paid |
| Xero, Zoho Books, FreshBooks | Developer accounts | Free |

No key goes in chat or the repository. Each key is entered by the owner in the secret store.

## Sources (opened in this pass)

- Codat accounting integrations list: https://docs.codat.io/integrations/accounting/overview
- Merge accounting invoices (AP type is a bill): https://docs.merge.dev/accounting/invoices/
- Apideck accounting API reference (bills, bill payments): https://developers.apideck.com/apis/accounting/reference
- Rutter QuickBooks Desktop page: https://docs.rutter.com/platforms/accounting
- NetSuite vendorBill REST record: https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/article_164484956387.html
- NetSuite OAuth 2.0 for REST: https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_157780312610.html

Opened, page did not render (facts in the table marked "known, not re-checked"):
- https://developer.intuit.com/app/developer/qbo/docs/develop/webhooks
- https://developer.xero.com/documentation/guides/webhooks/overview/

Open before building: every row marked "known, not re-checked", and all market-share cells.
